extends Node

## Tests for the snapshot-based world records in SimulationView (V2-902).
##
## The view must copy world dimensions, walkability, buildings, resources and
## roads from a serialized runtime snapshot, keep a deterministic order and
## never mutate the snapshot, the runtime, the clock, the RNG or the scheduler.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const ViewCameraScript = preload("res://src/view/view_camera.gd")
const SimulationViewScript = preload("res://src/view/simulation_view.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_world_dimensions_and_walkability()
	_test_world_absent()
	_test_records_sorted_and_copied()
	_test_visibility()
	_test_defensive_copies_against_snapshot_mutation()
	_test_no_runtime_clock_rng_mutation()
	_test_no_node_or_renderer_dependency()

	if _failures.is_empty():
		print("V2_WORLD_VIEW_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WORLD_VIEW_TESTS_FAILED: " + failure)
		print("V2_WORLD_VIEW_TESTS_FAILED")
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
	if value is PackedByteArray:
		return value.duplicate()
	if value is Vector2i:
		return "v2i:%d,%d" % [value.x, value.y]
	if value is Vector2:
		return "v2:%s,%s" % [str(value.x), str(value.y)]
	return value


func _ids(records: Array) -> Array:
	var result: Array = []
	for record in records:
		result.append(int(record["id"]))
	return result


func _camera(center: Vector2, viewport: Vector2, zoom: float) -> Variant:
	var camera = ViewCameraScript.new()
	camera.set_center(center)
	camera.set_viewport_size(viewport)
	camera.set_zoom(zoom)
	return camera


func _build() -> Dictionary:
	var world = WorldMapScript.new(8, 6, true)
	world.set_walkable(1, 1, false)
	world.set_walkable(6, 4, false)
	var home: int = world.add_building(
		{"kind": "home", "position": Vector2i(1, 1)}
	)
	var shop: int = world.add_building(
		{"kind": "shop", "position": Vector2(16.0, 12.0), "size": Vector2i(2, 2)}
	)
	var tree: int = world.add_resource(
		{"kind": "wood", "position": Vector2(15.0, 10.0), "amount": 5}
	)
	var stone: int = world.add_resource(
		{"kind": "stone", "position": Vector2i(17, 11), "amount": 2}
	)
	var road: int = world.add_road(
		{"kind": "street", "from": Vector2(0.0, 0.0), "to": Vector2(16.0, 12.0)}
	)
	var runtime = SliceRuntimeScript.new(null, null, world)
	var agent: int = runtime.create_agent({})
	runtime.store().set_position(agent, Vector2(15.0, 10.0))
	return {
		"world": world,
		"runtime": runtime,
		"agent": agent,
		"home": home,
		"shop": shop,
		"tree": tree,
		"stone": stone,
		"road": road,
	}


func _test_world_dimensions_and_walkability() -> void:
	var run = _build()
	var view = SimulationViewScript.new(run["runtime"].get_state())
	_check_eq(view.world_width(), 8, "view copies world width")
	_check_eq(view.world_height(), 6, "view copies world height")
	_check(view.world_is_walkable(Vector2i(0, 0)), "in-bounds walkable tile is true")
	_check(not view.world_is_walkable(Vector2i(1, 1)), "blocked tile is false")
	_check(not view.world_is_walkable(Vector2i(6, 4)), "second blocked tile is false")
	_check(not view.world_is_walkable(Vector2i(-1, 0)), "negative x is false")
	_check(not view.world_is_walkable(Vector2i(0, -1)), "negative y is false")
	_check(not view.world_is_walkable(Vector2i(8, 0)), "out-of-bounds x is false")
	_check(not view.world_is_walkable(Vector2i(0, 6)), "out-of-bounds y is false")


func _test_world_absent() -> void:
	var empty_view = SimulationViewScript.new({})
	_check_eq(empty_view.world_width(), 0, "missing world has width 0")
	_check_eq(empty_view.world_height(), 0, "missing world has height 0")
	_check(not empty_view.world_is_walkable(Vector2i(0, 0)), "missing world is not walkable")
	_check_eq(empty_view.buildings(), [], "missing world has no buildings")
	_check_eq(empty_view.resources(), [], "missing world has no resources")
	_check_eq(empty_view.roads(), [], "missing world has no roads")
	var camera = _camera(Vector2.ZERO, Vector2(10, 10), 1.0)
	_check_eq(empty_view.visible_buildings(camera), [], "missing world has no visible buildings")
	_check_eq(empty_view.visible_resources(camera), [], "missing world has no visible resources")

	var invalid_view = SimulationViewScript.new(
		{"world": {"width": 0, "height": 4, "walkable": PackedByteArray()}}
	)
	_check_eq(invalid_view.world_width(), 0, "invalid dimensions are ignored")
	_check_eq(invalid_view.buildings(), [], "invalid world has no buildings")


func _test_records_sorted_and_copied() -> void:
	var run = _build()
	var view = SimulationViewScript.new(run["runtime"].get_state())

	var buildings: Array = view.buildings()
	_check_eq(_ids(buildings), [run["home"], run["shop"]], "buildings ordered by store id")
	_check_eq(buildings[0]["kind"], "home", "building record fields are copied")
	_check_eq(buildings[1]["kind"], "shop", "second building record is copied")
	_check_eq(buildings[1]["size"], Vector2i(2, 2), "nested building fields are copied")

	var resources: Array = view.resources()
	_check_eq(_ids(resources), [run["tree"], run["stone"]], "resources ordered by store id")
	_check_eq(resources[0]["kind"], "wood", "resource record fields are copied")
	_check_eq(resources[1]["kind"], "stone", "second resource record is copied")

	var roads: Array = view.roads()
	_check_eq(_ids(roads), [run["road"]], "roads ordered by store id")
	_check_eq(roads[0]["from"], Vector2(0.0, 0.0), "road from is copied")
	_check_eq(roads[0]["to"], Vector2(16.0, 12.0), "road to is copied")

	var again: Array = view.buildings()
	_check_eq(_ids(again), _ids(buildings), "repeated queries keep the same order")


func _test_visibility() -> void:
	var run = _build()
	var view = SimulationViewScript.new(run["runtime"].get_state())
	var camera = _camera(Vector2(16.0, 12.0), Vector2(10, 10), 1.0)

	var visible_buildings: Array = view.visible_buildings(camera)
	_check_eq(_ids(visible_buildings), [run["shop"]], "only the in-rect building is visible")

	var visible_resources: Array = view.visible_resources(camera)
	_check_eq(
		_ids(visible_resources),
		[run["tree"], run["stone"]],
		"both in-rect resources are visible, Vector2 and Vector2i accepted"
	)

	var far_camera = _camera(Vector2(1000.0, 1000.0), Vector2(10, 10), 1.0)
	_check_eq(view.visible_buildings(far_camera), [], "far camera sees no buildings")
	_check_eq(view.visible_resources(far_camera), [], "far camera sees no resources")
	_check_eq(view.visible_buildings(null), [], "null camera yields no buildings")
	_check_eq(view.visible_resources(null), [], "null camera yields no resources")

	var wide_camera = _camera(Vector2(8.0, 8.0), Vector2(40, 40), 1.0)
	_check_eq(
		_ids(view.visible_buildings(wide_camera)),
		[run["home"], run["shop"]],
		"wide camera sees all buildings in id order"
	)


func _test_defensive_copies_against_snapshot_mutation() -> void:
	var run = _build()
	var snapshot: Dictionary = run["runtime"].get_state()
	var view = SimulationViewScript.new(snapshot)

	snapshot["world"]["width"] = 99
	snapshot["world"]["height"] = 99
	snapshot["world"]["walkable"].fill(0)
	snapshot["world"]["buildings"]["items"][run["home"]]["kind"] = "changed"
	snapshot["world"]["buildings"]["items"].erase(run["shop"])
	snapshot["world"]["resources"]["items"].clear()
	snapshot["world"]["roads"]["items"].clear()

	_check_eq(view.world_width(), 8, "copied world width survives snapshot mutation")
	_check_eq(view.world_height(), 6, "copied world height survives snapshot mutation")
	_check(view.world_is_walkable(Vector2i(0, 0)), "copied walkable grid survives snapshot mutation")
	_check(not view.world_is_walkable(Vector2i(1, 1)), "copied blocked tile survives snapshot mutation")
	_check_eq(view.buildings().size(), 2, "copied buildings survive snapshot mutation")
	_check_eq(view.buildings()[0]["kind"], "home", "copied building fields survive snapshot mutation")
	_check_eq(view.resources().size(), 2, "copied resources survive snapshot mutation")
	_check_eq(view.roads().size(), 1, "copied roads survive snapshot mutation")

	var building: Dictionary = view.buildings()[0]
	building["kind"] = "mutated"
	building["position"] = Vector2(-1.0, -1.0)
	_check_eq(view.buildings()[0]["kind"], "home", "mutating a returned building does not change the view")
	_check_eq(
		view.buildings()[0]["position"],
		Vector2i(1, 1),
		"mutating a returned building position does not change the view"
	)

	var resource: Dictionary = view.resources()[0]
	resource["amount"] = 999
	_check_eq(view.resources()[0]["amount"], 5, "mutating a returned resource does not change the view")

	var road: Dictionary = view.roads()[0]
	road["kind"] = "mutated"
	_check_eq(view.roads()[0]["kind"], "street", "mutating a returned road does not change the view")


func _test_no_runtime_clock_rng_mutation() -> void:
	var run = _build()
	var runtime = run["runtime"]
	var kernel = runtime.kernel()
	var tick_before: int = kernel.tick_index()
	var rng_before: String = str(kernel.rng_streams().get_state())
	var scheduler_before: int = kernel.scheduler().size()
	var runtime_before: Variant = _normalize(runtime.get_state())
	var snapshot: Dictionary = runtime.get_state()
	var snapshot_before: Variant = _normalize(snapshot)

	var view = SimulationViewScript.new(snapshot)
	var camera = _camera(Vector2(16.0, 12.0), Vector2(10, 10), 1.0)
	view.world_width()
	view.world_height()
	view.world_is_walkable(Vector2i(0, 0))
	view.buildings()
	view.resources()
	view.roads()
	view.visible_buildings(camera)
	view.visible_resources(camera)
	camera.set_center(Vector2(1000.0, 1000.0))
	view.visible_buildings(camera)
	view.visible_resources(camera)

	_check_eq(kernel.tick_index(), tick_before, "world view does not advance the clock")
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "world view consumes no RNG")
	_check_eq(kernel.scheduler().size(), scheduler_before, "world view leaves the scheduler unchanged")
	_check_eq(
		_normalize(runtime.get_state()),
		runtime_before,
		"world view leaves the full runtime state unchanged"
	)
	_check_eq(
		_normalize(snapshot),
		snapshot_before,
		"world view leaves the caller snapshot unchanged"
	)


func _test_no_node_or_renderer_dependency() -> void:
	var run = _build()
	var view = SimulationViewScript.new(run["runtime"].get_state())
	_check(view is RefCounted, "SimulationView is RefCounted")
	_check(not (view is Node), "SimulationView is not a Node")
