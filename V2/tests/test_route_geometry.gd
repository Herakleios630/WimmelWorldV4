extends Node


const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const RouteGeometryScript = preload("res://src/navigation/route_geometry.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_grid_path_geometry()
	_test_travel_ticks_scale()
	_test_two_motions_same_geometry()
	_test_single_point_route()
	_test_invalid_inputs()
	_test_geometry_immutable_and_copied()
	_test_no_rng_clock_world_side_state()
	_test_matches_astar_sequence()

	if _failures.is_empty():
		print("V2_ROUTE_GEOMETRY_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ROUTE_GEOMETRY_TESTS_FAILED: " + failure)
		print("V2_ROUTE_GEOMETRY_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_vec_exact(actual: Vector2, expected: Vector2, message: String) -> void:
	if actual != expected:
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_vec_near(actual: Vector2, expected: Vector2, message: String) -> void:
	if not actual.is_equal_approx(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_map(width: int, height: int, walkable: bool = true):
	return WorldMapScript.new(width, height, walkable)


func _flat_route():
	var map = _new_map(16, 16)
	var pathfinder = GridPathfinderScript.new(map)
	var path: Array = pathfinder.find_path(Vector2i(0, 0), Vector2i(10, 10))
	var route = RouteGeometryScript.new()
	var accepted: bool = route.from_grid_path(path)
	return [route, accepted]


func _test_grid_path_geometry() -> void:
	var result: Array = _flat_route()
	var route = result[0]
	_check(result[1], "flat A* path accepted by from_grid_path")
	_check(route.is_valid(), "grid path geometry valid")
	_check_eq(route.point_count(), 21, "grid path point count includes start and goal")
	_check_eq(route.segment_count(), 20, "grid path has 20 segments")
	_check_eq(route.total_length(), 20, "grid path Manhattan length is 20")
	_check_vec_exact(route.start_point(), Vector2(0, 0), "grid path start point")
	_check_vec_exact(route.goal_point(), Vector2(10, 10), "grid path goal point")


func _test_travel_ticks_scale() -> void:
	var result: Array = _flat_route()
	var route = result[0]
	_check_eq(route.travel_ticks(1), 20, "one tick per tile yields 20 ticks")
	_check_eq(route.travel_ticks(2), 40, "two ticks per tile yields 40 ticks")
	_check_eq(route.travel_ticks(3), 60, "three ticks per tile yields 60 ticks")


func _test_two_motions_same_geometry() -> void:
	var result: Array = _flat_route()
	var route = result[0]
	var slow = route.make_motion(0, 1)
	var fast = route.make_motion(5, 2)
	_check(slow != null, "slow motion created")
	_check(fast != null, "fast motion created")
	if slow == null or fast == null:
		return

	_check_eq(slow.start_time(), 0, "slow motion start time")
	_check_eq(slow.end_time(), 20, "slow motion arrival time")
	_check_eq(fast.start_time(), 5, "fast motion start time")
	_check_eq(fast.end_time(), 45, "fast motion arrival time")
	_check(slow.end_time() != fast.end_time(), "same geometry has individual arrivals")

	_check_vec_exact(slow.position_at(0), route.start_point(), "slow starts at route start")
	_check_vec_exact(fast.position_at(5), route.start_point(), "fast starts at route start")
	_check_vec_exact(slow.position_at(20), route.goal_point(), "slow arrives at route goal")
	_check_vec_exact(fast.position_at(45), route.goal_point(), "fast arrives at route goal")

	for t in [0, 4, 8, 12, 16, 20]:
		_check_vec_near(
			slow.position_at(t),
			fast.position_at(5 + 2 * t),
			"same point progress at elapsed tick %d" % t
		)
	_check(slow.position_at(10) != fast.position_at(10), "start offset yields different positions")


func _test_single_point_route() -> void:
	var route = RouteGeometryScript.new([Vector2(3, 4)])
	_check(route.is_valid(), "single point route valid")
	_check_eq(route.point_count(), 1, "single point count")
	_check_eq(route.segment_count(), 0, "single point has no segments")
	_check_eq(route.total_length(), 0, "single point has zero length")
	_check_eq(route.travel_ticks(1), 0, "single point travel ticks with speed 1")
	_check_eq(route.travel_ticks(7), 0, "single point travel ticks with speed 7")
	_check_vec_exact(route.start_point(), Vector2(3, 4), "single point start")
	_check_vec_exact(route.goal_point(), Vector2(3, 4), "single point goal equals start")

	var motion = route.make_motion(2, 5)
	_check(motion != null, "single point motion valid")
	if motion == null:
		return
	_check_eq(motion.start_time(), 2, "single point motion start time")
	_check_eq(motion.end_time(), 2, "single point motion end time equals start")
	_check_vec_exact(motion.position_at(0), Vector2(3, 4), "single point before start")
	_check_vec_exact(motion.position_at(2), Vector2(3, 4), "single point at start")
	_check_vec_exact(motion.position_at(99), Vector2(3, 4), "single point after end")


func _test_invalid_inputs() -> void:
	var empty = RouteGeometryScript.new()
	_check(not empty.is_valid(), "empty route rejected")
	_check_eq(empty.point_count(), 0, "empty route has no points")
	_check_eq(empty.segment_count(), 0, "empty route has no segments")
	_check(empty.make_motion(0, 1) == null, "empty route rejects make_motion")
	_check_eq(empty.travel_ticks(1), -1, "empty route rejects travel_ticks")

	var non_vector = RouteGeometryScript.new([Vector2(0, 0), "nope"])
	_check(not non_vector.is_valid(), "non-Vector2 point rejected")
	_check_eq(non_vector.point_count(), 0, "rejected non-Vector2 route has no points")

	var mixed = RouteGeometryScript.new([Vector2(0, 0), Vector2i(1, 0)])
	_check(not mixed.is_valid(), "Vector2i point rejected by direct constructor")
	_check_eq(mixed.point_count(), 0, "rejected mixed route has no points")

	var zero_segment = RouteGeometryScript.new([Vector2(1, 1), Vector2(1, 1)])
	_check(not zero_segment.is_valid(), "zero-length segment rejected")
	_check_eq(zero_segment.point_count(), 0, "rejected zero-length route has no points")

	var route = RouteGeometryScript.new([Vector2(0, 0), Vector2(1, 0)])
	_check(route.is_valid(), "control route valid")
	_check(route.make_motion(0, 0) == null, "ticks_per_tile 0 rejected by make_motion")
	_check(route.make_motion(0, -3) == null, "negative ticks_per_tile rejected by make_motion")
	_check(route.make_motion(-1, 1) == null, "negative start_time rejected by make_motion")
	_check_eq(route.travel_ticks(0), -1, "ticks_per_tile 0 rejected by travel_ticks")
	_check_eq(route.travel_ticks(-2), -1, "negative ticks_per_tile rejected by travel_ticks")

	var from_path = RouteGeometryScript.new()
	_check(not from_path.from_grid_path([]), "empty grid path rejected")
	_check(not from_path.is_valid(), "empty grid path leaves geometry invalid")
	_check(not from_path.from_grid_path([Vector2i(0, 0), "x"]), "bad grid path entry rejected")
	_check(not from_path.is_valid(), "bad grid path leaves geometry invalid")

	var reconfigured = RouteGeometryScript.new([Vector2(0, 0), Vector2(2, 0)])
	_check(reconfigured.is_valid(), "reconfigurable route starts valid")
	_check(not reconfigured.from_grid_path([]), "reconfiguration with empty path rejected")
	_check(not reconfigured.is_valid(), "rejected reconfiguration leaves no old state")
	_check_eq(reconfigured.point_count(), 0, "rejected reconfiguration clears points")
	_check_eq(reconfigured.segment_count(), 0, "rejected reconfiguration clears segments")
	_check_eq(reconfigured.total_length(), 0, "rejected reconfiguration clears length")


func _test_geometry_immutable_and_copied() -> void:
	var source: Array = [Vector2(0, 0), Vector2(0, 5), Vector2(3, 5)]
	var route = RouteGeometryScript.new(source)
	_check(route.is_valid(), "immutability route valid")
	var before: Array = route.points()

	var motion = route.make_motion(7, 2)
	_check(motion != null, "immutability motion created")
	_check_eq(route.points(), before, "make_motion leaves geometry unchanged")
	_check_eq(route.point_count(), 3, "make_motion leaves point count unchanged")
	_check_eq(route.total_length(), 8, "make_motion leaves length unchanged")

	source.clear()
	source.append(Vector2(99, 99))
	_check_eq(route.point_count(), 3, "mutating the source array does not change geometry")
	_check_vec_exact(route.goal_point(), Vector2(3, 5), "goal after source mutation")

	var copy: Array = route.points()
	copy.clear()
	copy.append(Vector2(77, 77))
	_check_eq(route.points(), before, "mutating a returned array does not change geometry")


func _test_no_rng_clock_world_side_state() -> void:
	var kernel = KernelScript.new(424242)
	var before: Dictionary = kernel.rng_streams().get_state()
	var tick_before: int = kernel.tick_index()

	var map = _new_map(12, 12)
	var version_before: int = map.map_version()
	var path: Array = GridPathfinderScript.new(map).find_path(Vector2i(0, 0), Vector2i(11, 11))
	var route = RouteGeometryScript.new()
	var accepted: bool = route.from_grid_path(path)
	route.travel_ticks(3)
	var motion = route.make_motion(0, 1)
	if motion != null:
		motion.position_at(3)

	var after: Dictionary = kernel.rng_streams().get_state()
	_check(accepted, "side-state route accepted")
	_check_eq(kernel.tick_index(), tick_before, "route geometry does not advance the clock")
	_check_eq(map.map_version(), version_before, "route geometry does not mutate the world map")
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _test_matches_astar_sequence() -> void:
	var map = _new_map(16, 16)
	var path: Array = GridPathfinderScript.new(map).find_path(Vector2i(0, 0), Vector2i(10, 10))
	var route = RouteGeometryScript.new()
	_check(route.from_grid_path(path), "consistency route accepted")
	_check_eq(route.point_count(), path.size(), "geometry and A* path share point count")
	var points: Array = route.points()
	for i in range(path.size()):
		var cell: Vector2i = path[i]
		_check_vec_exact(points[i], Vector2(cell.x, cell.y), "point %d matches A* cell" % i)
	_check_eq(route.total_length(), path.size() - 1, "every unit step has Manhattan length 1")
