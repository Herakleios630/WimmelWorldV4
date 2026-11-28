extends Node

## V2-503 hierarchy-vs-flat scale benchmark (raw data only).
##
## This is a technical measurement on a synthetic road graph. It makes no M2/M3
## acceptance claim and does not mark V2-503 as done. It changes no RoadGraph,
## HierarchicalRouter, Dijkstra or cost semantics and touches no world, runtime,
## UI, camera or economy state. No RNG is consumed, no simulation clock is
## advanced and no scheduler event is added. Kernel streams are only captured
## before and after the run to prove they are unchanged.
##
## Synthetic deterministic load (test-local only):
## - 1000 clusters in a line.
## - Each cluster: one settlement center (not a portal) and two entrance
##   portals. Node ids are deterministic: center=c*3+1, portalA=c*3+2,
##   portalB=c*3+3.
## - Local edges cost 1: center-portalA, center-portalB, portalA-portalB.
## - Cross edges cost 5 only between adjacent clusters:
##   portalB(c)-portalA(c+1). Every cluster stays reachable.
## - 3000 nodes and 3999 edges in total.
## - Both modes run the identical 1000 request list: 50 warm-up requests and
##   950 measured requests. Request pairs are cross-cluster center pairs with
##   no identical clusters.
## - One router is shared by both modes. The portal graph is lazy and must be
##   built exactly once for the hierarchical mode; the flat mode never builds it.
##
## Per-query time is measured with Time.get_ticks_usec. Percentiles use
## nearest-rank on the sorted measured samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).
##
## No speedup or acceptance statement is derived from the raw numbers.

const RoadGraphScript = preload("res://src/navigation/road_graph.gd")
const HierarchicalRouterScript = preload("res://src/navigation/hierarchical_router.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const CLUSTERS: int = 1000
const NODES_PER_CLUSTER: int = 3
const NODE_STRIDE: int = 3
const LOCAL_COST: int = 1
const CROSS_COST: int = 5
const LOCAL_EDGES: int = CLUSTERS * 3
const CROSS_EDGES: int = CLUSTERS - 1
const EXPECTED_NODES: int = CLUSTERS * NODES_PER_CLUSTER
const EXPECTED_EDGES: int = LOCAL_EDGES + CROSS_EDGES
const REQUESTS: int = 1000
const WARMUP_REQUESTS: int = 50
const MEASURED_REQUESTS: int = REQUESTS - WARMUP_REQUESTS
const SEED: int = 20261108
const START_STRIDE: int = 7
const START_OFFSET: int = 1
const GOAL_STRIDE: int = 11
const GOAL_OFFSET: int = 13

var _failures: Array[String] = []


func _ready() -> void:
	print(
		"V2_HIERARCHICAL_SCALE percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1"
	)
	var kernel = KernelScript.new(SEED)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var clock_before: String = str(kernel.clock().get_state())
	var scheduler_before: String = str(kernel.scheduler().get_state())
	var tick_before: int = kernel.tick_index()

	var graph = _build_graph()
	var state_before: Dictionary = graph.get_state()
	var version_before: int = graph.version()
	var node_count: int = graph.node_count()
	var edge_count: int = graph.edge_count()
	var router = HierarchicalRouterScript.new(graph)
	var queries: Array = _build_queries()

	var flat_result: Dictionary = _run_mode(router, queries, "flat")
	var flat_builds: int = router.portal_graph_build_count()
	var flat_cache_size: int = router.portal_cache_size()
	var hierarchical_result: Dictionary = _run_mode(router, queries, "hierarchical")
	var hierarchical_builds: int = router.portal_graph_build_count()
	var hierarchical_cache_size: int = router.portal_cache_size()

	var comparison: Dictionary = _verify(graph, queries, flat_result, hierarchical_result)

	_check_eq(node_count, EXPECTED_NODES, "node count matches the synthetic load")
	_check_eq(edge_count, EXPECTED_EDGES, "edge count matches the synthetic load")
	_check(
		str(graph.get_state()) == str(state_before),
		"graph state is unchanged by the benchmark"
	)
	_check_eq(graph.version(), version_before, "graph version is unchanged by the benchmark")
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "benchmark consumed RNG")
	_check_eq(str(kernel.clock().get_state()), clock_before, "benchmark advanced the clock")
	_check_eq(str(kernel.scheduler().get_state()), scheduler_before, "benchmark touched the scheduler")
	_check_eq(kernel.tick_index(), tick_before, "benchmark advanced the tick index")
	_check_eq(flat_builds, 0, "flat mode builds no portal graph")
	_check_eq(hierarchical_builds, 1, "hierarchical mode builds the portal graph exactly once")
	_check(hierarchical_cache_size > 0, "portal cache is populated")
	_check(
		hierarchical_cache_size <= node_count,
		"portal cache is a derived subset of the graph"
	)

	_report("flat", node_count, edge_count, flat_result, comparison, flat_builds, flat_cache_size)
	_report(
		"hierarchical",
		node_count,
		edge_count,
		hierarchical_result,
		comparison,
		hierarchical_builds,
		hierarchical_cache_size
	)

	if _failures.is_empty():
		print("V2_HIERARCHICAL_SCALE_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_HIERARCHICAL_SCALE_FAILED: " + failure)
		print("V2_HIERARCHICAL_SCALE_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _center_id(cluster_id: int) -> int:
	return cluster_id * NODE_STRIDE + 1


func _build_graph():
	var graph = RoadGraphScript.new()
	for cluster_id in range(CLUSTERS):
		var center_id: int = _center_id(cluster_id)
		var portal_a_id: int = center_id + 1
		var portal_b_id: int = center_id + 2
		var tile_x: int = cluster_id * 10
		_check(
			graph.add_node(center_id, Vector2i(tile_x, 0), cluster_id, "settlement", false),
			"center node %d accepted" % center_id
		)
		_check(
			graph.add_node(portal_a_id, Vector2i(tile_x + 1, 0), cluster_id, "entrance", true),
			"portal node %d accepted" % portal_a_id
		)
		_check(
			graph.add_node(portal_b_id, Vector2i(tile_x + 2, 0), cluster_id, "entrance", true),
			"portal node %d accepted" % portal_b_id
		)

	for cluster_id in range(CLUSTERS):
		var center_id: int = _center_id(cluster_id)
		_check(
			graph.add_edge(center_id, center_id + 1, LOCAL_COST),
			"local edge %d-%d accepted" % [center_id, center_id + 1]
		)
		_check(
			graph.add_edge(center_id, center_id + 2, LOCAL_COST),
			"local edge %d-%d accepted" % [center_id, center_id + 2]
		)
		_check(
			graph.add_edge(center_id + 1, center_id + 2, LOCAL_COST),
			"local edge %d-%d accepted" % [center_id + 1, center_id + 2]
		)

	for cluster_id in range(CLUSTERS - 1):
		var from_portal: int = _center_id(cluster_id) + 2
		var to_portal: int = _center_id(cluster_id + 1) + 1
		_check(
			graph.add_edge(from_portal, to_portal, CROSS_COST),
			"cross edge %d-%d accepted" % [from_portal, to_portal]
		)
	return graph


## Deterministic cross-cluster center pairs. Fixed integer strides only; if the
## strides land on the same cluster the goal is shifted by one so no query ever
## stays inside one cluster. No RNG and no Dictionary iteration are involved.
func _build_queries() -> Array:
	var queries: Array = []
	for request_index in range(REQUESTS):
		var start_cluster: int = (
			request_index * START_STRIDE + START_OFFSET
		) % CLUSTERS
		var goal_cluster: int = (
			request_index * GOAL_STRIDE + GOAL_OFFSET
		) % CLUSTERS
		if start_cluster == goal_cluster:
			goal_cluster = (goal_cluster + 1) % CLUSTERS
		queries.append([_center_id(start_cluster), _center_id(goal_cluster)])
	return queries


func _run_mode(router, queries: Array, mode: String) -> Dictionary:
	var samples: Array[int] = []
	var found_flags: Array[bool] = []
	var costs: Array[int] = []
	var path_nodes: Array = []
	var found_all: int = 0
	for request_index in range(REQUESTS):
		var pair: Array = queries[request_index]
		var from_id: int = int(pair[0])
		var to_id: int = int(pair[1])
		var started: int = Time.get_ticks_usec()
		var result: Dictionary
		if mode == "flat":
			result = router.flat_route(from_id, to_id)
		else:
			result = router.route(from_id, to_id)
		var elapsed: int = Time.get_ticks_usec() - started
		var found: bool = bool(result.get("found", false))
		if found:
			found_all += 1
		if request_index >= WARMUP_REQUESTS:
			samples.append(elapsed)
			found_flags.append(found)
			costs.append(int(result.get("cost", -1)))
			path_nodes.append((result.get("nodes", []) as Array).duplicate())
	samples.sort()
	return {
		"samples": samples,
		"found_all": found_all,
		"found_flags": found_flags,
		"costs": costs,
		"path_nodes": path_nodes,
	}


func _verify(
	graph,
	queries: Array,
	flat_result: Dictionary,
	hierarchical_result: Dictionary
) -> Dictionary:
	_check_eq(queries.size(), REQUESTS, "query count")
	_check_eq(
		(flat_result["samples"] as Array).size(),
		MEASURED_REQUESTS,
		"flat measured sample count"
	)
	_check_eq(
		(hierarchical_result["samples"] as Array).size(),
		MEASURED_REQUESTS,
		"hierarchical measured sample count"
	)
	_check_eq(int(flat_result["found_all"]), REQUESTS, "flat finds all requests")
	_check_eq(int(hierarchical_result["found_all"]), REQUESTS, "hierarchical finds all requests")

	var same_cluster: int = 0
	for pair in queries:
		var from_cluster: int = (int(pair[0]) - 1) / NODE_STRIDE
		var to_cluster: int = (int(pair[1]) - 1) / NODE_STRIDE
		if from_cluster == to_cluster:
			same_cluster += 1
	_check_eq(same_cluster, 0, "no query stays inside one cluster")

	var flat_found: Array = flat_result["found_flags"]
	var hier_found: Array = hierarchical_result["found_flags"]
	var flat_costs: Array = flat_result["costs"]
	var hier_costs: Array = hierarchical_result["costs"]
	var flat_paths: Array = flat_result["path_nodes"]
	var hier_paths: Array = hierarchical_result["path_nodes"]

	var found_flat: int = 0
	var found_hier: int = 0
	var mismatched_found: int = 0
	var min_cost_delta: int = 0
	var max_cost_delta: int = 0
	var delta_seen: bool = false
	var hierarchy_below_flat: int = 0
	var invalid_paths: int = 0
	var flat_invalid_paths: int = 0

	for index in range(MEASURED_REQUESTS):
		var flat_ok: bool = bool(flat_found[index])
		var hier_ok: bool = bool(hier_found[index])
		if flat_ok:
			found_flat += 1
		if hier_ok:
			found_hier += 1
		if flat_ok != hier_ok:
			mismatched_found += 1
		if flat_ok and hier_ok:
			var delta: int = int(hier_costs[index]) - int(flat_costs[index])
			if not delta_seen:
				min_cost_delta = delta
				max_cost_delta = delta
				delta_seen = true
			else:
				min_cost_delta = min(min_cost_delta, delta)
				max_cost_delta = max(max_cost_delta, delta)
			if delta < 0:
				hierarchy_below_flat += 1
		var pair: Array = queries[WARMUP_REQUESTS + index]
		if hier_ok and not _is_valid_path(graph, int(pair[0]), int(pair[1]), hier_paths[index]):
			invalid_paths += 1
		if flat_ok and not _is_valid_path(graph, int(pair[0]), int(pair[1]), flat_paths[index]):
			flat_invalid_paths += 1

	_check_eq(found_flat, MEASURED_REQUESTS, "flat found all measured queries")
	_check_eq(found_hier, MEASURED_REQUESTS, "hierarchical found all measured queries")
	_check_eq(mismatched_found, 0, "both modes agree on found/not-found")
	_check_eq(hierarchy_below_flat, 0, "hierarchical cost is never below flat cost")
	_check_eq(invalid_paths, 0, "hierarchical paths are valid")
	_check_eq(flat_invalid_paths, 0, "flat paths are valid")
	_check(delta_seen, "at least one measured query has both routes")

	return {
		"found_flat": found_flat,
		"found_hier": found_hier,
		"mismatched_found": mismatched_found,
		"min_cost_delta": min_cost_delta if delta_seen else -1,
		"max_cost_delta": max_cost_delta if delta_seen else -1,
		"invalid_paths": invalid_paths,
	}


func _is_valid_path(graph, from_id: int, to_id: int, nodes: Array) -> bool:
	if nodes.is_empty():
		return false
	if int(nodes[0]) != from_id:
		return false
	if int(nodes[nodes.size() - 1]) != to_id:
		return false
	for index in range(nodes.size()):
		var node_id: int = int(nodes[index])
		if not graph.has_node(node_id):
			return false
		if index > 0:
			var previous_id: int = int(nodes[index - 1])
			if not graph.has_edge(previous_id, node_id):
				return false
	return true


func _percentile(sorted_samples: Array, percentile: int) -> int:
	var count: int = sorted_samples.size()
	if count == 0:
		return -1
	var rank: int = int(ceil(float(percentile) * float(count) / 100.0))
	if rank < 1:
		rank = 1
	elif rank > count:
		rank = count
	return int(sorted_samples[rank - 1])


func _report(
	mode: String,
	node_count: int,
	edge_count: int,
	result: Dictionary,
	comparison: Dictionary,
	cache_builds: int,
	cache_size: int
) -> void:
	var samples: Array = result["samples"]
	var total_us: int = 0
	for sample in samples:
		total_us += int(sample)
	var max_us: int = int(samples[samples.size() - 1]) if not samples.is_empty() else -1
	var found: int = int(comparison["found_flat"]) if mode == "flat" else int(comparison["found_hier"])
	print((
		"V2_HIERARCHICAL_SCALE mode=%s clusters=%d nodes=%d edges=%d "
		+ "requests=%d measured=%d total_us=%d p50_us=%d p95_us=%d p99_us=%d "
		+ "max_us=%d found=%d mismatched_found=%d min_cost_delta=%d "
		+ "max_cost_delta=%d invalid_paths=%d cache_builds=%d cache_size=%d"
	) % [
			mode,
			CLUSTERS,
			node_count,
			edge_count,
			REQUESTS,
			samples.size(),
			total_us,
			_percentile(samples, 50),
			_percentile(samples, 95),
			_percentile(samples, 99),
			max_us,
			found,
			int(comparison["mismatched_found"]),
			int(comparison["min_cost_delta"]),
			int(comparison["max_cost_delta"]),
			int(comparison["invalid_paths"]),
			cache_builds,
			cache_size,
		]
	)
