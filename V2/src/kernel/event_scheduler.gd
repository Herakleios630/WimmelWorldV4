extends RefCounted


var _heap: Array = []
var _next_seq: int = 0


func schedule(time: int, kind: String, data: Variant = null) -> int:
	var seq: int = _next_seq
	_next_seq += 1
	var event: Dictionary = {
		"time": time,
		"seq": seq,
		"kind": kind,
		"data": data,
	}
	_heap.append(event)
	_sift_up(_heap.size() - 1)
	return seq


func pop() -> Variant:
	if _heap.is_empty():
		return null
	var top: Dictionary = _heap[0]
	var last: Dictionary = _heap.pop_back()
	if not _heap.is_empty():
		_heap[0] = last
		_sift_down(0)
	return top


func peek() -> Variant:
	if _heap.is_empty():
		return null
	return _heap[0]


func size() -> int:
	return _heap.size()


func is_empty() -> bool:
	return _heap.is_empty()


func clear() -> void:
	_heap.clear()
	_next_seq = 0


func get_state() -> Dictionary:
	var events: Array = []
	for event in _heap:
		events.append(_copy_event(event))
	return {"events": events, "next_seq": _next_seq}


func set_state(state: Dictionary) -> void:
	_heap.clear()
	var events: Array = state.get("events", [])
	for event in events:
		_heap.append(_copy_event(event))
	_next_seq = int(state.get("next_seq", 0))
	_heapify()


func _copy_value(value: Variant) -> Variant:
	if value is Dictionary or value is Array:
		return value.duplicate(true)
	return value


func _copy_event(event: Dictionary) -> Dictionary:
	return {
		"time": int(event["time"]),
		"seq": int(event["seq"]),
		"kind": String(event["kind"]),
		"data": _copy_value(event.get("data", null)),
	}


func _less(a: Dictionary, b: Dictionary) -> bool:
	if a["time"] != b["time"]:
		return a["time"] < b["time"]
	return a["seq"] < b["seq"]


func _sift_up(index: int) -> void:
	var i: int = index
	while i > 0:
		var parent: int = (i - 1) >> 1
		if not _less(_heap[i], _heap[parent]):
			break
		var tmp: Dictionary = _heap[parent]
		_heap[parent] = _heap[i]
		_heap[i] = tmp
		i = parent


func _sift_down(index: int) -> void:
	var i: int = index
	var count: int = _heap.size()
	while true:
		var smallest: int = i
		var left: int = (i << 1) + 1
		var right: int = (i << 1) + 2
		if left < count and _less(_heap[left], _heap[smallest]):
			smallest = left
		if right < count and _less(_heap[right], _heap[smallest]):
			smallest = right
		if smallest == i:
			break
		var tmp: Dictionary = _heap[smallest]
		_heap[smallest] = _heap[i]
		_heap[i] = tmp
		i = smallest


func _heapify() -> void:
	var start: int = (_heap.size() >> 1) - 1
	for i in range(start, -1, -1):
		_sift_down(i)
