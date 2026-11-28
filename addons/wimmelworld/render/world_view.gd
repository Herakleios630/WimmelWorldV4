class_name WWWorldView
extends Node2D

## Minimal angled top-down renderer for the simulation data.
##
## The static layer (terrain + resources + buildings) is baked once into an
## ImageTexture. Only beings are redrawn every frame, which keeps the frame
## cost low even on a 128x96 map. For much larger maps this should become
## chunked; that is a later milestone.

const TILE_PX := 8
const CHUNK_TILES := 32
const AGENTS_VISIBLE_MAX_TIME_SCALE := 3.0
const CROWD_LOD_ZOOM := 0.85
const DOT_LOD_ZOOM := 2.5
const SIMPLE_LOD_ZOOM := 4.0
const CHUNK_BAKE_BUDGET := 1

var world: WWWorldMap
var sim: WWWorldSim
var being_system: WWBeingSystem
var animal_system: WWAnimalSystem
var faction_system: WWFactionSystem
var necromancer_system: WWNecromancerSystem
var caravan_system: WWCaravanSystem

var debug_enabled := false
var hovered_being: WWBeing = null
var hovered_building_index: int = -1

var _terrain_chunks: Dictionary = {}
var _object_chunks: Dictionary = {}
var _overview_texture: ImageTexture
var _overview_size := Vector2i.ZERO


func setup(
	p_world: WWWorldMap,
	p_sim: WWWorldSim,
	p_beings: WWBeingSystem,
	p_animals: WWAnimalSystem = null,
	p_factions: WWFactionSystem = null,
	p_necromancer: WWNecromancerSystem = null,
	p_caravans: WWCaravanSystem = null
) -> void:
	world = p_world
	sim = p_sim
	being_system = p_beings
	animal_system = p_animals
	faction_system = p_factions
	necromancer_system = p_necromancer
	caravan_system = p_caravans
	refresh_static()
	_ensure_overview()


## Re-bakes terrain and static objects. Call after changing resources or
## buildings.
func refresh_static() -> void:
	if world == null:
		return
	_terrain_chunks.clear()
	_object_chunks.clear()
	world.buildings_dirty = false
	queue_redraw()


func _process(_delta: float) -> void:
	if world != null and world.buildings_dirty:
		refresh_static()
	queue_redraw()


func _draw() -> void:
	var bounds := _visible_tiles()
	if _camera_zoom_value() <= CROWD_LOD_ZOOM:
		_ensure_overview()
		_draw_overview_region(bounds)
		_draw_beings()
		_draw_animals()
		_draw_undead()
		_draw_caravans()
		return
	_ensure_overview()
	_draw_overview_region(bounds)
	var min_chunk := Vector2i(
		bounds.position.x / CHUNK_TILES, bounds.position.y / CHUNK_TILES
	)
	var max_chunk := Vector2i(
		(bounds.end.x - 1) / CHUNK_TILES, (bounds.end.y - 1) / CHUNK_TILES
	)
	var bake_budget := CHUNK_BAKE_BUDGET
	for cy in range(min_chunk.y, max_chunk.y + 1):
		for cx in range(min_chunk.x, max_chunk.x + 1):
			var key := Vector2i(cx, cy)
			if not _terrain_chunks.has(key):
				if bake_budget <= 0:
					continue
				_ensure_chunk(key)
				bake_budget -= 1
			if not _terrain_chunks.has(key):
				continue
			var origin := Vector2(
				float(key.x * CHUNK_TILES * TILE_PX),
				float(key.y * CHUNK_TILES * TILE_PX)
			)
			draw_texture(_terrain_chunks[key], origin)
	_draw_roads()
	_draw_faction_border()
	for cy in range(min_chunk.y, max_chunk.y + 1):
		for cx in range(min_chunk.x, max_chunk.x + 1):
			var key := Vector2i(cx, cy)
			if not _object_chunks.has(key):
				continue
			var origin := Vector2(
				float(key.x * CHUNK_TILES * TILE_PX),
				float(key.y * CHUNK_TILES * TILE_PX)
			)
			draw_texture(_object_chunks[key], origin)
	_draw_graves()
	var agents := agents_visible()
	if debug_enabled and agents:
		_draw_debug_paths()
	if agents:
		_draw_beings()
		_draw_animals()
		_draw_undead()
		_draw_caravans()
	if debug_enabled and agents:
		_draw_debug_overlays()
	if agents and hovered_being != null:
		_draw_hover()
	if hovered_building_index >= 0 and hovered_building_index < world.buildings.size():
		_draw_building_hover()


func _draw_overview_region(bounds: Rect2i) -> void:
	if _overview_texture == null:
		return
	draw_texture_rect_region(
		_overview_texture,
		Rect2(
			Vector2(bounds.position) * float(TILE_PX),
			Vector2(bounds.size) * float(TILE_PX)
		),
		Rect2(Vector2(bounds.position), Vector2(bounds.size))
	)


func _ensure_overview() -> void:
	if _overview_texture != null and _overview_size == world.size:
		return
	var image := Image.create(world.size.x, world.size.y, false, Image.FORMAT_RGBA8)
	for y in world.size.y:
		for x in world.size.x:
			image.set_pixel(x, y, WWBiomes.get_color(world.get_biome(x, y)))
	_overview_texture = ImageTexture.create_from_image(image)
	_overview_size = world.size


func _ensure_chunk(key: Vector2i) -> void:
	if _terrain_chunks.has(key):
		return
	var tile_origin := key * CHUNK_TILES
	var tile_size := Vector2i(
		mini(CHUNK_TILES, world.size.x - tile_origin.x),
		mini(CHUNK_TILES, world.size.y - tile_origin.y)
	)
	var pixel_size := tile_size * TILE_PX
	var offset := tile_origin * TILE_PX
	var terrain := Image.create(
		pixel_size.x, pixel_size.y, false, Image.FORMAT_RGBA8
	)
	terrain.fill(Color(0.0, 0.0, 0.0, 1.0))
	var objects := Image.create(
		pixel_size.x, pixel_size.y, false, Image.FORMAT_RGBA8
	)
	objects.fill(Color(0.0, 0.0, 0.0, 0.0))
	for y in range(tile_origin.y, tile_origin.y + tile_size.y):
		for x in range(tile_origin.x, tile_origin.x + tile_size.x):
			_bake_tile(terrain, x, y, offset)
	_bake_objects(objects, offset, Rect2i(tile_origin, tile_size))
	_terrain_chunks[key] = ImageTexture.create_from_image(terrain)
	_object_chunks[key] = ImageTexture.create_from_image(objects)


func _visible_tiles() -> Rect2i:
	var full := Rect2i(Vector2i.ZERO, world.size)
	var camera := get_viewport().get_camera_2d()
	if camera == null:
		return full

	var center := camera.get_screen_center_position() / float(TILE_PX)
	var view_size := get_viewport_rect().size / camera.zoom
	var half := view_size * 0.5 / float(TILE_PX)
	var min_cell := Vector2i(floori(center.x - half.x) - 2, floori(center.y - half.y) - 2)
	var max_cell := Vector2i(ceili(center.x + half.x) + 2, ceili(center.y + half.y) + 2)

	min_cell.x = clampi(min_cell.x, 0, world.size.x)
	min_cell.y = clampi(min_cell.y, 0, world.size.y)
	max_cell.x = clampi(max_cell.x, 0, world.size.x)
	max_cell.y = clampi(max_cell.y, 0, world.size.y)
	return Rect2i(min_cell, max_cell - min_cell)


func _draw_graves() -> void:
	if _camera_zoom_value() <= CROWD_LOD_ZOOM:
		return
	var bounds := _visible_tiles()
	for building in world.buildings:
		if building.type != &"cemetery" or building.destroyed:
			continue
		for grave in building.graves:
			var offset := Vector2i(int(grave["x"]), int(grave["y"]))
			var tile: Vector2i = building.origin + offset
			if not bounds.has_point(tile):
				continue
			var pos := Vector2(tile) * float(TILE_PX)
			var used := int(grave["used"])
			if String(grave["kind"]) == "crypt":
				draw_rect(Rect2(pos + Vector2(1, 1), Vector2(9, 7)), Color(0.26, 0.24, 0.27))
				draw_rect(
					Rect2(pos + Vector2(2, 2), Vector2(7, 5)),
					Color(0.54, 0.52, 0.58) if used > 0 else Color(0.42, 0.40, 0.45)
				)
				draw_rect(Rect2(pos + Vector2(4, 0), Vector2(3, 2)), Color(0.70, 0.68, 0.72))
			else:
				draw_rect(Rect2(pos + Vector2(3, 3), Vector2(3, 5)), Color(0.30, 0.27, 0.24))
				draw_rect(
					Rect2(pos + Vector2(4, 4), Vector2(2, 3)),
					Color(0.82, 0.80, 0.74) if used > 0 else Color(0.58, 0.55, 0.50)
				)
			if used > 0:
				draw_rect(Rect2(pos + Vector2(2, 7), Vector2(5, 1)), Color(0.18, 0.24, 0.12, 0.7))


func _draw_faction_border() -> void:
	if faction_system == null or _camera_zoom_value() <= CROWD_LOD_ZOOM:
		return
	var bounds := _visible_tiles()
	var living_color := (
		Color(0.95, 0.28, 0.24, 0.95)
		if faction_system.is_at_war()
		else Color(0.98, 0.88, 0.40, 0.9)
	)
	for y in range(bounds.position.y, bounds.end.y):
		for x in range(bounds.position.x, bounds.end.x):
			if not faction_system.is_border(x, y):
				continue
			var owner := faction_system.get_owner(x, y)
			var position := Vector2(x * TILE_PX, y * TILE_PX)
			if x > 0 and faction_system.get_owner(x - 1, y) != owner:
				draw_rect(
					Rect2(position, Vector2(1, TILE_PX)),
					_border_color(owner, faction_system.get_owner(x - 1, y), living_color)
				)
			if x < world.size.x - 1 and faction_system.get_owner(x + 1, y) != owner:
				draw_rect(
					Rect2(position + Vector2(TILE_PX - 1, 0), Vector2(1, TILE_PX)),
					_border_color(owner, faction_system.get_owner(x + 1, y), living_color)
				)
			if y > 0 and faction_system.get_owner(x, y - 1) != owner:
				draw_rect(
					Rect2(position, Vector2(TILE_PX, 1)),
					_border_color(owner, faction_system.get_owner(x, y - 1), living_color)
				)
			if y < world.size.y - 1 and faction_system.get_owner(x, y + 1) != owner:
				draw_rect(
					Rect2(position + Vector2(0, TILE_PX - 1), Vector2(TILE_PX, 1)),
					_border_color(owner, faction_system.get_owner(x, y + 1), living_color)
				)


func _border_color(owner: int, other: int, living_color: Color) -> Color:
	if owner == 2 or other == 2:
		return Color(0.72, 0.36, 0.95, 0.95)
	if owner == 255 or other == 255:
		return Color(0.55, 0.62, 0.42, 0.75)
	if owner >= 3:
		return faction_system.get_faction_color(owner)
	if other >= 3:
		return faction_system.get_faction_color(other)
	return living_color


func _draw_roads() -> void:
	if _camera_zoom_value() <= CROWD_LOD_ZOOM:
		return
	var bounds := _visible_tiles()
	for y in range(bounds.position.y, bounds.end.y):
		for x in range(bounds.position.x, bounds.end.x):
			if not world.is_road(x, y):
				continue
			var pos := Vector2(x * TILE_PX, y * TILE_PX)
			var tint := WWHash.hash01(x, y, world.seed_value ^ 0xBEEF)
			draw_rect(
				Rect2(pos, Vector2(TILE_PX, TILE_PX)),
				Color(0.52, 0.42, 0.28, 0.52 + tint * 0.12)
			)
			if tint > 0.55:
				draw_rect(
					Rect2(pos + Vector2(2, 3), Vector2(1, 1)),
					Color(0.38, 0.30, 0.18, 0.65)
				)
				draw_rect(
					Rect2(pos + Vector2(5, 4), Vector2(1, 1)),
					Color(0.38, 0.30, 0.18, 0.65)
				)


static func activity_color(activity: StringName) -> Color:
	match activity:
		&"work":
			return Color(0.95, 0.62, 0.18)
		&"eat":
			return Color(0.95, 0.85, 0.25)
		&"sleep":
			return Color(0.40, 0.55, 1.0)
		&"beg":
			return Color(0.85, 0.85, 0.85)
		&"forage":
			return Color(0.55, 0.85, 0.35)
		&"buy":
			return Color(0.85, 0.45, 0.85)
		&"haul":
			return Color(0.85, 0.55, 0.30)
		&"build":
			return Color(0.95, 0.75, 0.35)
		_:
			return Color(0.25, 0.90, 0.90)


func _draw_debug_paths() -> void:
	if being_system == null:
		return
	for being in being_system.beings:
		if not being.alive or being.inside or being.is_path_done():
			continue
		var color := activity_color(being.activity)
		color.a = 0.75
		var points := PackedVector2Array()
		points.append(_render_position(being) * float(TILE_PX))
		if sim != null and sim.event_driven:
			for i in range(being.path.size()):
				points.append(being.path[i] * float(TILE_PX))
		else:
			for i in range(being.path_index, being.path.size()):
				points.append(being.path[i] * float(TILE_PX))
		if points.size() >= 2:
			draw_polyline(points, color, 1.0)


func _draw_debug_overlays() -> void:
	if being_system == null:
		return
	var font := ThemeDB.fallback_font
	for being in being_system.beings:
		if not being.alive or being.inside:
			continue
		var color := activity_color(being.activity)
		if being.target_tile.x >= 0:
			var center: Vector2 = (Vector2(being.target_tile) + Vector2(0.5, 0.5)) * float(TILE_PX)
			draw_circle(center, 2.0, color)
			draw_line(center + Vector2(-3, 0), center + Vector2(3, 0), color, 1.0)
			draw_line(center + Vector2(0, -3), center + Vector2(0, 3), color, 1.0)
		var feet: Vector2 = (_render_position(being) * float(TILE_PX)).round()
		draw_string(
			font,
			feet + Vector2(-3, -18),
			str(being.id),
			HORIZONTAL_ALIGNMENT_LEFT,
			-1,
			8,
			color
		)


func _draw_animals() -> void:
	if animal_system == null:
		return
	var bounds := _visible_tiles()
	var lod := _agent_lod()
	if lod == 0:
		lod = 1
	var items: Array = []
	for animal in animal_system.animals:
		if not animal.alive:
			continue
		var pos: Vector2 = animal.position
		if sim != null and sim.event_driven:
			pos = animal.get_position_at(sim.clock.sim_seconds)
		if not bounds.has_point(world.world_to_tile(pos)):
			continue
		if lod == 1 or lod == 2:
			_draw_animal_dot(animal, pos)
		else:
			items.append({"sort_y": pos.y, "animal": animal, "pos": pos})
	if lod < 3:
		return
	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return a["sort_y"] < b["sort_y"]
	)
	for item in items:
		_draw_animal(item["animal"], item["pos"])


func _draw_animal_dot(animal: WWAnimal, pos: Vector2) -> void:
	var def: Dictionary = WWAnimalSystem.SPECIES.get(animal.species, {})
	var color: Color = def.get("color", Color(0.6, 0.5, 0.4))
	var feet := (pos * float(TILE_PX)).round()
	draw_rect(Rect2(feet + Vector2(-1, -1), Vector2(2, 2)), color)


func _draw_animal(animal: WWAnimal, pos: Vector2) -> void:
	var def: Dictionary = WWAnimalSystem.SPECIES.get(animal.species, {})
	var color: Color = def.get("color", Color(0.6, 0.5, 0.4))
	var feet := (pos * float(TILE_PX)).round()
	var scale_factor := float(def.get("size", 1.0))
	var body_w := maxf(3.0, roundf(4.0 * scale_factor))
	var body_h := maxf(2.0, roundf(2.0 * scale_factor))
	var head := maxf(1.0, roundf(2.0 * scale_factor))
	draw_rect(
		Rect2(feet + Vector2(-body_w * 0.5, -body_h - 1.0), Vector2(body_w, body_h)),
		color
	)
	draw_rect(
		Rect2(feet + Vector2(body_w * 0.5 - 1.0, -body_h - head - 1.0), Vector2(head, head)),
		color.lightened(0.08)
	)
	draw_rect(Rect2(feet + Vector2(-body_w * 0.5, -1), Vector2(1, 1)), color.darkened(0.2))
	draw_rect(Rect2(feet + Vector2(body_w * 0.5 - 1.0, -1), Vector2(1, 1)), color.darkened(0.2))


func _draw_hover() -> void:
	var pos: Vector2 = _render_position(hovered_being)
	var feet := (pos * float(TILE_PX)).round()
	draw_rect(
		Rect2(feet + Vector2(-4, -12), Vector2(9, 13)),
		Color(1.0, 1.0, 1.0, 0.95),
		false,
		1.0
	)


func _draw_building_hover() -> void:
	var building: WWBuilding = world.buildings[hovered_building_index]
	var p := Vector2(building.origin) * float(TILE_PX)
	var s := Vector2(building.size) * float(TILE_PX)
	draw_rect(Rect2(p, s), Color(1.0, 1.0, 1.0, 0.95), false, 1.0)


func _bake_tile(
	image: Image, x: int, y: int, offset: Vector2i = Vector2i.ZERO
) -> void:
	var biome := world.get_biome(x, y)
	var base := WWBiomes.get_color(biome)
	var variation := WWHash.hash01(x, y, world.seed_value) * 0.16 - 0.08
	var color := base.lightened(variation) if variation > 0.0 else base.darkened(-variation)
	var px := x * TILE_PX - offset.x
	var py := y * TILE_PX - offset.y

	image.fill_rect(Rect2i(px, py, TILE_PX, TILE_PX), color)
	_bake_tile_detail(image, x, y, biome, px, py, color)


func _bake_tile_detail(
	image: Image, x: int, y: int, biome: int, px: int, py: int, color: Color
) -> void:
	var roll := WWHash.hash01(x, y, world.seed_value ^ 0xA53C9E1)
	if biome == WWBiomes.Type.GRASS or biome == WWBiomes.Type.FOREST:
		if roll > 0.72:
			var dot := color.darkened(0.18)
			image.fill_rect(Rect2i(px + 2, py + 3, 1, 1), dot)
			image.fill_rect(Rect2i(px + 5, py + 5, 1, 1), dot)
	elif biome == WWBiomes.Type.WATER:
		if roll > 0.70:
			image.fill_rect(Rect2i(px + 2, py + 3, 2, 1), color.lightened(0.25))
	elif biome == WWBiomes.Type.ROCK:
		if roll > 0.55:
			image.fill_rect(Rect2i(px + 3, py + 4, 2, 1), color.lightened(0.12))
	elif biome == WWBiomes.Type.SAND:
		if roll > 0.80:
			image.fill_rect(Rect2i(px + 4, py + 2, 1, 1), color.darkened(0.12))


func _bake_objects(image: Image, offset: Vector2i, bounds: Rect2i) -> void:
	var items: Array = []
	for tile in world.resources:
		if not bounds.has_point(tile):
			continue
		items.append({
			"sort_y": float(tile.y) + 0.9,
			"kind": "resource",
			"tile": tile,
			"node": world.resources[tile],
		})
	for building in world.buildings:
		if building.destroyed:
			continue
		if not bounds.intersects(Rect2i(building.origin, building.size)):
			continue
		items.append({
			"sort_y": float(building.origin.y + building.size.y),
			"kind": "building",
			"building": building,
		})

	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return a["sort_y"] < b["sort_y"]
	)

	for item in items:
		if item["kind"] == "resource":
			_bake_resource(image, item["tile"], item["node"], offset)
		else:
			_bake_building(image, item["building"], offset)


func _bake_resource(
	image: Image, tile: Vector2i, node: WWResourceNode, offset: Vector2i = Vector2i.ZERO
) -> void:
	var base_x := tile.x * TILE_PX - offset.x + (TILE_PX >> 1)
	var base_y := tile.y * TILE_PX - offset.y + TILE_PX - 1
	var tint := WWHash.hash01(tile.x, tile.y, world.seed_value ^ 0x1234)

	if node.type == &"tree":
		var canopy := Color(0.16, 0.36, 0.18).lightened(tint * 0.12)
		image.fill_rect(Rect2i(base_x - 1, base_y - 5, 2, 5), Color(0.34, 0.24, 0.15))
		image.fill_rect(Rect2i(base_x - 4, base_y - 10, 8, 6), canopy)
		image.fill_rect(Rect2i(base_x - 3, base_y - 11, 6, 4), canopy.lightened(0.12))
	elif node.type == &"rock":
		var rock := Color(0.45, 0.45, 0.50).lightened(tint * 0.15)
		image.fill_rect(Rect2i(base_x - 3, base_y - 4, 6, 4), rock)
		image.fill_rect(Rect2i(base_x - 2, base_y - 5, 4, 2), rock.lightened(0.12))
	elif node.type == &"berry":
		image.fill_rect(Rect2i(base_x - 3, base_y - 4, 6, 4), Color(0.20, 0.42, 0.20))
		image.fill_rect(Rect2i(base_x - 2, base_y - 3, 1, 1), Color(0.75, 0.15, 0.18))
		image.fill_rect(Rect2i(base_x + 1, base_y - 2, 1, 1), Color(0.75, 0.15, 0.18))


func _bake_building(
	image: Image, building: WWBuilding, offset: Vector2i = Vector2i.ZERO
) -> void:
	var px := building.origin.x * TILE_PX - offset.x
	var py := building.origin.y * TILE_PX - offset.y
	var w := building.size.x * TILE_PX
	var h := building.size.y * TILE_PX
	var wall := building.color
	if building.type == &"wall":
		_bake_wall(image, px, py, w, h, wall)
		return
	if building.type == &"gate":
		_bake_gate(image, px, py, w, h, wall)
		return
	if building.type == &"watchtower":
		_bake_watchtower(image, px, py, w, h, wall)
		return
	if building.type == &"house":
		_bake_house(image, px, py, w, h, wall, building.capacity >= 8)
		return
	var roof_h := int(round(float(h) * 0.55))

	image.fill_rect(Rect2i(px, py, w, h), wall)
	image.fill_rect(Rect2i(px, py, w, roof_h), wall.darkened(0.18))
	image.fill_rect(Rect2i(px + (w >> 1) - 1, py + h - 5, 2, 5), wall.darkened(0.45))
	image.fill_rect(Rect2i(px + 2, py + int(float(h) * 0.45), 2, 2), Color(0.85, 0.82, 0.62))
	image.fill_rect(Rect2i(px + w - 4, py + int(float(h) * 0.45), 2, 2), Color(0.85, 0.82, 0.62))

	if building.capacity >= 8:
		image.fill_rect(Rect2i(px + (w >> 2), py + h - 5, 2, 5), wall.darkened(0.45))
		image.fill_rect(Rect2i(px + w - (w >> 2) - 2, py + h - 5, 2, 5), wall.darkened(0.45))
		image.fill_rect(Rect2i(px, py, w, 1), wall.lightened(0.25))

	var outline := Color(0.08, 0.06, 0.05)
	image.fill_rect(Rect2i(px, py, w, 1), outline)
	image.fill_rect(Rect2i(px, py + h - 1, w, 1), outline)
	image.fill_rect(Rect2i(px, py, 1, h), outline)
	image.fill_rect(Rect2i(px + w - 1, py, 1, h), outline)

	if building.type == &"keep":
		image.fill_rect(Rect2i(px + 1, py, w - 2, 2), Color(0.16, 0.15, 0.18))
		for x in range(px + 2, px + w - 2, 3):
			image.fill_rect(Rect2i(x, py - 1, 1, 2), Color(0.16, 0.15, 0.18))
	elif building.type == &"farm":
		var fence := Color(0.42, 0.33, 0.22)
		image.fill_rect(Rect2i(px - 2, py - 2, w + 4, 1), fence)
		image.fill_rect(Rect2i(px - 2, py + h + 1, w + 4, 1), fence)
		image.fill_rect(Rect2i(px - 2, py - 2, 1, h + 4), fence)
		image.fill_rect(Rect2i(px + w + 1, py - 2, 1, h + 4), fence)
		for x in range(px - 2, px + w + 2, 4):
			image.fill_rect(Rect2i(x, py - 3, 1, 2), fence)
			image.fill_rect(Rect2i(x, py + h + 1, 1, 2), fence)


func _bake_wall(image: Image, px: int, py: int, w: int, h: int, wall: Color) -> void:
	var stone := wall.darkened(0.10)
	var shadow := wall.darkened(0.35)
	var light := wall.lightened(0.20)
	image.fill_rect(Rect2i(px, py, w, h), stone)
	for row in range(py + 1, py + h, 3):
		image.fill_rect(Rect2i(px, row, w, 1), shadow)
	for col in range(px + 1, px + w, 4):
		image.fill_rect(Rect2i(col, py, 1, h), shadow.darkened(0.10))
	for x in range(px, px + w, 3):
		image.fill_rect(Rect2i(x, py, 2, 2), light)
	image.fill_rect(Rect2i(px, py, w, 1), Color(0.12, 0.12, 0.14))
	image.fill_rect(Rect2i(px, py + h - 1, w, 1), Color(0.08, 0.08, 0.09))


func _bake_gate(image: Image, px: int, py: int, w: int, h: int, wall: Color) -> void:
	var stone := wall.darkened(0.05)
	var opening := Color(0.12, 0.09, 0.07)
	var wood := Color(0.48, 0.32, 0.16)
	image.fill_rect(Rect2i(px, py, w, h), stone)
	image.fill_rect(Rect2i(px + 1, py + 2, w - 2, h - 2), opening)
	image.fill_rect(Rect2i(px + 2, py + 3, w - 4, h - 4), wood)
	for x in range(px + 2, px + w - 1, 2):
		image.fill_rect(Rect2i(x, py + 3, 1, h - 4), wood.darkened(0.35))
	image.fill_rect(Rect2i(px, py, w, 2), Color(0.16, 0.15, 0.17))
	for x in range(px, px + w, 3):
		image.fill_rect(Rect2i(x, py - 1, 2, 2), Color(0.20, 0.19, 0.21))
	image.fill_rect(Rect2i(px, py + h - 1, w, 1), Color(0.08, 0.07, 0.08))


func _bake_watchtower(image: Image, px: int, py: int, w: int, h: int, wall: Color) -> void:
	image.fill_rect(Rect2i(px, py, w, h), wall.darkened(0.12))
	image.fill_rect(Rect2i(px + 2, py + 2, w - 4, h - 4), wall.lightened(0.08))
	for row in range(py + 2, py + h - 2, 3):
		image.fill_rect(Rect2i(px + 2, row, w - 4, 1), wall.darkened(0.28))
	image.fill_rect(Rect2i(px - 1, py - 2, w + 2, 3), Color(0.22, 0.20, 0.18))
	for x in range(px - 1, px + w + 1, 3):
		image.fill_rect(Rect2i(x, py - 3, 1, 2), Color(0.16, 0.15, 0.14))
	image.fill_rect(Rect2i(px + w - 3, py + 1, 1, 3), Color(0.62, 0.20, 0.16))


func _bake_house(
	image: Image, px: int, py: int, w: int, h: int, wall: Color, large: bool
) -> void:
	var body := wall
	var roof := wall.darkened(0.30)
	var roof_light := wall.lightened(0.12)
	var roof_h := int(round(float(h) * 0.58))
	for row in roof_h:
		var inset := int(round((1.0 - float(row) / float(maxi(1, roof_h))) * float(w) * 0.16))
		image.fill_rect(
			Rect2i(px + inset, py + row, w - inset * 2, 1),
			roof if row < roof_h - 1 else roof_light
		)
	image.fill_rect(Rect2i(px, py + roof_h, w, h - roof_h), body)
	image.fill_rect(Rect2i(px, py + roof_h, w, 1), body.darkened(0.20))
	image.fill_rect(Rect2i(px + (w >> 1) - 1, py + h - 5, 2, 5), body.darkened(0.45))
	var window_y := py + roof_h + 2
	if w >= 20:
		image.fill_rect(Rect2i(px + 3, window_y, 2, 2), Color(0.90, 0.84, 0.56))
		image.fill_rect(Rect2i(px + w - 5, window_y, 2, 2), Color(0.90, 0.84, 0.56))
	else:
		image.fill_rect(Rect2i(px + 2, window_y, 1, 1), Color(0.90, 0.84, 0.56))
	if large:
		image.fill_rect(
			Rect2i(px + w - 4, py - 3, 2, 4), Color(0.35, 0.28, 0.22)
		)
		image.fill_rect(
			Rect2i(px + w - 5, py - 4, 4, 1), Color(0.20, 0.16, 0.13)
		)
	image.fill_rect(Rect2i(px, py, w, 1), Color(0.12, 0.09, 0.07))


func _draw_beings() -> void:
	if being_system == null:
		return

	var bounds := _visible_tiles()
	var lod := _agent_lod()
	if lod == 0:
		for being in being_system.beings:
			if not being.alive or being.inside:
				continue
			var point: Vector2 = _render_position(being)
			if bounds.has_point(world.world_to_tile(point)):
				_draw_being_dot(being, point)
		return

	var items: Array = []
	for being in being_system.beings:
		if not being.alive or being.inside:
			continue
		var pos: Vector2 = _render_position(being)
		if not bounds.has_point(world.world_to_tile(pos)):
			continue
		if lod == 1:
			_draw_being_dot(being, pos)
		elif lod == 2:
			_draw_being_simple(being, pos)
		else:
			items.append({"sort_y": pos.y, "being": being, "pos": pos})

	if lod < 3:
		return
	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return a["sort_y"] < b["sort_y"]
	)
	for item in items:
		_draw_being(item["being"], item["pos"])


func _agent_lod() -> int:
	var zoom := _camera_zoom_value()
	if zoom <= CROWD_LOD_ZOOM:
		return 0
	if zoom <= DOT_LOD_ZOOM:
		return 1
	if zoom <= SIMPLE_LOD_ZOOM:
		return 2
	return 3


func _camera_zoom_value() -> float:
	var camera := get_viewport().get_camera_2d()
	if camera == null:
		return 3.0
	return camera.zoom.x


func _draw_beings_crowd(bounds: Rect2i) -> void:
	var cells := {}
	for being in being_system.beings:
		if not being.alive or being.inside:
			continue
		var pos: Vector2 = _render_position(being)
		if not bounds.has_point(world.world_to_tile(pos)):
			continue
		var cell := Vector2i(floori(pos.x / 4.0), floori(pos.y / 4.0))
		cells[cell] = int(cells.get(cell, 0)) + 1

	for cell in cells:
		var count := int(cells[cell])
		var center := (Vector2(cell) + Vector2(0.5, 0.5)) * 4.0 * float(TILE_PX)
		var size := 2.0 + minf(4.0, float(count) * 0.7)
		draw_rect(
			Rect2(center - Vector2(size, size) * 0.5, Vector2(size, size)),
			Color(0.90, 0.70, 0.50, clampf(0.30 + float(count) * 0.10, 0.30, 0.80))
		)


func _draw_being_dot(being: WWBeing, pos: Vector2) -> void:
	var feet := (pos * float(TILE_PX)).round()
	var color := activity_color(being.activity)
	if being.homeless:
		color = Color(0.95, 0.35, 0.30)
	draw_rect(Rect2(feet + Vector2(-1, -2), Vector2(2, 2)), color)


func _draw_being_simple(being: WWBeing, pos: Vector2) -> void:
	var feet := (pos * float(TILE_PX)).round()
	var color := Color.from_hsv(float(being.color_seed % 360) / 360.0, 0.45, 0.70)
	var skin := Color(0.86, 0.69, 0.53)
	draw_rect(Rect2(feet + Vector2(-1, -1), Vector2(2, 1)), Color(0.0, 0.0, 0.0, 0.22))
	draw_rect(Rect2(feet + Vector2(-1, -4), Vector2(2, 3)), color)
	draw_rect(Rect2(feet + Vector2(-1, -6), Vector2(2, 2)), skin)
	var marker := activity_color(being.activity)
	if being.homeless:
		marker = Color(0.95, 0.35, 0.30)
	draw_rect(Rect2(feet + Vector2(0, -8), Vector2(1, 1)), marker)


func _draw_caravans() -> void:
	if caravan_system == null:
		return
	var bounds := _visible_tiles()
	for caravan in caravan_system.caravans:
		var world_pos: Vector2 = caravan.get_position_at(sim.clock.sim_seconds)
		if not bounds.has_point(world.world_to_tile(world_pos)):
			continue
		var feet: Vector2 = (world_pos * float(TILE_PX)).round()
		draw_rect(Rect2(feet + Vector2(-4, -2), Vector2(8, 4)), Color(0.48, 0.34, 0.18))
		draw_rect(Rect2(feet + Vector2(-4, -4), Vector2(8, 2)), Color(0.64, 0.48, 0.26))
		draw_rect(Rect2(feet + Vector2(-5, -1), Vector2(2, 2)), Color(0.20, 0.16, 0.12))
		draw_rect(Rect2(feet + Vector2(3, -1), Vector2(2, 2)), Color(0.20, 0.16, 0.12))
		if caravan.good == WWGoods.FOOD:
			draw_rect(Rect2(feet + Vector2(-2, -5), Vector2(4, 1)), Color(0.72, 0.78, 0.34))
		elif caravan.good == WWGoods.WOOD:
			draw_rect(Rect2(feet + Vector2(-2, -5), Vector2(4, 1)), Color(0.55, 0.38, 0.20))
		else:
			draw_rect(Rect2(feet + Vector2(-2, -5), Vector2(4, 1)), Color(0.62, 0.62, 0.66))


func _draw_undead() -> void:
	if necromancer_system == null:
		return
	if faction_system != null and faction_system.crypt_active:
		var crypt_pos := (
			Vector2(faction_system.crypt_center) - Vector2(1, 1)
		) * float(TILE_PX)
		draw_rect(
			Rect2(crypt_pos, Vector2(TILE_PX * 3, TILE_PX * 2)),
			Color(0.14, 0.11, 0.18, 0.96)
		)
		draw_rect(
			Rect2(crypt_pos + Vector2(2, 2), Vector2(TILE_PX * 3 - 4, TILE_PX * 2 - 4)),
			Color(0.26, 0.18, 0.34, 0.96)
		)
		draw_rect(
			Rect2(crypt_pos + Vector2(TILE_PX + 2, TILE_PX * 2 - 8), Vector2(5, 8)),
			Color(0.08, 0.05, 0.10, 1.0)
		)
		draw_rect(
			Rect2(crypt_pos + Vector2(3, 3), Vector2(3, 1)),
			Color(0.72, 0.36, 0.95, 0.9)
		)
	var bounds := _visible_tiles()
	for unit in necromancer_system.undead:
		if not bounds.has_point(world.world_to_tile(unit.position)):
			continue
		var feet: Vector2 = (unit.position * float(TILE_PX)).round()
		var direction: Vector2i = unit.target - world.world_to_tile(unit.position)
		var swing := 0.0 if direction.length_squared() == 0 else 1.0
		var body := Color(0.30, 0.40, 0.26)
		var skin := Color(0.58, 0.64, 0.46)
		if unit.kind == &"ghoul":
			body = Color(0.40, 0.38, 0.20)
			skin = Color(0.64, 0.62, 0.38)
		elif unit.kind == &"wraith":
			body = Color(0.30, 0.24, 0.42)
			skin = Color(0.62, 0.58, 0.76)
		elif unit.kind == &"bone_archer":
			body = Color(0.42, 0.42, 0.36)
			skin = Color(0.78, 0.78, 0.64)
		elif unit.kind == &"lich":
			body = Color(0.35, 0.16, 0.48)
			skin = Color(0.72, 0.82, 0.64)
		draw_rect(Rect2(feet + Vector2(-2, -1), Vector2(4, 1)), Color(0.0, 0.0, 0.0, 0.30))
		draw_rect(Rect2(feet + Vector2(-1, -3.0 + swing), Vector2(1, 3)), body.darkened(0.2))
		draw_rect(Rect2(feet + Vector2(1, -3.0 - swing), Vector2(1, 3)), body.darkened(0.2))
		draw_rect(Rect2(feet + Vector2(-1, -6), Vector2(3, 3)), body)
		draw_rect(Rect2(feet + Vector2(-1, -8), Vector2(3, 2)), skin)
		draw_rect(Rect2(feet + Vector2(0, -7), Vector2(1, 1)), Color(0.90, 0.12, 0.10))
		if unit.ranged:
			draw_rect(Rect2(feet + Vector2(-3, -9), Vector2(1, 4)), Color(0.82, 0.70, 0.28))
		if unit.kind == &"lich":
			draw_rect(Rect2(feet + Vector2(-2, -9), Vector2(5, 1)), Color(0.86, 0.74, 0.28))
		var filled := int(round(
			6.0 * clampf(unit.health / maxf(0.01, unit.max_health), 0.0, 1.0)
		))
		draw_rect(Rect2(feet + Vector2(-3, -11), Vector2(6, 1)), Color(0.18, 0.18, 0.18))
		draw_rect(Rect2(feet + Vector2(-3, -11), Vector2(filled, 1)), Color(0.52, 0.82, 0.38))

	if necromancer_system.active:
		var cfeet := (necromancer_system.necromancer_position * float(TILE_PX)).round()
		draw_rect(Rect2(cfeet + Vector2(-3, -1), Vector2(6, 1)), Color(0.0, 0.0, 0.0, 0.35))
		draw_rect(Rect2(cfeet + Vector2(-2, -7), Vector2(5, 6)), Color(0.20, 0.10, 0.28))
		draw_rect(Rect2(cfeet + Vector2(-1, -9), Vector2(3, 2)), Color(0.70, 0.72, 0.58))
		draw_rect(Rect2(cfeet + Vector2(-1, -10), Vector2(3, 1)), Color(0.10, 0.06, 0.14))
		draw_rect(Rect2(cfeet + Vector2(3, -11), Vector2(1, 10)), Color(0.42, 0.30, 0.16))
		draw_rect(Rect2(cfeet + Vector2(2, -12), Vector2(3, 1)), Color(0.80, 0.20, 0.60))


func agents_visible() -> bool:
	if sim == null:
		return true
	return sim.clock.time_scale <= AGENTS_VISIBLE_MAX_TIME_SCALE


func _tick_fraction() -> float:
	if sim == null:
		return 0.0
	return clampf(sim.clock.sim_seconds - float(sim.clock.tick_index), 0.0, 1.0)


func _render_position(being: WWBeing) -> Vector2:
	if sim != null and sim.event_driven:
		return being.get_position_at(sim.clock.sim_seconds)
	return being.prev_position.lerp(being.position, _tick_fraction())


func _draw_being(being: WWBeing, pos: Vector2) -> void:
	var feet := (pos * float(TILE_PX)).round()
	var skin := Color(0.86, 0.69, 0.53)
	var hair_roll := WWHash.hash01(being.color_seed, 7, 1)
	var hair := Color(0.18, 0.14, 0.10) if hair_roll < 0.7 else Color(0.55, 0.38, 0.16)
	var cloth := Color.from_hsv(float(being.color_seed % 360) / 360.0, 0.45, 0.70)
	var cloth_dark := cloth.darkened(0.22)
	var swing := sin(being.travelled * 14.0) if not being.is_path_done() else 0.0

	draw_rect(Rect2(feet + Vector2(-2, -1), Vector2(4, 1)), Color(0.0, 0.0, 0.0, 0.25))

	if being.age_days < 16 * 365:
		draw_rect(Rect2(feet + Vector2(-1, -2), Vector2(1, 2)), cloth_dark)
		draw_rect(Rect2(feet + Vector2(0, -2), Vector2(1, 2)), cloth_dark)
		draw_rect(Rect2(feet + Vector2(-1, -4), Vector2(2, 2)), cloth)
		draw_rect(Rect2(feet + Vector2(-1, -6), Vector2(2, 2)), skin)
		draw_rect(Rect2(feet + Vector2(-1, -7), Vector2(2, 1)), hair)
		var child_marker := activity_color(being.activity)
		if being.homeless:
			child_marker = Color(0.95, 0.35, 0.30)
		draw_rect(Rect2(feet + Vector2(0, -9), Vector2(1, 1)), child_marker)
		return
	draw_rect(Rect2(feet + Vector2(-1, -3.0 + swing), Vector2(1, 3)), cloth_dark)
	draw_rect(Rect2(feet + Vector2(1, -3.0 - swing), Vector2(1, 3)), cloth_dark)
	draw_rect(Rect2(feet + Vector2(-1, -6), Vector2(3, 3)), cloth)
	draw_rect(Rect2(feet + Vector2(-2, -6.0 - swing * 0.5), Vector2(1, 3)), cloth)
	draw_rect(Rect2(feet + Vector2(2, -6.0 + swing * 0.5), Vector2(1, 3)), cloth)
	draw_rect(Rect2(feet + Vector2(-1, -8), Vector2(3, 2)), skin)
	draw_rect(Rect2(feet + Vector2(-1, -9), Vector2(3, 1)), hair)
	var eye_x := 0.0 if being.facing >= 0 else -1.0
	draw_rect(Rect2(feet + Vector2(eye_x, -7), Vector2(1, 1)), Color(0.10, 0.08, 0.07))

	var marker := activity_color(being.activity)
	if being.homeless:
		marker = Color(0.95, 0.35, 0.30)
	draw_rect(Rect2(feet + Vector2(-1, -12), Vector2(2, 2)), marker)
	if being.soldier_faction >= 0:
		draw_rect(Rect2(feet + Vector2(2, -8), Vector2(1, 4)), Color(0.90, 0.22, 0.22))
	if being.ranged:
		draw_rect(Rect2(feet + Vector2(-3, -9), Vector2(1, 4)), Color(0.86, 0.72, 0.30))

	if being.health < 0.999:
		var filled := int(round(6.0 * being.health))
		draw_rect(Rect2(feet + Vector2(-3, -15), Vector2(6, 1)), Color(0.18, 0.18, 0.18))
		draw_rect(
			Rect2(feet + Vector2(-3, -15), Vector2(filled, 1)),
			Color(0.90, 0.20, 0.20)
		)
