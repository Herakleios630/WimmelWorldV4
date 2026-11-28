extends Node


const RoadGraphScript = preload("res://src/navigation/road_graph.gd")
const HierarchicalRouterScript = preload("res://src/navigation/hierarchical_router.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_three_cluster_portal_route()
	_test_same_cluster_local_route()
	_test_hierarchical_matches_or_exceeds_flat()
	_test_no_hierarchical_route_without_portal_connection()
	_test_insertion_order_independence()
	_test_no_rng_clock_scheduler_world_state()
	_test_start_equals_goal_and_unknown_ids()
	_test_state_independence_and_repeatability()
	_test_portal_graph_cache_invalidation()
	_test_semantics_only_no_performance_claims()

	if _failures.is_empty():
		print("V2_HIERARCHICAL_ROUTER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_HIERARCHICAL_ROUTER_TESTS_FAILED: " + failure)
		print("V2_HIERARCHICAL_ROUTER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_result(
	result: Dictionary,
	expected_nodes: Array,
	expected_cost: int,
	expected_method: String,
	label: String
) -> void:
	_check(bool(result.get("found", false)), "%s: found" % label)
	_check_eq(int(result.get("cost", -1)), expected_cost, "%s: cost" % label)
	_check_eq(result.get("nodes", []), expected_nodes, "%s: nodes" % label)
	_check_eq(str(result.get("method", "")), expected_method, "%s: method" % label)


func _check_not_found(result: Dictionary, expected_method: String, label: String) -> void:
	_check(not bool(result.get("found", true)), "%s: found is false" % label)
	_check_eq(int(result.get("cost", 0)), -1, "%s: cost is -1" % label)
	_check_eq(result.get("nodes", []), [], "%s: nodes are empty" % label)
	_check_eq(str(result.get("method", "")), expected_method, "%s: method" % label)


func _check_valid_path(graph, result: Dictionary, from_id: int, to_id: int, label: String) -> void:
	var nodes: Array = result.get("nodes", [])
	_check(nodes.size() >= 1, "%s: path is not empty" % label)
	if nodes.is_empty():
		return
	_check_eq(int(nodes[0]), from_id, "%s: starts at the source" % label)
	_check_eq(int(nodes[nodes.size() - 1]), to_id, "%s: ends at the goal" % label)
	var has_portal: bool = false
	for index in range(nodes.size()):
		var node_id: int = int(nodes[index])
		_check(graph.has_node(node_id), "%s: node %d exists" % [label, node_id])
		if bool(graph.get_node(node_id).get("is_portal", false)):
			has_portal = true
		if index > 0:
			var previous_id: int = int(nodes[index - 1])
			_check(
				graph.has_edge(previous_id, node_id),
				"%s: edge %d-%d exists" % [label, previous_id, node_id]
			)
	_check(has_portal, "%s: path contains a portal" % label)


func _build_three_cluster_graph(reverse: bool = false):
	var graph = RoadGraphScript.new()
	var nodes: Array = [
		{"id": 10, "tile": Vector2i(0, 0), "cluster": 1, "kind": "settlement", "portal": true},
		{"id": 11, "tile": Vector2i(1, 0), "cluster": 1, "kind": "intersection", "portal": false},
		{"id": 12, "tile": Vector2i(2, 0), "cluster": 1, "kind": "entrance", "portal": true},
		{"id": 20, "tile": Vector2i(10, 0), "cluster": 2, "kind": "settlement", "portal": true},
		{"id": 21, "tile": Vector2i(11, 0), "cluster": 2, "kind": "intersection", "portal": false},
		{"id": 22, "tile": Vector2i(12, 0), "cluster": 2, "kind": "entrance", "portal": true},
		{"id": 30, "tile": Vector2i(20, 0), "cluster": 3, "kind": "settlement", "portal": true},
		{"id": 31, "tile": Vector2i(21, 0), "cluster": 3, "kind": "intersection", "portal": false},
		{"id": 32, "tile": Vector2i(22, 0), "cluster": 3, "kind": "entrance", "portal": true},
	]
	var edges: Array = [
		{"a": 10, "b": 11, "cost": 2},
		{"a": 11, "b": 12, "cost": 3},
		{"a": 20, "b": 21, "cost": 1},
		{"a": 21, "b": 22, "cost": 2},
		{"a": 30, "b": 31, "cost": 2},
		{"a": 31, "b": 32, "cost": 2},
		{"a": 12, "b": 22, "cost": 4},
		{"a": 22, "b": 32, "cost": 3},
	]
	if reverse:
		nodes.reverse()
		edges.reverse()
	for record in nodes:
		var node_id: int = int(record["id"])
		var tile: Vector2i = record["tile"]
		var cluster_id: int = int(record["cluster"])
		var kind: String = record["kind"]
		var is_portal: bool = bool(record["portal"])
		_check(
			graph.add_node(node_id, tile, cluster_id, kind, is_portal),
			"graph node %d accepted" % node_id
		)
	for edge in edges:
		var a: int = int(edge["a"])
		var b: int = int(edge["b"])
		var cost: int = int(edge["cost"])
		_check(graph.add_edge(a, b, cost), "graph edge %d-%d accepted" % [a, b])
	return graph


func _test_three_cluster_portal_route() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)
	var result: Dictionary = router.route(10, 32)
	_check_result(result, [10, 11, 12, 22, 32], 12, "hierarchical", "three cluster route")
	_check_valid_path(graph, result, 10, 32, "three cluster route")

	var reversed: Dictionary = router.route(32, 10)
	_check(bool(reversed.get("found", false)), "reverse hierarchical route found")
	_check_eq(str(reversed.get("method", "")), "hierarchical", "reverse route is hierarchical")
	_check_valid_path(graph, reversed, 32, 10, "reverse three cluster route")


func _test_same_cluster_local_route() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)
	var result: Dictionary = router.route(10, 12)
	var flat: Dictionary = router.flat_route(10, 12)
	_check_result(result, [10, 11, 12], 5, "local", "same cluster route")
	_check(bool(flat.get("found", false)), "flat reference found in the same cluster")
	_check_eq(int(result["cost"]), int(flat["cost"]), "local cost equals the flat reference")
	_check_eq(result["nodes"], flat["nodes"], "local nodes equal the flat reference")

	var identical: Dictionary = router.route(20, 22)
	var flat_identical: Dictionary = router.flat_route(20, 22)
	_check_eq(str(identical["method"]), "local", "second same cluster route is local")
	_check_eq(int(identical["cost"]), int(flat_identical["cost"]), "second local cost equals flat")
	_check_eq(identical["nodes"], flat_identical["nodes"], "second local nodes equal flat")


func _test_hierarchical_matches_or_exceeds_flat() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)
	var result: Dictionary = router.route(10, 32)
	var flat: Dictionary = router.flat_route(10, 32)
	_check(bool(result.get("found", false)), "hierarchical route found")
	_check(bool(flat.get("found", false)), "flat reference found")
	_check(
		int(result["cost"]) >= int(flat["cost"]),
		"hierarchical cost is at least the flat reference cost"
	)
	_check_eq(str(result["method"]), "hierarchical", "cross cluster method is hierarchical")
	_check_valid_path(graph, result, 10, 32, "hierarchical path")


func _test_no_hierarchical_route_without_portal_connection() -> void:
	var graph = RoadGraphScript.new()
	_check(graph.add_node(1, Vector2i(0, 0), 1, "intersection", false), "split node 1 accepted")
	_check(graph.add_node(2, Vector2i(1, 0), 1, "entrance", true), "split cluster 1 portal accepted")
	_check(graph.add_node(4, Vector2i(2, 0), 2, "intersection", false), "split node 4 accepted")
	_check(graph.add_node(5, Vector2i(3, 0), 2, "entrance", true), "split cluster 2 portal accepted")
	_check(graph.add_edge(1, 2, 1), "split edge 1-2 accepted")
	_check(graph.add_edge(4, 5, 1), "split edge 4-5 accepted")
	_check(graph.add_edge(1, 4, 10), "split non-portal cross edge accepted")

	var router = HierarchicalRouterScript.new(graph)
	var flat: Dictionary = router.flat_route(1, 4)
	_check(bool(flat.get("found", false)), "flat reference still finds a cross-cluster path")
	_check_eq(flat.get("nodes", []), [1, 4], "flat reference uses the non-portal cross edge")

	var result: Dictionary = router.route(1, 4)
	_check_not_found(result, "hierarchical", "no portal connection between clusters")
	var result_to_portal: Dictionary = router.route(1, 5)
	_check_not_found(result_to_portal, "hierarchical", "no portal connection to target portal")


func _test_insertion_order_independence() -> void:
	var graph_a = _build_three_cluster_graph(false)
	var graph_b = _build_three_cluster_graph(true)
	var router_a = HierarchicalRouterScript.new(graph_a)
	var router_b = HierarchicalRouterScript.new(graph_b)

	_check_eq(
		router_a.route(10, 32),
		router_b.route(10, 32),
		"hierarchical result independent of insertion order"
	)
	_check_eq(
		router_a.route(20, 10),
		router_b.route(20, 10),
		"reverse hierarchical result independent of insertion order"
	)
	_check_eq(
		router_a.route(10, 12),
		router_b.route(10, 12),
		"local result independent of insertion order"
	)
	_check_eq(
		router_a.flat_route(10, 32),
		router_b.flat_route(10, 32),
		"flat reference independent of insertion order"
	)


func _test_no_rng_clock_scheduler_world_state() -> void:
	var kernel = KernelScript.new(987654)
	var rng_before: Dictionary = kernel.rng_streams().get_state()
	var tick_before: int = kernel.tick_index()
	var map = WorldMapScript.new(8, 8, true)
	var map_version_before: int = map.map_version()

	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)
	router.route(10, 32)
	router.route(32, 10)
	router.route(10, 12)
	router.route(1, 1)
	router.route(99, 10)
	router.flat_route(10, 32)

	var rng_after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(rng_after["base_seed"], rng_before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			rng_after["streams"][stream_name],
			rng_before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)
	_check_eq(kernel.tick_index(), tick_before, "router does not advance the clock")
	_check_eq(map.map_version(), map_version_before, "router does not mutate a world map")

	var forbidden: Array = [
		"map", "_map", "world", "_world", "rng", "_rng",
		"clock", "_clock", "scheduler", "_scheduler",
	]
	for property in router.get_property_list():
		var property_name: String = str(property.get("name", ""))
		_check(
			not forbidden.has(property_name),
			"router exposes no %s state" % property_name
		)


func _test_start_equals_goal_and_unknown_ids() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)

	_check_result(router.route(10, 10), [10], 0, "local", "start equals goal")
	_check_result(router.route(21, 21), [21], 0, "local", "start equals goal at intersection")

	_check_not_found(router.route(99, 10), "none", "unknown source")
	_check_not_found(router.route(10, 99), "none", "unknown goal")
	_check_not_found(router.route(99, 99), "none", "unknown source and goal")
	_check_not_found(router.route(-1, 10), "none", "negative source")

	_check_not_found(router.flat_route(99, 10), "", "flat route with unknown source")
	_check_not_found(router.flat_route(10, 99), "", "flat route with unknown goal")


func _test_state_independence_and_repeatability() -> void:
	var graph = _build_three_cluster_graph()
	var snapshot: Dictionary = graph.get_state()
	var router = HierarchicalRouterScript.new(graph)

	var first: Dictionary = router.route(10, 32)
	var expected_nodes: Array = first["nodes"].duplicate()
	var second: Dictionary = router.route(10, 32)
	_check_eq(first, second, "repeated routes are identical")
	_check_eq(graph.get_state(), snapshot, "routing does not mutate the graph")

	var mutable_nodes: Array = first["nodes"]
	mutable_nodes.append(999)
	var fresh: Dictionary = router.route(10, 32)
	_check_eq(fresh["nodes"], expected_nodes, "route returns fresh node arrays")
	_check_eq(graph.get_state(), snapshot, "returned array mutation does not reach the graph")

	var other_router = HierarchicalRouterScript.new(graph)
	_check_eq(other_router.route(10, 32), fresh, "independent routers yield identical routes")

	var restored = RoadGraphScript.new()
	_check(restored.set_state(snapshot), "restored graph accepted")
	var restored_router = HierarchicalRouterScript.new(restored)
	_check_eq(restored_router.route(10, 32), fresh, "restored graph yields identical routes")
	_check_eq(
		restored_router.flat_route(10, 32),
		router.flat_route(10, 32),
		"restored graph flat reference matches"
	)


func _test_portal_graph_cache_invalidation() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)

	_check_eq(router.portal_graph_build_count(), 0, "portal graph is lazy before the first route")
	var first: Dictionary = router.route(10, 32)
	_check_eq(int(first["cost"]), 12, "baseline hierarchical cost")
	_check_eq(router.portal_graph_build_count(), 1, "portal graph is built once")
	_check(router.portal_cache_size() > 0, "portal cache is populated")
	_check(
		router.portal_cache_size() < graph.node_count(),
		"portal cache stays a derived subset of the graph"
	)

	var second: Dictionary = router.route(10, 32)
	_check_eq(second, first, "repeated route is identical with the cached portal graph")
	_check_eq(router.portal_graph_build_count(), 1, "repeated route reuses the cache")

	var version_before: int = graph.version()
	_check(graph.add_edge(12, 30, 1), "cache-invalidating edge accepted")
	_check(graph.version() > version_before, "graph mutation advances the version")
	var mutated: Dictionary = router.route(10, 32)
	_check_eq(int(mutated["cost"]), 10, "route reflects the mutated graph")
	_check_eq(
		mutated.get("nodes", []),
		[10, 11, 12, 30, 31, 32],
		"mutated route uses the new portal edge"
	)
	_check_eq(router.portal_graph_build_count(), 2, "graph change invalidates the cache")

	router.invalidate_cache()
	var invalidated: Dictionary = router.route(10, 32)
	_check_eq(invalidated, mutated, "explicit invalidation keeps the route identical")
	_check_eq(router.portal_graph_build_count(), 3, "explicit invalidation forces a rebuild")

	var snapshot: Dictionary = graph.get_state()
	var restored = RoadGraphScript.new()
	_check(restored.set_state(snapshot), "restored cache graph accepted")
	var restored_router = HierarchicalRouterScript.new(restored)
	var restored_route: Dictionary = restored_router.route(10, 32)
	_check_eq(restored_route, mutated, "restored graph routes identically")
	_check_eq(restored_router.portal_graph_build_count(), 1, "restored router builds once")

	var altered: Dictionary = snapshot.duplicate(true)
	altered["edges"].append({"a": 10, "b": 32, "cost": 1})
	_check(restored.set_state(altered), "restored set_state accepted")
	var rerouted: Dictionary = restored_router.route(10, 32)
	_check_eq(int(rerouted["cost"]), 1, "set_state invalidates the cached portal graph")
	_check_eq(rerouted.get("nodes", []), [10, 32], "set_state route uses the new portal edge")
	_check_eq(restored_router.portal_graph_build_count(), 2, "set_state rebuilds the portal graph")


func _test_semantics_only_no_performance_claims() -> void:
	var graph = _build_three_cluster_graph()
	var router = HierarchicalRouterScript.new(graph)
	var result: Dictionary = router.route(10, 32)

	_check_eq(result.size(), 4, "route result has exactly four keys")
	for key in ["found", "cost", "nodes", "method"]:
		_check(result.has(key), "route result contains '%s'" % key)
	for forbidden_key in ["ms", "milliseconds", "elapsed", "speedup", "benchmark", "profile"]:
		_check(not result.has(forbidden_key), "route result has no '%s'" % forbidden_key)

	var forbidden_methods: Array = [
		"benchmark", "measure", "profile", "timings",
		"hierarchy_speedup", "compare_with_flat",
	]
	for method_name in forbidden_methods:
		_check(
			not router.has_method(method_name),
			"router exposes no '%s' method" % method_name
		)

	_check_eq(router.flat_route(10, 32).size(), 3, "flat reference returns find_path fields")
	var flat: Dictionary = router.flat_route(10, 32)
	for key in ["found", "cost", "nodes"]:
		_check(flat.has(key), "flat reference contains '%s'" % key)
		_check(not flat.has("method"), "flat reference does not claim a method")
