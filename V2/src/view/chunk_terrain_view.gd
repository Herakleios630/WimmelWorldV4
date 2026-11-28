extends Node2D

## chunk_terrain_view.gd — sichtbarer 8-px-Chunk-Renderer (V2-902b).
##
## Liest ausschliesslich abgeleitete Terrain-Chunks aus `TerrainChunkSource`
## (32 x 32 Tiles, Seed 20261109). Jeder 32 x 32-Terrainchunk wird als
## `ImageTexture` mit zoomabhaengiger Chunk-LOD gebacken: L0 256 x 256
## (8 px/Tile), L1 128 x 128 (4 px/Tile), L2 64 x 64 (2 px/Tile) und
## L3 32 x 32 (1 px/Tile). Der Bake kopiert nur Atlaskacheln der passenden
## Aufloesung in die Chunk-Image. Gezeichnet wird pro sichtbarem Chunk genau
## ein `draw_texture_rect`; es gibt keinen per-Tile-Draw-Pfad und keinen
## Vollwelt-Pfad.
##
## Textur-Cache: die Kapazitaet wird dynamisch mindestens auf die aktuelle
## Draw-Range (sichtbare Chunks + Ring 1) angehoben und bleibt hart auf
## `MAX_TEXTURE_CACHE` begrenzt. Sichtbare Chunks werden nie wegen des
## Kapazitaetslimits evictet; der Ring ist best-effort. Eviction ist
## deterministisches FIFO und bevorzugt Chunks ausserhalb des aktuell
## gewuenschten Bereichs, dann Ring-Chunks, nie sichtbare Chunks.
##
## Start-Laden: `start_loading()` backt sichtbare Chunks + Ring 1 inkrementell
## mit einem kleinen Budget pro Frame und meldet `loading_progress()` (0..1).
## Tests/Headless koennen den Ladevorgang mit `complete_loading()`,
## `advance_loading()` oder `cancel_loading()` synchron steuern. Waehrend des
## Ladens wird eine nicht-schwarze Ladeflaeche mit Balken gezeichnet; danach
## laeuft der normale Betrieb.
##
## Die Minimap ist eine einzelne, gecachte `ImageTexture` aus den sichtbaren
## Chunkfarben; sie wird nur bei geaendertem Sichtbereich/Farben neu erzeugt.
##
## Keine Simulation, keine Events, kein RNG, keine Clock. Die einzigen
## Zustaende sind Kamera (Tile-Koordinaten), der abgeleitete Chunk-/Textur-Cache
## dieser View, der Ladezustand und die Anzeige. `project.godot` bleibt
## unveraendert; diese Szene wird separat gestartet.

const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainChunkSourceScript = preload("res://src/world/terrain_chunk_source.gd")
const TerrainPaletteScript = preload("res://src/view/terrain_palette.gd")
const TerrainTileAtlasScript = preload("res://src/view/terrain_tile_atlas.gd")
const ProceduralResourceFieldScript = preload("res://src/world/procedural_resource_field.gd")
const ViewCameraScript = preload("res://src/view/view_camera.gd")

const WORLD_TILES: int = WorldScaleScript.WORLD_TILES
const TILE_PX: int = WorldScaleScript.TILE_PX
const CHUNK_TILES: int = WorldScaleScript.CHUNK_TILES
const TILE_METERS: float = WorldScaleScript.TILE_METERS
const WORLD_SEED: int = 20261109

const DEFAULT_ZOOM: float = 0.5
const ZOOM_LEVELS: Array = [0.25, 0.5, 1.0, 2.0, 3.0, 4.0]
const VISIBLE_RING: int = 1

## Visuelles Chunk-LOD nach globalem Zoom. Jede Stufe hat genau so viele
## Texturpixel pro Tile, wie bei ihrem Zoom auf dem Bildschirm sichtbar sind
## (Zoom 1 = 8 px/Tile, 0.5 = 4 px/Tile, 0.25 = 2 px/Tile).
const LOD_ZOOM_MIN: Array = [1.0, 0.5, 0.25, 0.0]
const LOD_TILE_PX: Array = [8, 4, 2, 1]
const LOD_NAMES: Array = ["L0", "L1", "L2", "L3"]

## Source-Cache deckt die Draw-Range auch beim weitesten Zoom ab, bleibt aber
## weit unter der Vollwelt (16384 Chunks).
const SOURCE_CACHE_CHUNKS: int = 1024

## Untergrenze des Textur-Caches. Die effektive Kapazitaet waechst dynamisch
## mit der Draw-Range (sichtbare Chunks + Ring 1).
const DEFAULT_TEXTURE_CACHE: int = 256

## Harte Obergrenze: 2048 Texturen. Der Speicher haengt an der LOD-Stufe:
## L0 256 KiB, L1 64 KiB, L2 16 KiB, L3 4 KiB pro Textur. 4K bei Zoom 0.25
## nutzt L2 und braucht damit ca. 32 MiB fuer die sichtbaren Chunks; der Ring
## bleibt best-effort.
const MAX_TEXTURE_CACHE: int = 2048

## Start-Laden backt hoechstens so viele Chunks pro Frame.
const LOAD_CHUNKS_PER_FRAME: int = 8

## HUD hoechstens 4x pro Sekunde neu beschriften (kein Clock-Zugriff).
const HUD_UPDATE_INTERVAL: float = 0.25

const DRAW_STRATEGY: String = "chunk_texture"

const DEFAULT_SCREEN_SIZE: Vector2 = Vector2(1280.0, 720.0)
const MOVE_TILES_PER_SECOND: float = 32.0

const BACKGROUND_COLOR: Color = Color(0.05, 0.08, 0.12)
const MINIMAP_BG: Color = Color(0.02, 0.03, 0.05, 0.78)
const MINIMAP_BORDER: Color = Color(0.85, 0.87, 0.90, 0.90)
const MINIMAP_EMPTY: Color = Color(0.08, 0.08, 0.10)
const CAMERA_RECT_COLOR: Color = Color(1.0, 1.0, 1.0, 0.95)
const HUD_COLOR: Color = Color(0.92, 0.94, 0.96)
const MINIMAP_MAX_SIZE: Vector2 = Vector2(220.0, 170.0)
const MINIMAP_MARGIN: float = 12.0

const LOADING_BACKGROUND_COLOR: Color = Color(0.10, 0.13, 0.18)
const LOADING_BAR_BG: Color = Color(0.16, 0.20, 0.27, 0.96)
const LOADING_BAR_FILL: Color = Color(0.30, 0.62, 0.92)
const LOADING_BAR_BORDER: Color = Color(0.85, 0.90, 0.96, 0.90)
const LOADING_BAR_SHADOW: Color = Color(0.0, 0.0, 0.0, 0.55)

const ROAD_PATH_COLOR: Color = Color(0.55, 0.43, 0.27, 0.95)
const ROAD_ROAD_COLOR: Color = Color(0.72, 0.60, 0.40, 0.98)
const BUILDING_HOUSE_COLOR: Color = Color(0.72, 0.52, 0.34)
const BUILDING_GRANARY_COLOR: Color = Color(0.86, 0.70, 0.30)
const BUILDING_TIMBER_YARD_COLOR: Color = Color(0.42, 0.55, 0.30)
const BUILDING_MARKET_COLOR: Color = Color(0.88, 0.60, 0.26)
const BUILDING_STORAGE_COLOR: Color = Color(0.55, 0.40, 0.24)
const BUILDING_TEMPLE_COLOR: Color = Color(0.82, 0.78, 0.66)
const BUILDING_CEMETERY_COLOR: Color = Color(0.36, 0.38, 0.38)
const BUILDING_FIELD_COLOR: Color = Color(0.64, 0.58, 0.24)
const BUILDING_FARM_COLOR: Color = Color(0.58, 0.46, 0.26)
const BUILDING_WOODCUTTER_COLOR: Color = Color(0.38, 0.52, 0.28)
const BUILDING_QUARRY_COLOR: Color = Color(0.42, 0.43, 0.44)
const BUILDING_GATHERER_COLOR: Color = Color(0.48, 0.58, 0.32)
const BUILDING_HUNTER_COLOR: Color = Color(0.48, 0.34, 0.24)
const BUILDING_BUTCHER_COLOR: Color = Color(0.64, 0.30, 0.26)
const BUILDING_OUTLINE_COLOR: Color = Color(0.12, 0.10, 0.08, 0.90)
const RESOURCE_TREE_COLOR: Color = Color(0.16, 0.36, 0.18)
const RESOURCE_TREE_HIGHLIGHT: Color = Color(0.28, 0.50, 0.24)
const AGENT_COLORS: Array = [
	Color(0.86, 0.86, 0.86),
	Color(0.95, 0.60, 0.20),
	Color(0.25, 0.80, 0.45),
	Color(0.95, 0.35, 0.65),
	Color(0.35, 0.65, 0.95),
	Color(0.95, 0.90, 0.35),
	Color(0.75, 0.45, 0.95),
]
const RESOURCE_ROCK_COLOR: Color = Color(0.44, 0.45, 0.46)
const RESOURCE_BERRY_COLOR: Color = Color(0.62, 0.16, 0.22)
const SETTLEMENT_MARKER_ALPHA: float = 0.55
const FAR_OBJECT_ZOOM: float = 0.25
const MAX_LOD_CACHES: int = 4
const MAX_PRECACHE_CHUNKS: int = 8192

var _source
var _camera
var _atlas
var _atlas_image: Image
var _resource_field
var _resource_scatter_enabled: bool = false
var _chunk_textures: Dictionary = {}
var _chunk_minimap: Dictionary = {}
var _world_content: Dictionary = {}
var _agent_markers: Array = []
var _animal_markers: Array = []
var _agent_rendering_enabled: bool = true
var _animal_rendering_enabled: bool = true
var _field_states: Dictionary = {}
var _hover: Dictionary = {}
var _selected: Dictionary = {}
var _selected_agent_id: int = -1
var _speed_status: String = ""
var _calendar_day: int = 0
var _road_polylines: Array = []
var _road_bounds: Array = []
var _road_kinds: Array = []
var _current_lod: int = -1
var _lod_atlas_images: Dictionary = {}
var _lod_cache: Dictionary = {}
var _lod_cache_order: Array = []
var _chunk_order: Array = []
var _precache_plan: Array[Vector2i] = []
var _precache_index: int = 0
var _precache_lod: int = -1
var _texture_cache_floor: int = DEFAULT_TEXTURE_CACHE
var _texture_cache_capacity: int = DEFAULT_TEXTURE_CACHE
var _bake_count: int = 0
var _minimap_texture: ImageTexture
var _full_minimap_texture: ImageTexture
var _full_minimap_enabled: bool = false
var _minimap_signature: int = 0
var _minimap_build_count: int = 0
var _hud_accum: float = 0.0
var _hud: Label
var _sidebar_label: Label
var _hud_layer: CanvasLayer

var _loading: bool = false
var _loading_plan: Array[Vector2i] = []
var _loading_index: int = 0
var _loading_done: int = 0
var _loading_total: int = 0
var _loading_progress: float = 1.0


func _init(texture_cache_capacity: int = DEFAULT_TEXTURE_CACHE) -> void:
	_texture_cache_floor = clampi(texture_cache_capacity, 1, MAX_TEXTURE_CACHE)
	_texture_cache_capacity = _texture_cache_floor
	_source = TerrainChunkSourceScript.new(
		WORLD_TILES, WORLD_TILES, WORLD_SEED, CHUNK_TILES, SOURCE_CACHE_CHUNKS
	)
	_camera = ViewCameraScript.new()
	_camera.set_center(world_center_tiles())
	_camera.set_zoom(DEFAULT_ZOOM)
	_camera.set_viewport_size(DEFAULT_SCREEN_SIZE / float(TILE_PX))
	_atlas = TerrainTileAtlasScript.new()
	_atlas_image = _atlas.image()
	_resource_field = ProceduralResourceFieldScript.new()
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	texture_repeat = CanvasItem.TEXTURE_REPEAT_DISABLED


func _ready() -> void:
	_resource_scatter_enabled = true
	set_screen_size(get_viewport_rect().size)
	reset_camera()
	_build_hud()
	var viewport: Viewport = get_viewport()
	if viewport != null and not viewport.size_changed.is_connected(_on_viewport_resized):
		viewport.size_changed.connect(_on_viewport_resized)
	start_loading()
	queue_redraw()


func _process(delta: float) -> void:
	if _loading:
		advance_loading(LOAD_CHUNKS_PER_FRAME)
		_advance_hud(delta)
		queue_redraw()
		return
	var direction := Vector2.ZERO
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		direction.x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		direction.x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		direction.y -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		direction.y += 1.0
	if direction != Vector2.ZERO:
		direction = direction.normalized()
		var step: float = MOVE_TILES_PER_SECOND * delta / maxf(_camera.zoom(), 1.0)
		set_camera_center(_camera.center() + direction * step)
		refresh_visible()
		queue_redraw()
	_advance_hud(delta)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_ESCAPE:
			get_tree().quit(0)
		if _loading:
			return
		match event.keycode:
			KEY_R:
				reset_camera()
				refresh_visible()
				queue_redraw()
	elif event is InputEventMouseButton and event.pressed:
		if _loading:
			return
		if event.button_index == MOUSE_BUTTON_LEFT:
			_update_hover(event.position)
			_selected = _hover.duplicate(true)
			_selected_agent_id = -1
			if String(_selected.get("kind", "")) == "agent":
				_selected_agent_id = int((_selected.get("marker", {}) as Dictionary).get("id", -1))
			_update_hud()
			queue_redraw()
		elif event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_apply_zoom_step(1)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_apply_zoom_step(-1)
	elif event is InputEventMouseMotion:
		if not _loading:
			_update_hover(event.position)


func _draw() -> void:
	var screen: Vector2 = screen_size()
	if _loading:
		_draw_loading_screen(screen)
		return
	draw_rect(Rect2(Vector2.ZERO, screen), BACKGROUND_COLOR, true)
	var scale: float = float(TILE_PX) * _camera.zoom()
	var offset: Vector2 = screen * 0.5 - _camera.center() * scale
	offset = offset.round()
	draw_set_transform(offset, 0.0, Vector2(scale, scale))
	_draw_visible_chunks()
	_draw_world_content()
	if _camera.zoom() <= FAR_OBJECT_ZOOM:
		_draw_far_objects()
	else:
		_draw_y_sorted_objects()
	_draw_selected()
	_draw_hover()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	_draw_minimap(screen)


func _draw_loading_screen(screen: Vector2) -> void:
	draw_rect(Rect2(Vector2.ZERO, screen), LOADING_BACKGROUND_COLOR, true)
	var scale: float = float(TILE_PX) * _camera.zoom()
	var offset: Vector2 = (screen * 0.5 - _camera.center() * scale).round()
	draw_set_transform(offset, 0.0, Vector2(scale, scale))
	_draw_visible_chunks()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	_draw_loading_bar(screen)


func _draw_loading_bar(screen: Vector2) -> void:
	var width: float = clampf(screen.x * 0.6, 240.0, 720.0)
	var height: float = 22.0
	var origin := Vector2(
		round((screen.x - width) * 0.5), round(screen.y * 0.5 + 60.0)
	)
	draw_rect(
		Rect2(origin - Vector2(3.0, 3.0), Vector2(width + 6.0, height + 6.0)),
		LOADING_BAR_SHADOW,
		true
	)
	draw_rect(Rect2(origin, Vector2(width, height)), LOADING_BAR_BG, true)
	var fill: float = width * clampf(_loading_progress, 0.0, 1.0)
	if fill > 0.0:
		draw_rect(Rect2(origin, Vector2(fill, height)), LOADING_BAR_FILL, true)
	draw_rect(Rect2(origin, Vector2(width, height)), LOADING_BAR_BORDER, false, 1.0)
	var font: Font = ThemeDB.fallback_font
	if font != null:
		var label: String = "Lade Terrain ... %d%% (%d/%d Chunks)" % [
			int(round(_loading_progress * 100.0)),
			_loading_done,
			_loading_total,
		]
		draw_string(
			font,
			origin + Vector2(0.0, -10.0),
			label,
			HORIZONTAL_ALIGNMENT_LEFT,
			-1,
			18,
			HUD_COLOR
		)


## Globaler, chunkunabhaengiger Content-Snapshot (Siedlungen, Gebaeude,
## Strassen). Die View kopiert ihn nur zum Lesen; sie erzeugt keine Objekte.
## Ressourcen werden in einer echten Szene (_ready) aktiviert. Direkte
## Test-Views bleiben terrain-only, bis sie dies explizit einschalten.
func set_resource_scatter_enabled(enabled: bool) -> void:
	if _resource_scatter_enabled == enabled:
		return
	_resource_scatter_enabled = enabled
	_chunk_textures.clear()
	_chunk_order.clear()
	_chunk_minimap.clear()
	_minimap_texture = null
	_minimap_signature = 0
	queue_redraw()


func set_world_content(content: Dictionary) -> void:
	_world_content = content.duplicate(true)
	_rebuild_road_cache()
	if _full_minimap_enabled:
		_build_full_minimap()
	queue_redraw()


func _rebuild_road_cache() -> void:
	_road_polylines.clear()
	_road_bounds.clear()
	_road_kinds.clear()
	for road in _world_content.get("roads", []):
		if not (road is Dictionary):
			continue
		var points_value = road.get("points", [])
		if not (points_value is Array) or points_value.size() < 2:
			continue
		var points := PackedVector2Array()
		var min_point := Vector2(INF, INF)
		var max_point := Vector2(-INF, -INF)
		for raw_point in points_value:
			if not (raw_point is Vector2i):
				continue
			var tile: Vector2i = raw_point
			var point := Vector2(float(tile.x) + 0.5, float(tile.y) + 0.5)
			points.append(point)
			min_point = Vector2(minf(min_point.x, point.x), minf(min_point.y, point.y))
			max_point = Vector2(maxf(max_point.x, point.x), maxf(max_point.y, point.y))
		if points.size() < 2:
			continue
		_road_polylines.append(points)
		_road_bounds.append(Rect2(min_point, max_point - min_point))
		_road_kinds.append(String(road.get("kind", "road")))


## Schaltet die V1-nahe Gesamtkarte an. Sie wird einmalig aus dem Terrain
## gebaut und danach nur als Textur gezeichnet.
func set_full_minimap_enabled(enabled: bool) -> void:
	_full_minimap_enabled = enabled
	if enabled:
		_build_full_minimap()
	queue_redraw()


## Read-only marker layer: [{position:Vector2, activity:int}]. Markers are in
## tile coordinates and are never simulated by the view.
func set_agent_markers(markers: Array) -> void:
	_agent_markers = markers.duplicate(true)
	queue_redraw()


## Read-only display markers for aggregate herds. Each marker is one visible
## animal; it never feeds, moves or changes the herd itself.
func set_animal_markers(markers: Array) -> void:
	_animal_markers = markers.duplicate(true)
	queue_redraw()


## Global speed-policy switch. This is not camera/LOD logic: the caller decides
## once per speed profile whether the view draws agents or animals.
func set_agent_rendering_enabled(enabled: bool) -> void:
	_agent_rendering_enabled = enabled
	queue_redraw()


func agent_rendering_enabled() -> bool:
	return _agent_rendering_enabled


func set_calendar_day(day: int) -> void:
	_calendar_day = maxi(0, day)
	_update_hud()
	queue_redraw()


func calendar_day() -> int:
	return _calendar_day


func set_speed_status(text: String) -> void:
	_speed_status = text
	_update_hud()
	queue_redraw()


func speed_status() -> String:
	return _speed_status


func set_animal_rendering_enabled(enabled: bool) -> void:
	_animal_rendering_enabled = enabled
	queue_redraw()


func animal_rendering_enabled() -> bool:
	return _animal_rendering_enabled


## Map field id -> fallow/plowing/plowed/sown/growing/ripe/harvesting.
## The view only changes colors; it never advances the field state.
func set_field_states(states: Dictionary) -> void:
	_field_states = states.duplicate(true)
	queue_redraw()


func world_content() -> Dictionary:
	return _world_content.duplicate(true)


func world_content_counts() -> Dictionary:
	var fields: int = 0
	for building in _world_content.get("buildings", []):
		if building is Dictionary and String(building.get("kind", "")) == "field":
			fields += 1
	return {
		"settlements": (_world_content.get("settlements", []) as Array).size(),
		"buildings": (_world_content.get("buildings", []) as Array).size(),
		"roads": (_world_content.get("roads", []) as Array).size(),
		"fields": fields,
	}


func source():
	return _source


func camera():
	return _camera


func atlas():
	return _atlas


func world_tiles() -> int:
	return WORLD_TILES


func world_seed() -> int:
	return WORLD_SEED


func default_zoom() -> float:
	return DEFAULT_ZOOM


func world_center_tiles() -> Vector2:
	return Vector2(float(WORLD_TILES) * 0.5, float(WORLD_TILES) * 0.5)


func screen_size() -> Vector2:
	return _camera.viewport_size() * float(TILE_PX)


func set_screen_size(size_px: Vector2) -> bool:
	if size_px.x <= 0.0 or size_px.y <= 0.0:
		return false
	return _camera.set_viewport_size(size_px / float(TILE_PX))


## Applies a viewport resize and refreshes/replans the draw range. During an
## active startup load the plan is updated while progress stays monotonic.
func handle_viewport_resize(size_px: Vector2) -> bool:
	if not set_screen_size(size_px):
		return false
	if _loading:
		_prepare_loading(true)
	else:
		start_loading()
	queue_redraw()
	return true


func set_camera_center(center_tiles: Vector2) -> bool:
	var clamped := Vector2(
		clampf(center_tiles.x, 0.0, float(WORLD_TILES)),
		clampf(center_tiles.y, 0.0, float(WORLD_TILES))
	)
	return _camera.set_center(clamped)


func set_zoom_level(value: float) -> bool:
	if is_nan(value) or is_inf(value) or value <= 0.0:
		return false
	return _camera.set_zoom(_nearest_zoom(value))


func zoom_step(direction: int) -> bool:
	if direction == 0:
		return false
	var index: int = ZOOM_LEVELS.find(_nearest_zoom(_camera.zoom()))
	if index < 0:
		index = 0
	var next_index: int = clampi(
		index + (1 if direction > 0 else -1), 0, ZOOM_LEVELS.size() - 1
	)
	if next_index == index:
		return false
	return _camera.set_zoom(float(ZOOM_LEVELS[next_index]))


func reset_camera() -> void:
	_camera.set_center(world_center_tiles())
	_camera.set_zoom(DEFAULT_ZOOM)


## Visible tile rectangle in world tile coordinates, clamped to the world.
func visible_tile_rect() -> Rect2i:
	var rect: Rect2 = _camera.visible_world_rect()
	var x0: int = clampi(int(floor(rect.position.x)), 0, WORLD_TILES)
	var y0: int = clampi(int(floor(rect.position.y)), 0, WORLD_TILES)
	var x1: int = clampi(int(ceil(rect.end.x)), 0, WORLD_TILES)
	var y1: int = clampi(int(ceil(rect.end.y)), 0, WORLD_TILES)
	return Rect2i(x0, y0, maxi(0, x1 - x0), maxi(0, y1 - y0))


## Chunks touched by the visible tiles, clamped to the world chunk grid.
func visible_chunk_range() -> Rect2i:
	var tiles: Rect2i = visible_tile_rect()
	if tiles.size.x <= 0 or tiles.size.y <= 0:
		return Rect2i(0, 0, 0, 0)
	var counts: Vector2i = _source.chunk_counts()
	var max_cx: int = maxi(counts.x - 1, 0)
	var max_cy: int = maxi(counts.y - 1, 0)
	var cx0: int = clampi(int(tiles.position.x / CHUNK_TILES), 0, max_cx)
	var cy0: int = clampi(int(tiles.position.y / CHUNK_TILES), 0, max_cy)
	var cx1: int = clampi(
		int((tiles.position.x + tiles.size.x - 1) / CHUNK_TILES), 0, max_cx
	)
	var cy1: int = clampi(
		int((tiles.position.y + tiles.size.y - 1) / CHUNK_TILES), 0, max_cy
	)
	return Rect2i(cx0, cy0, cx1 - cx0 + 1, cy1 - cy0 + 1)


## Visible chunks plus the loading ring, clamped to the world chunk grid.
func draw_chunk_range() -> Rect2i:
	var visible: Rect2i = visible_chunk_range()
	if visible.size.x <= 0 or visible.size.y <= 0:
		return Rect2i(0, 0, 0, 0)
	var counts: Vector2i = _source.chunk_counts()
	var x0: int = maxi(visible.position.x - VISIBLE_RING, 0)
	var y0: int = maxi(visible.position.y - VISIBLE_RING, 0)
	var x1: int = mini(
		visible.position.x + visible.size.x - 1 + VISIBLE_RING, counts.x - 1
	)
	var y1: int = mini(
		visible.position.y + visible.size.y - 1 + VISIBLE_RING, counts.y - 1
	)
	return Rect2i(x0, y0, x1 - x0 + 1, y1 - y0 + 1)


## Effective cache capacity: at least the current draw range, hard-capped at
## `MAX_TEXTURE_CACHE`. Called before every bake/query plan.
func _refresh_cache_capacity() -> void:
	var visible: Rect2i = visible_chunk_range()
	var draw: Rect2i = draw_chunk_range()
	var visible_count: int = visible.size.x * visible.size.y
	var draw_count: int = draw.size.x * draw.size.y
	var needed: int = maxi(visible_count, draw_count)
	_texture_cache_capacity = clampi(
		maxi(_texture_cache_floor, needed), 1, MAX_TEXTURE_CACHE
	)


## Deterministische Bake-/Vorhalte-Reihenfolge. Sichtbare Chunks sind nie durch
## das Kapazitaetslimit abgeschnitten; Ring 1 wird bis zur Kapazitaet
## aufgefuellt (best-effort).
func desired_chunk_keys() -> Array[Vector2i]:
	_sync_lod()
	_refresh_cache_capacity()
	var keys: Array[Vector2i] = []
	var seen: Dictionary = {}
	_collect_range_keys(keys, seen, visible_chunk_range(), -1)
	_collect_range_keys(keys, seen, draw_chunk_range(), _texture_cache_capacity)
	return keys


func _collect_range_keys(
	keys: Array[Vector2i], seen: Dictionary, rect: Rect2i, limit: int
) -> void:
	if rect.size.x <= 0 or rect.size.y <= 0:
		return
	for cy in range(rect.position.y, rect.position.y + rect.size.y):
		for cx in range(rect.position.x, rect.position.x + rect.size.x):
			if limit >= 0 and keys.size() >= limit:
				return
			var key := Vector2i(cx, cy)
			if seen.has(key):
				continue
			seen[key] = true
			keys.append(key)


func _range_keys(rect: Rect2i) -> Array[Vector2i]:
	var keys: Array[Vector2i] = []
	_collect_range_keys(keys, {}, rect, -1)
	return keys


func _range_key_set(rect: Rect2i) -> Dictionary:
	var result: Dictionary = {}
	if rect.size.x <= 0 or rect.size.y <= 0:
		return result
	for cy in range(rect.position.y, rect.position.y + rect.size.y):
		for cx in range(rect.position.x, rect.position.x + rect.size.x):
			result[Vector2i(cx, cy)] = true
	return result


func visible_chunk_count() -> int:
	var rect: Rect2i = visible_chunk_range()
	return rect.size.x * rect.size.y


func draw_chunk_count() -> int:
	var rect: Rect2i = draw_chunk_range()
	return rect.size.x * rect.size.y


## Bakes a single chunk if it is not cached; returns true when a bake happened.
func _bake_chunk_key(key: Vector2i) -> bool:
	if _chunk_textures.has(key):
		return false
	var chunk: Dictionary = _source.get_chunk(key.x, key.y)
	if not bool(chunk.get("ok", false)):
		return false
	_chunk_textures[key] = _bake_chunk_texture(chunk)
	_chunk_minimap[key] = _chunk_minimap_color(chunk)
	_chunk_order.append(key)
	return true


## Bakes only missing chunks of the bounded desired set and keeps cached
## textures across refreshes. Existing textures stay untouched (no deep copies
## per refresh); visible chunks are never evicted.
func refresh_visible() -> void:
	_sync_lod()
	_cancel_loading_state()
	var desired: Array[Vector2i] = desired_chunk_keys()
	var desired_set: Dictionary = {}
	var cached_desired: int = 0
	for key in desired:
		desired_set[key] = true
		if _chunk_textures.has(key):
			cached_desired += 1
	var visible_set: Dictionary = _range_key_set(visible_chunk_range())
	_evict_before_bake(desired_set, visible_set, cached_desired, desired.size())
	for key in desired:
		_bake_chunk_key(key)
	_evict_to_capacity(desired_set, visible_set)
	_loading_progress = 1.0
	_refresh_minimap(visible_chunk_range())

## Frees room for `desired_count - cached_desired` new textures before baking,
## so the cache never transiently grows far beyond its capacity.
func _evict_before_bake(
	desired_set: Dictionary,
	visible_set: Dictionary,
	cached_desired: int,
	desired_count: int
) -> void:
	var new_needed: int = maxi(0, desired_count - cached_desired)
	var target: int = maxi(cached_desired, _texture_cache_capacity - new_needed)
	_evict_to_target(desired_set, visible_set, target)


func _evict_to_capacity(desired_set: Dictionary, visible_set: Dictionary) -> void:
	_evict_to_target(desired_set, visible_set, _texture_cache_capacity)


func _evict_to_target(
	desired_set: Dictionary, visible_set: Dictionary, target: int
) -> void:
	while _chunk_textures.size() > target and not _chunk_order.is_empty():
		var evict_index: int = _find_evict_index(desired_set, visible_set)
		if evict_index < 0:
			break
		var evicted: Vector2i = _chunk_order[evict_index]
		_chunk_order.remove_at(evict_index)
		_chunk_textures.erase(evicted)
		_chunk_minimap.erase(evicted)


## FIFO pick: oldest non-visible chunk outside the desired set first, then the
## oldest non-visible ring chunk. Visible chunks are never returned.
func _find_evict_index(desired_set: Dictionary, visible_set: Dictionary) -> int:
	for i in range(_chunk_order.size()):
		var key: Vector2i = _chunk_order[i]
		if not _chunk_textures.has(key):
			continue
		if visible_set.has(key):
			continue
		if not desired_set.has(key):
			return i
	for i in range(_chunk_order.size()):
		var key: Vector2i = _chunk_order[i]
		if not _chunk_textures.has(key):
			continue
		if visible_set.has(key):
			continue
		return i
	return -1


## Starts (or restarts) incremental loading of visible chunks + ring 1.
func start_loading() -> void:
	_prepare_loading(false)


func _prepare_loading(preserve_progress: bool) -> void:
	var previous_progress: float = _loading_progress
	_sync_lod()
	_refresh_cache_capacity()
	var plan: Array[Vector2i] = desired_chunk_keys()
	_loading_plan = plan
	_loading_total = plan.size()
	_loading_index = 0
	var cached: int = 0
	for key in plan:
		if _chunk_textures.has(key):
			cached += 1
	_loading_done = 0
	_loading = _loading_total > 0
	if not _loading:
		_loading_progress = 1.0
		_loading_plan.clear()
		_refresh_minimap(visible_chunk_range())
		_update_hud()
		return
	_loading_progress = 0.0
	if preserve_progress:
		_loading_progress = maxf(previous_progress, _loading_progress)
	var desired_set: Dictionary = {}
	for key in plan:
		desired_set[key] = true
	var visible_set: Dictionary = _range_key_set(visible_chunk_range())
	_evict_before_bake(desired_set, visible_set, cached, plan.size())
	if _loading_done >= _loading_total:
		_finish_loading()


## Bakes at most `max_chunks` chunks; returns true when loading is finished.
func advance_loading(max_chunks: int = LOAD_CHUNKS_PER_FRAME) -> bool:
	if not _loading:
		return true
	var budget: int = maxi(1, max_chunks)
	while budget > 0 and _loading_index < _loading_total:
		var key: Vector2i = _loading_plan[_loading_index]
		_loading_index += 1
		_loading_done += 1
		_bake_chunk_key(key)
		budget -= 1
	_loading_progress = maxf(_loading_progress, _loading_ratio())
	if _loading_index >= _loading_total:
		_finish_loading()
	return not _loading


## Synchronously finishes the pending startup load (tests/headless).
func complete_loading() -> void:
	if not _loading:
		return
	while _loading_index < _loading_total:
		var key: Vector2i = _loading_plan[_loading_index]
		_loading_index += 1
		_loading_done += 1
		_bake_chunk_key(key)
	_loading_progress = 1.0
	_finish_loading()


func cancel_loading() -> void:
	_cancel_loading_state()


func _cancel_loading_state() -> void:
	_loading = false
	_loading_plan.clear()
	_loading_index = 0
	_loading_done = 0
	_loading_total = 0


func _finish_loading() -> void:
	_loading = false
	_loading_index = _loading_total
	_loading_done = _loading_total
	_loading_progress = 1.0
	_loading_plan.clear()
	_refresh_minimap(visible_chunk_range())
	_update_hud()


func _loading_ratio() -> float:
	if _loading_total <= 0:
		return 1.0
	return clampf(float(_loading_done) / float(_loading_total), 0.0, 1.0)


func loading_active() -> bool:
	return _loading


func loading_progress() -> float:
	return _loading_progress


func loading_done_count() -> int:
	return _loading_done


func loading_total_count() -> int:
	return _loading_total


## Cache keys in deterministic FIFO insertion order (diagnostics).
func texture_cache_order() -> Array[Vector2i]:
	var result: Array[Vector2i] = []
	for key in _chunk_order:
		if _chunk_textures.has(key):
			result.append(key)
	return result


func texture_cache_capacity() -> int:
	return _texture_cache_capacity


func loaded_chunk_keys() -> Array[Vector2i]:
	var keys: Array = _chunk_textures.keys()
	keys.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		if a.y != b.y:
			return a.y < b.y
		return a.x < b.x
	)
	var result: Array[Vector2i] = []
	for key in keys:
		result.append(key)
	return result


func loaded_chunk_count() -> int:
	return _chunk_textures.size()


func baked_chunk_count() -> int:
	return _chunk_textures.size()


## Number of visible chunks that currently have a baked texture.
func rendered_chunk_count() -> int:
	var chunk_rect: Rect2i = visible_chunk_range()
	if chunk_rect.size.x <= 0 or chunk_rect.size.y <= 0:
		return 0
	var count: int = 0
	for cy in range(chunk_rect.position.y, chunk_rect.position.y + chunk_rect.size.y):
		for cx in range(chunk_rect.position.x, chunk_rect.position.x + chunk_rect.size.x):
			if _chunk_textures.has(Vector2i(cx, cy)):
				count += 1
	return count


## Total number of texture bake operations since construction (diagnostics).
func texture_bake_count() -> int:
	return _bake_count


func baked_texture_size() -> Vector2i:
	return Vector2i(CHUNK_TILES * TILE_PX, CHUNK_TILES * TILE_PX)


## Aktuelle LOD-Stufe 0..3 aus dem Kamera-Zoom.
func current_lod() -> int:
	return _lod_for_zoom(_camera.zoom())


func lod_tile_px(lod: int = -1) -> int:
	var resolved: int = current_lod() if lod < 0 else lod
	return int(LOD_TILE_PX[clampi(resolved, 0, LOD_TILE_PX.size() - 1)])


func lod_texture_size(lod: int = -1) -> Vector2i:
	var tile_px: int = lod_tile_px(lod)
	return Vector2i(CHUNK_TILES * tile_px, CHUNK_TILES * tile_px)


func chunk_texture(key: Vector2i) -> Texture2D:
	return _chunk_textures.get(key, null) as Texture2D


## Cached minimap texture (single texture, not rebuilt per frame).
func minimap_texture() -> ImageTexture:
	return _minimap_texture


## Number of minimap texture builds since construction (diagnostics).
func minimap_build_count() -> int:
	return _minimap_build_count


func draw_strategy() -> String:
	return DRAW_STRATEGY


func _apply_zoom_step(direction: int) -> void:
	var previous_lod: int = _current_lod
	if zoom_step(direction):
		if current_lod() != previous_lod:
			start_loading()
		else:
			refresh_visible()
		queue_redraw()


func _on_viewport_resized() -> void:
	handle_viewport_resize(get_viewport_rect().size)


func _advance_hud(delta: float) -> void:
	_hud_accum += delta
	if _hud_accum < HUD_UPDATE_INTERVAL:
		return
	_hud_accum = 0.0
	_update_hud()


## One draw call per visible chunk (plus ring 1 when baked); no per-tile
## primitives.
func _draw_visible_chunks() -> void:
	var chunk_rect: Rect2i = draw_chunk_range()
	if chunk_rect.size.x <= 0 or chunk_rect.size.y <= 0:
		return
	for cy in range(chunk_rect.position.y, chunk_rect.position.y + chunk_rect.size.y):
		for cx in range(chunk_rect.position.x, chunk_rect.position.x + chunk_rect.size.x):
			var texture: Texture2D = _chunk_textures.get(
				Vector2i(cx, cy), null
			) as Texture2D
			if texture == null:
				continue
			draw_texture_rect(
				texture,
				Rect2(
					Vector2(float(cx * CHUNK_TILES), float(cy * CHUNK_TILES)),
					Vector2(float(CHUNK_TILES), float(CHUNK_TILES))
				),
				false
			)


## Globaler Objekt-Layer: Strassen unter Siedlungsmarkern/Gebaeuden. Alle
## Koordinaten sind Welt-Tiles; der Layer ist unabhaengig von Chunk-Ladung und
## liest nur den uebergebenen Content-Snapshot.
func _draw_world_content() -> void:
	if _world_content.is_empty():
		return
	var visible_world: Rect2 = _camera.visible_world_rect().grow(4.0)
	var faction_colors: Dictionary = {}
	for faction in _world_content.get("factions", []):
		var raw: Array = faction.get("color", [200, 200, 200])
		if raw.size() >= 3:
			faction_colors[String(faction.get("id", ""))] = Color(
				float(raw[0]) / 255.0,
				float(raw[1]) / 255.0,
				float(raw[2]) / 255.0
			)
	for index in range(_road_polylines.size()):
		if not visible_world.intersects(_road_bounds[index]):
			continue
		var color: Color = (
			ROAD_PATH_COLOR
			if String(_road_kinds[index]) == "path"
			else ROAD_ROAD_COLOR
		)
		draw_polyline(_road_polylines[index], color, 0.55, false)

	for settlement in _world_content.get("settlements", []):
		var center: Vector2i = settlement.get("center", Vector2i.ZERO)
		var faction_id: String = String(settlement.get("faction_id", ""))
		var color: Color = faction_colors.get(faction_id, Color(0.85, 0.85, 0.85))
		var radius: float = float(settlement.get("radius", 4))
		draw_circle(
			Vector2(float(center.x) + 0.5, float(center.y) + 0.5),
			radius,
			Color(color.r, color.g, color.b, SETTLEMENT_MARKER_ALPHA),
			false,
			0.6
		)
		var marker_size: float = 3.0 if String(settlement.get("kind", "village")) == "city" else 2.0
		draw_rect(
			Rect2(
				Vector2(float(center.x) + 0.5 - marker_size * 0.5, float(center.y) + 0.5 - marker_size * 0.5),
				Vector2(marker_size, marker_size)
			),
			color,
			true
		)

## Far object LOD: no roof details, no entrance markers, no y-sort, no field
## furrows. Buildings stay as readable colored blocks; agents stay as dots.
func _draw_far_objects() -> void:
	var visible_world: Rect2 = _camera.visible_world_rect().grow(8.0)
	if not _world_content.is_empty():
		for raw_building in _world_content.get("buildings", []):
			if not (raw_building is Dictionary):
				continue
			var building: Dictionary = raw_building
			var tile: Vector2i = building.get("tile", Vector2i.ZERO)
			var size: Vector2i = building.get("size", Vector2i.ONE)
			var rect := Rect2(
				Vector2(float(tile.x), float(tile.y)),
				Vector2(float(size.x), float(size.y))
			)
			if not visible_world.intersects(rect):
				continue
			draw_rect(rect, _building_visual_color(building), true)
	if _agent_rendering_enabled:
		for marker in _agent_markers:
			if not (marker is Dictionary):
				continue
			var position_value = marker.get("position", null)
			if not (position_value is Vector2) or not visible_world.has_point(position_value):
				continue
			var activity: int = int(marker.get("activity", 0))
			draw_circle(
				position_value,
				0.55,
				AGENT_COLORS[absi(activity) % AGENT_COLORS.size()],
				true
			)
	if _animal_rendering_enabled:
		for marker in _animal_markers:
			if not (marker is Dictionary):
				continue
			var position_value = marker.get("position", null)
			if not (position_value is Vector2) or not visible_world.has_point(position_value):
				continue
			draw_circle(position_value, 0.45, _animal_color(marker), true)


## Buildings and agents share one y-sorted draw pass. Roads and settlement
## circles are drawn below this layer. The view still only reads snapshots.
func _draw_y_sorted_objects() -> void:
	var visible_world: Rect2 = _camera.visible_world_rect().grow(8.0)
	var items: Array = []
	if not _world_content.is_empty():
		for building in _world_content.get("buildings", []):
			if not (building is Dictionary):
				continue
			var tile: Vector2i = building.get("tile", Vector2i.ZERO)
			var size: Vector2i = building.get("size", Vector2i.ONE)
			var rect := Rect2(
				Vector2(float(tile.x), float(tile.y)),
				Vector2(float(size.x), float(size.y))
			)
			if not visible_world.intersects(rect):
				continue
			items.append({
				"y": float(tile.y + size.y),
				"x": float(tile.x),
				"kind": "building",
				"record": building,
			})
	if _agent_rendering_enabled:
		for marker in _agent_markers:
			if not (marker is Dictionary):
				continue
			var position: Variant = marker.get("position", null)
			if not (position is Vector2):
				continue
			var point: Vector2 = position
			if not visible_world.has_point(point):
				continue
			items.append({
				"y": point.y,
				"x": point.x,
				"kind": "agent",
				"record": marker,
			})
	if _animal_rendering_enabled:
		for marker in _animal_markers:
			if not (marker is Dictionary):
				continue
			var position_value = marker.get("position", null)
			if not (position_value is Vector2):
				continue
			var point: Vector2 = position_value
			if not visible_world.has_point(point):
				continue
			items.append({
				"y": point.y,
				"x": point.x,
				"kind": "animal",
				"record": marker,
			})
	items.sort_custom(func(a, b) -> bool:
		if float(a["y"]) != float(b["y"]):
			return float(a["y"]) < float(b["y"])
		if float(a["x"]) != float(b["x"]):
			return float(a["x"]) < float(b["x"])
		return String(a["kind"]) < String(b["kind"])
	)
	for item in items:
		if String(item["kind"]) == "building":
			_draw_building(item["record"])
		elif String(item["kind"]) == "animal":
			_draw_animal_figure(item["record"])
		else:
			_draw_agent_figure(item["record"])


func _update_hover(screen_position: Vector2) -> void:
	var scale: float = float(TILE_PX) * _camera.zoom()
	var offset: Vector2 = (screen_size() * 0.5 - _camera.center() * scale).round()
	var tile_position: Vector2 = (screen_position - offset) / scale
	var tile := Vector2i(floori(tile_position.x), floori(tile_position.y))
	var best_marker: Dictionary = {}
	var best_distance: float = 2.4
	for marker in _agent_markers:
		if not _agent_rendering_enabled or not (marker is Dictionary):
			continue
		var position_value = marker.get("position", null)
		if not (position_value is Vector2):
			continue
		var distance: float = (position_value as Vector2).distance_to(Vector2(tile) + Vector2(0.5, 0.5))
		if distance < best_distance:
			best_distance = distance
			best_marker = marker
	if not best_marker.is_empty():
		_hover = {"kind": "agent", "marker": best_marker}
	else:
		_hover = {}
		for raw_building in _world_content.get("buildings", []):
			if not (raw_building is Dictionary):
				continue
			var building: Dictionary = raw_building
			var origin: Vector2i = building.get("tile", Vector2i.ZERO)
			var size: Vector2i = building.get("size", Vector2i.ONE)
			var rect := Rect2(
				Vector2(float(origin.x), float(origin.y)),
				Vector2(float(size.x), float(size.y))
			)
			if rect.has_point(Vector2(tile) + Vector2(0.5, 0.5)):
				_hover = {"kind": "building", "building": building}
				break
	_update_hud()
	queue_redraw()


func _selection_summary() -> String:
	if _selected.is_empty():
		return ""
	if String(_selected.get("kind", "")) == "agent":
		for marker in _agent_markers:
			if marker is Dictionary and int(marker.get("id", -1)) == _selected_agent_id:
				return "Agent %s   Aktivität %s" % [
					str(marker.get("id", "?")), str(marker.get("activity", 0))
				]
		return "Agent %d" % _selected_agent_id
	var building: Dictionary = _selected.get("building", {})
	return "Gebäude: %s   %s" % [
		String(building.get("kind", "?")),
		String(building.get("settlement_id", "")),
	]


func _hover_summary() -> String:
	if _hover.is_empty():
		return ""
	if String(_hover.get("kind", "")) == "agent":
		var marker: Dictionary = _hover.get("marker", {})
		return "Agent %s   Aktivität %s" % [
			str(marker.get("id", "?")),
			str(marker.get("activity", 0)),
		]
	var building: Dictionary = _hover.get("building", {})
	return "Gebäude: %s   %s   %s" % [
		String(building.get("kind", "?")),
		String(building.get("settlement_id", "")),
		str(building.get("entrance", Vector2i(-1, -1))),
	]


func _draw_selected() -> void:
	if _selected.is_empty():
		return
	var color := Color(1.0, 0.86, 0.25, 0.95)
	if String(_selected.get("kind", "")) == "agent":
		for marker in _agent_markers:
			if marker is Dictionary and int(marker.get("id", -1)) == _selected_agent_id:
				var position_value = marker.get("position", null)
				if position_value is Vector2:
					draw_circle(position_value, 1.15, color, false, 0.45)
		return
	var building: Dictionary = _selected.get("building", {})
	var origin: Vector2i = building.get("tile", Vector2i.ZERO)
	var size: Vector2i = building.get("size", Vector2i.ONE)
	draw_rect(
		Rect2(
			Vector2(float(origin.x), float(origin.y)),
			Vector2(float(size.x), float(size.y))
		).grow(0.5),
		color,
		false,
		0.45
	)


func _draw_hover() -> void:
	if _hover.is_empty():
		return
	var color := Color(1.0, 1.0, 1.0, 0.95)
	if String(_hover.get("kind", "")) == "agent":
		var marker: Dictionary = _hover.get("marker", {})
		var position_value = marker.get("position", null)
		if position_value is Vector2:
			draw_circle(position_value, 1.0, color, false, 0.35)
		return
	var building: Dictionary = _hover.get("building", {})
	var origin: Vector2i = building.get("tile", Vector2i.ZERO)
	var size: Vector2i = building.get("size", Vector2i.ONE)
	draw_rect(
		Rect2(
			Vector2(float(origin.x), float(origin.y)),
			Vector2(float(size.x), float(size.y))
		).grow(0.35),
		color,
		false,
		0.35
	)


func _draw_building(building: Dictionary) -> void:
	var tile: Vector2i = building.get("tile", Vector2i.ZERO)
	var size: Vector2i = building.get("size", Vector2i.ONE)
	var kind: String = String(building.get("kind", "house"))
	var rect := Rect2(
		Vector2(float(tile.x), float(tile.y)),
		Vector2(float(size.x), float(size.y))
	)
	var color: Color = _building_visual_color(building)
	draw_rect(rect, color.darkened(0.10), true)
	draw_rect(rect.grow(-0.22), color, true)
	var entrance_value = building.get("entrance", null)
	if entrance_value is Vector2i:
		var entrance: Vector2i = entrance_value
		draw_rect(
			Rect2(Vector2(float(entrance.x) + 0.22, float(entrance.y) + 0.22), Vector2(0.56, 0.56)),
			Color(0.12, 0.09, 0.07),
			true
		)
	if kind == "field":
		var y: float = rect.position.y + 0.55
		while y < rect.end.y - 0.2:
			draw_line(
				Vector2(rect.position.x + 0.25, y),
				Vector2(rect.end.x - 0.25, y),
				Color(0.35, 0.28, 0.12, 0.75),
				0.16
			)
			y += 0.75
	draw_rect(rect, BUILDING_OUTLINE_COLOR, false, 0.22)


func _draw_agent_figure(marker: Dictionary) -> void:
	var position_value = marker.get("position", null)
	if not (position_value is Vector2):
		return
	var point: Vector2 = position_value
	var activity: int = int(marker.get("activity", 0))
	var color: Color = AGENT_COLORS[absi(activity) % AGENT_COLORS.size()]
	if _camera.zoom() <= 0.30:
		draw_circle(point, 0.42, color, true)
		return
	# Shadow, body and head: intentionally tiny, V1-like pixel figures.
	draw_rect(Rect2(point + Vector2(-0.32, 0.18), Vector2(0.64, 0.18)), Color(0.0, 0.0, 0.0, 0.35))
	draw_rect(Rect2(point + Vector2(-0.28, -0.48), Vector2(0.56, 0.68)), color)
	draw_rect(Rect2(point + Vector2(-0.18, -0.78), Vector2(0.36, 0.30)), Color(0.82, 0.67, 0.50))
	draw_rect(Rect2(point + Vector2(-0.28, -0.48), Vector2(0.56, 0.68)), Color(0.08, 0.07, 0.05, 0.55), false, 0.08)


func _draw_animal_figure(marker: Dictionary) -> void:
	var position_value = marker.get("position", null)
	if not (position_value is Vector2):
		return
	var point: Vector2 = position_value
	var color: Color = _animal_color(marker)
	if _camera.zoom() <= 0.30:
		draw_circle(point, 0.38, color, true)
		return
	draw_rect(
		Rect2(point + Vector2(-0.34, 0.16), Vector2(0.68, 0.16)),
		Color(0.0, 0.0, 0.0, 0.30)
	)
	draw_rect(
		Rect2(point + Vector2(-0.34, -0.18), Vector2(0.62, 0.38)),
		color,
		true
	)
	draw_rect(
		Rect2(point + Vector2(0.20, -0.32), Vector2(0.20, 0.20)),
		color.darkened(0.18),
		true
	)


func _animal_color(marker: Dictionary) -> Color:
	var species: String = String(marker.get("species", "cattle"))
	if species == "sheep":
		return Color(0.78, 0.76, 0.68)
	if species == "chicken":
		return Color(0.84, 0.64, 0.28)
	return Color(0.58, 0.42, 0.26)


func _building_visual_color(building: Dictionary) -> Color:
	var kind: String = String(building.get("kind", "house"))
	if kind == "field":
		var state: String = String(
			_field_states.get(String(building.get("id", "")), "fallow")
		)
		match state:
			"sown", "growing":
				return Color(0.35, 0.62, 0.25)
			"growing_unmaintained":
				return Color(0.44, 0.56, 0.24)
			"ripe":
				return Color(0.85, 0.70, 0.22)
			"plowing":
				return Color(0.38, 0.30, 0.18)
			"plowed":
				return Color(0.44, 0.34, 0.20)
			"sowing":
				return Color(0.47, 0.39, 0.21)
			"harvesting":
				return Color(0.72, 0.58, 0.20)
			_:
				return Color(0.52, 0.42, 0.25)
	return _building_color(kind)


func _building_color(kind: String) -> Color:
	match kind:
		"granary":
			return BUILDING_GRANARY_COLOR
		"timber_yard":
			return BUILDING_TIMBER_YARD_COLOR
		"market":
			return BUILDING_MARKET_COLOR
		"storage":
			return BUILDING_STORAGE_COLOR
		"temple":
			return BUILDING_TEMPLE_COLOR
		"cemetery":
			return BUILDING_CEMETERY_COLOR
		"field":
			return BUILDING_FIELD_COLOR
		"farm":
			return BUILDING_FARM_COLOR
		"woodcutter":
			return BUILDING_WOODCUTTER_COLOR
		"quarry":
			return BUILDING_QUARRY_COLOR
		"gatherer":
			return BUILDING_GATHERER_COLOR
		"hunter_lodge":
			return BUILDING_HUNTER_COLOR
		"butcher":
			return BUILDING_BUTCHER_COLOR
		_:
			return BUILDING_HOUSE_COLOR


## Copies atlas tiles in the resolution of the current LOD into the chunk
## image; no per-tile palette or detail computation at bake time.
func _bake_chunk_texture(chunk: Dictionary, lod: int = -1) -> ImageTexture:
	if lod < 0:
		lod = current_lod()
	var tile_px: int = lod_tile_px(lod)
	var size_px: int = CHUNK_TILES * tile_px
	var atlas_image: Image = _lod_atlas_image(tile_px)
	var image := Image.create(size_px, size_px, false, Image.FORMAT_RGBA8)
	image.fill(BACKGROUND_COLOR)
	var x0: int = int(chunk.get("x0", 0))
	var y0: int = int(chunk.get("y0", 0))
	var width: int = int(chunk.get("width", 0))
	var height: int = int(chunk.get("height", 0))
	var biomes: PackedByteArray = chunk.get("biomes", PackedByteArray())
	for ly in range(height):
		for lx in range(width):
			var tx: int = x0 + lx
			var ty: int = y0 + ly
			var biome: int = int(biomes[ly * width + lx])
			var variant: int = _atlas.variant_for(biome, tx, ty)
			var source := Rect2i(
				variant * tile_px, biome * tile_px, tile_px, tile_px
			)
			image.blit_rect(
				atlas_image, source, Vector2i(lx * tile_px, ly * tile_px)
			)
			if _resource_scatter_enabled:
				var resource: Dictionary = _resource_field.resource_at(
					WORLD_TILES, WORLD_TILES, WORLD_SEED, tx, ty
				)
				if not resource.is_empty():
					_paint_resource(
						image,
						lx * tile_px,
						ly * tile_px,
						tile_px,
						String(resource["kind"])
					)
	_bake_count += 1
	return ImageTexture.create_from_image(image)


## Kleine prozedurale Ressourcenmarker. Bei LOD 2/1 px verschwinden sie
## bewusst auf ein Pixel; die Weltobjekte bleiben chunkunabhaengig.
func _paint_resource(
	image: Image,
	origin_x: int,
	origin_y: int,
	tile_px: int,
	kind: String
) -> void:
	if tile_px <= 1:
		image.set_pixel(origin_x, origin_y, _resource_color(kind))
		return
	var size: int = maxi(1, int(tile_px / 2))
	var offset_x: int = maxi(0, int((tile_px - size) / 2))
	var offset_y: int = maxi(0, int((tile_px - size) / 2))
	image.fill_rect(
		Rect2i(origin_x + offset_x, origin_y + offset_y, size, size),
		_resource_color(kind)
	)
	if kind == "tree" and tile_px >= 4:
		image.set_pixel(
			origin_x + offset_x + size - 1,
			origin_y + offset_y + size - 1,
			RESOURCE_TREE_HIGHLIGHT
		)


func _resource_color(kind: String) -> Color:
	match kind:
		"tree":
			return RESOURCE_TREE_COLOR
		"rock":
			return RESOURCE_ROCK_COLOR
		"berry":
			return RESOURCE_BERRY_COLOR
		_:
			return RESOURCE_ROCK_COLOR


## Baut aus dem 8-px-Atlas eine Nearest-Neighbor-Version fuer eine LOD-Stufe.
## Bei 4/2/1 px/Tile bleiben die Biom-/Variantenfarben erhalten; feine
## Einzelpixel verschwinden bewusst, weil sie auf dem Bildschirm unsichtbar sind.
func _lod_atlas_image(tile_px: int) -> Image:
	if tile_px == TILE_PX:
		return _atlas_image
	if _lod_atlas_images.has(tile_px):
		return _lod_atlas_images[tile_px] as Image
	var width: int = TerrainTileAtlasScript.VARIANT_COUNT * tile_px
	var height: int = TerrainTileAtlasScript.BIOME_COUNT * tile_px
	var image := Image.create(width, height, false, Image.FORMAT_RGBA8)
	for biome in range(TerrainTileAtlasScript.BIOME_COUNT):
		for variant in range(TerrainTileAtlasScript.VARIANT_COUNT):
			for y in range(tile_px):
				var sy: int = int(y * TILE_PX / tile_px)
				for x in range(tile_px):
					var sx: int = int(x * TILE_PX / tile_px)
					image.set_pixel(
						variant * tile_px + x,
						biome * tile_px + y,
						_atlas_image.get_pixel(
							variant * TILE_PX + sx, biome * TILE_PX + sy
						)
					)
	_lod_atlas_images[tile_px] = image
	return image


func _lod_for_zoom(zoom: float) -> int:
	for index in range(LOD_ZOOM_MIN.size()):
		if zoom >= float(LOD_ZOOM_MIN[index]):
			return index
	return LOD_TILE_PX.size() - 1


## Pre-caches the next lower LOD for the visible area plus a full-screen margin.
## It runs in small budgets from _process and never blocks the current frame.
func _start_precache_lower_lod() -> void:
	if _loading or _current_lod < 0 or _current_lod >= LOD_TILE_PX.size() - 1:
		return
	var lower: int = _current_lod + 1
	if _precache_lod == lower:
		return
	var visible: Rect2i = visible_chunk_range()
	if visible.size.x <= 0 or visible.size.y <= 0:
		return
	var counts: Vector2i = _source.chunk_counts()
	var x0: int = maxi(0, visible.position.x - visible.size.x)
	var y0: int = maxi(0, visible.position.y - visible.size.y)
	var x1: int = mini(counts.x - 1, visible.position.x + visible.size.x * 2 - 1)
	var y1: int = mini(counts.y - 1, visible.position.y + visible.size.y * 2 - 1)
	_precache_plan = _range_keys(Rect2i(x0, y0, x1 - x0 + 1, y1 - y0 + 1))
	if _precache_plan.size() > MAX_PRECACHE_CHUNKS:
		_precache_plan.resize(MAX_PRECACHE_CHUNKS)
	_precache_index = 0
	_precache_lod = lower


func _advance_precache(max_chunks: int) -> void:
	if _precache_lod < 0 or _precache_plan.is_empty():
		return
	var budget: int = maxi(1, max_chunks)
	var entry = _lod_cache.get(_precache_lod, null)
	if entry == null:
		entry = {"textures": {}, "order": []}
		_lod_cache[_precache_lod] = entry
	var textures: Dictionary = entry["textures"]
	var order: Array = entry["order"]
	while budget > 0 and _precache_index < _precache_plan.size():
		var key: Vector2i = _precache_plan[_precache_index]
		_precache_index += 1
		if textures.has(key):
			continue
		var chunk: Dictionary = _source.get_chunk(key.x, key.y)
		if not bool(chunk.get("ok", false)):
			continue
		textures[key] = _bake_chunk_texture(chunk, _precache_lod)
		order.append(key)
		budget -= 1


func _sync_lod() -> bool:
	var lod: int = current_lod()
	if lod == _current_lod:
		return false
	if _current_lod >= 0:
		_lod_cache[_current_lod] = {
			"textures": _chunk_textures,
			"order": _chunk_order,
		}
		_lod_cache_order.erase(_current_lod)
		_lod_cache_order.append(_current_lod)
	_current_lod = lod
	_precache_plan.clear()
	_precache_index = 0
	_precache_lod = -1
	if _lod_cache.has(lod):
		var cached: Dictionary = _lod_cache[lod]
		_chunk_textures = cached["textures"]
		_chunk_order = cached["order"]
		_lod_cache_order.erase(lod)
		_lod_cache_order.append(lod)
	else:
		_chunk_textures = {}
		_chunk_order = []
	while _lod_cache_order.size() > MAX_LOD_CACHES:
		var evicted: int = int(_lod_cache_order.pop_front())
		_lod_cache.erase(evicted)
	return true


func _draw_minimap(screen: Vector2) -> void:
	if _full_minimap_enabled and _full_minimap_texture != null:
		var map_size := Vector2(190.0, 190.0)
		var origin := Vector2(screen.x - map_size.x - MINIMAP_MARGIN, screen.y - map_size.y - MINIMAP_MARGIN)
		draw_rect(Rect2(origin - Vector2(4.0, 4.0), map_size + Vector2(8.0, 8.0)), MINIMAP_BG, true)
		draw_texture_rect(_full_minimap_texture, Rect2(origin, map_size), false)
		draw_rect(Rect2(origin, map_size), MINIMAP_BORDER, false, 1.0)
		var visible: Rect2 = _camera.visible_world_rect()
		var camera_rect := Rect2(
			origin + visible.position / float(WORLD_TILES) * map_size,
			visible.size / float(WORLD_TILES) * map_size
		)
		var clipped := camera_rect.intersection(Rect2(origin, map_size))
		if clipped.size.x > 0.0 and clipped.size.y > 0.0:
			draw_rect(clipped, CAMERA_RECT_COLOR, false, 1.0)
		return
	var chunk_rect: Rect2i = visible_chunk_range()
	if chunk_rect.size.x <= 0 or chunk_rect.size.y <= 0:
		return
	var cell: float = minf(
		MINIMAP_MAX_SIZE.x / float(chunk_rect.size.x),
		MINIMAP_MAX_SIZE.y / float(chunk_rect.size.y)
	)
	cell = maxf(float(int(floor(cell))), 4.0)
	var map_size := Vector2(float(chunk_rect.size.x), float(chunk_rect.size.y)) * cell
	var origin := Vector2(screen.x - map_size.x - MINIMAP_MARGIN, screen.y - map_size.y - MINIMAP_MARGIN)
	draw_rect(Rect2(origin - Vector2(4.0, 4.0), map_size + Vector2(8.0, 8.0)), MINIMAP_BG, true)
	if _minimap_texture != null:
		draw_texture_rect(_minimap_texture, Rect2(origin, map_size), false)
	draw_rect(Rect2(origin, map_size), MINIMAP_BORDER, false, 1.0)

	var range_origin := Vector2(
		float(chunk_rect.position.x * CHUNK_TILES),
		float(chunk_rect.position.y * CHUNK_TILES)
	)
	var range_tiles := Vector2(
		float(chunk_rect.size.x * CHUNK_TILES),
		float(chunk_rect.size.y * CHUNK_TILES)
	)
	var visible_rect: Rect2 = _camera.visible_world_rect()
	var camera_px := Rect2(
		origin + (visible_rect.position - range_origin) / range_tiles * map_size,
		visible_rect.size / range_tiles * map_size
	)
	var clipped: Rect2 = camera_px.intersection(Rect2(origin, map_size))
	if clipped.size.x > 0.0 and clipped.size.y > 0.0:
		draw_rect(clipped, CAMERA_RECT_COLOR, false, 1.0)


## Rebuilds the single minimap texture only when the visible range or its
## chunk colors changed. No per-frame rebuild, no per-chunk draw primitives.
## One-time full-world overview. Terrain is sampled at 256x256; settlements
## are overlaid. The result is a single cached texture, never rebuilt per frame.
func _build_full_minimap() -> void:
	if _source == null:
		return
	var size: int = 256
	var image := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var stride: float = float(WORLD_TILES) / float(size)
	for py in range(size):
		var ty: int = mini(WORLD_TILES - 1, int((float(py) + 0.5) * stride))
		for px in range(size):
			var tx: int = mini(WORLD_TILES - 1, int((float(px) + 0.5) * stride))
			var biome: int = _source.tile_biome(tx, ty)
			image.set_pixel(px, py, TerrainPaletteScript.minimap_color(biome))
	var factions: Dictionary = {}
	for faction in _world_content.get("factions", []):
		if faction is Dictionary:
			var raw: Array = faction.get("color", [200, 200, 200])
			if raw.size() >= 3:
				factions[String(faction.get("id", ""))] = Color(
					float(raw[0]) / 255.0, float(raw[1]) / 255.0, float(raw[2]) / 255.0
				)
	for settlement in _world_content.get("settlements", []):
		if not (settlement is Dictionary):
			continue
		var center: Vector2i = settlement.get("center", Vector2i.ZERO)
		var color: Color = factions.get(String(settlement.get("faction_id", "")), Color.WHITE)
		var sx: int = clampi(int(float(center.x) / float(WORLD_TILES) * size), 0, size - 1)
		var sy: int = clampi(int(float(center.y) / float(WORLD_TILES) * size), 0, size - 1)
		var marker: int = 2 if String(settlement.get("kind", "")) == "city" else 1
		for yy in range(-marker, marker + 1):
			for xx in range(-marker, marker + 1):
				var px: int = clampi(sx + xx, 0, size - 1)
				var py: int = clampi(sy + yy, 0, size - 1)
				image.set_pixel(px, py, color)
	_full_minimap_texture = ImageTexture.create_from_image(image)

func _refresh_minimap(chunk_rect: Rect2i) -> void:
	if chunk_rect.size.x <= 0 or chunk_rect.size.y <= 0:
		_minimap_texture = null
		_minimap_signature = 0
		return
	var signature: int = _minimap_signature_for(chunk_rect)
	if _minimap_texture != null and signature == _minimap_signature:
		return
	var image := Image.create(
		chunk_rect.size.x, chunk_rect.size.y, false, Image.FORMAT_RGBA8
	)
	for cy in range(chunk_rect.position.y, chunk_rect.position.y + chunk_rect.size.y):
		for cx in range(chunk_rect.position.x, chunk_rect.position.x + chunk_rect.size.x):
			var color: Color = _chunk_minimap.get(
				Vector2i(cx, cy), MINIMAP_EMPTY
			)
			image.set_pixel(
				cx - chunk_rect.position.x, cy - chunk_rect.position.y, color
			)
	_minimap_texture = ImageTexture.create_from_image(image)
	_minimap_signature = signature
	_minimap_build_count += 1


func _minimap_signature_for(chunk_rect: Rect2i) -> int:
	var h: int = chunk_rect.position.x * 73856093
	h = h ^ (chunk_rect.position.y * 19349663)
	h = h ^ (chunk_rect.size.x * 83492791)
	h = h ^ (chunk_rect.size.y * 2654435761)
	for cy in range(chunk_rect.position.y, chunk_rect.position.y + chunk_rect.size.y):
		for cx in range(chunk_rect.position.x, chunk_rect.position.x + chunk_rect.size.x):
			var color: Color = _chunk_minimap.get(
				Vector2i(cx, cy), MINIMAP_EMPTY
			)
			h = (h * 1099511628211) ^ color.to_rgba32()
			h &= 0x7FFFFFFFFFFFFFFF
	return h


func _build_hud() -> void:
	_hud_layer = CanvasLayer.new()
	_hud_layer.name = "HUD"
	add_child(_hud_layer)
	_hud = Label.new()
	_hud.name = "TerrainHud"
	_hud.position = Vector2(12.0, 10.0)
	_hud.add_theme_color_override("font_color", HUD_COLOR)
	_hud.add_theme_color_override("font_outline_color", Color(0.0, 0.0, 0.0))
	_hud.add_theme_constant_override("outline_size", 2)
	_hud_layer.add_child(_hud)
	var panel := PanelContainer.new()
	panel.name = "Sidebar"
	panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	panel.offset_left = -360.0
	panel.offset_top = 12.0
	panel.offset_right = -12.0
	panel.offset_bottom = 392.0
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hud_layer.add_child(panel)
	var margin := MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 12)
	margin.add_theme_constant_override("margin_right", 12)
	margin.add_theme_constant_override("margin_top", 10)
	margin.add_theme_constant_override("margin_bottom", 10)
	panel.add_child(margin)
	_sidebar_label = Label.new()
	_sidebar_label.name = "SidebarText"
	_sidebar_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_sidebar_label.custom_minimum_size = Vector2(320.0, 0.0)
	_sidebar_label.add_theme_color_override("font_color", HUD_COLOR)
	_sidebar_label.add_theme_constant_override("font_size", 14)
	margin.add_child(_sidebar_label)
	_update_hud()


func _update_hud() -> void:
	if _hud == null:
		return
	var tiles: Rect2i = visible_tile_rect()
	var visible_chunks: Rect2i = visible_chunk_range()
	var draw_chunks: Rect2i = draw_chunk_range()
	var zoom: float = _camera.zoom()
	var px_per_tile: float = float(TILE_PX) * zoom
	var world_km: float = float(WORLD_TILES) * TILE_METERS / 1000.0
	var lines: Array[String] = []
	lines.append("Welt: %d x %d Tiles (%.2f x %.2f km)   Seed: %d" % [
		WORLD_TILES, WORLD_TILES, world_km, world_km, WORLD_SEED
	])
	lines.append("Zoom: %.2f (%.0f px/Tile)   LOD: %s (%d px/Tile, %dx%d)   Sichtbare Tiles: %d x %d" % [
		zoom,
		px_per_tile,
		String(LOD_NAMES[current_lod()]),
		lod_tile_px(),
		lod_texture_size().x,
		lod_texture_size().y,
		tiles.size.x,
		tiles.size.y,
	])
	lines.append(
		"Sichtbare Chunks: %d x %d (%d)   Draw+Ring: %d x %d (%d)" % [
			visible_chunks.size.x,
			visible_chunks.size.y,
			visible_chunks.size.x * visible_chunks.size.y,
			draw_chunks.size.x,
			draw_chunks.size.y,
			draw_chunks.size.x * draw_chunks.size.y,
		]
	)
	if _loading:
		lines.append("Laden: %d%% (%d/%d Chunks)" % [
			int(round(_loading_progress * 100.0)), _loading_done, _loading_total
		])
	lines.append("Texturen: %d / %d (max %d)   Source-Cache: %d   FPS: %d" % [
		_chunk_textures.size(),
		_texture_cache_capacity,
		MAX_TEXTURE_CACHE,
		_source.cache_size(),
		Engine.get_frames_per_second(),
	])
	var content_counts: Dictionary = world_content_counts()
	lines.append("Agenten: %d   Tieransicht: %d" % [
		_agent_markers.size(), _animal_markers.size()
	])
	if _calendar_day > 0:
		lines.append("Tag: %d" % _calendar_day)
	if not _speed_status.is_empty():
		lines.append(_speed_status)
	lines.append("Weltobjekte: %d Siedlungen, %d Gebaeude, %d Strassen" % [
		int(content_counts["settlements"]),
		int(content_counts["buildings"]),
		int(content_counts["roads"]),
	])
	var selection_text: String = _selection_summary()
	if not selection_text.is_empty():
		lines.append("Auswahl: " + selection_text)
	var hover_text: String = _hover_summary()
	if not hover_text.is_empty():
		lines.append("Hover: " + hover_text)
	lines.append("WASD/Pfeile: Kamera   Mausrad: Zoom   R: Reset   ESC: Beenden")
	_hud.text = "\n".join(lines)
	if _sidebar_label != null:
		var counts: Dictionary = world_content_counts()
		var sidebar: Array[String] = [
			"WELT",
			"Tag: %d" % _calendar_day,
			"Seed: %d" % WORLD_SEED,
			"Größe: %d x %d Tiles" % [WORLD_TILES, WORLD_TILES],
			"Zoom: %.2f   LOD: %s" % [zoom, String(LOD_NAMES[current_lod()])],
			"FPS: %d" % Engine.get_frames_per_second(),
			"",
			"BEVÖLKERUNG",
			"Agenten: %d%s" % [
				_agent_markers.size(), "" if _agent_rendering_enabled else " (aus)"
			],
			"Tiere: %d%s" % [
				_animal_markers.size(), "" if _animal_rendering_enabled else " (aus)"
			],
			"Siedlungen: %d" % int(counts["settlements"]),
			"Gebäude: %d" % int(counts["buildings"]),
			"Felder: %d" % int(counts["fields"]),
			"Straßen: %d" % int(counts["roads"]),
		]
		var selected_text: String = _selection_summary()
		if not selected_text.is_empty():
			sidebar.append("")
			sidebar.append("AUSWAHL")
			sidebar.append(selected_text)
		if not hover_text.is_empty():
			sidebar.append("")
			sidebar.append("HOVER")
			sidebar.append(hover_text)
		sidebar.append("")
		sidebar.append("Steuerung: WASD, Mausrad, Klick")
		_sidebar_label.text = "\n".join(sidebar)


func _chunk_minimap_color(chunk: Dictionary) -> Color:
	var biomes: PackedByteArray = chunk.get("biomes", PackedByteArray())
	if biomes.is_empty():
		return MINIMAP_EMPTY
	var counts: Array = [0, 0, 0, 0, 0]
	for value in biomes:
		var biome: int = int(value)
		if biome >= 0 and biome < counts.size():
			counts[biome] += 1
	var best_biome: int = 0
	var best_count: int = -1
	for i in range(counts.size()):
		if int(counts[i]) > best_count:
			best_count = int(counts[i])
			best_biome = i
	return TerrainPaletteScript.minimap_color(best_biome)


func _nearest_zoom(value: float) -> float:
	var best: float = float(ZOOM_LEVELS[0])
	var best_distance: float = absf(value - best)
	for level in ZOOM_LEVELS:
		var candidate: float = float(level)
		var distance: float = absf(value - candidate)
		if distance < best_distance:
			best = candidate
			best_distance = distance
	return best
