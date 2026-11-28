class_name WWPathfinder
extends RefCounted

## A* wrapper over the walkable grid. Paths are returned as continuous world
## positions (tile centers) so agents move freely instead of snapping.

var map: WWWorldMap
var _astar := AStarGrid2D.new()
var _path_cache: Dictionary = {}
var _cache_buildings_version := -1
var _cache_road_version := -1
var _cache_path_version := -1
var _components: PackedInt32Array
var _components_version := -1
var _components_buildings_version := -1
var _astar_path_version := -1
var debug_enabled := true
var debug_calls := 0
var debug_cache_hits := 0
var debug_usec := 0
var debug_direct_calls := 0
var debug_waypoint_calls := 0
var debug_context := &"unknown"
var debug_calls_by_context: Dictionary = {}
var debug_hits_by_context: Dictionary = {}
var debug_misses_by_context: Dictionary = {}
var debug_usec_by_context: Dictionary = {}
var debug_direct_by_context: Dictionary = {}
var debug_cache_invalidations := 0
var debug_cache_size_clears := 0
var debug_cache_clear_total := 0
var debug_points_by_context: Dictionary = {}
var debug_length_by_context: Dictionary = {}
const DIRECT_PATH_MAX_DISTANCE := 64
const DIRECT_PATH_MAX_COST := 1.2


func reset_debug_stats() -> void:
	debug_calls = 0
	debug_cache_hits = 0
	debug_usec = 0
	debug_direct_calls = 0
	debug_waypoint_calls = 0
	debug_calls_by_context.clear()
	debug_hits_by_context.clear()
	debug_misses_by_context.clear()
	debug_usec_by_context.clear()
	debug_direct_by_context.clear()
	debug_cache_invalidations = 0
	debug_cache_size_clears = 0
	debug_cache_clear_total = 0
	debug_usec_by_context.clear()
	debug_points_by_context.clear()
	debug_length_by_context.clear()


func _init(p_map: WWWorldMap) -> void:
	map = p_map
	rebuild()


func clear_caches() -> void:
	_path_cache.clear()
	_components_version = -1
	_components_buildings_version = -1
	_astar_path_version = -1
	_cache_buildings_version = -1
	_cache_road_version = -1
	_cache_path_version = -1


func rebuild() -> void:
	_astar.region = Rect2i(Vector2i.ZERO, map.size)
	_astar.cell_size = Vector2.ONE
	_astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_astar.update()

	for y in map.size.y:
		for x in map.size.x:
			var tile := Vector2i(x, y)
			if not map.is_walkable_tile(x, y):
				_astar.set_point_solid(tile, true)
			else:
				_astar.set_point_weight_scale(tile, map.get_travel_cost(x, y))
	_astar_path_version = map.path_version
	map.path_dirty.clear()


## Call when a tile's cost changed, e.g. when a trodden path forms.
func update_tile(tile: Vector2i) -> void:
	if not map.in_bounds(tile.x, tile.y):
		return
	if not map.is_walkable_tile(tile.x, tile.y):
		_astar.set_point_solid(tile, true)
		return
	_astar.set_point_solid(tile, false)
	_astar.set_point_weight_scale(tile, map.get_travel_cost(tile.x, tile.y))


func is_walkable(tile: Vector2i) -> bool:
	return map.is_walkable_tile(tile.x, tile.y)


func find_path(from_tile: Vector2i, to_tile: Vector2i) -> PackedVector2Array:
	var call_started := Time.get_ticks_usec() if debug_enabled else 0
	if debug_enabled:
		debug_calls += 1
		debug_calls_by_context[debug_context] = int(debug_calls_by_context.get(debug_context, 0)) + 1
	var points := PackedVector2Array()
	if not is_walkable(from_tile) or not is_walkable(to_tile):
		_finish_path(call_started)
		return points

	if (
		_cache_buildings_version != map.buildings_version
		or _cache_road_version != map.road_version
		or _cache_path_version != map.path_version
	):
		if debug_enabled:
			debug_cache_invalidations += 1
			debug_cache_clear_total += 1
		_path_cache.clear()
		_cache_buildings_version = map.buildings_version
		_cache_road_version = map.road_version
		_cache_path_version = map.path_version
	var cache_key := Vector4i(from_tile.x, from_tile.y, to_tile.x, to_tile.y)
	if _path_cache.has(cache_key):
		if debug_enabled:
			debug_cache_hits += 1
			debug_hits_by_context[debug_context] = int(debug_hits_by_context.get(debug_context, 0)) + 1
		var cached: PackedVector2Array = _path_cache[cache_key]
		_record_path_metrics(cached)
		_finish_path(call_started)
		return cached

	var direct := _direct_path(from_tile, to_tile)
	if not direct.is_empty():
		if debug_enabled:
			debug_direct_calls += 1
			debug_direct_by_context[debug_context] = int(debug_direct_by_context.get(debug_context, 0)) + 1
		if _path_cache.size() >= 16384:
			if debug_enabled:
				debug_cache_size_clears += 1
				debug_cache_clear_total += 1
			_path_cache.clear()
		_path_cache[cache_key] = direct
		_record_path_metrics(direct)
		_finish_path(call_started)
		return direct

	if debug_enabled:
		debug_misses_by_context[debug_context] = int(debug_misses_by_context.get(debug_context, 0)) + 1
	if not _tiles_connected(from_tile, to_tile):
		if _path_cache.size() >= 16384:
			if debug_enabled:
				debug_cache_size_clears += 1
				debug_cache_clear_total += 1
			_path_cache.clear()
		_path_cache[cache_key] = PackedVector2Array()
		_finish_path(call_started)
		return PackedVector2Array()
	_sync_astar()
	var cells := _astar.get_id_path(from_tile, to_tile)
	for cell in cells:
		points.append(map.tile_center(cell))
	if _path_cache.size() >= 16384:
		debug_cache_size_clears += 1
		debug_cache_clear_total += 1
		_path_cache.clear()
	_path_cache[cache_key] = points
	_record_path_metrics(points)
	_finish_path(call_started)
	return points


func are_connected(from_tile: Vector2i, to_tile: Vector2i) -> bool:
	return _tiles_connected(from_tile, to_tile)


func component_id(tile: Vector2i) -> int:
	_ensure_components()
	if not map.in_bounds(tile.x, tile.y):
		return -1
	var index := tile.y * map.size.x + tile.x
	if index < 0 or index >= _components.size():
		return -1
	return _components[index]


func _sync_astar() -> void:
	if _astar_path_version == map.path_version:
		return
	for tile in map.path_dirty:
		update_tile(tile)
	map.path_dirty.clear()
	_astar_path_version = map.path_version


func _tiles_connected(from_tile: Vector2i, to_tile: Vector2i) -> bool:
	_ensure_components()
	var from_index := from_tile.y * map.size.x + from_tile.x
	var to_index := to_tile.y * map.size.x + to_tile.x
	if from_index < 0 or to_index < 0 or from_index >= _components.size() or to_index >= _components.size():
		return false
	var from_component := _components[from_index]
	var to_component := _components[to_index]
	return from_component >= 0 and from_component == to_component


func _ensure_components() -> void:
	if _components_version == map.path_version and _components_buildings_version == map.buildings_version:
		return
	var tile_count := map.size.x * map.size.y
	_components.resize(tile_count)
	_components.fill(-1)
	var next_component := 0
	var queue := PackedInt32Array()
	for start_index in tile_count:
		if _components[start_index] >= 0:
			continue
		var start_x := start_index % map.size.x
		var start_y := start_index / map.size.x
		if not map.is_walkable_tile(start_x, start_y):
			continue
		_components[start_index] = next_component
		queue.append(start_index)
		var head := 0
		while head < queue.size():
			var index := queue[head]
			head += 1
			var x := index % map.size.x
			var y := index / map.size.x
			for offset in [Vector2i(-1, 0), Vector2i(1, 0), Vector2i(0, -1), Vector2i(0, 1), Vector2i(-1, -1), Vector2i(1, -1), Vector2i(-1, 1), Vector2i(1, 1)]:
				var nx: int = x + offset.x
				var ny: int = y + offset.y
				if nx < 0 or ny < 0 or nx >= map.size.x or ny >= map.size.y:
					continue
				if offset.x != 0 and offset.y != 0:
					if not map.is_walkable_tile(x + offset.x, y) or not map.is_walkable_tile(x, y + offset.y):
						continue
				var neighbor_index := ny * map.size.x + nx
				if _components[neighbor_index] >= 0:
					continue
				if not map.is_walkable_tile(nx, ny):
					continue
				_components[neighbor_index] = next_component
				queue.append(neighbor_index)
		next_component += 1
		queue.clear()
	_components_version = map.path_version
	_components_buildings_version = map.buildings_version


func _direct_path(from_tile: Vector2i, to_tile: Vector2i) -> PackedVector2Array:
	var dx := to_tile.x - from_tile.x
	var dy := to_tile.y - from_tile.y
	var steps := maxi(absi(dx), absi(dy))
	if steps <= 0 or steps > DIRECT_PATH_MAX_DISTANCE:
		return PackedVector2Array()
	var points := PackedVector2Array()
	var previous := from_tile
	for i in steps + 1:
		var ratio := float(i) / float(steps)
		var tile := Vector2i(
			int(round(lerpf(float(from_tile.x), float(to_tile.x), ratio))),
			int(round(lerpf(float(from_tile.y), float(to_tile.y), ratio)))
		)
		if i > 0 and tile.x != previous.x and tile.y != previous.y:
			if (
				not map.is_walkable_tile(previous.x, tile.y)
				or not map.is_walkable_tile(tile.x, previous.y)
			):
				return PackedVector2Array()
		if not map.is_walkable_tile(tile.x, tile.y):
			return PackedVector2Array()
		if map.get_travel_cost(tile.x, tile.y) > DIRECT_PATH_MAX_COST:
			return PackedVector2Array()
		points.append(map.tile_center(tile))
		previous = tile
	return points


func _finish_path(started: int) -> void:
	if not debug_enabled:
		return
	var elapsed := Time.get_ticks_usec() - started
	debug_usec += elapsed
	debug_usec_by_context[debug_context] = int(debug_usec_by_context.get(debug_context, 0)) + elapsed


func _record_path_metrics(points: PackedVector2Array) -> void:
	if not debug_enabled:
		return
	var length := 0.0
	for i in range(1, points.size()):
		length += points[i - 1].distance_to(points[i])
	debug_points_by_context[debug_context] = int(debug_points_by_context.get(debug_context, 0)) + points.size()
	debug_length_by_context[debug_context] = float(debug_length_by_context.get(debug_context, 0.0)) + length


func find_clear_path(from_tile: Vector2i, to_tile: Vector2i) -> PackedVector2Array:
	var call_started := Time.get_ticks_usec() if debug_enabled else 0
	if debug_enabled:
		debug_calls += 1
		debug_calls_by_context[debug_context] = int(debug_calls_by_context.get(debug_context, 0)) + 1
		if debug_enabled:
			debug_direct_calls += 1
			debug_direct_by_context[debug_context] = int(debug_direct_by_context.get(debug_context, 0)) + 1
	var points := _direct_path(from_tile, to_tile)
	if debug_enabled:
		if points.size() > 1:
			_record_path_metrics(points)
		_finish_path(call_started)
	return points


func find_path_world(from_pos: Vector2, to_pos: Vector2) -> PackedVector2Array:
	return find_path(map.world_to_tile(from_pos), map.world_to_tile(to_pos))
