extends Node

## Tests for local A* travel integration in the agent-slice composition root.
##
## Routes are derived only from the injected `WorldMap` through the existing
## `GridPathfinder` and `RouteGeometry`. Caller-supplied travel remains
## unchanged. No provider/activity policy, RNG, extra clock state or path
## smoothing is involved.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_free_route()
	_test_wall_route_uses_astar()
	_test_invalid_routes_reject_without_side_effects()
	_test_provider_tile_matches_direct_route()
	_test_map_version_change_uses_updated_path()
	_test_two_agents_independent_goals()
	_test_no_extra_rng_or_clock_state()
	_test_no_world_rejects()

	if _failures.is_empty():
		print("V2_AGENT_SLICE_ROUTE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_SLICE_ROUTE_TESTS_FAILED: " + failure)
		print("V2_AGENT_SLICE_ROUTE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _check_vec(actual: Vector2, expected: Vector2, message: String) -> void:
	if actual != expected:
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _new_slice(seed: int, world = null) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var map = world if world != null else WorldMapScript.new(16, 16, true)
	var slice = SliceRuntimeScript.new(kernel, store, map)
	return {"slice": slice, "kernel": kernel, "store": store, "world": map}


func _manhattan(origin: Vector2i, tile: Vector2i) -> int:
	return abs(origin.x - tile.x) + abs(origin.y - tile.y)


func _always_available(_provider: Dictionary) -> bool:
	return true


func _test_free_route() -> void:
	var bundle = _new_slice(7001)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()

	_check(slice.world() != null, "world getter returns the injected map")
	_check(slice.pathfinder() != null, "pathfinder getter exists when a world is set")

	_check(
		slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(10, 10),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"free A* travel starts"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		20,
		"free route spans 20 A* steps at one tick per tile"
	)
	_check_eq(slice.motion_start(agent_id), 0, "A* motion start time")
	_check_eq(slice.motion_end(agent_id), 20, "A* motion end time")
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"A* travel start changes no activity"
	)

	slice.advance_to(0)
	_check_vec(store.get_position(agent_id), Vector2(0, 0), "A* route starts at the start tile")
	slice.advance_to(10)
	_check_vec(
		store.get_position(agent_id),
		Vector2(0, 0),
		"store position is written only by start/end events"
	)
	slice.advance_to(20)
	_check_vec(store.get_position(agent_id), Vector2(10, 10), "A* route ends at the goal tile")
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"arrival activity is applied at the A* arrival"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"A* arrival clears the deadline"
	)
	_check_eq(kernel.scheduler().size(), 0, "A* travel leaves no follow-up events")


func _test_wall_route_uses_astar() -> void:
	var world = WorldMapScript.new(7, 7, true)
	for y in range(7):
		if y != 5:
			world.set_walkable(3, y, false)
	var bundle = _new_slice(7002, world)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	var start := Vector2i(0, 0)
	var goal := Vector2i(6, 0)

	_check(
		slice.start_travel_to(
			agent_id, start, goal, 0, 1, ModelScript.ACTIVITY_WORK
		),
		"wall travel starts"
	)

	var path: Array = slice.pathfinder().find_path(start, goal)
	_check(path.size() > 0, "a path through the gap exists")
	var crossed_gap: bool = false
	for i in range(path.size()):
		var cell: Vector2i = path[i]
		_check(
			world.is_walkable(cell.x, cell.y),
			"A* path avoids blocked cell %s" % str(cell)
		)
		_check_vec(
			slice.position_at(agent_id, i),
			Vector2(cell.x, cell.y),
			"motion follows A* cell %d" % i
		)
		if cell == Vector2i(3, 5):
			crossed_gap = true
	_check(crossed_gap, "A* path crosses the wall gap")
	_check_eq(
		slice.motion_end(agent_id),
		path.size() - 1,
		"travel time equals the A* step count at one tick per tile"
	)

	slice.advance_to(slice.motion_end(agent_id))
	_check_vec(store.get_position(agent_id), Vector2(6, 0), "wall route reaches the goal")


func _test_invalid_routes_reject_without_side_effects() -> void:
	var bundle = _new_slice(7003, WorldMapScript.new(5, 5, true))
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var world = bundle["world"]
	var agent_id: int = slice.create_agent()

	_check(
		slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(4, 4),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"baseline travel starts"
	)
	slice.advance_to(2)

	var scheduler_before: int = kernel.scheduler().size()
	var deadline_before: int = store.get_next_deadline(agent_id)
	var position_before: Vector2 = store.get_position(agent_id)
	var motion_end_before: int = slice.motion_end(agent_id)

	world.set_walkable(4, 4, false)
	_check(
		not slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(4, 4),
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"blocked goal is rejected"
	)
	_check(
		not slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(5, 5),
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"out-of-bounds goal is rejected"
	)
	_check(
		not slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(2, 2),
			2,
			0,
			ModelScript.ACTIVITY_SLEEP
		),
		"ticks_per_tile 0 is rejected"
	)
	_check(
		not slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(2, 2),
			1,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"start time before the current tick is rejected"
	)
	_check(
		not slice.start_travel_to(
			999,
			Vector2i(0, 0),
			Vector2i(2, 2),
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"unknown agent is rejected"
	)

	_check_eq(
		kernel.scheduler().size(),
		scheduler_before,
		"rejected routes schedule no events"
	)
	_check_eq(store.get_next_deadline(agent_id), deadline_before, "rejected routes keep the deadline")
	_check_vec(store.get_position(agent_id), position_before, "rejected routes keep the position")
	_check_eq(slice.motion_end(agent_id), motion_end_before, "rejected routes keep the motion")

	_check(
		slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(2, 2),
			2,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"a valid route still starts after rejections"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		6,
		"the surviving route owns the new deadline"
	)

	var enclosed_world = WorldMapScript.new(5, 5, true)
	enclosed_world.set_walkable(3, 4, false)
	enclosed_world.set_walkable(4, 3, false)
	var enclosed = _new_slice(7004, enclosed_world)
	var enclosed_slice = enclosed["slice"]
	var enclosed_agent: int = enclosed_slice.create_agent()
	_check(
		not enclosed_slice.start_travel_to(
			enclosed_agent,
			Vector2i(0, 0),
			Vector2i(4, 4),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"enclosed goal without a path is rejected"
	)
	_check_eq(
		enclosed["kernel"].scheduler().size(),
		0,
		"enclosed goal schedules no events"
	)
	_check_eq(
		enclosed["store"].get_next_deadline(enclosed_agent),
		AgentStoreScript.NO_DEADLINE,
		"enclosed goal writes no deadline"
	)


func _test_provider_tile_matches_direct_route() -> void:
	var providers: Array = [
		{
			"id": "market_grain",
			"settlement_id": "north",
			"resource_id": "grain",
			"tile": Vector2i(10, 10),
		},
	]
	var selection: Dictionary = ProviderSearchScript.select_provider(
		Vector2i(0, 0),
		"north",
		"grain",
		providers,
		Callable(self, "_manhattan"),
		Callable(self, "_always_available")
	)
	_check_eq(selection["found"], true, "provider search finds the market")
	var tile: Vector2i = selection["tile"]
	_check(tile == Vector2i(10, 10), "provider search returns the goal tile")

	var direct = _new_slice(7005)
	var direct_slice = direct["slice"]
	var direct_agent: int = direct_slice.create_agent()
	_check(
		direct_slice.start_travel_to(
			direct_agent,
			Vector2i(0, 0),
			Vector2i(10, 10),
			0,
			2,
			ModelScript.ACTIVITY_WORK
		),
		"direct route starts"
	)

	var provider = _new_slice(7005)
	var provider_slice = provider["slice"]
	var provider_agent: int = provider_slice.create_agent()
	_check(
		provider_slice.start_travel_to(
			provider_agent,
			Vector2i(0, 0),
			tile,
			0,
			2,
			ModelScript.ACTIVITY_WORK
		),
		"caller uses the provider tile for start_travel_to"
	)

	_check_eq(
		provider_slice.motion_start(provider_agent),
		direct_slice.motion_start(direct_agent),
		"provider route has the same motion start"
	)
	_check_eq(
		provider_slice.motion_end(provider_agent),
		direct_slice.motion_end(direct_agent),
		"provider route has the same motion end"
	)
	for t in [0, 5, 10, 17, 20, 40]:
		_check_vec(
			provider_slice.position_at(provider_agent, t),
			direct_slice.position_at(direct_agent, t),
			"provider route matches the direct route at tick %d" % t
		)
	_check(not providers[0].has("reserved"), "provider search still reserves nothing")


func _test_map_version_change_uses_updated_path() -> void:
	var world = WorldMapScript.new(6, 4, true)
	var bundle = _new_slice(7006, world)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	var start := Vector2i(0, 1)
	var goal := Vector2i(4, 1)

	_check(
		slice.start_travel_to(
			agent_id, start, goal, 0, 1, ModelScript.ACTIVITY_WORK
		),
		"baseline direct route starts"
	)
	var baseline_end: int = slice.motion_end(agent_id)
	_check_eq(baseline_end, 4, "baseline route is a direct four-step corridor")
	var misses_before: int = slice.pathfinder().miss_count()

	world.set_walkable(2, 1, false)
	_check_eq(world.map_version(), 1, "blocking a cell bumps the map version")
	slice.advance_to(baseline_end)

	_check(
		slice.start_travel_to(
			agent_id, start, goal, baseline_end, 1, ModelScript.ACTIVITY_SLEEP
		),
		"same route after the map change still starts"
	)
	_check(
		slice.motion_end(agent_id) > baseline_end,
		"the detour needs more ticks than the old direct route"
	)
	_check_eq(
		slice.pathfinder().miss_count(),
		misses_before + 1,
		"map version change forces a fresh A* search"
	)

	var path: Array = slice.pathfinder().find_path(start, goal)
	_check(path.size() > 0, "detour path exists")
	for cell in path:
		_check(
			world.is_walkable(cell.x, cell.y),
			"updated path avoids blocked cell %s" % str(cell)
		)
		_check(cell != Vector2i(2, 1), "updated path excludes the new blockage")

	slice.advance_to(slice.motion_end(agent_id))
	_check_vec(store.get_position(agent_id), Vector2(4, 1), "updated path reaches the goal")


func _test_two_agents_independent_goals() -> void:
	var bundle = _new_slice(7007)
	var slice = bundle["slice"]
	var bootstrap_store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel_to(
			a,
			Vector2i(0, 0),
			Vector2i(10, 10),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"agent A A* travel starts"
	)
	_check(
		slice.start_travel_to(
			b,
			Vector2i(0, 0),
			Vector2i(0, 5),
			3,
			2,
			ModelScript.ACTIVITY_SLEEP
		),
		"agent B A* travel starts later and slower"
	)

	_check_eq(slice.motion_start(a), 0, "A motion start")
	_check_eq(slice.motion_end(a), 20, "A motion end")
	_check_eq(slice.motion_start(b), 3, "B motion start")
	_check_eq(slice.motion_end(b), 13, "B motion end")
	_check_eq(bootstrap_store.get_next_deadline(a), 20, "A deadline is independent")
	_check_eq(bootstrap_store.get_next_deadline(b), 13, "B deadline is independent")
	_check_vec(slice.position_at(a, 10), slice.position_at(a, 10), "A query is stable")
	_check(
		slice.position_at(a, 10) != slice.position_at(b, 10),
		"agents at different goals have different positions"
	)

	slice.advance_to(13)
	_check_vec(bootstrap_store.get_position(a), Vector2(0, 0), "A is not finished at B arrival")
	_check_vec(bootstrap_store.get_position(b), Vector2(0, 5), "B reaches its own goal")
	_check_eq(bootstrap_store.get_activity(b), ModelScript.ACTIVITY_SLEEP, "B arrival activity")
	_check_eq(
		bootstrap_store.get_next_deadline(a),
		20,
		"B arrival leaves A's deadline untouched"
	)

	slice.advance_to(20)
	_check_vec(bootstrap_store.get_position(a), Vector2(10, 10), "A reaches its own goal")
	_check_eq(bootstrap_store.get_activity(a), ModelScript.ACTIVITY_WORK, "A arrival activity")
	_check_eq(
		bootstrap_store.get_next_deadline(a),
		AgentStoreScript.NO_DEADLINE,
		"A arrival clears its own deadline"
	)
	_check_vec(bootstrap_store.get_position(b), Vector2(0, 5), "B stays at its own goal")


func _test_no_extra_rng_or_clock_state() -> void:
	var bundle = _new_slice(7008)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	var rng_before: String = str(kernel.rng_streams().get_state())
	var tick_before: int = kernel.tick_index()
	var store_before: Vector2 = store.get_position(agent_id)

	_check(
		slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(8, 8),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"A* travel starts"
	)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "A* travel consumes no RNG")
	_check_eq(kernel.tick_index(), tick_before, "A* travel adds no clock state")
	_check_vec(store.get_position(agent_id), store_before, "A* travel writes no position before events")

	for t in range(0, 40):
		slice.position_at(agent_id, t)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "position queries consume no RNG")
	_check_eq(kernel.tick_index(), tick_before, "position queries add no clock state")
	_check_vec(store.get_position(agent_id), store_before, "position queries write no store state")


func _test_no_world_rejects() -> void:
	var kernel = KernelScript.new(7009)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store)
	var agent_id: int = slice.create_agent()

	_check(slice.world() == null, "world getter is null without a world")
	_check(slice.pathfinder() == null, "pathfinder getter is null without a world")
	_check(
		not slice.start_travel_to(
			agent_id,
			Vector2i(0, 0),
			Vector2i(2, 2),
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"start_travel_to rejects without a world"
	)
	_check_eq(kernel.scheduler().size(), 0, "rejection without a world schedules no events")
