extends Node


const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")
const RoadGraphBuilderScript = preload("res://src/navigation/road_graph_builder.gd")
const HierarchicalRouterScript = preload("res://src/navigation/hierarchical_router.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

const ROAD_PATH: String = "res://data/navigation/valley_roads.json"

var _failures: Array[String] = []


func _ready() -> void:
	_test_default_data_graph()
	_test_nodes_clusters_portals()
	_test_road_route()
	_test_hierarchical_router()
	_test_without_road_record()
	_test_input_order_independence()
	_test_invalid_inputs_are_rejected()
	_test_no_rng_clock_scheduler_world_state()
	_test_save_load()

	if _failures.is_empty():
		print("V2_ROAD_GRAPH_BUILDER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ROAD_GRAPH_BUILDER_TESTS_FAILED: " + failure)
		print("V2_ROAD_GRAPH_BUILDER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _has_error(result: Dictionary, needle: String) -> bool:
	for message in result.get("errors", []):
		if String(message).contains(needle):
			return true
	return false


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


func _synthetic_settlements() -> Array:
	return [
		{
			"id": "beta",
			"center": [10, 10],
			"providers": [
				{"id": "p_d", "tile": [11, 10]},
				{"id": "p_c", "tile": [10, 11]},
			],
		},
		{
			"id": "alpha",
			"center": [0, 0],
			"providers": [
				{"id": "p_b", "tile": [1, 0]},
				{"id": "p_a", "tile": [0, 1]},
			],
		},
	]


func _synthetic_roads() -> Array:
	return [
		{"a": "provider:p_a", "b": "provider:p_d", "cost": 20},
	]


func _build_default() -> Dictionary:
	return RoadGraphBuilderScript.new().build(_load_default_settlements(), _load_default_roads())


func _test_default_data_graph() -> void:
	var settlements: Array = _load_default_settlements()
	var roads: Array = _load_default_roads()
	_check_eq(settlements.size(), 2, "default settlement records load")
	_check_eq(roads.size(), 1, "default road file carries one cross edge")

	var result: Dictionary = RoadGraphBuilderScript.new().build(settlements, roads)
	_check(bool(result.get("ok", false)), "default build is ok")
	_check_eq(result.get("errors", []), [], "default build has no errors")

	var graph = result["graph"]
	_check_eq(graph.node_count(), 4, "default graph has four nodes")
	_check_eq(graph.edge_count(), 3, "default graph has two settlement edges and one cross road")
	_check_eq(graph.node_ids(), [1, 2, 3, 4], "node ids are assigned as 1..N")

	var node_by_key: Dictionary = result["node_by_key"]
	_check_eq(node_by_key.size(), 4, "node_by_key maps every node")
	_check_eq(int(node_by_key["center:north"]), 1, "center:north is the first sorted key")
	_check_eq(int(node_by_key["center:south"]), 2, "center:south is the second sorted key")
	_check_eq(int(node_by_key["provider:north_granary"]), 3, "provider:north_granary is the third sorted key")
	_check_eq(
		int(node_by_key["provider:south_timber_yard"]),
		4,
		"provider:south_timber_yard is the fourth sorted key"
	)

	var cluster_by_settlement: Dictionary = result["cluster_by_settlement"]
	_check_eq(cluster_by_settlement.size(), 2, "cluster map covers both settlements")
	_check_eq(int(cluster_by_settlement["north"]), 0, "north has the first cluster id")
	_check_eq(int(cluster_by_settlement["south"]), 1, "south has the second cluster id")

	var north: Dictionary = graph.get_node(int(node_by_key["center:north"]))
	_check_eq(north.get("tile"), Vector2i(12, 12), "center tile comes from north data")
	var south: Dictionary = graph.get_node(int(node_by_key["center:south"]))
	_check_eq(south.get("tile"), Vector2i(20, 20), "center tile comes from south data")


func _test_nodes_clusters_portals() -> void:
	var result: Dictionary = _build_default()
	_check(bool(result.get("ok", false)), "portal build is ok")
	if not bool(result.get("ok", false)):
		return
	var graph = result["graph"]
	var node_by_key: Dictionary = result["node_by_key"]

	var center_north: Dictionary = graph.get_node(int(node_by_key["center:north"]))
	_check_eq(center_north.get("kind"), "settlement", "center node kind is settlement")
	_check_eq(center_north.get("is_portal"), false, "center node is not a portal")
	_check_eq(int(center_north.get("cluster_id", -1)), 0, "center node carries its settlement cluster")

	var provider_north: Dictionary = graph.get_node(int(node_by_key["provider:north_granary"]))
	_check_eq(provider_north.get("kind"), "entrance", "provider node kind is entrance")
	_check_eq(provider_north.get("is_portal"), true, "provider node is a portal")
	_check_eq(int(provider_north.get("cluster_id", -1)), 0, "provider node carries its settlement cluster")
	_check_eq(provider_north.get("tile"), Vector2i(15, 12), "provider tile comes from north data")

	var center_south: Dictionary = graph.get_node(int(node_by_key["center:south"]))
	_check_eq(center_south.get("is_portal"), false, "south center is not a portal")
	_check_eq(int(center_south.get("cluster_id", -1)), 1, "south center is in the second cluster")
	var provider_south: Dictionary = graph.get_node(int(node_by_key["provider:south_timber_yard"]))
	_check_eq(provider_south.get("is_portal"), true, "south provider is a portal")
	_check_eq(int(provider_south.get("cluster_id", -1)), 1, "south provider is in the second cluster")
	_check_eq(provider_south.get("tile"), Vector2i(22, 20), "provider tile comes from south data")

	_check_eq(graph.cluster_portals(0), [int(node_by_key["provider:north_granary"])], "cluster 0 exposes only its provider portal")
	_check_eq(graph.cluster_portals(1), [int(node_by_key["provider:south_timber_yard"])], "cluster 1 exposes only its provider portal")


func _test_road_route() -> void:
	var result: Dictionary = _build_default()
	_check(bool(result.get("ok", false)), "route build is ok")
	if not bool(result.get("ok", false)):
		return
	var graph = result["graph"]
	var node_by_key: Dictionary = result["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])

	var path: Dictionary = graph.find_path(north_provider, south_provider)
	_check(bool(path.get("found", false)), "north provider reaches south provider")
	_check_eq(int(path.get("cost", -1)), 15, "cross road cost is the Manhattan tile distance")
	_check_eq(path.get("nodes", []), [north_provider, south_provider], "route uses the direct cross edge")
	_check_eq(graph.get_edge_cost(north_provider, south_provider), 15, "direct cross edge exists with cost 15")
	_check_eq(graph.get_edge_cost(south_provider, north_provider), 15, "cross edge is undirected")

	var reverse: Dictionary = graph.find_path(south_provider, north_provider)
	_check(bool(reverse.get("found", false)), "reverse cross route is found")
	_check_eq(int(reverse.get("cost", -1)), 15, "reverse cross route cost is symmetric")


func _test_hierarchical_router() -> void:
	var result: Dictionary = _build_default()
	_check(bool(result.get("ok", false)), "hierarchical build is ok")
	if not bool(result.get("ok", false)):
		return
	var graph = result["graph"]
	var node_by_key: Dictionary = result["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])
	var north_center: int = int(node_by_key["center:north"])

	var router = HierarchicalRouterScript.new(graph)
	var cross: Dictionary = router.route(north_provider, south_provider)
	_check(bool(cross.get("found", false)), "hierarchical provider route is found")
	_check_eq(int(cross.get("cost", -1)), 15, "hierarchical provider route cost is 15")
	_check_eq(cross.get("nodes", []), [north_provider, south_provider], "hierarchical route is valid")
	_check_eq(str(cross.get("method", "")), "hierarchical", "cross cluster route is hierarchical")

	var local: Dictionary = router.route(north_center, north_provider)
	_check(bool(local.get("found", false)), "local center route is found")
	_check_eq(int(local.get("cost", -1)), 3, "local center route uses the Manhattan settlement edge")
	_check_eq(local.get("nodes", []), [north_center, north_provider], "local center route is valid")
	_check_eq(str(local.get("method", "")), "local", "same cluster route is local")


func _test_without_road_record() -> void:
	var settlements: Array = _load_default_settlements()
	var result: Dictionary = RoadGraphBuilderScript.new().build(settlements, [])
	_check(bool(result.get("ok", false)), "build without roads is still ok")
	if not bool(result.get("ok", false)):
		return
	var graph = result["graph"]
	var node_by_key: Dictionary = result["node_by_key"]
	_check_eq(graph.node_count(), 4, "no road record keeps four nodes")
	_check_eq(graph.edge_count(), 2, "no road record keeps only the two settlement edges")

	var router = HierarchicalRouterScript.new(graph)
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])

	var hierarchical: Dictionary = router.route(north_provider, south_provider)
	_check(not bool(hierarchical.get("found", true)), "no cross road means no hierarchical route")
	_check_eq(str(hierarchical.get("method", "")), "hierarchical", "missing hierarchy is not a flat fallback")

	var flat: Dictionary = router.flat_route(north_provider, south_provider)
	_check(not bool(flat.get("found", true)), "no cross road means no flat route either")
	_check_eq(int(flat.get("cost", 0)), -1, "flat missing route cost is -1")
	_check_eq(flat.get("nodes", []), [], "flat missing route has no nodes")


func _test_input_order_independence() -> void:
	var builder = RoadGraphBuilderScript.new()

	var forward: Dictionary = builder.build(_synthetic_settlements(), _synthetic_roads())
	_check(bool(forward.get("ok", false)), "synthetic forward build is ok")

	var reversed_settlements: Array = _synthetic_settlements()
	reversed_settlements.reverse()
	for record in reversed_settlements:
		(record["providers"] as Array).reverse()
	var reversed_roads: Array = _synthetic_roads()
	reversed_roads.reverse()
	var backward: Dictionary = builder.build(reversed_settlements, reversed_roads)
	_check(bool(backward.get("ok", false)), "synthetic reversed build is ok")

	if not bool(forward.get("ok", false)) or not bool(backward.get("ok", false)):
		return

	_check_eq(forward.get("node_by_key"), backward.get("node_by_key"), "node ids are independent of input order")
	_check_eq(
		forward.get("cluster_by_settlement"),
		backward.get("cluster_by_settlement"),
		"cluster ids are independent of input order"
	)
	_check_eq(
		(forward["graph"] as Object).get_state(),
		(backward["graph"] as Object).get_state(),
		"graph state is independent of input order"
	)

	var node_by_key: Dictionary = forward["node_by_key"]
	var expected_keys: Array[String] = [
		"center:alpha",
		"center:beta",
		"provider:p_a",
		"provider:p_b",
		"provider:p_c",
		"provider:p_d",
	]
	for index in range(expected_keys.size()):
		_check_eq(int(node_by_key[expected_keys[index]]), index + 1, "sorted key '%s' has id %d" % [expected_keys[index], index + 1])
	_check_eq(int((forward["cluster_by_settlement"] as Dictionary)["alpha"]), 0, "alpha is cluster 0")
	_check_eq(int((forward["cluster_by_settlement"] as Dictionary)["beta"]), 1, "beta is cluster 1")

	var forward_again: Dictionary = builder.build(_synthetic_settlements(), _synthetic_roads())
	_check_eq(forward.get("node_by_key"), forward_again.get("node_by_key"), "repeated build yields identical node ids")
	_check_eq(
		(forward["graph"] as Object).get_state(),
		(forward_again["graph"] as Object).get_state(),
		"repeated build yields identical graph state"
	)


func _expect_failure(settlements: Array, roads: Array, label: String, needle: String) -> void:
	var result: Dictionary = RoadGraphBuilderScript.new().build(settlements, roads)
	_check(not bool(result.get("ok", true)), label + ": ok is false")
	_check(result.get("graph") == null, label + ": no partial graph is returned")
	_check_eq(result.get("node_by_key"), {}, label + ": node_by_key is empty")
	_check_eq(result.get("cluster_by_settlement"), {}, label + ": cluster map is empty")
	_check(_has_error(result, needle), label + ": reports '" + needle + "'")


func _test_invalid_inputs_are_rejected() -> void:
	var settlements: Array = _load_default_settlements()

	_expect_failure(
		settlements,
		[{"a": "provider:north_granary", "b": "provider:missing", "cost": 5}],
		"unknown road endpoint",
		"unknown endpoint"
	)
	_expect_failure(
		settlements,
		[{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": 0}],
		"zero road cost",
		"cost must be a positive integer"
	)
	_expect_failure(
		settlements,
		[{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": -3}],
		"negative road cost",
		"cost must be a positive integer"
	)
	_expect_failure(
		settlements,
		[{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": 1.5}],
		"fractional road cost",
		"cost must be a positive integer"
	)
	_expect_failure(
		settlements,
		[{"a": "provider:north_granary", "b": "provider:north_granary", "cost": 5}],
		"self road edge",
		"self edge is not allowed"
	)
	_expect_failure(
		settlements,
		[
			{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": 15},
			{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": 15},
		],
		"duplicate road edge",
		"duplicate edge"
	)
	_expect_failure(
		settlements,
		[
			{"a": "provider:north_granary", "b": "provider:south_timber_yard", "cost": 15},
			{"a": "provider:south_timber_yard", "b": "provider:north_granary", "cost": 15},
		],
		"duplicate reversed road edge",
		"duplicate edge"
	)

	_expect_failure(
		[{"center": [1, 1], "providers": []}],
		[],
		"settlement without id",
		"non-empty string 'id'"
	)
	_expect_failure(
		[{"id": "alpha", "center": [-1, 2], "providers": []}],
		[],
		"negative center",
		"'center' must be a tile"
	)
	_expect_failure(
		[{"id": "alpha", "center": [1.5, 2], "providers": []}],
		[],
		"fractional center",
		"'center' must be a tile"
	)
	_expect_failure(
		[{"id": "alpha", "center": [1, 1]}],
		[],
		"missing providers",
		"'providers' must be an array"
	)
	_expect_failure(
		[
			{"id": "alpha", "center": [0, 0], "providers": []},
			{"id": "alpha", "center": [9, 9], "providers": []},
		],
		[],
		"duplicate settlement id",
		"duplicate id"
	)
	_expect_failure(
		[{"id": "alpha", "center": [0, 0], "providers": [{"id": "pa", "tile": [-1, 0]}]}],
		[],
		"negative provider tile",
		"'tile' must be a tile"
	)
	_expect_failure(
		[
			{"id": "alpha", "center": [0, 0], "providers": [{"id": "shared", "tile": [1, 0]}]},
			{"id": "beta", "center": [5, 5], "providers": [{"id": "shared", "tile": [6, 5]}]},
		],
		[],
		"duplicate provider id across settlements",
		"duplicate provider id"
	)
	_expect_failure(
		[{"id": "alpha", "center": [0, 0], "providers": [{"id": "pa", "tile": [0, 0]}]}],
		[],
		"center tile equals provider tile",
		"non-positive Manhattan cost"
	)


func _test_no_rng_clock_scheduler_world_state() -> void:
	var settlements: Array = _load_default_settlements()
	var roads: Array = _load_default_roads()

	var kernel = KernelScript.new(987654)
	var rng_before: Dictionary = kernel.rng_streams().get_state()
	var tick_before: int = kernel.tick_index()
	var map = WorldMapScript.new(8, 8, true)
	var map_version_before: int = map.map_version()

	var builder = RoadGraphBuilderScript.new()
	var result: Dictionary = builder.build(settlements, roads)
	_check(bool(result.get("ok", false)), "purity build is ok")
	builder.build(settlements, [])
	builder.build([], [])
	builder.build(settlements, [{"a": "provider:north_granary", "b": "provider:missing", "cost": 1}])

	var rng_after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(rng_after["base_seed"], rng_before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			rng_after["streams"][stream_name],
			rng_before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)
	_check_eq(kernel.tick_index(), tick_before, "builder does not advance the clock")
	_check_eq(map.map_version(), map_version_before, "builder does not mutate a world map")

	var forbidden: Array = [
		"map", "_map", "world", "_world", "rng", "_rng",
		"clock", "_clock", "scheduler", "_scheduler",
	]
	for property in builder.get_property_list():
		var property_name: String = str(property.get("name", ""))
		_check(not forbidden.has(property_name), "builder exposes no %s state" % property_name)

	var forbidden_methods: Array = ["benchmark", "measure", "profile", "timings"]
	for method_name in forbidden_methods:
		_check(not builder.has_method(method_name), "builder exposes no '%s' method" % method_name)


func _test_save_load() -> void:
	var result: Dictionary = _build_default()
	_check(bool(result.get("ok", false)), "save/load build is ok")
	if not bool(result.get("ok", false)):
		return
	var graph = result["graph"]
	var snapshot: Dictionary = graph.get_state()
	_check_eq(int(snapshot.get("state_version", -1)), RoadGraphScript.STATE_VERSION, "snapshot has the graph state version")

	var restored = RoadGraphScript.new()
	_check(restored.set_state(snapshot), "built graph state can be restored")
	_check_eq(restored.get_state(), snapshot, "restored state matches the built graph")
	_check_eq(restored.node_count(), 4, "restored graph keeps four nodes")
	_check_eq(restored.edge_count(), 3, "restored graph keeps three edges")

	var node_by_key: Dictionary = result["node_by_key"]
	var north_provider: int = int(node_by_key["provider:north_granary"])
	var south_provider: int = int(node_by_key["provider:south_timber_yard"])
	var router = HierarchicalRouterScript.new(restored)
	var route: Dictionary = router.route(north_provider, south_provider)
	_check(bool(route.get("found", false)), "restored graph routes across clusters")
	_check_eq(int(route.get("cost", -1)), 15, "restored cross route cost is 15")
	_check_eq(str(route.get("method", "")), "hierarchical", "restored cross route is hierarchical")

	var flat: Dictionary = router.flat_route(north_provider, south_provider)
	_check(bool(flat.get("found", false)), "restored graph has a flat reference route")
	_check_eq(int(flat.get("cost", -1)), 15, "restored flat route cost is 15")
	_check_eq(flat.get("nodes", []), [north_provider, south_provider], "restored flat route uses the cross edge")
