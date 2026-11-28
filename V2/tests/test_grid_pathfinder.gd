extends Node


const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_free_grid()
	_test_cache_repeat_and_copy()
	_test_wall_with_gap()
	_test_unreachable_and_invalid()
	_test_version_invalidation()
	_test_building_version_invalidation()
	_test_road_version_invalidation()
	_test_restore_version_invalidation()
	_test_fifo_eviction()
	_test_start_equals_goal()
	_test_pure_no_side_state()
	_test_cache_statistics()

	if _failures.is_empty():
		print("V2_GRID_PATHFINDER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_GRID_PATHFINDER_TESTS_FAILED: " + failure)
		print("V2_GRID_PATHFINDER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_map(width: int, height: int, walkable: bool = true):
	return WorldMapScript.new(width, height, walkable)


func _is_contiguous(path: Array) -> bool:
	for i in range(path.size() - 1):
		var a: Vector2i = path[i]
		var b: Vector2i = path[i + 1]
		if abs(a.x - b.x) + abs(a.y - b.y) != 1:
			return false
	return true


func _contains(path: Array, cell: Vector2i) -> bool:
	for entry in path:
		if entry == cell:
			return true
	return false


func _test_free_grid() -> void:
	var map = _new_map(16, 16)
	var pathfinder = GridPathfinderScript.new(map)
	var path: Array = pathfinder.find_path(Vector2i(0, 0), Vector2i(10, 10))

	_check_eq(path.size(), 21, "free grid path length includes start and goal")
	_check_eq(path[0], Vector2i(0, 0), "free grid path starts at start")
	_check_eq(path[path.size() - 1], Vector2i(10, 10), "free grid path ends at goal")
	_check(_is_contiguous(path), "free grid path is 4-neighbour contiguous")
	_check_eq(path.size() - 1, 20, "free grid path costs 20 uniform steps")


func _test_cache_repeat_and_copy() -> void:
	var map = _new_map(8, 8)
	var pathfinder = GridPathfinderScript.new(map)
	var start := Vector2i(1, 1)
	var goal := Vector2i(6, 4)

	var first: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), 1, "first search is a cache miss")
	_check_eq(pathfinder.hit_count(), 0, "first search has no hit")

	var second: Array = pathfinder.find_path(start, goal)
	_check_eq(second, first, "repeated search returns the identical path")
	_check_eq(pathfinder.hit_count(), 1, "repeated search counts as cache hit")
	_check_eq(pathfinder.miss_count(), 1, "repeated search does not add a miss")

	var expected: Array = second.duplicate()
	second.clear()
	second.append(Vector2i(99, 99))
	var third: Array = pathfinder.find_path(start, goal)
	_check_eq(third, expected, "mutating a returned path does not alter the cache")
	_check_eq(pathfinder.size(), 1, "cache holds exactly one entry")


func _test_wall_with_gap() -> void:
	var map = _new_map(7, 7)
	for y in range(7):
		if y != 5:
			map.set_walkable(3, y, false)

	var pathfinder = GridPathfinderScript.new(map)
	var path: Array = pathfinder.find_path(Vector2i(0, 0), Vector2i(6, 0))

	_check(path.size() > 0, "wall with gap has a path")
	_check(_is_contiguous(path), "gap path is contiguous")
	_check(_contains(path, Vector2i(3, 5)), "gap path crosses at the opening")
	for cell in path:
		_check(map.is_walkable(cell.x, cell.y), "gap path avoids blocked cell %s" % str(cell))


func _test_unreachable_and_invalid() -> void:
	var enclosed = _new_map(7, 7)
	for cell in [Vector2i(5, 4), Vector2i(4, 5), Vector2i(6, 5), Vector2i(5, 6)]:
		enclosed.set_walkable(cell.x, cell.y, false)
	var enclosed_pathfinder = GridPathfinderScript.new(enclosed)
	_check_eq(
		enclosed_pathfinder.find_path(Vector2i(0, 0), Vector2i(5, 5)),
		[],
		"enclosed goal returns an empty path"
	)

	var blocked_start = _new_map(5, 5)
	blocked_start.set_walkable(0, 0, false)
	_check_eq(
		GridPathfinderScript.new(blocked_start).find_path(Vector2i(0, 0), Vector2i(4, 4)),
		[],
		"blocked start returns an empty path"
	)

	var blocked_goal = _new_map(5, 5)
	blocked_goal.set_walkable(4, 4, false)
	_check_eq(
		GridPathfinderScript.new(blocked_goal).find_path(Vector2i(0, 0), Vector2i(4, 4)),
		[],
		"blocked goal returns an empty path"
	)

	var open_map = _new_map(5, 5)
	var out_of_bounds = GridPathfinderScript.new(open_map)
	_check_eq(
		out_of_bounds.find_path(Vector2i(-1, 0), Vector2i(4, 4)),
		[],
		"out-of-bounds start returns an empty path"
	)
	_check_eq(
		out_of_bounds.find_path(Vector2i(0, 0), Vector2i(5, 4)),
		[],
		"out-of-bounds goal returns an empty path"
	)


func _test_version_invalidation() -> void:
	var map = _new_map(5, 3)
	var pathfinder = GridPathfinderScript.new(map)
	var start := Vector2i(0, 1)
	var goal := Vector2i(4, 1)

	var first: Array = pathfinder.find_path(start, goal)
	_check_eq(first.size(), 5, "direct corridor path before blocking")
	_check_eq(pathfinder.size(), 1, "cache populated before version change")

	map.set_walkable(2, 1, false)
	var version_after: int = map.map_version()
	_check_eq(version_after, 1, "blocking bumps the map version")

	var second: Array = pathfinder.find_path(start, goal)
	_check(second.size() > 0, "detour path exists after blocking")
	_check_eq(pathfinder.size(), 1, "cache is discarded on version change")
	_check(not _contains(second, Vector2i(2, 1)), "new path avoids the new blockage")
	_check(_is_contiguous(second), "new path is contiguous")
	_check(str(first) != str(second), "version change produces a different path")

	var third: Array = pathfinder.find_path(start, goal)
	_check_eq(third, second, "new version result is cached deterministically")
	_check_eq(pathfinder.hit_count(), 1, "new version result becomes a cache hit")


func _test_building_version_invalidation() -> void:
	var map = _new_map(6, 4)
	var pathfinder = GridPathfinderScript.new(map)
	var start := Vector2i(0, 0)
	var goal := Vector2i(5, 3)

	var first: Array = pathfinder.find_path(start, goal)
	_check_eq(first.size(), 9, "building test baseline path length")
	_check_eq(pathfinder.size(), 1, "cache populated before building change")
	_check_eq(pathfinder.miss_count(), 1, "baseline query is a miss")

	var hits_before_repeat: int = pathfinder.hit_count()
	var repeat: Array = pathfinder.find_path(start, goal)
	_check_eq(repeat, first, "repeat query matches baseline path")
	_check_eq(pathfinder.hit_count(), hits_before_repeat + 1, "repeat query is a hit before building change")

	var building_id: int = map.add_building({"type": "hut"})
	_check_eq(map.building_version(), 1, "adding a building bumps building version")

	var misses_before_add: int = pathfinder.miss_count()
	var after_add: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_add + 1, "building add invalidates cache with a miss")
	_check_eq(pathfinder.size(), 1, "cache size after building add matches the single key")
	_check_eq(after_add, first, "path is unchanged because buildings do not alter walkability")
	for cell in after_add:
		_check(map.is_walkable(cell.x, cell.y), "path after building add stays on walkable cells")

	var hits_before_remove: int = pathfinder.hit_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.hit_count(), hits_before_remove + 1, "query after building add becomes a hit")

	var version_before_remove: int = map.building_version()
	_check(map.remove_building(building_id), "building removal succeeds")
	_check(map.building_version() > version_before_remove, "removing a building bumps building version")

	var misses_before_remove: int = pathfinder.miss_count()
	var after_remove: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_remove + 1, "building removal invalidates cache with a miss")
	_check_eq(pathfinder.size(), 1, "cache size after building removal matches the single key")
	_check_eq(after_remove, first, "path remains correct after building removal")
	_check_eq(map.map_version(), 0, "building changes do not alter the map version")


func _test_road_version_invalidation() -> void:
	var map = _new_map(6, 4)
	var pathfinder = GridPathfinderScript.new(map)
	var start := Vector2i(0, 0)
	var goal := Vector2i(5, 3)

	var baseline: Array = pathfinder.find_path(start, goal)
	_check_eq(baseline.size(), 9, "road test baseline path length")
	_check_eq(pathfinder.size(), 1, "cache populated before road change")
	_check_eq(pathfinder.miss_count(), 1, "baseline query is a miss")

	var hits_before_add: int = pathfinder.hit_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.hit_count(), hits_before_add + 1, "repeat query is a hit before road add")

	var road_id: int = map.add_road({"kind": "street", "from": start, "to": goal})
	_check_eq(map.road_version(), 1, "adding a road bumps road version")

	var misses_before_add: int = pathfinder.miss_count()
	var after_add: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_add + 1, "road add invalidates cache with a miss")
	_check_eq(pathfinder.size(), 1, "cache size after road add matches the single key")
	_check_eq(after_add, baseline, "path is unchanged because roads do not alter walkability")
	for cell in after_add:
		_check(map.is_walkable(cell.x, cell.y), "path after road add stays on walkable cells")

	var hits_before_remove: int = pathfinder.hit_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.hit_count(), hits_before_remove + 1, "query after road add becomes a hit")

	var version_before_remove: int = map.road_version()
	_check(map.remove_road(road_id), "road removal succeeds")
	_check(map.road_version() > version_before_remove, "removing a road bumps road version")

	var misses_before_remove: int = pathfinder.miss_count()
	var after_remove: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_remove + 1, "road removal invalidates cache with a miss")
	_check_eq(pathfinder.size(), 1, "cache size after road removal matches the single key")
	_check_eq(after_remove, baseline, "path remains correct after road removal")
	_check_eq(map.map_version(), 0, "road changes do not alter the map version")
	_check_eq(map.building_version(), 0, "road changes do not alter the building version")


func _test_restore_version_invalidation() -> void:
	var map = _new_map(6, 4)
	var pathfinder = GridPathfinderScript.new(map)
	var start := Vector2i(0, 0)
	var goal := Vector2i(5, 3)
	var baseline: Array = pathfinder.find_path(start, goal)
	_check_eq(pathfinder.size(), 1, "restore test baseline cached")

	var snapshot: Dictionary = map.get_state()
	var restored = WorldMapScript.new(1, 1, false)
	_check(restored.set_state(snapshot), "restore test snapshot accepted")

	var restored_pathfinder = GridPathfinderScript.new(restored)
	var restored_path: Array = restored_pathfinder.find_path(start, goal)
	_check_eq(restored_path, baseline, "restored map yields the same path")

	map.add_building({"kind": "hut"})
	var misses_before_build: int = pathfinder.miss_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_build + 1, "changed building version clears cache")
	_check_eq(pathfinder.size(), 1, "cache rebuilt after building version change")

	map.add_road({"kind": "street"})
	var misses_before_road: int = pathfinder.miss_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_road + 1, "changed road version clears cache")
	_check_eq(pathfinder.size(), 1, "cache rebuilt after road version change")

	map.set_walkable(2, 1, false)
	var misses_before_map: int = pathfinder.miss_count()
	pathfinder.find_path(start, goal)
	_check_eq(pathfinder.miss_count(), misses_before_map + 1, "changed map version clears cache")
	_check_eq(pathfinder.size(), 1, "cache rebuilt after map version change")


func _test_fifo_eviction() -> void:
	var map = _new_map(10, 10)
	var pathfinder = GridPathfinderScript.new(map, 2)
	var start := Vector2i(0, 0)

	pathfinder.find_path(start, Vector2i(1, 0))
	pathfinder.find_path(start, Vector2i(2, 0))
	pathfinder.find_path(start, Vector2i(3, 0))
	_check_eq(pathfinder.size(), 2, "cache size stays at explicit maximum")

	var misses_before: int = pathfinder.miss_count()
	pathfinder.find_path(start, Vector2i(1, 0))
	_check_eq(pathfinder.miss_count(), misses_before + 1, "oldest entry was evicted first")
	_check_eq(pathfinder.size(), 2, "evicted query keeps cache bounded")

	var hits_before: int = pathfinder.hit_count()
	pathfinder.find_path(start, Vector2i(3, 0))
	_check_eq(pathfinder.hit_count(), hits_before + 1, "newer entry is still cached")
	_check_eq(pathfinder.size(), 2, "hit leaves cache size unchanged")

	var hits_after: int = pathfinder.hit_count()
	pathfinder.find_path(start, Vector2i(2, 0))
	_check_eq(pathfinder.hit_count(), hits_after, "second entry was evicted deterministically")


func _test_start_equals_goal() -> void:
	var map = _new_map(4, 4)
	var pathfinder = GridPathfinderScript.new(map)
	var path: Array = pathfinder.find_path(Vector2i(2, 2), Vector2i(2, 2))
	_check_eq(path, [Vector2i(2, 2)], "start equals goal returns just the start")
	_check_eq(pathfinder.size(), 1, "start equals goal result is cached")

	var again: Array = pathfinder.find_path(Vector2i(2, 2), Vector2i(2, 2))
	_check_eq(again, [Vector2i(2, 2)], "start equals goal cached result is identical")
	_check_eq(pathfinder.hit_count(), 1, "start equals goal cached result counts as hit")


func _test_pure_no_side_state() -> void:
	var kernel = KernelScript.new(424242)
	var before: Dictionary = kernel.rng_streams().get_state()

	var map = _new_map(12, 12)
	map.set_walkable(6, 6, false)
	var version_before: int = map.map_version()

	var first_pathfinder = GridPathfinderScript.new(map)
	var first: Array = first_pathfinder.find_path(Vector2i(0, 0), Vector2i(11, 11))
	var second_pathfinder = GridPathfinderScript.new(map)
	var second: Array = second_pathfinder.find_path(Vector2i(0, 0), Vector2i(11, 11))

	_check_eq(first, second, "independent pathfinders yield identical paths")
	_check_eq(map.map_version(), version_before, "pathfinding does not mutate the map")

	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _test_cache_statistics() -> void:
	var map = _new_map(6, 6)
	var pathfinder = GridPathfinderScript.new(map)
	_check_eq(pathfinder.hit_count(), 0, "hit count starts at zero")
	_check_eq(pathfinder.miss_count(), 0, "miss count starts at zero")
	_check_eq(pathfinder.size(), 0, "cache size starts at zero")

	pathfinder.find_path(Vector2i(0, 0), Vector2i(1, 0))
	pathfinder.find_path(Vector2i(0, 0), Vector2i(1, 0))
	pathfinder.find_path(Vector2i(0, 0), Vector2i(0, 1))
	_check_eq(pathfinder.hit_count(), 1, "statistics count one hit")
	_check_eq(pathfinder.miss_count(), 2, "statistics count two misses")
	_check_eq(pathfinder.size(), 2, "statistics cache size matches entries")

	pathfinder.reset_statistics()
	_check_eq(pathfinder.hit_count(), 0, "statistics reset clears hits")
	_check_eq(pathfinder.miss_count(), 0, "statistics reset clears misses")
	_check_eq(pathfinder.size(), 2, "statistics reset preserves the cache")

	pathfinder.clear()
	_check_eq(pathfinder.size(), 0, "clear empties the cache")
	_check_eq(pathfinder.hit_count(), 0, "clear leaves hits untouched")
	pathfinder.find_path(Vector2i(0, 0), Vector2i(1, 0))
	_check_eq(pathfinder.miss_count(), 1, "cleared cache reports a miss")
