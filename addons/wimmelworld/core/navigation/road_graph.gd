class_name WWRoadGraph
extends RefCounted

## A* over the road network. Off-road entry/exit segments are supplied by the
## normal pathfinder, while the long-distance route prefers built roads.

var map: WWWorldMap
var _astar := AStarGrid2D.new()
var _version := -1
var _route_cache: Dictionary = {}
var _route_road_version := -1
var _route_buildings_version := -1
var _route_path_version := -1
var debug_route_cache_clears := 0
var debug_route_cache_size_clears := 0
var debug_route_cache_clear_total := 0


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func clear_route_cache() -> void:
	_route_cache.clear()
	_route_road_version = -1
	_route_buildings_version = -1
	_route_path_version = -1


func ensure_current() -> void:
	if _version == map.road_version:
		return
	if _version < 0:
		_astar.region = Rect2i(Vector2i.ZERO, map.size)
		_astar.cell_size = Vector2.ONE
		_astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
		_astar.update()
		_astar.fill_solid_region(Rect2i(Vector2i.ZERO, map.size), true)
		for y in map.size.y:
			for x in map.size.x:
				if not map.is_road(x, y):
					continue
				var tile := Vector2i(x, y)
				_astar.set_point_solid(tile, false)
				_astar.set_point_weight_scale(tile, map.get_travel_cost(x, y))
	else:
		for tile in map.road_dirty:
			if map.is_road(tile.x, tile.y):
				_astar.set_point_solid(tile, false)
				_astar.set_point_weight_scale(tile, map.get_travel_cost(tile.x, tile.y))
			elif map.is_walkable_tile(tile.x, tile.y):
				_astar.set_point_solid(tile, true)
	_version = map.road_version
	map.road_dirty.clear()


func nearest_road_tile(tile: Vector2i, max_radius: int = 18) -> Vector2i:
	if map.is_road(tile.x, tile.y):
		return tile
	var best := Vector2i(-1, -1)
	var best_distance := INF
	for radius in range(1, max_radius + 1):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				var candidate := tile + Vector2i(ox, oy)
				if not map.is_road(candidate.x, candidate.y):
					continue
				var distance := float(ox * ox + oy * oy)
				if distance < best_distance:
					best_distance = distance
					best = candidate
		if best.x >= 0:
			return best
	return best


func find_route(
	from_pos: Vector2,
	to_pos: Vector2,
	pathfinder: WWPathfinder
) -> PackedVector2Array:
	ensure_current()
	var previous_context: StringName = pathfinder.debug_context
	if previous_context == &"unknown":
		pathfinder.debug_context = &"road_graph:route"
	var from_tile := map.world_to_tile(from_pos)
	var to_tile := map.world_to_tile(to_pos)
	if (
		_route_road_version != map.road_version
		or _route_buildings_version != map.buildings_version
		or _route_path_version != map.path_version
	):
		debug_route_cache_clears += 1
		debug_route_cache_clear_total += 1
		_route_cache.clear()
		_route_road_version = map.road_version
		_route_buildings_version = map.buildings_version
		_route_path_version = map.path_version
	var cache_key := Vector4i(from_tile.x, from_tile.y, to_tile.x, to_tile.y)
	if _route_cache.has(cache_key):
		pathfinder.debug_context = previous_context
		return _route_cache[cache_key]
	var entry := nearest_road_tile(from_tile)
	var exit := nearest_road_tile(to_tile)
	if entry.x < 0 or exit.x < 0:
		var fallback := pathfinder.find_path(from_tile, to_tile)
		pathfinder.debug_context = previous_context
		return fallback

	var road_cells := _astar.get_id_path(entry, exit)
	if road_cells.is_empty():
		var fallback := pathfinder.find_path(from_tile, to_tile)
		pathfinder.debug_context = previous_context
		return fallback

	var result := PackedVector2Array()
	var prefix := pathfinder.find_path(from_tile, entry)
	_append_unique(result, prefix)
	for cell in road_cells:
		_append_point(result, map.tile_center(cell))
	var suffix := pathfinder.find_path(exit, to_tile)
	_append_unique(result, suffix)
	if result.size() <= 1:
		var fallback := pathfinder.find_path(from_tile, to_tile)
		pathfinder.debug_context = previous_context
		return fallback
	if _route_cache.size() >= 2048:
		debug_route_cache_size_clears += 1
		debug_route_cache_clear_total += 1
		_route_cache.clear()
	_route_cache[cache_key] = result
	pathfinder.debug_context = previous_context
	return result


func _append_unique(target: PackedVector2Array, points: PackedVector2Array) -> void:
	for point in points:
		_append_point(target, point)


func _append_point(target: PackedVector2Array, point: Vector2) -> void:
	if target.is_empty() or target[target.size() - 1].distance_to(point) > 0.01:
		target.append(point)
