extends RefCounted

const METHOD_LOCAL: String = "local"
const METHOD_HIERARCHICAL: String = "hierarchical"
const METHOD_NONE: String = "none"
const INFINITE_COST: int = 0x7fffffff

var _graph = null
var _portal_graph_cache: Dictionary = {}
var _portal_graph_version: int = -1
var _portal_graph_builds: int = 0


func _init(graph) -> void:
	_graph = graph


func route(from_id: int, to_id: int) -> Dictionary:
	if _graph == null:
		return _not_found(METHOD_NONE)
	if not _graph.has_node(from_id) or not _graph.has_node(to_id):
		return _not_found(METHOD_NONE)
	var from_cluster: int = _node_cluster(from_id)
	var to_cluster: int = _node_cluster(to_id)
	if from_cluster != to_cluster:
		return _hierarchical_route(from_id, to_id, from_cluster, to_cluster)
	var local_result: Dictionary = _local_path(from_id, to_id, from_cluster)
	if not bool(local_result.get("found", false)):
		return _not_found(METHOD_LOCAL)
	var local_nodes: Array = local_result["nodes"]
	return {
		"found": true,
		"cost": int(local_result["cost"]),
		"nodes": local_nodes.duplicate(),
		"method": METHOD_LOCAL,
	}


func flat_route(from_id: int, to_id: int) -> Dictionary:
	if _graph == null:
		return {"found": false, "cost": -1, "nodes": []}
	return _graph.find_path(from_id, to_id)


func _hierarchical_route(from_id: int, to_id: int, from_cluster: int, to_cluster: int) -> Dictionary:
	var start_portals: Array = _graph.cluster_portals(from_cluster)
	var goal_portals: Array = _graph.cluster_portals(to_cluster)
	if start_portals.is_empty() or goal_portals.is_empty():
		return _not_found(METHOD_HIERARCHICAL)

	var start_search: Dictionary = _search_cluster(from_id, from_cluster)
	var goal_search: Dictionary = _search_cluster(to_id, to_cluster)
	var start_distances: Dictionary = start_search["distances"]
	var start_previous: Dictionary = start_search["previous"]
	var goal_distances: Dictionary = goal_search["distances"]
	var goal_previous: Dictionary = goal_search["previous"]

	var start_options: Array = []
	for portal in start_portals:
		var portal_id: int = int(portal)
		if portal_id == from_id:
			start_options.append({"portal": portal_id, "cost": 0, "nodes": [portal_id]})
		elif start_distances.has(portal_id):
			var prefix: Array = _reconstruct(start_previous, from_id, portal_id)
			if not prefix.is_empty():
				start_options.append({
					"portal": portal_id,
					"cost": int(start_distances[portal_id]),
					"nodes": prefix,
				})
	if start_options.is_empty():
		return _not_found(METHOD_HIERARCHICAL)

	var goal_options: Array = []
	for portal in goal_portals:
		var portal_id: int = int(portal)
		if portal_id == to_id:
			goal_options.append({"portal": portal_id, "cost": 0, "nodes": [portal_id]})
		elif goal_distances.has(portal_id):
			var suffix: Array = _reconstruct(goal_previous, to_id, portal_id)
			if not suffix.is_empty():
				suffix.reverse()
				goal_options.append({
					"portal": portal_id,
					"cost": int(goal_distances[portal_id]),
					"nodes": suffix,
				})
	if goal_options.is_empty():
		return _not_found(METHOD_HIERARCHICAL)

	var portal_graph: Dictionary = _portal_graph()
	var best: Dictionary = {}
	for start_option in start_options:
		var start_portal: int = int(start_option["portal"])
		for goal_option in goal_options:
			var goal_portal: int = int(goal_option["portal"])
			var middle: Dictionary = _portal_path(portal_graph, start_portal, goal_portal)
			if not bool(middle.get("found", false)):
				continue
			var expanded_middle: Array = _expand_portal_path(middle["nodes"])
			if expanded_middle.is_empty():
				continue
			var candidate_nodes: Array = _combine(
				start_option["nodes"],
				expanded_middle,
				goal_option["nodes"]
			)
			var candidate: Dictionary = {
				"found": true,
				"cost": int(start_option["cost"]) + int(middle["cost"]) + int(goal_option["cost"]),
				"nodes": candidate_nodes,
				"method": METHOD_HIERARCHICAL,
			}
			if best.is_empty() or _candidate_less(candidate, best):
				best = candidate
	if best.is_empty():
		return _not_found(METHOD_HIERARCHICAL)
	return best


func _local_path(from_id: int, to_id: int, cluster_id: int) -> Dictionary:
	if from_id == to_id:
		return {"found": true, "cost": 0, "nodes": [from_id]}
	var search: Dictionary = _search_cluster(from_id, cluster_id)
	var distances: Dictionary = search["distances"]
	var previous: Dictionary = search["previous"]
	if not distances.has(to_id):
		return {"found": false, "cost": -1, "nodes": []}
	var nodes: Array = _reconstruct(previous, from_id, to_id)
	if nodes.is_empty():
		return {"found": false, "cost": -1, "nodes": []}
	return {"found": true, "cost": int(distances[to_id]), "nodes": nodes}


func _search_cluster(source_id: int, cluster_id: int) -> Dictionary:
	var distances: Dictionary = {}
	var previous: Dictionary = {}
	var visited: Dictionary = {}
	var open: Array = []

	distances[source_id] = 0
	_heap_push(open, 0, source_id)

	while not open.is_empty():
		var entry: Array = _heap_pop(open)
		var current: int = int(entry[1])
		var current_distance: int = int(entry[0])
		if visited.has(current):
			continue
		if current_distance > int(distances.get(current, INFINITE_COST)):
			continue
		visited[current] = true

		for neighbor in _graph.get_neighbors(current):
			var neighbor_id: int = int(neighbor)
			if _node_cluster(neighbor_id) != cluster_id:
				continue
			if visited.has(neighbor_id):
				continue
			var cost: int = int(_graph.get_edge_cost(current, neighbor_id))
			if cost <= 0:
				continue
			var tentative: int = current_distance + cost
			if tentative >= int(distances.get(neighbor_id, INFINITE_COST)):
				continue
			distances[neighbor_id] = tentative
			previous[neighbor_id] = current
			_heap_push(open, tentative, neighbor_id)

	return {"distances": distances, "previous": previous}


## Returns the derived portal graph, rebuilding it only when the source graph's
## monotone version changes. The cache is runtime-only derived data: it is never
## returned from a route and never becomes authoritative graph state.
func _portal_graph() -> Dictionary:
	var version: int = -1
	if _graph != null and _graph.has_method("version"):
		version = int(_graph.version())
	if _portal_graph_version != version:
		_portal_graph_cache = _build_portal_graph()
		_portal_graph_version = version
		_portal_graph_builds += 1
	return _portal_graph_cache


## Drops the derived portal graph. The next hierarchical route rebuilds it.
func invalidate_cache() -> void:
	_portal_graph_cache = {}
	_portal_graph_version = -1


## Portal-graph build count since construction. Cache verification only.
func portal_graph_build_count() -> int:
	return _portal_graph_builds


## Number of cached portal nodes (derived data, never the full graph).
func portal_cache_size() -> int:
	return _portal_graph_cache.size()


func _build_portal_graph() -> Dictionary:
	var adjacency: Dictionary = {}
	for portal in _all_portals():
		adjacency[portal] = []

	for cluster_id in _graph.cluster_ids():
		var cluster_portals: Array = _graph.cluster_portals(int(cluster_id))
		for index in range(cluster_portals.size()):
			var portal_id: int = int(cluster_portals[index])
			var search: Dictionary = _search_cluster(portal_id, int(cluster_id))
			var distances: Dictionary = search["distances"]
			for other_index in range(index + 1, cluster_portals.size()):
				var other_id: int = int(cluster_portals[other_index])
				if distances.has(other_id):
					_add_portal_edge(adjacency, portal_id, other_id, int(distances[other_id]))

	for edge in _graph.get_edges():
		var a: int = int(edge["a"])
		var b: int = int(edge["b"])
		if not _is_portal(a) or not _is_portal(b):
			continue
		if _node_cluster(a) == _node_cluster(b):
			continue
		_add_portal_edge(adjacency, a, b, int(edge["cost"]))

	for portal in adjacency.keys():
		var neighbors: Array = adjacency[portal]
		neighbors.sort_custom(
			func(left, right): return int(left[0]) < int(right[0])
		)
	return adjacency


func _all_portals() -> Array:
	var portals: Array = []
	for cluster_id in _graph.cluster_ids():
		for portal in _graph.cluster_portals(int(cluster_id)):
			portals.append(int(portal))
	portals.sort()
	return portals


func _add_portal_edge(adjacency: Dictionary, a_id: int, b_id: int, cost: int) -> void:
	var a_neighbors: Array = adjacency[a_id]
	a_neighbors.append([b_id, cost])
	var b_neighbors: Array = adjacency[b_id]
	b_neighbors.append([a_id, cost])


func _portal_path(adjacency: Dictionary, from_id: int, to_id: int) -> Dictionary:
	if from_id == to_id:
		return {"found": true, "cost": 0, "nodes": [from_id]}
	if not adjacency.has(from_id) or not adjacency.has(to_id):
		return {"found": false, "cost": -1, "nodes": []}

	var distances: Dictionary = {}
	var previous: Dictionary = {}
	var visited: Dictionary = {}
	var open: Array = []

	distances[from_id] = 0
	_heap_push(open, 0, from_id)

	while not open.is_empty():
		var entry: Array = _heap_pop(open)
		var current: int = int(entry[1])
		var current_distance: int = int(entry[0])
		if visited.has(current):
			continue
		if current_distance > int(distances.get(current, INFINITE_COST)):
			continue
		if current == to_id:
			var nodes: Array = _reconstruct(previous, from_id, to_id)
			if nodes.is_empty():
				return {"found": false, "cost": -1, "nodes": []}
			return {"found": true, "cost": current_distance, "nodes": nodes}
		visited[current] = true

		for neighbor in adjacency[current]:
			var neighbor_id: int = int(neighbor[0])
			if visited.has(neighbor_id):
				continue
			var tentative: int = current_distance + int(neighbor[1])
			if tentative >= int(distances.get(neighbor_id, INFINITE_COST)):
				continue
			distances[neighbor_id] = tentative
			previous[neighbor_id] = current
			_heap_push(open, tentative, neighbor_id)

	return {"found": false, "cost": -1, "nodes": []}


func _expand_portal_path(portal_nodes: Array) -> Array:
	if portal_nodes.is_empty():
		return []
	var result: Array = [int(portal_nodes[0])]
	for index in range(1, portal_nodes.size()):
		var from_id: int = int(portal_nodes[index - 1])
		var to_id: int = int(portal_nodes[index])
		var from_cluster: int = _node_cluster(from_id)
		var to_cluster: int = _node_cluster(to_id)
		var segment: Array = []
		if from_cluster == to_cluster:
			var local: Dictionary = _local_path(from_id, to_id, from_cluster)
			if not bool(local.get("found", false)):
				return []
			segment = local["nodes"]
		else:
			segment = [from_id, to_id]
		for segment_index in range(1, segment.size()):
			result.append(int(segment[segment_index]))
	return result


func _combine(prefix: Array, middle: Array, suffix: Array) -> Array:
	var result: Array = []
	for node in prefix:
		result.append(int(node))
	if middle.is_empty():
		return result
	for index in range(1, middle.size()):
		result.append(int(middle[index]))
	if suffix.is_empty():
		return result
	for index in range(1, suffix.size()):
		result.append(int(suffix[index]))
	return result


func _candidate_less(a: Dictionary, b: Dictionary) -> bool:
	var a_cost: int = int(a["cost"])
	var b_cost: int = int(b["cost"])
	if a_cost != b_cost:
		return a_cost < b_cost
	return _nodes_less(a["nodes"], b["nodes"])


func _nodes_less(a: Array, b: Array) -> bool:
	var limit: int = a.size() if a.size() < b.size() else b.size()
	for index in range(limit):
		var a_value: int = int(a[index])
		var b_value: int = int(b[index])
		if a_value != b_value:
			return a_value < b_value
	return a.size() < b.size()


func _node_cluster(id: int) -> int:
	var node: Dictionary = _graph.get_node(id)
	if node.is_empty():
		return -1
	return int(node.get("cluster_id", -1))


func _is_portal(id: int) -> bool:
	var node: Dictionary = _graph.get_node(id)
	if node.is_empty():
		return false
	return bool(node.get("is_portal", false))


func _not_found(method: String) -> Dictionary:
	return {"found": false, "cost": -1, "nodes": [], "method": method}


func _reconstruct(previous: Dictionary, from_id: int, to_id: int) -> Array:
	var nodes: Array = []
	var current: int = to_id
	nodes.append(current)
	while current != from_id:
		if not previous.has(current):
			return []
		current = int(previous[current])
		nodes.append(current)
	nodes.reverse()
	return nodes


func _entry_less(a: Array, b: Array) -> bool:
	if int(a[0]) != int(b[0]):
		return int(a[0]) < int(b[0])
	return int(a[1]) < int(b[1])


func _heap_push(heap: Array, distance: int, node_id: int) -> void:
	heap.append([distance, node_id])
	var index: int = heap.size() - 1
	while index > 0:
		var parent: int = (index - 1) >> 1
		if not _entry_less(heap[index], heap[parent]):
			break
		var swap: Array = heap[index]
		heap[index] = heap[parent]
		heap[parent] = swap
		index = parent


func _heap_pop(heap: Array) -> Array:
	var top: Array = heap[0]
	var last: Array = heap.pop_back()
	if not heap.is_empty():
		heap[0] = last
		var index: int = 0
		while true:
			var left: int = index * 2 + 1
			var right: int = left + 1
			var smallest: int = index
			if left < heap.size() and _entry_less(heap[left], heap[smallest]):
				smallest = left
			if right < heap.size() and _entry_less(heap[right], heap[smallest]):
				smallest = right
			if smallest == index:
				break
			var swap: Array = heap[index]
			heap[index] = heap[smallest]
			heap[smallest] = swap
			index = smallest
	return top
