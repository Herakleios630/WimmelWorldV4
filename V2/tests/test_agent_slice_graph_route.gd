extends Node

## Tests for hierarchical road-graph travel integration in the agent-slice
## composition root.
##
## Routes are derived only from an injected `RoadGraph` through
## `HierarchicalRouter.route`. Node tiles are read from the graph, geometry is
## built through `RouteGeometry.from_grid_path` and motion through
## `RouteGeometry.make_motion`. Caller-supplied travel and local A* travel
## remain unchanged. No provider/activity policy, RNG, extra clock state or
## flat fallback route is involved. V2-503 remains open.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const RoadGraphBuilderScript = preload("res://src/navigation/road_graph_builder.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")
const RouteGeometryScript = preload("res://src/navigation/route_geometry.gd")

const ROAD_PATH: String = "res://data/navigation/valley_roads.json"

var _failures: Array[String] = []


func _ready() -> void:
	_test_cross_cluster_provider_route()
	_test_local_center_to_provider_route()
	_test_missing_hierarchy_rejects_without_side_effects()
	_test_invalid_inputs_reject_without_side_effects()
	_test_two_agents_independent_routes()
	_test_no_extra_rng_or_clock_state()
	_test_cost_geometry_mismatch_rejects_without_side_effects()
	_test_default_graph_cost_matches_manhattan()
	_test_no_graph_rejects()

	if _failures.is_empty():
		print("V2_AGENT_SLICE_GRAPH_ROUTE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_SLICE_GRAPH_ROUTE_TESTS_FAILED: " + failure)
		print("V2_AGENT_SLICE_GRAPH_ROUTE_TESTS_FAILED")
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


func _load_default_settlements() -> Array:
	var catalog = SettlementCatalogScript.new()
	if not catalog.load_defaults():
		return []
	var records: Array = []
	for settlement_id in catalog.settlement_ids():
		records.append(catalog.get_settlement(settlement_id))
	return records


func _load_default_roads() -> Array:
	if not FileAccess.file_exists(ROAD_PATH):
		return []
	var text: String = FileAccess.get_file_as_string(ROAD_PATH)
	if text.is_empty():
		return []
	var parser := JSON.new()
	if parser.parse(text) != OK:
		return []
	var data: Variant = parser.data
	if typeof(data) != TYPE_DICTIONARY:
		return []
	var edges: Variant = (data as Dictionary).get("edges", null)
	if typeof(edges) != TYPE_ARRAY:
		return []
	return edges


func _build_default_graph() -> Dictionary:
	return RoadGraphBuilderScript.new().build(
		_load_default_settlements(),
		_load_default_roads()
	)


func _new_bundle(seed: int, build: Dictionary) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store, null, build["graph"])
	return {
		"slice": slice,
		"kernel": kernel,
		"store": store,
		"build": build,
	}


func _test_cross_cluster_provider_route() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "default settlement graph builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])
	var graph = build["graph"]
	var north_tile: Vector2i = graph.get_node(north_provider)["tile"]
	var south_tile: Vector2i = graph.get_node(south_provider)["tile"]
	_check_eq(north_tile, Vector2i(15, 12), "north provider tile comes from the graph")
	_check_eq(south_tile, Vector2i(22, 20), "south provider tile comes from the graph")

	var bundle = _new_bundle(8101, build)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var kernel = bundle["kernel"]
	var agent_id: int = slice.create_agent()
	store.set_position(agent_id, Vector2(north_tile.x, north_tile.y))

	var route_result: Dictionary = slice.road_router().route(north_provider, south_provider)
	_check(bool(route_result.get("found", false)), "hierarchical provider route is found")
	_check_eq(str(route_result.get("method", "")), "hierarchical", "cross cluster route is hierarchical")
	_check_eq(int(route_result.get("cost", -1)), 15, "route cost follows the road edge")
	_check_eq(
		route_result.get("nodes", []),
		[north_provider, south_provider],
		"route uses the direct cross edge"
	)

	var ticks_per_tile: int = 2
	var expected_ticks: int = 15 * ticks_per_tile
	_check(
		slice.start_travel_via_graph(
			agent_id,
			north_provider,
			south_provider,
			0,
			ticks_per_tile,
			ModelScript.ACTIVITY_WORK
		),
		"cross cluster graph travel starts"
	)
	_check_eq(slice.motion_start(agent_id), 0, "graph motion starts at the requested tick")
	_check_eq(slice.motion_end(agent_id), expected_ticks, "graph motion ends after RouteGeometry timing")
	_check_eq(store.get_next_deadline(agent_id), expected_ticks, "graph travel writes the arrival deadline")
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"graph travel start changes no activity"
	)

	_check_vec(
		slice.position_at(agent_id, 0),
		Vector2(north_tile.x, north_tile.y),
		"graph motion starts at the north provider tile"
	)
	_check_vec(
		slice.position_at(agent_id, expected_ticks),
		Vector2(south_tile.x, south_tile.y),
		"graph motion ends at the south provider tile"
	)

	slice.advance_to(0)
	_check_vec(
		store.get_position(agent_id),
		Vector2(north_tile.x, north_tile.y),
		"start event writes the north provider position"
	)
	slice.advance_to(expected_ticks)
	_check_vec(
		store.get_position(agent_id),
		Vector2(south_tile.x, south_tile.y),
		"end event writes the south provider position"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"arrival activity is applied at the graph arrival"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"graph arrival clears the deadline"
	)
	_check_eq(kernel.scheduler().size(), 0, "graph travel leaves no follow-up events")


func _test_local_center_to_provider_route() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "local route graph builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_center: int = int(node_by_key["center:north"])
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var graph = build["graph"]
	var center_tile: Vector2i = graph.get_node(north_center)["tile"]
	var provider_tile: Vector2i = graph.get_node(north_provider)["tile"]

	var bundle = _new_bundle(8102, build)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()

	var route_result: Dictionary = slice.road_router().route(north_center, north_provider)
	_check(bool(route_result.get("found", false)), "same cluster route is found")
	_check_eq(str(route_result.get("method", "")), "local", "same cluster route is local")
	_check_eq(int(route_result.get("cost", -1)), 3, "local route cost is the settlement edge")

	_check(
		slice.start_travel_via_graph(
			agent_id,
			north_center,
			north_provider,
			1,
			3,
			ModelScript.ACTIVITY_SLEEP
		),
		"local graph travel starts"
	)
	_check_eq(slice.motion_start(agent_id), 1, "local graph motion start")
	_check_eq(slice.motion_end(agent_id), 10, "local graph motion end follows the local geometry")
	_check_vec(
		slice.position_at(agent_id, 1),
		Vector2(center_tile.x, center_tile.y),
		"local graph motion starts at the center tile"
	)
	_check_vec(
		slice.position_at(agent_id, 10),
		Vector2(provider_tile.x, provider_tile.y),
		"local graph motion ends at the provider tile"
	)

	slice.advance_to(10)
	_check_vec(
		store.get_position(agent_id),
		Vector2(provider_tile.x, provider_tile.y),
		"local graph arrival position"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_SLEEP,
		"local graph arrival activity"
	)


func _test_missing_hierarchy_rejects_without_side_effects() -> void:
	var settlements: Array = _load_default_settlements()
	var build: Dictionary = RoadGraphBuilderScript.new().build(settlements, [])
	_check(bool(build.get("ok", false)), "graph without road records builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])

	var bundle = _new_bundle(8103, build)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	store.set_position(agent_id, Vector2(15, 12))

	var route_result: Dictionary = slice.road_router().route(north_provider, south_provider)
	_check(not bool(route_result.get("found", true)), "missing road record yields no route")
	_check_eq(
		str(route_result.get("method", "")),
		"hierarchical",
		"missing hierarchy is not a flat fallback"
	)

	var scheduler_before: int = kernel.scheduler().size()
	var deadline_before: int = store.get_next_deadline(agent_id)
	var position_before: Vector2 = store.get_position(agent_id)
	var has_motion_before: bool = slice.has_motion(agent_id)

	_check(
		not slice.start_travel_via_graph(
			agent_id,
			north_provider,
			south_provider,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"missing hierarchy route is rejected"
	)
	_check_eq(kernel.scheduler().size(), scheduler_before, "rejection schedules no events")
	_check_eq(store.get_next_deadline(agent_id), deadline_before, "rejection keeps the deadline")
	_check_vec(store.get_position(agent_id), position_before, "rejection keeps the position")
	_check_eq(slice.has_motion(agent_id), has_motion_before, "rejection keeps the motion state")


func _test_invalid_inputs_reject_without_side_effects() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "invalid input graph builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_center: int = int(node_by_key["center:north"])
	var north_provider: int = int(node_by_key["provider:north_granary"])

	var bundle = _new_bundle(8104, build)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	store.set_position(agent_id, Vector2(12, 12))

	_check(
		slice.start_travel_via_graph(
			agent_id,
			north_center,
			north_provider,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"baseline local graph travel starts"
	)
	slice.advance_to(2)

	var scheduler_before: int = kernel.scheduler().size()
	var deadline_before: int = store.get_next_deadline(agent_id)
	var position_before: Vector2 = store.get_position(agent_id)
	var motion_end_before: int = slice.motion_end(agent_id)

	_check(
		not slice.start_travel_via_graph(
			agent_id,
			north_center,
			north_provider,
			1,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"start time before the current tick is rejected"
	)
	_check(
		not slice.start_travel_via_graph(
			agent_id,
			north_center,
			north_provider,
			2,
			0,
			ModelScript.ACTIVITY_SLEEP
		),
		"ticks_per_tile 0 is rejected"
	)
	_check(
		not slice.start_travel_via_graph(
			agent_id,
			999,
			north_provider,
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"unknown from-node is rejected"
	)
	_check(
		not slice.start_travel_via_graph(
			agent_id,
			north_center,
			999,
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"unknown to-node is rejected"
	)
	_check(
		not slice.start_travel_via_graph(
			999,
			north_center,
			north_provider,
			2,
			1,
			ModelScript.ACTIVITY_SLEEP
		),
		"unknown agent is rejected"
	)

	_check_eq(kernel.scheduler().size(), scheduler_before, "rejected calls schedule no events")
	_check_eq(store.get_next_deadline(agent_id), deadline_before, "rejected calls keep the deadline")
	_check_vec(store.get_position(agent_id), position_before, "rejected calls keep the position")
	_check_eq(slice.motion_end(agent_id), motion_end_before, "rejected calls keep the motion")


func _test_two_agents_independent_routes() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "multi-agent graph builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_center: int = int(node_by_key["center:north"])
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])
	var graph = build["graph"]
	var provider_tile: Vector2i = graph.get_node(north_provider)["tile"]
	var south_tile: Vector2i = graph.get_node(south_provider)["tile"]

	var bundle = _new_bundle(8105, build)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel_via_graph(
			a,
			north_provider,
			south_provider,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"agent A cross graph travel starts"
	)
	_check(
		slice.start_travel_via_graph(
			b,
			north_center,
			north_provider,
			3,
			2,
			ModelScript.ACTIVITY_SLEEP
		),
		"agent B local graph travel starts later and slower"
	)

	_check_eq(slice.motion_start(a), 0, "A graph motion start")
	_check_eq(slice.motion_end(a), 15, "A graph motion end")
	_check_eq(slice.motion_start(b), 3, "B graph motion start")
	_check_eq(slice.motion_end(b), 9, "B graph motion end")
	_check_eq(store.get_next_deadline(a), 15, "A graph deadline is independent")
	_check_eq(store.get_next_deadline(b), 9, "B graph deadline is independent")
	_check(slice.position_at(a, 9) != slice.position_at(b, 9), "agents follow different graph routes")

	slice.advance_to(9)
	_check_vec(
		store.get_position(b),
		Vector2(provider_tile.x, provider_tile.y),
		"B reaches the north provider at its own arrival"
	)
	_check_eq(store.get_activity(b), ModelScript.ACTIVITY_SLEEP, "B arrival activity")
	_check_eq(store.get_next_deadline(a), 15, "B arrival leaves A's deadline untouched")
	_check(slice.position_at(a, 9) != Vector2(south_tile.x, south_tile.y), "A is not finished at B arrival")

	slice.advance_to(15)
	_check_vec(
		store.get_position(a),
		Vector2(south_tile.x, south_tile.y),
		"A reaches the south provider at its own arrival"
	)
	_check_eq(store.get_activity(a), ModelScript.ACTIVITY_WORK, "A arrival activity")
	_check_eq(
		store.get_next_deadline(a),
		AgentStoreScript.NO_DEADLINE,
		"A arrival clears its own deadline"
	)
	_check_vec(
		store.get_position(b),
		Vector2(provider_tile.x, provider_tile.y),
		"B stays at its own graph goal"
	)


func _test_no_extra_rng_or_clock_state() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "purity graph builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_center: int = int(node_by_key["center:north"])
	var north_provider: int = int(node_by_key["provider:north_granary"])

	var bundle = _new_bundle(8106, build)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	var rng_before: String = str(kernel.rng_streams().get_state())
	var tick_before: int = kernel.tick_index()
	var store_before: Vector2 = store.get_position(agent_id)

	_check(
		slice.start_travel_via_graph(
			agent_id,
			north_center,
			north_provider,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"graph travel starts"
	)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "graph travel consumes no RNG")
	_check_eq(kernel.tick_index(), tick_before, "graph travel adds no clock state")
	_check_vec(store.get_position(agent_id), store_before, "graph travel writes no position before events")
	_check_eq(
		kernel.scheduler().size(),
		3,
		"graph travel schedules only start, end and arrival events"
	)

	for t in range(0, 20):
		slice.position_at(agent_id, t)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "position queries consume no RNG")
	_check_eq(kernel.tick_index(), tick_before, "position queries add no clock state")
	_check_vec(store.get_position(agent_id), store_before, "position queries write no store state")


func _test_cost_geometry_mismatch_rejects_without_side_effects() -> void:
	var graph = RoadGraphScript.new()
	_check(
		graph.add_node(1, Vector2i(0, 0), 0, RoadGraphScript.KIND_SETTLEMENT, false),
		"mismatch graph adds the first node"
	)
	_check(
		graph.add_node(2, Vector2i(15, 0), 0, RoadGraphScript.KIND_ENTRANCE, true),
		"mismatch graph adds the second node"
	)
	_check(
		graph.add_edge(1, 2, 20),
		"mismatch graph adds an edge cost that differs from the Manhattan length"
	)

	var build: Dictionary = {
		"ok": true,
		"graph": graph,
		"node_by_key": {"node:a": 1, "node:b": 2},
		"cluster_by_settlement": {},
		"errors": [],
	}
	var bundle = _new_bundle(8108, build)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	store.set_position(agent_id, Vector2(0, 0))

	var route_result: Dictionary = slice.road_router().route(1, 2)
	_check(bool(route_result.get("found", false)), "mismatch route is found by the router")
	_check_eq(int(route_result.get("cost", -1)), 20, "mismatch route cost is the explicit edge cost")

	var route = RouteGeometryScript.new()
	_check(
		route.from_grid_path([Vector2i(0, 0), Vector2i(15, 0)]),
		"mismatch route geometry builds"
	)
	_check_eq(route.total_length(), 15, "mismatch route Manhattan geometry length is 15")

	var scheduler_before: int = kernel.scheduler().size()
	var deadline_before: int = store.get_next_deadline(agent_id)
	var position_before: Vector2 = store.get_position(agent_id)
	var has_motion_before: bool = slice.has_motion(agent_id)
	var motion_start_before: int = slice.motion_start(agent_id)
	var motion_end_before: int = slice.motion_end(agent_id)

	_check(
		not slice.start_travel_via_graph(
			agent_id,
			1,
			2,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"route whose graph cost differs from the Manhattan geometry is rejected"
	)
	_check_eq(kernel.scheduler().size(), scheduler_before, "mismatch rejection schedules no events")
	_check_eq(store.get_next_deadline(agent_id), deadline_before, "mismatch rejection keeps the deadline")
	_check_vec(store.get_position(agent_id), position_before, "mismatch rejection keeps the position")
	_check_eq(slice.has_motion(agent_id), has_motion_before, "mismatch rejection keeps the motion state")
	_check_eq(slice.motion_start(agent_id), motion_start_before, "mismatch rejection keeps the motion start")
	_check_eq(slice.motion_end(agent_id), motion_end_before, "mismatch rejection keeps the motion end")


func _test_default_graph_cost_matches_manhattan() -> void:
	var build: Dictionary = _build_default_graph()
	_check(bool(build.get("ok", false)), "default graph for cost check builds")
	if not bool(build.get("ok", false)):
		return
	var node_by_key: Dictionary = build["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])
	var graph = build["graph"]

	var bundle = _new_bundle(8109, build)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()

	var route_result: Dictionary = slice.road_router().route(north_provider, south_provider)
	_check(bool(route_result.get("found", false)), "default graph route is found")
	var tile_path: Array = []
	for raw_node in route_result.get("nodes", []):
		tile_path.append(graph.get_node(int(raw_node))["tile"])
	var route = RouteGeometryScript.new()
	_check(route.from_grid_path(tile_path), "default graph route geometry builds")
	_check_eq(
		int(route_result.get("cost", -1)),
		route.total_length(),
		"default graph cost equals the Manhattan geometry length"
	)

	_check(
		slice.start_travel_via_graph(
			agent_id,
			north_provider,
			south_provider,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"default graph travel with cost equal to Manhattan length remains successful"
	)
	_check_eq(slice.motion_end(agent_id), 15, "default graph travel uses the Manhattan duration")
	_check_eq(store.get_next_deadline(agent_id), 15, "default graph travel writes the Manhattan deadline")


func _test_no_graph_rejects() -> void:
	var kernel = KernelScript.new(8107)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store)
	var agent_id: int = slice.create_agent()

	_check(slice.road_graph() == null, "road_graph getter is null without a graph")
	_check(slice.road_router() == null, "road_router getter is null without a graph")
	_check(
		not slice.start_travel_via_graph(
			agent_id,
			1,
			2,
			0,
			1,
			ModelScript.ACTIVITY_WORK
		),
		"start_travel_via_graph rejects without a graph"
	)
	_check_eq(kernel.scheduler().size(), 0, "rejection without a graph schedules no events")
