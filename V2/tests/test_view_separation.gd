extends Node

## Tests for the read-only view/snapshot separation (V2-701).

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const ViewCameraScript = preload("res://src/view/view_camera.gd")
const SimulationViewScript = preload("res://src/view/simulation_view.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_view_reads_snapshot()
	_test_camera_filter_does_not_mutate_simulation()
	_test_hidden_filter_is_view_only()
	_test_independent_views_and_determinism()
	_test_no_rng_clock_scheduler_side_state()
	_test_defensive_copy_against_snapshot_mutation()
	_test_world_records_are_view_only()
	_test_camera_rejects_invalid_values()
	_test_no_node_or_renderer_dependency()

	if _failures.is_empty():
		print("V2_VIEW_SEPARATION_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_VIEW_SEPARATION_TESTS_FAILED: " + failure)
		print("V2_VIEW_SEPARATION_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _normalize(value: Variant) -> Variant:
	if value is Dictionary:
		var keys: Array = value.keys()
		keys.sort_custom(func(left, right): return str(left) < str(right))
		var out: Array = []
		for key in keys:
			out.append([str(key), _normalize(value[key])])
		return out
	if value is Array:
		var out: Array = []
		for item in value:
			out.append(_normalize(item))
		return out
	if value is Vector2i:
		return "v2i:%d,%d" % [value.x, value.y]
	if value is Vector2:
		return "v2:%s,%s" % [str(value.x), str(value.y)]
	return value


func _build_runtime() -> Dictionary:
	var runtime = SliceRuntimeScript.new()
	var near_a: int = runtime.create_agent({"role": "near_a"})
	var near_b: int = runtime.create_agent({"role": "near_b"})
	var hidden_near: int = runtime.create_agent(
		{"role": "hidden_near", "hidden": true}
	)
	var far: int = runtime.create_agent({"role": "far"})
	runtime.store().set_position(near_a, Vector2(10, 10))
	runtime.store().set_position(near_b, Vector2(18, 18))
	runtime.store().set_position(hidden_near, Vector2(12, 12))
	runtime.store().set_position(far, Vector2(1002, 1002))
	runtime.store().set_activity(near_a, 3)
	runtime.store().set_activity(near_b, 4)
	runtime.store().set_activity(hidden_near, 5)
	runtime.store().set_activity(far, 6)
	return {
		"runtime": runtime,
		"near_a": near_a,
		"near_b": near_b,
		"hidden_near": hidden_near,
		"far": far,
	}


func _camera(center: Vector2, viewport: Vector2, zoom: float) -> Variant:
	var camera = ViewCameraScript.new()
	camera.set_center(center)
	camera.set_viewport_size(viewport)
	camera.set_zoom(zoom)
	return camera


func _ids(records: Array) -> Array:
	var result: Array = []
	for record in records:
		result.append(int(record["id"]))
	return result


func _test_view_reads_snapshot() -> void:
	var run = _build_runtime()
	var snapshot: Dictionary = run["runtime"].get_state()
	var view = SimulationViewScript.new(snapshot)
	_check_eq(view.agent_count(), 4, "view copies every snapshot agent")
	var near_a: int = run["near_a"]
	var near_b: int = run["near_b"]
	var hidden_near: int = run["hidden_near"]
	var far: int = run["far"]
	_check_eq(view.agent_record(near_a)["position"], Vector2(10, 10), "near_a position")
	_check_eq(view.agent_record(near_a)["activity"], 3, "near_a activity")
	_check_eq(view.agent_record(near_b)["position"], Vector2(18, 18), "near_b position")
	_check_eq(view.agent_record(hidden_near)["hidden"], true, "hidden flag is read")
	_check_eq(view.agent_record(far)["activity"], 6, "far activity")
	_check_eq(view.agent_record(999), {}, "unknown agent yields empty record")


func _test_camera_filter_does_not_mutate_simulation() -> void:
	var run = _build_runtime()
	var runtime = run["runtime"]
	var near_a: int = run["near_a"]
	var hidden_near: int = run["hidden_near"]
	var far: int = run["far"]
	var snapshot: Dictionary = runtime.get_state()
	var snapshot_before: Variant = _normalize(snapshot)
	var runtime_before: Variant = _normalize(runtime.get_state())
	var view = SimulationViewScript.new(snapshot)

	var camera = _camera(Vector2(10, 10), Vector2(10, 10), 1.0)
	_check_eq(
		_ids(view.visible_agents(camera, false)),
		[near_a],
		"camera at near_a sees only the visible non-hidden agent"
	)
	_check_eq(
		_ids(view.visible_agents(camera, true)),
		[near_a, hidden_near],
		"include_hidden extends the same visible set"
	)

	_check(camera.set_center(Vector2(1000, 1000)), "camera center change succeeds")
	_check_eq(
		_ids(view.visible_agents(camera, false)),
		[far],
		"moving the camera changes only the visible selection"
	)
	_check(camera.set_zoom(2.0), "zoom change succeeds")
	_check_eq(
		_ids(view.visible_agents(camera, false)),
		[far],
		"zoom keeps the far agent in view"
	)
	_check(camera.set_viewport_size(Vector2(2, 2)), "viewport change succeeds")
	_check_eq(
		_ids(view.visible_agents(camera, false)),
		[],
		"smaller viewport excludes the far agent from the view"
	)

	_check_eq(
		_normalize(snapshot),
		snapshot_before,
		"the caller snapshot is byte-identical after view queries"
	)
	_check_eq(
		_normalize(runtime.get_state()),
		runtime_before,
		"the runtime state is byte-identical after view queries"
	)


func _test_hidden_filter_is_view_only() -> void:
	var run = _build_runtime()
	var runtime = run["runtime"]
	var near_a: int = run["near_a"]
	var hidden_near: int = run["hidden_near"]
	var snapshot: Dictionary = runtime.get_state()
	var runtime_before: Variant = _normalize(runtime.get_state())
	var view = SimulationViewScript.new(snapshot)
	var camera = _camera(Vector2(12, 12), Vector2(10, 10), 1.0)

	_check_eq(
		_ids(view.visible_agents(camera, false)),
		[near_a],
		"hidden agent is excluded by default"
	)
	_check_eq(
		_ids(view.visible_agents(camera, true)),
		[near_a, hidden_near],
		"include_hidden adds only the hidden agent"
	)
	_check_eq(
		_normalize(runtime.get_state()),
		runtime_before,
		"hidden filtering does not touch the simulation"
	)


func _test_independent_views_and_determinism() -> void:
	var run = _build_runtime()
	var near_a: int = run["near_a"]
	var near_b: int = run["near_b"]
	var hidden_near: int = run["hidden_near"]
	var far: int = run["far"]
	var snapshot: Dictionary = run["runtime"].get_state()
	var view = SimulationViewScript.new(snapshot)

	var camera_left = _camera(Vector2(10, 10), Vector2(20, 20), 1.0)
	var camera_right = _camera(Vector2(1000, 1000), Vector2(40, 40), 1.0)
	var left_first: Variant = _normalize(view.visible_agents(camera_left, true))
	var left_second: Variant = _normalize(view.visible_agents(camera_left, true))
	var right_result: Variant = _normalize(view.visible_agents(camera_right, true))
	_check_eq(left_first, left_second, "the same camera is deterministic")
	_check(left_first != right_result, "different cameras yield different results")
	_check_eq(
		_ids(view.visible_agents(camera_left, true)),
		[near_a, near_b, hidden_near],
		"left camera sees the near agents"
	)
	_check_eq(
		_ids(view.visible_agents(camera_right, true)),
		[far],
		"right camera sees only the far agent"
	)

	camera_left.set_center(Vector2(1000, 1000))
	_check_eq(
		_normalize(view.visible_agents(camera_right, true)),
		right_result,
		"changing one camera leaves the other result unchanged"
	)

	var view_b = SimulationViewScript.new(snapshot)
	_check_eq(
		_normalize(view_b.visible_agents(camera_right, true)),
		right_result,
		"an independent view over the same snapshot matches"
	)


func _test_no_rng_clock_scheduler_side_state() -> void:
	var run = _build_runtime()
	var runtime = run["runtime"]
	var kernel = runtime.kernel()
	var tick_before: int = kernel.tick_index()
	var rng_before: String = str(kernel.rng_streams().get_state())
	var scheduler_before: int = kernel.scheduler().size()
	var runtime_before: Variant = _normalize(runtime.get_state())
	var snapshot: Dictionary = runtime.get_state()

	var view = SimulationViewScript.new(snapshot)
	var camera = _camera(Vector2(10, 10), Vector2(10, 10), 1.0)
	view.visible_agents(camera, false)
	view.visible_agents(camera, true)
	camera.set_center(Vector2(1000, 1000))
	camera.set_zoom(3.0)
	camera.set_viewport_size(Vector2(10, 10))
	view.visible_agents(camera, true)
	view.agent_record(run["near_a"])
	view.agent_count()

	_check_eq(kernel.tick_index(), tick_before, "view does not advance the clock")
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "view consumes no RNG")
	_check_eq(kernel.scheduler().size(), scheduler_before, "view leaves the scheduler unchanged")
	_check_eq(
		_normalize(runtime.get_state()),
		runtime_before,
		"view leaves the full runtime state unchanged"
	)


func _test_defensive_copy_against_snapshot_mutation() -> void:
	var run = _build_runtime()
	var near_a: int = run["near_a"]
	var snapshot: Dictionary = run["runtime"].get_state()
	var view = SimulationViewScript.new(snapshot)

	snapshot["store"]["ids"] = []
	snapshot["store"]["position"][0] = Vector2(999, 999)
	snapshot["store"]["activity"][0] = 99
	snapshot["store"]["meta"] = {}

	_check_eq(view.agent_count(), 4, "snapshot mutation does not change the agent count")
	_check_eq(view.agent_record(near_a)["position"], Vector2(10, 10), "copied position survives")
	_check_eq(view.agent_record(near_a)["activity"], 3, "copied activity survives")
	_check_eq(view.agent_record(run["hidden_near"])["hidden"], true, "copied hidden flag survives")

	var record: Dictionary = view.agent_record(near_a)
	record["position"] = Vector2(0, 0)
	_check_eq(
		view.agent_record(near_a)["position"],
		Vector2(10, 10),
		"mutating a returned record does not mutate the view"
	)


func _test_world_records_are_view_only() -> void:
	var world = WorldMapScript.new(6, 4, true)
	world.set_walkable(2, 2, false)
	world.add_building({"kind": "home", "position": Vector2i(1, 1)})
	world.add_resource({"kind": "wood", "position": Vector2(10.0, 10.0)})
	world.add_road({"kind": "street", "from": Vector2(0.0, 0.0), "to": Vector2(10.0, 0.0)})
	var runtime = SliceRuntimeScript.new(null, null, world)
	var agent: int = runtime.create_agent({})
	runtime.store().set_position(agent, Vector2(10.0, 10.0))

	var snapshot: Dictionary = runtime.get_state()
	var snapshot_before: Variant = _normalize(snapshot)
	var runtime_before: Variant = _normalize(runtime.get_state())
	var view = SimulationViewScript.new(snapshot)
	var camera = _camera(Vector2(10, 10), Vector2(10, 10), 1.0)

	_check_eq(view.world_width(), 6, "world width is copied into the view")
	_check_eq(view.world_height(), 4, "world height is copied into the view")
	_check(view.world_is_walkable(Vector2i(0, 0)), "walkable tile is read from the view")
	_check(not view.world_is_walkable(Vector2i(2, 2)), "blocked tile is read from the view")
	_check(not view.world_is_walkable(Vector2i(6, 4)), "out-of-bounds tile is not walkable")
	_check_eq(view.buildings().size(), 1, "building records are copied into the view")
	_check_eq(view.resources().size(), 1, "resource records are copied into the view")
	_check_eq(view.roads().size(), 1, "road records are copied into the view")
	_check_eq(view.visible_buildings(camera).size(), 0, "building outside the camera is filtered")
	_check_eq(view.visible_resources(camera).size(), 1, "resource inside the camera is visible")

	_check_eq(
		_normalize(snapshot),
		snapshot_before,
		"world view queries leave the snapshot unchanged"
	)
	_check_eq(
		_normalize(runtime.get_state()),
		runtime_before,
		"world view queries leave the runtime unchanged"
	)

	snapshot["world"]["width"] = 99
	snapshot["world"]["walkable"].fill(0)
	snapshot["world"]["buildings"]["items"].clear()
	_check_eq(view.world_width(), 6, "world width survives caller snapshot mutation")
	_check(view.world_is_walkable(Vector2i(0, 0)), "walkability survives caller snapshot mutation")
	_check_eq(view.buildings().size(), 1, "buildings survive caller snapshot mutation")


func _test_camera_rejects_invalid_values() -> void:
	var camera = ViewCameraScript.new()
	var center_before: Vector2 = camera.center()
	var zoom_before: float = camera.zoom()
	var viewport_before: Vector2 = camera.viewport_size()

	_check(not camera.set_zoom(0.0), "zero zoom is rejected")
	_check_eq(camera.zoom(), zoom_before, "zero zoom keeps the old value")
	_check(not camera.set_zoom(-1.0), "negative zoom is rejected")
	_check_eq(camera.zoom(), zoom_before, "negative zoom keeps the old value")
	_check(not camera.set_zoom(INF), "infinite zoom is rejected")
	_check_eq(camera.zoom(), zoom_before, "infinite zoom keeps the old value")
	_check(not camera.set_zoom(NAN), "NaN zoom is rejected")
	_check(not camera.set_viewport_size(Vector2(0, 10)), "zero viewport width is rejected")
	_check(not camera.set_viewport_size(Vector2(10, -1)), "negative viewport height is rejected")
	_check_eq(camera.viewport_size(), viewport_before, "invalid viewport keeps the old value")
	_check(not camera.set_center(Vector2(INF, 0)), "infinite center is rejected")
	_check(not camera.set_center(Vector2(0, NAN)), "NaN center is rejected")
	_check_eq(camera.center(), center_before, "invalid center keeps the old value")

	_check(camera.set_center(Vector2(5, 5)), "finite center is accepted")
	_check(camera.set_zoom(2.5), "positive finite zoom is accepted")
	_check(camera.set_viewport_size(Vector2(100, 50)), "positive finite viewport is accepted")
	_check_eq(
		camera.visible_world_rect(),
		Rect2(Vector2(-15, -5), Vector2(40, 20)),
		"visible rect derives from center, zoom and viewport"
	)


func _test_no_node_or_renderer_dependency() -> void:
	var run = _build_runtime()
	var camera = ViewCameraScript.new()
	var view = SimulationViewScript.new(run["runtime"].get_state())
	_check(camera is RefCounted, "ViewCamera is RefCounted")
	_check(not (camera is Node), "ViewCamera is not a Node")
	_check(view is RefCounted, "SimulationView is RefCounted")
	_check(not (view is Node), "SimulationView is not a Node")
