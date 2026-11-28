class_name WWWorldGenerator
extends RefCounted

## Executes a data-node world generation pipeline and returns a WWWorldMap.
## New node types can be added at runtime with register_node().

const HEIGHT_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/height_node.gd")
const MOISTURE_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/moisture_node.gd")
const BIOME_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/biome_node.gd")
const RESOURCE_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/resource_scatter_node.gd")
const BUILDINGS_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/buildings_node.gd")
const WORKPLACES_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/workplaces_node.gd")
const FORTIFICATIONS_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/fortifications_node.gd")
const SETTLEMENTS_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/settlements_node.gd")
const ROADS_NODE := preload("res://addons/wimmelworld/core/worldgen/nodes/roads_node.gd")

var _node_types: Dictionary = {}


func _init() -> void:
	register_node(&"height", HEIGHT_NODE)
	register_node(&"moisture", MOISTURE_NODE)
	register_node(&"biome", BIOME_NODE)
	register_node(&"resource_scatter", RESOURCE_NODE)
	register_node(&"buildings", BUILDINGS_NODE)
	register_node(&"workplaces", WORKPLACES_NODE)
	register_node(&"fortifications", FORTIFICATIONS_NODE)
	register_node(&"settlements", SETTLEMENTS_NODE)
	register_node(&"roads", ROADS_NODE)


func register_node(type_id: StringName, script: Script) -> void:
	_node_types[type_id] = script


func generate(config: WWWorldGenConfig) -> WWWorldMap:
	var map := WWWorldMap.new()
	map.seed_value = config.seed_value
	map.setup(config.size)

	var ctx := {
		"seed": config.seed_value,
		"water_level": config.water_level,
	}

	var profile := OS.has_environment("WW_PROFILE")
	for entry in config.build_pipeline():
		var type_id := StringName(str(entry.get("type", "")))
		if not _node_types.has(type_id):
			push_warning("Unknown worldgen node type: %s" % type_id)
			continue
		var stage_start := Time.get_ticks_msec()
		var node = _node_types[type_id].new()
		node.configure(entry.get("params", {}))
		node.apply(map, ctx)
		if profile:
			print("GEN ", type_id, " ms=", Time.get_ticks_msec() - stage_start)

	var post_start := Time.get_ticks_msec()
	_assign_entrances(map)
	if profile:
		print("GEN post_entrances ms=", Time.get_ticks_msec() - post_start)
	var repair_start := Time.get_ticks_msec()
	_repair_unreachable_buildings(map)
	if profile:
		print("GEN post_repair ms=", Time.get_ticks_msec() - repair_start)
	var assign_start := Time.get_ticks_msec()
	_assign_settlements(map)
	if profile:
		print("GEN post_assign ms=", Time.get_ticks_msec() - assign_start)
	var spawn_start := Time.get_ticks_msec()
	map.rebuild_spawn_points()
	if profile:
		print("GEN post_spawn ms=", Time.get_ticks_msec() - spawn_start)
		print("GEN post ms=", Time.get_ticks_msec() - post_start)
	return map



func _repair_unreachable_buildings(map: WWWorldMap) -> void:
	for _pass in 5:
		if _repair_pass(map) == 0:
			break
	for building in map.buildings.duplicate():
		if building.type == &"house" and (
			building.entrance.x < 0
			or not map.is_walkable_tile(building.entrance.x, building.entrance.y)
		):
			map.remove_building(building)


func _repair_pass(map: WWWorldMap) -> int:
	var moved := 0
	var to_remove: Array = []
	if map.settlements.is_empty():
		return moved
	var component_of := _walkable_components(map)
	var settlement_component := {}
	var settlement_anchor := {}
	for settlement in map.settlements:
		var house_counts := {}
		var fallback_counts := {}
		for building in map.buildings:
			if building.entrance.x < 0 or building.structure:
				continue
			var owner := map.nearest_settlement(
				Vector2(building.origin) + Vector2(building.size) * 0.5
			)
			if owner == null or owner.id != settlement.id:
				continue
			var component := _component_at(map, component_of, building.entrance)
			if component < 0:
				continue
			fallback_counts[component] = int(fallback_counts.get(component, 0)) + 1
			if building.type == &"house":
				house_counts[component] = int(house_counts.get(component, 0)) + 1
		var counts: Dictionary = house_counts if not house_counts.is_empty() else fallback_counts
		var best_component := -1
		var best_count := -1
		for component in counts:
			var count := int(counts[component])
			if (
				count > best_count
				or (count == best_count and int(component) < best_component)
				or best_component < 0
			):
				best_count = count
				best_component = int(component)
		settlement_component[settlement.id] = best_component
		var anchor: Vector2 = settlement.center
		var center_component := _component_at(map, component_of, Vector2i(settlement.center))
		if center_component != best_component:
			for candidate in map.buildings:
				if candidate.entrance.x < 0 or candidate.structure:
					continue
				var owner := map.nearest_settlement(
					Vector2(candidate.origin) + Vector2(candidate.size) * 0.5
				)
				if owner == null or owner.id != settlement.id:
					continue
				if _component_at(map, component_of, candidate.entrance) == best_component:
					anchor = map.tile_center(candidate.entrance)
					break
		settlement_anchor[settlement.id] = anchor

	for building in map.buildings:
		if building.structure:
			continue
		if building.type != &"house" and not building.is_workplace():
			continue
		var settlement := map.nearest_settlement(
			Vector2(building.origin) + Vector2(building.size) * 0.5
		)
		if settlement == null:
			continue
		var main_component := int(settlement_component.get(settlement.id, -1))
		if main_component < 0:
			continue
		var entrance_component := -1
		if building.entrance.x >= 0:
			entrance_component = _component_at(map, component_of, building.entrance)
		if entrance_component == main_component:
			continue
		var new_origin := _find_repair_site(
			map, settlement_anchor.get(settlement.id, settlement.center),
			building.size, component_of, main_component, building
		)
		if new_origin.x < 0:
			var connected_entrance := _connect_with_walls(
				map, building, component_of, main_component
			)
			if connected_entrance.x >= 0:
				building.entrance = connected_entrance
				moved += 1
			else:
				to_remove.append(building)
			continue
		map.relocate_building(building, new_origin)
		building.entrance = _find_entrance_in_component(
			map, building, component_of, main_component
		)
		moved += 1
	for building in to_remove:
		if building.type == &"house" or building.is_workplace():
			map.remove_building(building)
			moved += 1
	map.buildings_dirty = true
	return moved



func _connect_with_walls(
	map: WWWorldMap,
	building: WWBuilding,
	component_of: PackedInt32Array,
	main_component: int
) -> Vector2i:
	var start := Vector2i(-1, -1)
	var candidates: Array = []
	for x in range(building.origin.x - 1, building.origin.x + building.size.x + 1):
		candidates.append(Vector2i(x, building.origin.y - 1))
		candidates.append(Vector2i(x, building.origin.y + building.size.y))
	for y in range(building.origin.y, building.origin.y + building.size.y):
		candidates.append(Vector2i(building.origin.x - 1, y))
		candidates.append(Vector2i(building.origin.x + building.size.x, y))
	for tile in candidates:
		if map.is_walkable_tile(tile.x, tile.y):
			start = tile
			break
	if start.x < 0:
		return Vector2i(-1, -1)
	var visited := {start: true}
	var previous := {}
	var queue := [start]
	while not queue.is_empty():
		var tile: Vector2i = queue.pop_front()
		if tile != start and _component_at(map, component_of, tile) == main_component:
			var path_tile := tile
			while path_tile != start:
				if map.building_tiles.has(path_tile):
					var wall: WWBuilding = map.building_tiles[path_tile]
					if wall.type == &"wall":
						map.walkable[map.index(path_tile.x, path_tile.y)] = 1
						map.path_dirty[path_tile] = 1
						map.path_version += 1
				path_tile = previous.get(path_tile, start)
			return start
		for direction in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var next: Vector2i = tile + direction
			if visited.has(next) or not map.in_bounds(next.x, next.y):
				continue
			var occupant = map.building_tiles.get(next)
			if occupant != null and occupant.type != &"wall":
				continue
			if occupant == null and not map.is_walkable_tile(next.x, next.y):
				continue
			visited[next] = true
			previous[next] = tile
			queue.append(next)
	return Vector2i(-1, -1)


func _open_wall_as_gate(
	map: WWWorldMap, wall: WWBuilding, tile: Vector2i
) -> void:
	if wall == null or wall.type != &"wall":
		return
	wall.type = &"gate"
	wall.color = Color(0.70, 0.62, 0.38)
	wall.blocks_movement = false
	wall.max_health = 30.0
	wall.health = 30.0
	wall.entrance = tile
	map.walkable[map.index(tile.x, tile.y)] = 1
	map.path_dirty[tile] = 1
	map.path_version += 1


func _component_at(
	map: WWWorldMap, component_of: PackedInt32Array, tile: Vector2i
) -> int:
	if not map.in_bounds(tile.x, tile.y):
		return -1
	var index := map.index(tile.x, tile.y)
	if index < 0 or index >= component_of.size():
		return -1
	return component_of[index]


func _find_repair_site(
	map: WWWorldMap,
	center: Vector2,
	size: Vector2i,
	component_of: PackedInt32Array,
	main_component: int,
	source: WWBuilding = null
) -> Vector2i:
	var base := Vector2i(center) - Vector2i(size.x / 2, size.y / 2)
	var max_radius := 60
	for radius in range(0, max_radius):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if radius > 0 and maxi(absi(ox), absi(oy)) != radius:
					continue
				var origin := base + Vector2i(ox, oy)
				if not _repair_site_free(map, origin, size, source):
					continue
				if _find_entrance_in_component(
					map,
					WWBuilding.new(&"house", origin, size),
					component_of,
					main_component
				).x >= 0:
					return origin
	return Vector2i(-1, -1)


func _repair_site_free(map: WWWorldMap, origin: Vector2i, size: Vector2i, source: WWBuilding = null) -> bool:
	if origin.x < 1 or origin.y < 1:
		return false
	if origin.x + size.x >= map.size.x - 1 or origin.y + size.y >= map.size.y - 1:
		return false
	for y in size.y:
		for x in size.x:
			var tile := Vector2i(origin.x + x, origin.y + y)
			if not map.is_walkable_tile(tile.x, tile.y):
				return false
			if map.building_tiles.has(tile) or map.has_resource(tile):
				return false
	return true


func _find_entrance_in_component(
	map: WWWorldMap,
	building: WWBuilding,
	component_of: PackedInt32Array,
	main_component: int
) -> Vector2i:
	var candidates: Array = []
	for x in range(building.origin.x - 1, building.origin.x + building.size.x + 1):
		candidates.append(Vector2i(x, building.origin.y - 1))
		candidates.append(Vector2i(x, building.origin.y + building.size.y))
	for y in range(building.origin.y, building.origin.y + building.size.y):
		candidates.append(Vector2i(building.origin.x - 1, y))
		candidates.append(Vector2i(building.origin.x + building.size.x, y))
	for tile in candidates:
		if not map.is_walkable_tile(tile.x, tile.y):
			continue
		if _component_at(map, component_of, tile) == main_component:
			return tile
	return Vector2i(-1, -1)

func _walkable_components(map: WWWorldMap) -> PackedInt32Array:
	var component_of := PackedInt32Array()
	component_of.resize(map.size.x * map.size.y)
	component_of.fill(-1)
	var next_component := 0
	for y in map.size.y:
		for x in map.size.x:
			if not map.is_walkable_tile(x, y):
				continue
			var index := map.index(x, y)
			if component_of[index] >= 0:
				continue
			var queue := [Vector2i(x, y)]
			component_of[index] = next_component
			while not queue.is_empty():
				var tile: Vector2i = queue.pop_back()
				for direction in [
					Vector2i(1, 0), Vector2i(-1, 0),
					Vector2i(0, 1), Vector2i(0, -1),
				]:
					var neighbor: Vector2i = tile + direction
					if not map.in_bounds(neighbor.x, neighbor.y):
						continue
					var neighbor_index := map.index(neighbor.x, neighbor.y)
					if component_of[neighbor_index] >= 0:
						continue
					if not map.is_walkable_tile(neighbor.x, neighbor.y):
						continue
					component_of[neighbor_index] = next_component
					queue.append(neighbor)
			next_component += 1
	return component_of


func _flood_walkable(map: WWWorldMap, start: Vector2i) -> Dictionary:
	var visited := {start: true}
	var queue := [start]
	while not queue.is_empty():
		var tile: Vector2i = queue.pop_back()
		for direction in [
			Vector2i(1, 0), Vector2i(-1, 0),
			Vector2i(0, 1), Vector2i(0, -1),
		]:
			var next: Vector2i = tile + direction
			if visited.has(next):
				continue
			if not map.is_walkable_tile(next.x, next.y):
				continue
			visited[next] = true
			queue.append(next)
	return visited


func _assign_settlements(map: WWWorldMap) -> void:
	if map.settlements.is_empty():
		return
	for settlement in map.settlements:
		settlement.building_ids.clear()
		settlement.structure_ids.clear()
		settlement.poi_tiles.clear()
		var center_tile := Vector2i(settlement.center)
		if map.is_walkable_tile(center_tile.x, center_tile.y):
			settlement.poi_tiles.append(center_tile)
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		var settlement := map.nearest_settlement(
			Vector2(building.origin) + Vector2(building.size) * 0.5
		)
		if settlement == null:
			continue
		building.settlement_id = settlement.id
		if building.structure:
			settlement.structure_ids.append(i)
		else:
			settlement.building_ids.append(i)
		if building.entrance.x >= 0:
			settlement.poi_tiles.append(building.entrance)
	for settlement in map.settlements:
		var min_x := maxi(0, int(settlement.center.x - settlement.radius))
		var max_x := mini(map.size.x - 1, int(settlement.center.x + settlement.radius))
		var min_y := maxi(0, int(settlement.center.y - settlement.radius))
		var max_y := mini(map.size.y - 1, int(settlement.center.y + settlement.radius))
		for y in range(min_y, max_y + 1):
			for x in range(min_x, max_x + 1):
				if not map.is_road(x, y):
					continue
				var tile := Vector2i(x, y)
				if settlement.center.distance_to(map.tile_center(tile)) > settlement.radius:
					continue
				settlement.poi_tiles.append(tile)


func _nearest_walkable(map: WWWorldMap, target: Vector2) -> Vector2i:
	var base := Vector2i(target)
	if map.is_walkable_tile(base.x, base.y):
		return base
	for radius in range(1, 64):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if absi(ox) != radius and absi(oy) != radius:
					continue
				var tile := base + Vector2i(ox, oy)
				if map.is_walkable_tile(tile.x, tile.y):
					return tile
	return Vector2i(-1, -1)


func _assign_entrances(map: WWWorldMap) -> void:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.entrance.x < 0:
			building.entrance = _find_entrance(map, building)


func _find_entrance(map: WWWorldMap, building: WWBuilding) -> Vector2i:
	var candidates: Array = []
	for x in range(building.origin.x - 1, building.origin.x + building.size.x + 1):
		candidates.append(Vector2i(x, building.origin.y - 1))
		candidates.append(Vector2i(x, building.origin.y + building.size.y))
	for y in range(building.origin.y, building.origin.y + building.size.y):
		candidates.append(Vector2i(building.origin.x - 1, y))
		candidates.append(Vector2i(building.origin.x + building.size.x, y))
	for i in candidates.size():
		var tile: Vector2i = candidates[i]
		if map.is_walkable_tile(tile.x, tile.y):
			return tile
	return Vector2i(-1, -1)
