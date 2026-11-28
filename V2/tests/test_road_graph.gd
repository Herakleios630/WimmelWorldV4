extends Node


const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_nodes_clusters_portals()
	_test_shortest_path_costs()
	_test_tie_break_smallest_id()
	_test_special_cases_and_rejections()
	_test_order_independent_of_insertion()
	_test_state_roundtrip()
	_test_version_tracking()
	_test_matches_local_astar()
	_test_no_rng_clock_world_state()
	_test_explicit_core_only()

	if _failures.is_empty():
		print("V2_ROAD_GRAPH_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ROAD_GRAPH_TESTS_FAILED: " + failure)
		print("V2_ROAD_GRAPH_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_result(result: Dictionary, expected_nodes: Array, expected_cost: int, label: String) -> void:
	_check(bool(result.get("found", false)), "%s: found" % label)
	_check_eq(int(result.get("cost", -1)), expected_cost, "%s: cost" % label)
	_check_eq(result.get("nodes", []), expected_nodes, "%s: nodes" % label)


func _check_not_found(result: Dictionary, label: String) -> void:
	_check(not bool(result.get("found", true)), "%s: found is false" % label)
	_check_eq(int(result.get("cost", 0)), -1, "%s: cost is -1" % label)
	_check_eq(result.get("nodes", []), [], "%s: nodes are empty" % label)


func _test_nodes_clusters_portals() -> void:
	var graph = RoadGraphScript.new()
	_check(graph.add_node(10, Vector2i(0, 0), 1, "settlement", true), "settlement node accepted")
	_check(graph.add_node(11, Vector2i(1, 0), 1, "intersection", false), "intersection node accepted")
	_check(graph.add_node(12, Vector2i(2, 0), 1, "entrance", true), "entrance node accepted")
	_check(graph.add_node(20, Vector2i(10, 10), 2, "settlement", true), "second cluster accepted")
	_check(graph.add_node(21, Vector2i(11, 10), 2, "intersection", false), "second cluster intersection accepted")
	_check(graph.add_node(30, Vector2i(20, 20), 3, "entrance", true), "third cluster accepted")

	_check(graph.add_edge(10, 11, 2), "edge 10-11 accepted")
	_check(graph.add_edge(11, 12, 3), "edge 11-12 accepted")
	_check(graph.add_edge(11, 20, 5), "edge 11-20 accepted")
	_check(graph.add_edge(20, 21, 1), "edge 20-21 accepted")
	_check(graph.add_edge(21, 30, 4), "edge 21-30 accepted")

	_check_eq(graph.node_count(), 6, "node count matches the six explicit nodes")
	_check_eq(graph.edge_count(), 5, "edge count matches the five explicit edges")
	_check_eq(graph.node_ids(), [10, 11, 12, 20, 21, 30], "node ids are ascending")
	_check_eq(graph.cluster_ids(), [1, 2, 3], "cluster ids are ascending")
	_check_eq(graph.cluster_portals(1), [10, 12], "cluster 1 portals are ascending")
	_check_eq(graph.cluster_portals(2), [20], "cluster 2 portal is explicit")
	_check_eq(graph.cluster_portals(3), [30], "cluster 3 portal is explicit")
	_check_eq(graph.cluster_portals(99), [], "unknown cluster has no portals")

	var entrance: Dictionary = graph.get_node(12)
	_check_eq(entrance.get("id", -1), 12, "node id getter")
	_check_eq(entrance.get("tile", Vector2i(-1, -1)), Vector2i(2, 0), "node tile getter")
	_check_eq(entrance.get("cluster_id", -1), 1, "node cluster getter")
	_check_eq(entrance.get("kind", ""), "entrance", "node kind getter")
	_check_eq(entrance.get("is_portal", false), true, "node portal getter")

	_check_eq(graph.get_neighbors(11), [10, 12, 20], "neighbors are ascending by id")
	_check_eq(graph.get_neighbors(10), [11], "leaf neighbor is stable")
	_check_eq(graph.get_neighbors(99), [], "unknown node has no neighbors")
	_check_eq(graph.get_edge_cost(11, 10), 2, "undirected edge cost is symmetric")
	_check_eq(graph.get_edge_cost(10, 11), 2, "undirected edge cost is symmetric other way")
	_check_eq(graph.get_edge_cost(10, 12), -1, "missing edge cost is -1")

	_check(not graph.add_node(10, Vector2i(0, 0), 1, "settlement", true), "duplicate node id rejected")
	_check(not graph.add_node(40, Vector2i(3, 0), 1, "bogus", false), "unknown node kind rejected")
	_check(not graph.add_node(41, Vector2i(3, 0), -1, "settlement", false), "negative cluster rejected")
	_check_eq(graph.node_count(), 6, "rejected nodes do not mutate the graph")


func _test_shortest_path_costs() -> void:
	var graph = RoadGraphScript.new()
	for id in [1, 2, 3, 4]:
		_check(graph.add_node(id, Vector2i(id, 0), 1, "intersection", false), "graph node %d accepted" % id)
	_check(graph.add_edge(1, 2, 4), "edge 1-2 accepted")
	_check(graph.add_edge(2, 3, 1), "edge 2-3 accepted")
	_check(graph.add_edge(3, 4, 7), "edge 3-4 accepted")
	_check(graph.add_edge(1, 4, 20), "edge 1-4 accepted")
	_check(graph.add_edge(2, 4, 3), "edge 2-4 accepted")

	_check_result(graph.find_path(1, 4), [1, 2, 4], 7, "1->4 prefers the cheap two-hop route")
	_check_result(graph.find_path(1, 3), [1, 2, 3], 5, "1->3 sums two edges")
	_check_result(graph.find_path(2, 4), [2, 4], 3, "2->4 uses the direct edge")
	_check_result(graph.find_path(4, 1), [4, 2, 1], 7, "4->1 is symmetric")
	_check_result(graph.find_path(1, 1), [1], 0, "start equals goal returns cost 0")


func _test_tie_break_smallest_id() -> void:
	var graph = RoadGraphScript.new()
	for id in [1, 2, 3, 5]:
		_check(graph.add_node(id, Vector2i(id, 0), 1, "intersection", false), "tie node %d accepted" % id)
	_check(graph.add_edge(1, 2, 1), "tie edge 1-2 accepted")
	_check(graph.add_edge(1, 3, 1), "tie edge 1-3 accepted")
	_check(graph.add_edge(2, 5, 1), "tie edge 2-5 accepted")
	_check(graph.add_edge(3, 5, 1), "tie edge 3-5 accepted")

	_check_result(graph.find_path(1, 5), [1, 2, 5], 2, "equal cost prefers the smaller next node id")
	_check_result(graph.find_path(1, 5), [1, 2, 5], 2, "tie result is stable on repeat")

	var reversed = RoadGraphScript.new()
	for id in [5, 3, 2, 1]:
		_check(reversed.add_node(id, Vector2i(id, 0), 1, "intersection", false), "reversed tie node %d accepted" % id)
	_check(reversed.add_edge(3, 5, 1), "reversed tie edge 3-5 accepted")
	_check(reversed.add_edge(2, 5, 1), "reversed tie edge 2-5 accepted")
	_check(reversed.add_edge(1, 3, 1), "reversed tie edge 1-3 accepted")
	_check(reversed.add_edge(1, 2, 1), "reversed tie edge 1-2 accepted")
	_check_result(reversed.find_path(1, 5), [1, 2, 5], 2, "tie result is independent of insertion order")


func _test_special_cases_and_rejections() -> void:
	var graph = RoadGraphScript.new()
	_check(graph.add_node(1, Vector2i(0, 0), 1, "intersection", false), "special node 1 accepted")
	_check(graph.add_node(2, Vector2i(1, 0), 1, "intersection", false), "special node 2 accepted")
	_check(graph.add_node(3, Vector2i(9, 9), 2, "settlement", true), "special node 3 accepted")
	_check(graph.add_edge(1, 2, 1), "special edge accepted")

	var baseline: Dictionary = graph.get_state()
	_check_result(graph.find_path(1, 1), [1], 0, "start equals goal")
	_check_not_found(graph.find_path(1, 3), "unreachable goal")
	_check_not_found(graph.find_path(1, 99), "unknown goal")
	_check_not_found(graph.find_path(99, 1), "unknown start")
	_check_eq(graph.get_state(), baseline, "failed searches do not mutate the graph")

	_check(not graph.add_edge(1, 1, 5), "self edge rejected")
	_check(not graph.add_edge(1, 2, 0), "zero cost rejected")
	_check(not graph.add_edge(1, 2, -3), "negative cost rejected")
	_check(not graph.add_edge(2, 1, 7), "duplicate edge in reverse direction rejected")
	_check(not graph.add_edge(1, 99, 1), "edge to unknown node rejected")
	_check(not graph.add_edge(99, 1, 1), "edge from unknown node rejected")
	_check_eq(graph.get_state(), baseline, "rejected edges do not mutate the graph")
	_check_eq(graph.get_neighbors(1), [2], "rejected duplicate keeps one adjacency entry")
	_check_eq(graph.get_neighbors(2), [1], "rejected duplicate keeps reverse adjacency entry")


func _test_order_independent_of_insertion() -> void:
	var graph_a = RoadGraphScript.new()
	var graph_b = RoadGraphScript.new()

	for id in [1, 2, 3, 4, 5]:
		var cluster: int = 1 if id <= 2 else (2 if id <= 4 else 3)
		_check(graph_a.add_node(id, Vector2i(id, id), cluster, "intersection", id == 1 or id == 3 or id == 5), "graph A node %d accepted" % id)
	for id in [5, 4, 3, 2, 1]:
		var cluster: int = 1 if id <= 2 else (2 if id <= 4 else 3)
		_check(graph_b.add_node(id, Vector2i(id, id), cluster, "intersection", id == 1 or id == 3 or id == 5), "graph B node %d accepted" % id)

	_check(graph_a.add_edge(1, 2, 2), "graph A edge 1-2 accepted")
	_check(graph_a.add_edge(2, 3, 3), "graph A edge 2-3 accepted")
	_check(graph_a.add_edge(3, 4, 4), "graph A edge 3-4 accepted")
	_check(graph_a.add_edge(1, 5, 1), "graph A edge 1-5 accepted")
	_check(graph_a.add_edge(5, 4, 1), "graph A edge 5-4 accepted")

	_check(graph_b.add_edge(4, 5, 1), "graph B edge 4-5 accepted")
	_check(graph_b.add_edge(1, 5, 1), "graph B edge 1-5 accepted")
	_check(graph_b.add_edge(4, 3, 4), "graph B edge 4-3 accepted")
	_check(graph_b.add_edge(3, 2, 3), "graph B edge 3-2 accepted")
	_check(graph_b.add_edge(2, 1, 2), "graph B edge 2-1 accepted")

	_check_eq(graph_a.node_ids(), graph_b.node_ids(), "node ids independent of insertion order")
	_check_eq(graph_a.get_state(), graph_b.get_state(), "state independent of dictionary insertion order")
	_check_eq(graph_a.cluster_ids(), graph_b.cluster_ids(), "cluster ids independent of insertion order")
	_check_eq(graph_a.cluster_portals(1), graph_b.cluster_portals(1), "cluster portals independent of insertion order")
	_check_eq(graph_a.cluster_portals(2), graph_b.cluster_portals(2), "second cluster portals independent of insertion order")
	_check_eq(graph_a.cluster_portals(3), graph_b.cluster_portals(3), "third cluster portals independent of insertion order")
	for id in [1, 2, 3, 4, 5]:
		_check_eq(graph_a.get_neighbors(id), graph_b.get_neighbors(id), "neighbors of %d independent of insertion order" % id)
	_check_eq(
		graph_a.find_path(1, 4),
		graph_b.find_path(1, 4),
		"path independent of insertion order"
	)
	_check_result(graph_a.find_path(1, 4), [1, 5, 4], 2, "path uses the cheaper route across clusters")


func _test_state_roundtrip() -> void:
	var graph = RoadGraphScript.new()
	_check(graph.add_node(1, Vector2i(0, 0), 1, "settlement", true), "state node 1 accepted")
	_check(graph.add_node(2, Vector2i(1, 0), 1, "intersection", false), "state node 2 accepted")
	_check(graph.add_node(3, Vector2i(2, 0), 2, "entrance", true), "state node 3 accepted")
	_check(graph.add_node(4, Vector2i(3, 0), 2, "intersection", false), "state node 4 accepted")
	_check(graph.add_edge(1, 2, 4), "state edge 1-2 accepted")
	_check(graph.add_edge(2, 3, 2), "state edge 2-3 accepted")
	_check(graph.add_edge(3, 4, 6), "state edge 3-4 accepted")
	_check(graph.add_edge(1, 4, 15), "state edge 1-4 accepted")

	var snapshot: Dictionary = graph.get_state()
	_check_eq(int(snapshot.get("state_version", -1)), RoadGraphScript.STATE_VERSION, "state version is written")
	_check_eq(int(snapshot.get("state_version", -1)), 1, "state version is one")

	var restored = RoadGraphScript.new()
	_check(restored.set_state(snapshot), "state restore accepted")
	_check_eq(restored.get_state(), snapshot, "restored state matches the snapshot")
	_check_eq(restored.node_count(), 4, "restored node count")
	_check_eq(restored.edge_count(), 4, "restored edge count")
	_check_eq(restored.node_ids(), [1, 2, 3, 4], "restored node order")
	_check_eq(restored.cluster_ids(), [1, 2], "restored cluster ids")
	_check_eq(restored.cluster_portals(1), [1], "restored cluster 1 portals")
	_check_eq(restored.cluster_portals(2), [3], "restored cluster 2 portals")
	_check_eq(restored.get_neighbors(2), [1, 3], "restored adjacency order")
	_check_eq(restored.find_path(1, 4), graph.find_path(1, 4), "restored path matches")
	_check_result(restored.find_path(1, 4), [1, 2, 3, 4], 12, "restored path cost")

	var wrong_version: Dictionary = snapshot.duplicate(true)
	wrong_version["state_version"] = 99
	_check(not restored.set_state(wrong_version), "unsupported state version rejected")
	_check_eq(restored.get_state(), snapshot, "rejected version leaves the graph unchanged")

	var duplicate_edge: Dictionary = snapshot.duplicate(true)
	duplicate_edge["edges"].append({"a": 2, "b": 1, "cost": 9})
	_check(not restored.set_state(duplicate_edge), "duplicate edge in state rejected")
	_check_eq(restored.get_state(), snapshot, "rejected duplicate edge leaves the graph unchanged")

	var missing_node: Dictionary = snapshot.duplicate(true)
	missing_node["edges"].append({"a": 4, "b": 99, "cost": 1})
	_check(not restored.set_state(missing_node), "edge to missing node in state rejected")
	_check_eq(restored.get_state(), snapshot, "rejected missing node edge leaves the graph unchanged")


func _test_version_tracking() -> void:
	var graph = RoadGraphScript.new()
	_check_eq(graph.version(), 0, "new graph version is zero")

	var before: int = graph.version()
	_check(graph.add_node(1, Vector2i(0, 0), 1, "settlement", false), "version node 1 accepted")
	_check(graph.version() > before, "successful add_node advances the version")

	before = graph.version()
	_check(
		not graph.add_node(1, Vector2i(0, 0), 1, "settlement", false),
		"duplicate version node rejected"
	)
	_check_eq(graph.version(), before, "rejected add_node keeps the version")

	before = graph.version()
	_check(graph.add_node(2, Vector2i(1, 0), 1, "entrance", true), "version node 2 accepted")
	_check(graph.version() > before, "second add_node advances the version")

	before = graph.version()
	_check(not graph.add_edge(1, 1, 5), "version self edge rejected")
	_check_eq(graph.version(), before, "rejected self edge keeps the version")
	_check(not graph.add_edge(1, 2, 0), "version zero-cost edge rejected")
	_check_eq(graph.version(), before, "rejected zero-cost edge keeps the version")
	_check(not graph.add_edge(1, 99, 2), "version unknown-node edge rejected")
	_check_eq(graph.version(), before, "rejected unknown-node edge keeps the version")

	before = graph.version()
	_check(graph.add_edge(1, 2, 3), "version edge accepted")
	_check(graph.version() > before, "successful add_edge advances the version")

	before = graph.version()
	_check(not graph.add_edge(2, 1, 3), "version duplicate edge rejected")
	_check_eq(graph.version(), before, "rejected duplicate edge keeps the version")

	var snapshot: Dictionary = graph.get_state()
	_check(not snapshot.has("version"), "state does not persist the runtime version")
	before = graph.version()
	_check(graph.set_state(snapshot), "version state restore accepted")
	_check(graph.version() > before, "successful set_state assigns a new version")
	_check_eq(int(graph.get_state().size()), int(snapshot.size()), "set_state keeps the state shape")

	before = graph.version()
	var wrong_version: Dictionary = snapshot.duplicate(true)
	wrong_version["state_version"] = 99
	_check(not graph.set_state(wrong_version), "version unsupported state rejected")
	_check_eq(graph.version(), before, "rejected set_state keeps the version")


func _test_matches_local_astar() -> void:
	var map = WorldMapScript.new(12, 12, true)
	for y in range(12):
		if y != 10:
			map.set_walkable(6, y, false)
	map.set_walkable(6, 10, true)

	var pathfinder = GridPathfinderScript.new(map)
	var path: Array = pathfinder.find_path(Vector2i(0, 0), Vector2i(11, 0))
	_check(path.size() > 0, "A* reference route exists")
	_check_eq(path[0], Vector2i(0, 0), "A* reference starts at the start")
	_check_eq(path[path.size() - 1], Vector2i(11, 0), "A* reference ends at the goal")

	var graph = RoadGraphScript.new()
	for cell in path:
		var tile: Vector2i = cell
		var id: int = tile.y * 12 + tile.x
		_check(graph.add_node(id, tile, 1, "intersection", false), "A* route node %d accepted" % id)
	for i in range(path.size() - 1):
		var from_cell: Vector2i = path[i]
		var to_cell: Vector2i = path[i + 1]
		var from_id: int = from_cell.y * 12 + from_cell.x
		var to_id: int = to_cell.y * 12 + to_cell.x
		_check(graph.add_edge(from_id, to_id, 1), "A* route edge %d-%d accepted" % [from_id, to_id])

	var first: Vector2i = path[0]
	var last: Vector2i = path[path.size() - 1]
	var result: Dictionary = graph.find_path(first.y * 12 + first.x, last.y * 12 + last.x)
	_check(bool(result.get("found", false)), "RoadGraph route found on the constructed route graph")
	_check_eq(int(result.get("cost", -1)), path.size() - 1, "RoadGraph cost equals A* step count")
	_check_eq(result.get("nodes", []).size(), path.size(), "RoadGraph path visits every A* step")

	var result_nodes: Array = result.get("nodes", [])
	for i in range(result_nodes.size()):
		var node: Dictionary = graph.get_node(int(result_nodes[i]))
		_check_eq(node.get("tile", Vector2i(-1, -1)), path[i], "RoadGraph node tiles follow the A* route")


func _test_no_rng_clock_world_state() -> void:
	var kernel = KernelScript.new(987654)
	var before: Dictionary = kernel.rng_streams().get_state()

	var map = WorldMapScript.new(8, 8, true)
	var map_version_before: int = map.map_version()

	var graph = RoadGraphScript.new()
	_check(graph.add_node(1, Vector2i(0, 0), 1, "settlement", true), "purity node 1 accepted")
	_check(graph.add_node(2, Vector2i(1, 0), 1, "intersection", false), "purity node 2 accepted")
	_check(graph.add_node(3, Vector2i(2, 0), 2, "settlement", true), "purity node 3 accepted")
	_check(graph.add_edge(1, 2, 2), "purity edge 1-2 accepted")
	_check(graph.add_edge(2, 3, 3), "purity edge 2-3 accepted")
	graph.find_path(1, 3)
	graph.find_path(3, 1)
	graph.find_path(1, 99)
	graph.add_edge(1, 1, 1)
	graph.add_node(1, Vector2i(0, 0), 1, "settlement", true)

	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)
	_check_eq(map.map_version(), map_version_before, "road graph does not mutate a world map")

	var second = RoadGraphScript.new()
	_check(second.set_state(graph.get_state()), "second graph restores state")
	_check_eq(graph.find_path(1, 3), second.find_path(1, 3), "independent graphs yield identical paths")


func _test_explicit_core_only() -> void:
	var graph = RoadGraphScript.new()
	_check_eq(graph.node_count(), 0, "empty graph invents no settlement nodes")
	_check_eq(graph.edge_count(), 0, "empty graph invents no edges")
	_check_eq(graph.cluster_ids(), [], "empty graph has no clusters")
	_check_not_found(graph.find_path(1, 2), "empty graph has no path")

	_check(not graph.has_method("build_hierarchy"), "no hierarchy builder is exposed")
	_check(not graph.has_method("benchmark"), "no benchmark API is exposed")
	_check(not graph.has_method("find_route_between_clusters"), "no implicit cluster routing is exposed")

	var has_world_property: bool = false
	for property in graph.get_property_list():
		var property_name: String = str(property.get("name", ""))
		if property_name == "map" or property_name == "world" or property_name == "_map" or property_name == "_world":
			has_world_property = true
	_check(not has_world_property, "road graph holds no world or map reference")
