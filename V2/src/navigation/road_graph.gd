extends RefCounted

## Explicit, deterministic road graph core (V2-503a).
##
## This slice is only the graph data structure and a deterministic Dijkstra
## search. It contains no hierarchy, no portals between clusters beyond the
## explicit `is_portal` flag, no connection to `WorldMap`, no local A* coupling,
## no route cache, no RNG, no clock, no scheduler, no UI and no camera state.
##
## Nodes are explicit records supplied by the caller: id, tile, cluster_id,
## kind (`settlement`, `intersection`, `entrance`) and `is_portal`. Edges are
## undirected with a positive integer cost. Self edges and duplicate edges
## (in either direction) are rejected. Invalid calls never mutate the graph.
##
## Adjacency, node ids, cluster ids and edges are always emitted in ascending
## order. Dictionary iteration order never determines a result. `find_path`
## is a Dijkstra search whose open list breaks distance ties by the smallest
## node id, so equal-cost choices are deterministic. All returned arrays and
## records are fresh copies.

const STATE_VERSION: int = 1
const KIND_SETTLEMENT: String = "settlement"
const KIND_INTERSECTION: String = "intersection"
const KIND_ENTRANCE: String = "entrance"
const KINDS: Array[String] = [KIND_SETTLEMENT, KIND_INTERSECTION, KIND_ENTRANCE]
const INFINITE_COST: int = 0x7fffffff

var _nodes: Dictionary = {}
var _neighbors: Dictionary = {}
var _edge_costs: Dictionary = {}
var _edges: Array = []
var _version: int = 0


## Monotone runtime change counter. Every successful `add_node`, `add_edge` and
## `set_state` call increases it; rejected calls leave it untouched. It is
## runtime metadata only: it is neither written to nor restored from
## `get_state`, so save/load state is unchanged.
func version() -> int:
	return _version


func add_node(id: int, tile: Vector2i, cluster_id: int, kind: String, is_portal: bool) -> bool:
	if id < 0:
		push_error("RoadGraph.add_node: id must be >= 0")
		return false
	if _nodes.has(id):
		push_error("RoadGraph.add_node: node %d already exists" % id)
		return false
	if cluster_id < 0:
		push_error("RoadGraph.add_node: cluster_id must be >= 0")
		return false
	if not KINDS.has(kind):
		push_error("RoadGraph.add_node: unknown node kind '%s'" % kind)
		return false
	_nodes[id] = {
		"id": id,
		"tile": tile,
		"cluster_id": cluster_id,
		"kind": kind,
		"is_portal": is_portal,
	}
	_neighbors[id] = []
	_version += 1
	return true


func add_edge(a_id: int, b_id: int, cost: int) -> bool:
	if cost <= 0:
		push_error("RoadGraph.add_edge: cost must be > 0")
		return false
	if a_id == b_id:
		push_error("RoadGraph.add_edge: self edges are not allowed")
		return false
	if not _nodes.has(a_id) or not _nodes.has(b_id):
		push_error("RoadGraph.add_edge: both nodes must exist")
		return false
	var a: int = a_id if a_id < b_id else b_id
	var b: int = b_id if a_id < b_id else a_id
	var key: String = _edge_key(a, b)
	if _edge_costs.has(key):
		push_error("RoadGraph.add_edge: duplicate edge %d-%d" % [a, b])
		return false
	_edge_costs[key] = cost
	_insert_sorted(_neighbors[a], b)
	_insert_sorted(_neighbors[b], a)
	_insert_edge_sorted(_edges, {"a": a, "b": b, "cost": cost})
	_version += 1
	return true


func has_node(id: int) -> bool:
	return _nodes.has(id)


func node_count() -> int:
	return _nodes.size()


func node_ids() -> Array[int]:
	var result: Array[int] = []
	for key in _nodes.keys():
		result.append(int(key))
	result.sort()
	return result


func get_node(id: int) -> Dictionary:
	if not _nodes.has(id):
		return {}
	return _nodes[id].duplicate(true)


func has_edge(a_id: int, b_id: int) -> bool:
	if a_id == b_id:
		return false
	return _edge_costs.has(_edge_key(a_id, b_id))


func edge_count() -> int:
	return _edges.size()


func get_edge_cost(a_id: int, b_id: int) -> int:
	if a_id == b_id:
		return -1
	var key: String = _edge_key(a_id, b_id)
	if not _edge_costs.has(key):
		return -1
	return int(_edge_costs[key])


func get_edges() -> Array:
	var result: Array = []
	for edge in _edges:
		result.append(edge.duplicate(true))
	return result


func get_neighbors(id: int) -> Array[int]:
	if not _neighbors.has(id):
		return []
	var result: Array[int] = []
	for neighbor in _neighbors[id]:
		result.append(int(neighbor))
	return result


func cluster_ids() -> Array[int]:
	var seen: Dictionary = {}
	for id in _nodes.keys():
		var node: Dictionary = _nodes[id]
		seen[int(node["cluster_id"])] = true
	var result: Array[int] = []
	for key in seen.keys():
		result.append(int(key))
	result.sort()
	return result


func cluster_portals(cluster_id: int) -> Array[int]:
	var result: Array[int] = []
	for id in _nodes.keys():
		var node: Dictionary = _nodes[id]
		if int(node["cluster_id"]) != cluster_id:
			continue
		if bool(node["is_portal"]):
			result.append(int(id))
	result.sort()
	return result


## Deterministic Dijkstra. Returns `{found, cost, nodes}`. Unknown ids and
## unreachable goals yield `{found: false, cost: -1, nodes: []}`. A start equal
## to the goal yields `{found: true, cost: 0, nodes: [from_id]}`. The graph is
## never mutated.
func find_path(from_id: int, to_id: int) -> Dictionary:
	if not _nodes.has(from_id) or not _nodes.has(to_id):
		return _not_found()
	if from_id == to_id:
		return {"found": true, "cost": 0, "nodes": [from_id]}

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
				return _not_found()
			return {"found": true, "cost": current_distance, "nodes": nodes}
		visited[current] = true

		for neighbor in _neighbors[current]:
			var neighbor_id: int = int(neighbor)
			if visited.has(neighbor_id):
				continue
			var cost: int = int(_edge_costs[_edge_key(current, neighbor_id)])
			var tentative: int = current_distance + cost
			if tentative >= int(distances.get(neighbor_id, INFINITE_COST)):
				continue
			distances[neighbor_id] = tentative
			previous[neighbor_id] = current
			_heap_push(open, tentative, neighbor_id)

	return _not_found()


func get_state() -> Dictionary:
	var node_records: Array = []
	for id in node_ids():
		node_records.append(_nodes[id].duplicate(true))
	var edge_records: Array = []
	for edge in _edges:
		edge_records.append(edge.duplicate(true))
	return {
		"state_version": STATE_VERSION,
		"nodes": node_records,
		"edges": edge_records,
	}


## Replaces the whole graph on success. Unsupported versions and malformed
## records are rejected without touching the current graph.
func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		push_error("RoadGraph.set_state: unsupported state version")
		return false
	var nodes_data = state.get("nodes", [])
	var edges_data = state.get("edges", [])
	if not (nodes_data is Array) or not (edges_data is Array):
		push_error("RoadGraph.set_state: nodes and edges must be arrays")
		return false

	var nodes: Dictionary = {}
	var neighbors: Dictionary = {}
	for item in nodes_data:
		if not (item is Dictionary):
			push_error("RoadGraph.set_state: node record is not a dictionary")
			return false
		var id = item.get("id", null)
		var tile = item.get("tile", null)
		var cluster_id = item.get("cluster_id", null)
		var kind = item.get("kind", null)
		var is_portal = item.get("is_portal", null)
		if typeof(id) != TYPE_INT:
			push_error("RoadGraph.set_state: node id must be an int")
			return false
		if not (tile is Vector2i):
			push_error("RoadGraph.set_state: node tile must be a Vector2i")
			return false
		if typeof(cluster_id) != TYPE_INT:
			push_error("RoadGraph.set_state: node cluster_id must be an int")
			return false
		if not (kind is String):
			push_error("RoadGraph.set_state: node kind must be a string")
			return false
		if typeof(is_portal) != TYPE_BOOL:
			push_error("RoadGraph.set_state: node is_portal must be a bool")
			return false
		var node_id: int = int(id)
		var node_cluster: int = int(cluster_id)
		if node_id < 0 or node_cluster < 0:
			push_error("RoadGraph.set_state: node id and cluster_id must be >= 0")
			return false
		if not KINDS.has(kind):
			push_error("RoadGraph.set_state: unknown node kind '%s'" % str(kind))
			return false
		if nodes.has(node_id):
			push_error("RoadGraph.set_state: duplicate node id %d" % node_id)
			return false
		nodes[node_id] = {
			"id": node_id,
			"tile": tile,
			"cluster_id": node_cluster,
			"kind": kind,
			"is_portal": bool(is_portal),
		}
		neighbors[node_id] = []

	var edge_costs: Dictionary = {}
	var edge_records: Array = []
	for item in edges_data:
		if not (item is Dictionary):
			push_error("RoadGraph.set_state: edge record is not a dictionary")
			return false
		var a_value = item.get("a", null)
		var b_value = item.get("b", null)
		var cost_value = item.get("cost", null)
		if typeof(a_value) != TYPE_INT or typeof(b_value) != TYPE_INT:
			push_error("RoadGraph.set_state: edge endpoints must be ints")
			return false
		if typeof(cost_value) != TYPE_INT:
			push_error("RoadGraph.set_state: edge cost must be an int")
			return false
		var from_id: int = int(a_value)
		var to_id: int = int(b_value)
		var cost: int = int(cost_value)
		if from_id == to_id:
			push_error("RoadGraph.set_state: self edges are not allowed")
			return false
		if cost <= 0:
			push_error("RoadGraph.set_state: edge cost must be > 0")
			return false
		if not nodes.has(from_id) or not nodes.has(to_id):
			push_error("RoadGraph.set_state: edge references an unknown node")
			return false
		var a: int = from_id if from_id < to_id else to_id
		var b: int = to_id if from_id < to_id else from_id
		var key: String = _edge_key(a, b)
		if edge_costs.has(key):
			push_error("RoadGraph.set_state: duplicate edge %d-%d" % [a, b])
			return false
		edge_costs[key] = cost
		_insert_sorted(neighbors[a], b)
		_insert_sorted(neighbors[b], a)
		_insert_edge_sorted(edge_records, {"a": a, "b": b, "cost": cost})

	_nodes = nodes
	_neighbors = neighbors
	_edge_costs = edge_costs
	_edges = edge_records
	_version += 1
	return true


func _not_found() -> Dictionary:
	return {"found": false, "cost": -1, "nodes": []}


func _edge_key(a_id: int, b_id: int) -> String:
	if a_id <= b_id:
		return "%d:%d" % [a_id, b_id]
	return "%d:%d" % [b_id, a_id]


func _insert_sorted(values: Array, value: int) -> void:
	var index: int = 0
	while index < values.size() and int(values[index]) < value:
		index += 1
	values.insert(index, value)


func _insert_edge_sorted(edges: Array, record: Dictionary) -> void:
	var a: int = int(record["a"])
	var b: int = int(record["b"])
	var index: int = 0
	while index < edges.size():
		var other: Dictionary = edges[index]
		var other_a: int = int(other["a"])
		var other_b: int = int(other["b"])
		if a < other_a or (a == other_a and b < other_b):
			break
		index += 1
	edges.insert(index, record)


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
