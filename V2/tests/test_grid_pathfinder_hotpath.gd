extends Node

## Index-array hotpath equivalence test for GridPathfinder (V2-503 hint).
##
## The previous dictionary-based search is not kept in parallel. Instead this
## test pins the deterministic result contract:
## - fixed obstacle-rich 24x24 map, no RNG
## - several start/goal pairs
## - repeated fresh searches on independent pathfinder instances must return the
##   identical path array
## - cached and uncached instances must return the identical path array
## - one pair is pinned to an explicit golden path sequence
## - paths stay contiguous, end at the goal, and avoid blocked cells
## It also checks that searching leaves the map version and kernel RNG untouched.

const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const SIZE: int = 24
const WALL_STEP: int = 4
const WALL_GAP_HALF: int = 1

var _failures: Array[String] = []


func _ready() -> void:
	var map = _build_map()
	var pairs: Array = _pairs()

	_check_obstacle_rich(map)
	_check_repeated_equivalence(map, pairs)
	_check_cached_equivalence(map, pairs)
	_check_path_properties(map, pairs)
	_check_golden_path(map, pairs[0])
	_check_no_side_state(map, pairs)

	if _failures.is_empty():
		print("V2_GRID_PATHFINDER_HOTPATH_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_GRID_PATHFINDER_HOTPATH_TESTS_FAILED: " + failure)
		print("V2_GRID_PATHFINDER_HOTPATH_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


## Fixed vertical walls with fixed gaps; no RNG and one connected component.
func _build_map() -> Object:
	var map = WorldMapScript.new(SIZE, SIZE, true)
	var x: int = WALL_STEP
	while x < SIZE:
		var gap_y: int = (x / WALL_STEP) * 5 + 2
		if gap_y >= SIZE:
			gap_y = SIZE / 2
		for y in range(SIZE):
			if abs(y - gap_y) <= WALL_GAP_HALF:
				continue
			map.set_walkable(x, y, false)
		x += WALL_STEP
	return map


func _pairs() -> Array:
	return [
		[Vector2i(0, 0), Vector2i(23, 23)],
		[Vector2i(1, 2), Vector2i(22, 20)],
		[Vector2i(3, 3), Vector2i(21, 1)],
		[Vector2i(2, 21), Vector2i(19, 0)],
		[Vector2i(0, 12), Vector2i(23, 4)],
		[Vector2i(7, 7), Vector2i(17, 17)],
		[Vector2i(5, 0), Vector2i(15, 23)],
		[Vector2i(0, 23), Vector2i(23, 0)],
	]


func _is_contiguous(path: Array) -> bool:
	for i in range(path.size() - 1):
		var a: Vector2i = path[i]
		var b: Vector2i = path[i + 1]
		if abs(a.x - b.x) + abs(a.y - b.y) != 1:
			return false
	return true


func _check_obstacle_rich(map) -> void:
	var blocked: int = 0
	for y in range(SIZE):
		for x in range(SIZE):
			if not map.is_walkable(x, y):
				blocked += 1
	_check(blocked > 50, "map is obstacle-rich (blocked=%d)" % blocked)


func _check_repeated_equivalence(map, pairs: Array) -> void:
	for pair in pairs:
		var start: Vector2i = pair[0]
		var goal: Vector2i = pair[1]
		var first: Array = GridPathfinderScript.new(map).find_path(start, goal)
		var second: Array = GridPathfinderScript.new(map).find_path(start, goal)
		_check(first.size() > 0, "repeated pair %s->%s is reachable" % [str(start), str(goal)])
		_check_eq(first, second, "repeated pair %s->%s returns identical path" % [str(start), str(goal)])


func _check_cached_equivalence(map, pairs: Array) -> void:
	var cached = GridPathfinderScript.new(map, 8)
	var uncached = GridPathfinderScript.new(map, 0)
	for pair in pairs:
		var start: Vector2i = pair[0]
		var goal: Vector2i = pair[1]
		var cached_path: Array = cached.find_path(start, goal)
		var uncached_path: Array = uncached.find_path(start, goal)
		_check_eq(
			cached_path,
			uncached_path,
			"cached and uncached pair %s->%s are identical" % [str(start), str(goal)]
		)
		var repeated: Array = cached.find_path(start, goal)
		_check_eq(
			repeated,
			uncached_path,
			"cache hit pair %s->%s matches uncached path" % [str(start), str(goal)]
		)


func _check_path_properties(map, pairs: Array) -> void:
	for pair in pairs:
		var start: Vector2i = pair[0]
		var goal: Vector2i = pair[1]
		var path: Array = GridPathfinderScript.new(map, 0).find_path(start, goal)
		_check(path.size() > 0, "pair %s->%s has a path" % [str(start), str(goal)])
		if path.is_empty():
			continue
		_check_eq(path[0], start, "pair %s->%s starts at start" % [str(start), str(goal)])
		_check_eq(path[path.size() - 1], goal, "pair %s->%s ends at goal" % [str(start), str(goal)])
		_check(_is_contiguous(path), "pair %s->%s is 4-neighbour contiguous" % [str(start), str(goal)])
		_check(
			path.size() - 1 >= abs(start.x - goal.x) + abs(start.y - goal.y),
			"pair %s->%s is at least Manhattan length" % [str(start), str(goal)]
		)
		for cell in path:
			_check(
				map.is_walkable(cell.x, cell.y),
				"pair %s->%s avoids blocked cell %s" % [str(start), str(goal), str(cell)]
			)


## Pinned deterministic sequence for pair (0,0)->(23,23) on the fixed map.
func _golden_path() -> Array:
	return [
		Vector2i(0, 0),
		Vector2i(1, 0),
		Vector2i(2, 0),
		Vector2i(3, 0),
		Vector2i(3, 1),
		Vector2i(3, 2),
		Vector2i(3, 3),
		Vector2i(3, 4),
		Vector2i(3, 5),
		Vector2i(3, 6),
		Vector2i(4, 6),
		Vector2i(5, 6),
		Vector2i(6, 6),
		Vector2i(7, 6),
		Vector2i(7, 7),
		Vector2i(7, 8),
		Vector2i(7, 9),
		Vector2i(7, 10),
		Vector2i(7, 11),
		Vector2i(8, 11),
		Vector2i(9, 11),
		Vector2i(10, 11),
		Vector2i(11, 11),
		Vector2i(11, 12),
		Vector2i(11, 13),
		Vector2i(11, 14),
		Vector2i(11, 15),
		Vector2i(11, 16),
		Vector2i(12, 16),
		Vector2i(13, 16),
		Vector2i(14, 16),
		Vector2i(15, 16),
		Vector2i(15, 17),
		Vector2i(15, 18),
		Vector2i(15, 19),
		Vector2i(15, 20),
		Vector2i(15, 21),
		Vector2i(16, 21),
		Vector2i(17, 21),
		Vector2i(18, 21),
		Vector2i(19, 21),
		Vector2i(19, 20),
		Vector2i(19, 19),
		Vector2i(19, 18),
		Vector2i(19, 17),
		Vector2i(19, 16),
		Vector2i(19, 15),
		Vector2i(19, 14),
		Vector2i(19, 13),
		Vector2i(20, 13),
		Vector2i(21, 13),
		Vector2i(22, 13),
		Vector2i(23, 13),
		Vector2i(23, 14),
		Vector2i(23, 15),
		Vector2i(23, 16),
		Vector2i(23, 17),
		Vector2i(23, 18),
		Vector2i(23, 19),
		Vector2i(23, 20),
		Vector2i(23, 21),
		Vector2i(23, 22),
		Vector2i(23, 23),
	]


func _check_golden_path(map, pair: Array) -> void:
	var start: Vector2i = pair[0]
	var goal: Vector2i = pair[1]
	var path: Array = GridPathfinderScript.new(map, 0).find_path(start, goal)
	_check_eq(path, _golden_path(), "golden path %s->%s is unchanged" % [str(start), str(goal)])


func _check_no_side_state(map, pairs: Array) -> void:
	var kernel = KernelScript.new(99173)
	var before: Dictionary = kernel.rng_streams().get_state()
	var version_before: int = map.map_version()
	for pair in pairs:
		GridPathfinderScript.new(map).find_path(pair[0], pair[1])
	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(map.map_version(), version_before, "pathfinding does not mutate the map")
	_check_eq(
		after["base_seed"],
		before["base_seed"],
		"pathfinding does not touch the rng base seed"
	)
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"pathfinding does not touch rng stream '%s'" % stream_name
		)
