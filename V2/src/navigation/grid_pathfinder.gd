extends RefCounted

## Deterministic local path search on a WorldMap walkable grid (V2-501a/b).
##
## The search is a flat 4-neighbour A* with uniform step cost 1 and a Manhattan
## heuristic. There are no diagonals, no smoothing, no shortcuts, no teleports,
## no road graph and no hierarchy. Neighbour order is fixed:
## up (0,-1), left (-1,0), right (1,0), down (0,1).
##
## The open list is ordered by smallest f, then by smallest insertion sequence.
## Dictionary iteration is never used for result ordering.
##
## Results are derived, never authoritative. Every returned path is a fresh
## copy. The cache fingerprint contains the map version, the building version
## and the road version; a change to any of the three drops the whole cache.
## Roads are versioned static records and do not alter walkability, so a road
## change invalidates the cache without changing the resulting path. Eviction is
## deterministic FIFO with an explicit maximum. This class performs no RNG,
## clock, scheduler, UI or camera access.

const DEFAULT_MAX_CACHE_ENTRIES: int = 256
const NEIGHBOR_DX = [0, -1, 1, 0]
const NEIGHBOR_DY = [-1, 0, 0, 1]
const INFINITE_SCORE: int = 0x7fffffff

var _map: Object
var _max_cache_entries: int
var _cache: Dictionary = {}
var _order: Array[String] = []
var _cache_fingerprint: String = ""
var _hits: int = 0
var _misses: int = 0
var _sequence: int = 0


func _init(map: Object, max_cache_entries: int = DEFAULT_MAX_CACHE_ENTRIES) -> void:
	_map = map
	_max_cache_entries = max(0, max_cache_entries)


func find_path(start: Vector2i, goal: Vector2i) -> Array:
	_sync_version()
	var key: String = _make_key(start, goal)
	if _cache.has(key):
		_hits += 1
		var cached: Array = _cache[key]
		return cached.duplicate()
	_misses += 1
	var path: Array = _search(start, goal)
	_store(key, path)
	return path.duplicate()


func clear() -> void:
	_cache.clear()
	_order.clear()


func reset_statistics() -> void:
	_hits = 0
	_misses = 0


func size() -> int:
	return _cache.size()


func hit_count() -> int:
	return _hits


func miss_count() -> int:
	return _misses


func max_cache_entries() -> int:
	return _max_cache_entries


func _sync_version() -> void:
	var fingerprint: String = _make_fingerprint()
	if fingerprint != _cache_fingerprint:
		_cache.clear()
		_order.clear()
		_cache_fingerprint = fingerprint


func _make_fingerprint() -> String:
	return "%d-%d-%d" % [
		int(_map.map_version()),
		int(_map.building_version()),
		int(_map.road_version()),
	]


func _make_key(start: Vector2i, goal: Vector2i) -> String:
	return "%s|%d,%d|%d,%d" % [_cache_fingerprint, start.x, start.y, goal.x, goal.y]


func _store(key: String, path: Array) -> void:
	if _max_cache_entries <= 0:
		return
	if _cache.has(key):
		_cache[key] = path.duplicate()
		return
	while _cache.size() >= _max_cache_entries:
		var oldest: String = _order.pop_front()
		_cache.erase(oldest)
	_cache[key] = path.duplicate()
	_order.append(key)


func _search(start: Vector2i, goal: Vector2i) -> Array:
	if not _map.in_bounds(start.x, start.y) or not _map.is_walkable(start.x, start.y):
		return []
	if not _map.in_bounds(goal.x, goal.y) or not _map.is_walkable(goal.x, goal.y):
		return []
	if start == goal:
		return [start]

	var width: int = int(_map.width())
	var height: int = int(_map.height())
	var cell_count: int = width * height
	var start_index: int = start.y * width + start.x
	var goal_index: int = goal.y * width + goal.x

	var g_score := PackedInt32Array()
	g_score.resize(cell_count)
	g_score.fill(INFINITE_SCORE)
	g_score[start_index] = 0
	var came_from := PackedInt32Array()
	came_from.resize(cell_count)
	came_from.fill(-1)
	var closed := PackedByteArray()
	closed.resize(cell_count)
	var open: Array = []

	_sequence = 0
	_heap_push(open, _make_entry(_heuristic(start, goal), start_index, 0))

	while not open.is_empty():
		var entry: Array = _heap_pop(open)
		var current_index: int = int(entry[3])
		if closed[current_index] != 0:
			continue
		var current_g: int = int(entry[2])
		if current_g > g_score[current_index]:
			continue
		if current_index == goal_index:
			return _reconstruct(came_from, start_index, goal_index, width)
		closed[current_index] = 1

		var current_x: int = current_index % width
		var current_y: int = current_index / width
		for direction in range(4):
			var next_x: int = current_x + int(NEIGHBOR_DX[direction])
			var next_y: int = current_y + int(NEIGHBOR_DY[direction])
			if not _map.in_bounds(next_x, next_y):
				continue
			if not _map.is_walkable(next_x, next_y):
				continue
			var next_index: int = next_y * width + next_x
			if closed[next_index] != 0:
				continue
			var tentative_g: int = current_g + 1
			if tentative_g >= g_score[next_index]:
				continue
			g_score[next_index] = tentative_g
			came_from[next_index] = current_index
			var next_position := Vector2i(next_x, next_y)
			var estimate: int = tentative_g + _heuristic(next_position, goal)
			_heap_push(open, _make_entry(estimate, next_index, tentative_g))

	return []


func _reconstruct(
	came_from: PackedInt32Array, start_index: int, goal_index: int, width: int
) -> Array:
	var indices: Array[int] = []
	var current: int = goal_index
	indices.append(current)
	while current != start_index:
		if came_from[current] < 0:
			return []
		current = came_from[current]
		indices.append(current)
	indices.reverse()

	var path: Array = []
	for index in indices:
		path.append(Vector2i(index % width, index / width))
	return path


func _heuristic(from: Vector2i, to: Vector2i) -> int:
	return abs(from.x - to.x) + abs(from.y - to.y)


func _make_entry(f: int, index: int, g: int) -> Array:
	var sequence: int = _sequence
	_sequence += 1
	return [f, sequence, g, index]


func _entry_less(a: Array, b: Array) -> bool:
	if int(a[0]) != int(b[0]):
		return int(a[0]) < int(b[0])
	return int(a[1]) < int(b[1])


func _heap_push(heap: Array, entry: Array) -> void:
	heap.append(entry)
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
