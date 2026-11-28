extends Node2D

## Minimal visual smoke for the explicit V2 world content (V2-903).
##
## Loads the own V2 world document through `WorldContentCatalog`, validates and
## builds a fresh `WorldMap`, and creates a deterministic runtime with agents
## placed around the content settlements. A single `get_state()` snapshot is
## rendered exclusively through `SimulationView` and `ViewCamera`: the live
## WorldMap is only used while building the runtime, never in the draw path.
## Building, resource and road shapes are derived from the view's world records;
## their `position`/`from`/`to` values are tile coordinates and are scaled by
## the draw node, not by the catalog or builder.
##
## The simulation is never advanced. Camera movement, zoom and the hidden toggle
## only change view state. Drawing uses only Godot primitives and a Label HUD.
## Headless starts skip nothing structurally: input and drawing calls are safe
## without a visible window.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const ViewCameraScript = preload("res://src/view/view_camera.gd")
const SimulationViewScript = preload("res://src/view/simulation_view.gd")
const WorldContentCatalogScript = preload("res://src/world/world_content_catalog.gd")

const AGENTS_PER_SETTLEMENT: int = 24
const AGENT_COLUMNS: int = 6
const AGENT_SPACING: float = 22.0
const HIDDEN_EVERY: int = 7
const AGENT_RADIUS: float = 7.0

const TILE_SIZE: float = 32.0
const BUILDING_SIZE_TILES: Vector2i = Vector2i(1, 1)
const RESOURCE_RADIUS: float = 9.0
const ROAD_WIDTH: float = 8.0

const MOVE_SPEED: float = 900.0
const ZOOM_FACTOR: float = 1.15
const MIN_ZOOM: float = 0.2
const MAX_ZOOM: float = 8.0
const DEFAULT_VIEWPORT: Vector2 = Vector2(1280.0, 720.0)

const BACKGROUND_COLOR: Color = Color(0.96, 0.96, 0.94)
const GRID_COLOR: Color = Color(0.82, 0.82, 0.78)
const BLOCKED_TILE_COLOR: Color = Color(0.78, 0.84, 0.88)
const WORLD_BORDER_COLOR: Color = Color(0.35, 0.35, 0.32)
const ROAD_COLOR: Color = Color(0.55, 0.52, 0.46)
const BUILDING_COLOR: Color = Color(0.72, 0.55, 0.38)
const BUILDING_BORDER_COLOR: Color = Color(0.36, 0.25, 0.15)
const HIDDEN_RING_COLOR: Color = Color(0.55, 0.12, 0.12)
const ACTIVITY_COLORS: Array[Color] = [
	Color(0.16, 0.45, 0.85),
	Color(0.18, 0.64, 0.36),
	Color(0.86, 0.60, 0.12),
	Color(0.70, 0.24, 0.62),
	Color(0.15, 0.66, 0.70),
	Color(0.50, 0.35, 0.20),
]

var _runtime
var _view
var _camera
var _include_hidden: bool = false
var _visible_records: Array = []
var _visible_buildings: Array = []
var _visible_resources: Array = []
var _road_records: Array = []
var _instructions: Label


func _ready() -> void:
	_camera = ViewCameraScript.new()
	_build_runtime()
	_build_hud()
	_update_viewport_size()
	_camera.set_center(Vector2.ZERO)
	_camera.set_zoom(1.0)
	var viewport: Viewport = get_viewport()
	if viewport != null and not viewport.size_changed.is_connected(_update_viewport_size):
		viewport.size_changed.connect(_update_viewport_size)
	_refresh_visible()
	queue_redraw()


func _process(delta: float) -> void:
	var direction := Vector2.ZERO
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		direction.x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		direction.x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		direction.y -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		direction.y += 1.0
	if direction == Vector2.ZERO:
		return
	direction = direction.normalized()
	var step: float = MOVE_SPEED * delta / _camera.zoom()
	_camera.set_center(_camera.center() + direction * step)
	_refresh_visible()
	queue_redraw()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_H:
				_include_hidden = not _include_hidden
				_refresh_visible()
				queue_redraw()
			KEY_R:
				_camera.set_center(Vector2.ZERO)
				_camera.set_zoom(1.0)
				_refresh_visible()
				queue_redraw()
			KEY_ESCAPE:
				get_tree().quit(0)
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_apply_zoom(ZOOM_FACTOR)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_apply_zoom(1.0 / ZOOM_FACTOR)


func _draw() -> void:
	var viewport_size: Vector2 = _camera.viewport_size()
	draw_rect(Rect2(Vector2.ZERO, viewport_size), BACKGROUND_COLOR, true)

	var offset: Vector2 = viewport_size * 0.5 - _camera.center() * _camera.zoom()
	draw_set_transform(offset, 0.0, Vector2(_camera.zoom(), _camera.zoom()))

	var rect: Rect2 = _camera.visible_world_rect()
	_draw_world_tiles(rect)
	_draw_roads()
	_draw_buildings()
	_draw_resources()
	_draw_agents()

	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


func _draw_world_tiles(rect: Rect2) -> void:
	if _view == null:
		return
	var width: int = _view.world_width()
	var height: int = _view.world_height()
	if width < 1 or height < 1:
		return
	var origin: Vector2 = _world_origin()
	var world_rect := Rect2(origin, Vector2(width, height) * TILE_SIZE)
	var visible: Rect2 = rect.intersection(world_rect)
	if visible.size.x <= 0.0 or visible.size.y <= 0.0:
		return

	var start_x: int = clampi(
		int(floor((visible.position.x - origin.x) / TILE_SIZE)), 0, width - 1
	)
	var end_x: int = clampi(
		int(ceil((visible.end.x - origin.x) / TILE_SIZE)), 0, width
	)
	var start_y: int = clampi(
		int(floor((visible.position.y - origin.y) / TILE_SIZE)), 0, height - 1
	)
	var end_y: int = clampi(
		int(ceil((visible.end.y - origin.y) / TILE_SIZE)), 0, height
	)

	for tile_y in range(start_y, end_y):
		for tile_x in range(start_x, end_x):
			if _view.world_is_walkable(Vector2i(tile_x, tile_y)):
				continue
			var tile_position: Vector2 = (
				origin + Vector2(float(tile_x), float(tile_y)) * TILE_SIZE
			)
			draw_rect(
				Rect2(tile_position, Vector2(TILE_SIZE, TILE_SIZE)),
				BLOCKED_TILE_COLOR,
				true
			)

	for tile_x in range(start_x, end_x + 1):
		var line_x: float = origin.x + float(tile_x) * TILE_SIZE
		draw_line(
			Vector2(line_x, visible.position.y),
			Vector2(line_x, visible.end.y),
			GRID_COLOR,
			1.0
		)
	for tile_y in range(start_y, end_y + 1):
		var line_y: float = origin.y + float(tile_y) * TILE_SIZE
		draw_line(
			Vector2(visible.position.x, line_y),
			Vector2(visible.end.x, line_y),
			GRID_COLOR,
			1.0
		)

	draw_rect(world_rect, WORLD_BORDER_COLOR, false, 2.0)


func _draw_roads() -> void:
	for record in _road_records:
		var from = _point(record.get("from", null))
		var to = _point(record.get("to", null))
		if from == null or to == null:
			continue
		draw_line(
			_tile_to_world(from + Vector2(0.5, 0.5)),
			_tile_to_world(to + Vector2(0.5, 0.5)),
			ROAD_COLOR,
			ROAD_WIDTH
		)


func _draw_buildings() -> void:
	for record in _visible_buildings:
		var position = _point(record.get("position", null))
		if position == null:
			continue
		var world_position: Vector2 = _tile_to_world(position)
		var size: Vector2 = _building_size(record)
		draw_rect(Rect2(world_position, size), BUILDING_COLOR, true)
		draw_rect(Rect2(world_position, size), BUILDING_BORDER_COLOR, false, 1.5)


func _draw_resources() -> void:
	for record in _visible_resources:
		var position = _point(record.get("position", null))
		if position == null:
			continue
		var world_position: Vector2 = _tile_to_world(position + Vector2(0.5, 0.5))
		var color: Color = _resource_color(record.get("kind", ""))
		draw_circle(world_position, RESOURCE_RADIUS, color)
		draw_circle(world_position, RESOURCE_RADIUS * 0.45, color.darkened(0.3))


func _draw_agents() -> void:
	for record in _visible_records:
		var position: Vector2 = record["position"]
		var activity: int = int(record["activity"])
		var color: Color = ACTIVITY_COLORS[activity % ACTIVITY_COLORS.size()]
		if bool(record["hidden"]):
			draw_circle(position, AGENT_RADIUS + 3.0, HIDDEN_RING_COLOR)
			draw_circle(position, AGENT_RADIUS, color.darkened(0.35))
		else:
			draw_circle(position, AGENT_RADIUS, color)


func _world_origin() -> Vector2:
	return Vector2(
		-float(_view.world_width()) * 0.5 * TILE_SIZE,
		-float(_view.world_height()) * 0.5 * TILE_SIZE
	)


func _tile_to_world(point: Vector2) -> Vector2:
	return _world_origin() + point * TILE_SIZE


func _building_size(record: Dictionary) -> Vector2:
	var size_value = record.get("size", BUILDING_SIZE_TILES)
	if size_value is Vector2i:
		return Vector2(float(size_value.x), float(size_value.y)) * TILE_SIZE
	if size_value is Vector2:
		return size_value * TILE_SIZE
	return Vector2(float(BUILDING_SIZE_TILES.x), float(BUILDING_SIZE_TILES.y)) * TILE_SIZE


func _resource_color(kind: Variant) -> Color:
	match str(kind):
		"tree", "wood":
			return Color(0.30, 0.52, 0.24)
		"stone":
			return Color(0.45, 0.45, 0.48)
		_:
			return Color(0.22, 0.55, 0.25)


func _point(value):
	if value is Vector2:
		return value
	if value is Vector2i:
		return Vector2(value.x, value.y)
	return null


func _build_runtime() -> void:
	var catalog = WorldContentCatalogScript.new()
	if not catalog.load_defaults():
		push_error("visual_smoke: world content failed to load: %s" % str(catalog.errors()))
		return
	var built: Dictionary = catalog.build_world()
	if not bool(built.get("ok", false)):
		push_error("visual_smoke: world content failed to build: %s" % str(built.get("errors", [])))
		return

	var world = built["world"]
	_runtime = SliceRuntimeScript.new(null, null, world)

	var origin := Vector2(
		-float(world.width()) * 0.5 * TILE_SIZE,
		-float(world.height()) * 0.5 * TILE_SIZE
	)
	var settlement_centers: Array = []
	for settlement in catalog.settlements():
		var center: Vector2i = settlement["center"]
		var center_point := Vector2(float(center.x) + 0.5, float(center.y) + 0.5)
		settlement_centers.append(origin + center_point * TILE_SIZE)

	var rows: int = int(ceil(float(AGENTS_PER_SETTLEMENT) / float(AGENT_COLUMNS)))
	var index: int = 0
	for center in settlement_centers:
		for local_index in range(AGENTS_PER_SETTLEMENT):
			var column: int = local_index % AGENT_COLUMNS
			var row: int = local_index / AGENT_COLUMNS
			var hidden: bool = index % HIDDEN_EVERY == HIDDEN_EVERY - 1
			var meta: Dictionary = {"hidden": true} if hidden else {}
			var id: int = _runtime.create_agent(meta)
			var position: Vector2 = center + Vector2(
				(float(column) - float(AGENT_COLUMNS - 1) * 0.5) * AGENT_SPACING,
				(float(row) - float(rows - 1) * 0.5) * AGENT_SPACING
			)
			_runtime.store().set_position(id, position)
			_runtime.store().set_activity(id, index % ACTIVITY_COLORS.size())
			index += 1

	_view = SimulationViewScript.new(_runtime.get_state())


func _build_hud() -> void:
	var layer := CanvasLayer.new()
	layer.name = "HUD"
	add_child(layer)
	_instructions = Label.new()
	_instructions.name = "Instructions"
	_instructions.position = Vector2(12.0, 10.0)
	_instructions.add_theme_color_override("font_color", Color(0.12, 0.12, 0.12))
	layer.add_child(_instructions)


func _update_viewport_size() -> void:
	if _camera == null:
		return
	var size: Vector2 = get_viewport_rect().size
	if size.x <= 0.0 or size.y <= 0.0:
		size = DEFAULT_VIEWPORT
	_camera.set_viewport_size(size)
	_refresh_visible()
	queue_redraw()


func _apply_zoom(factor: float) -> void:
	var new_zoom: float = clamp(_camera.zoom() * factor, MIN_ZOOM, MAX_ZOOM)
	if _camera.set_zoom(new_zoom):
		_refresh_visible()
		queue_redraw()


func _refresh_visible() -> void:
	if _view == null or _camera == null:
		return
	_visible_records = _view.visible_agents(_camera, _include_hidden)
	_visible_buildings = _cull_tile_records(_view.buildings())
	_visible_resources = _cull_tile_records(_view.resources())
	_road_records = _view.roads()
	if _instructions == null:
		return
	_instructions.text = (
		"WASD / Pfeiltasten: Kamera verschieben   Mausrad: Zoom\n"
		+ "H: Hidden-Agenten %s   R: Kamera zuruecksetzen   ESC: Beenden\n"
		+ "Welt: %dx%d   Gebaeude: %d/%d   Ressourcen: %d/%d   Wege: %d\n"
		+ "Agenten: %d   sichtbar: %d   Zoom: %.2f"
	) % [
		"an" if _include_hidden else "aus",
		_view.world_width(),
		_view.world_height(),
		_visible_buildings.size(),
		_view.buildings().size(),
		_visible_resources.size(),
		_view.resources().size(),
		_road_records.size(),
		_view.agent_count(),
		_visible_records.size(),
		_camera.zoom(),
	]


func _cull_tile_records(records: Array) -> Array:
	var result: Array = []
	var rect: Rect2 = _camera.visible_world_rect()
	for record in records:
		var position = _point(record.get("position", null))
		if position == null:
			continue
		var cell := Rect2(
			_tile_to_world(position), Vector2(TILE_SIZE, TILE_SIZE)
		)
		if rect.intersects(cell):
			result.append(record)
	return result
