extends RefCounted

## Deterministic cell index for static objects (V2-202).
##
## The authoritative per-object position lives in `_positions`; the cell
## buckets in `_cells` are a derived index and may be rebuilt at any time.
## Query results are ordered explicitly: squared distance, then smaller x,
## then smaller y, then smaller stable object id. Dictionary iteration order is
## only used to gather candidates, never as the result order.

const DEFAULT_CELL_SIZE: int = 8

var _cell_size: int
var _cells: Dictionary = {}
var _positions: Dictionary = {}
var _payloads: Dictionary = {}
var _revision: int = 0


func _init(cell_size: int = DEFAULT_CELL_SIZE) -> void:
	if cell_size < 1:
		push_error("SpatialIndex._init: cell_size must be >= 1")
	_cell_size = max(1, cell_size)


func cell_size() -> int:
	return _cell_size


func revision() -> int:
	return _revision


func object_count() -> int:
	return _positions.size()


func has_object(id: int) -> bool:
	return _positions.has(id)


func get_position(id: int) -> Variant:
	return _positions.get(id, null)


func get_payload(id: int) -> Variant:
	return _payloads.get(id, null)


func add_object(id: int, position: Vector2i, payload: Variant = null) -> void:
	if _positions.has(id):
		remove_object(id)
	_positions[id] = position
	_payloads[id] = payload
	var key: Vector2i = _cell_of(position)
	if not _cells.has(key):
		_cells[key] = []
	_cells[key].append(id)
	_revision += 1


func remove_object(id: int) -> bool:
	if not _positions.has(id):
		return false
	var position: Vector2i = _positions[id]
	var key: Vector2i = _cell_of(position)
	var remaining: Array = []
	for existing in _cells.get(key, []):
		if int(existing) != id:
			remaining.append(existing)
	if remaining.is_empty():
		_cells.erase(key)
	else:
		_cells[key] = remaining
	_positions.erase(id)
	_payloads.erase(id)
	_revision += 1
	return true


func query_radius(center: Vector2i, radius: int) -> Array[int]:
	var result: Array[int] = []
	if radius < 0:
		return result
	var radius_sq: int = radius * radius
	var min_cell_x: int = _cell_coord(center.x - radius)
	var max_cell_x: int = _cell_coord(center.x + radius)
	var min_cell_y: int = _cell_coord(center.y - radius)
	var max_cell_y: int = _cell_coord(center.y + radius)
	var seen: Dictionary = {}
	for cell_y in range(min_cell_y, max_cell_y + 1):
		for cell_x in range(min_cell_x, max_cell_x + 1):
			var key: Vector2i = Vector2i(cell_x, cell_y)
			if not _cells.has(key):
				continue
			for raw_id in _cells[key]:
				var id: int = int(raw_id)
				if seen.has(id):
					continue
				seen[id] = true
				var position: Vector2i = _positions[id]
				if _distance_sq(position, center) <= radius_sq:
					result.append(id)
	result.sort_custom(Callable(self, "_compare_entries").bind(center))
	return result


func _cell_of(position: Vector2i) -> Vector2i:
	return Vector2i(_cell_coord(position.x), _cell_coord(position.y))


func _cell_coord(value: int) -> int:
	return int(floor(float(value) / float(_cell_size)))


func _distance_sq(a: Vector2i, b: Vector2i) -> int:
	var dx: int = a.x - b.x
	var dy: int = a.y - b.y
	return dx * dx + dy * dy


func _compare_entries(a: int, b: int, center: Vector2i) -> bool:
	var position_a: Vector2i = _positions[a]
	var position_b: Vector2i = _positions[b]
	var distance_a: int = _distance_sq(position_a, center)
	var distance_b: int = _distance_sq(position_b, center)
	if distance_a != distance_b:
		return distance_a < distance_b
	if position_a.x != position_b.x:
		return position_a.x < position_b.x
	if position_a.y != position_b.y:
		return position_a.y < position_b.y
	return a < b
