class_name WWEventScheduler
extends RefCounted

## Deterministic min-heap of simulation events.
##
## Events are plain dictionaries so they can be snapshotted and replayed.
## Ordering is (time, seq): time in whole simulated seconds, seq as a stable
## tie-breaker so equal-time events always resolve in the same order.

var _heap: Array = []
var _next_seq: int = 0
var profile_enabled := false
var debug_schedule_calls := 0
var debug_schedule_usec := 0
var debug_alloc_usec := 0
var debug_insert_usec := 0
var debug_pop_calls := 0
var debug_pop_usec := 0
var debug_less_calls := 0
var debug_heap_size_max := 0


func schedule(time: int, kind: StringName, data: Dictionary = {}) -> Dictionary:
	var started := Time.get_ticks_usec() if profile_enabled else 0
	var event := {
		"time": maxi(time, 0),
		"seq": _next_seq,
		"kind": kind,
		"data": data,
	}
	var alloc_done := Time.get_ticks_usec() if profile_enabled else 0
	_next_seq += 1
	_heap.append(event)
	_sift_up(_heap.size() - 1)
	if profile_enabled:
		var done := Time.get_ticks_usec()
		debug_schedule_calls += 1
		debug_schedule_usec += done - started
		debug_alloc_usec += alloc_done - started
		debug_insert_usec += done - alloc_done
		debug_heap_size_max = maxi(debug_heap_size_max, _heap.size())
	return event


func peek_time() -> int:
	if _heap.is_empty():
		return -1
	return int(_heap[0]["time"])


func is_empty() -> bool:
	return _heap.is_empty()


func size() -> int:
	return _heap.size()


func pop() -> Dictionary:
	var started := Time.get_ticks_usec() if profile_enabled else 0
	if _heap.is_empty():
		return {}
	var root: Dictionary = _heap[0]
	var last: Dictionary = _heap.pop_back()
	if not _heap.is_empty():
		_heap[0] = last
		_sift_down(0)
	if profile_enabled:
		debug_pop_calls += 1
		debug_pop_usec += Time.get_ticks_usec() - started
	return root


func count_due(time: int) -> int:
	var count := 0
	for event in _heap:
		if int(event["time"]) <= time:
			count += 1
	return count


func get_next_seq() -> int:
	return _next_seq


func set_next_seq(value: int) -> void:
	_next_seq = maxi(value, _next_seq)


func clear() -> void:
	_heap.clear()
	_next_seq = 0


func _less(a: Dictionary, b: Dictionary) -> bool:
	if profile_enabled:
		debug_less_calls += 1
	var a_time := int(a["time"])
	var b_time := int(b["time"])
	if a_time != b_time:
		return a_time < b_time
	return int(a["seq"]) < int(b["seq"])


func _sift_up(index: int) -> void:
	while index > 0:
		var parent := (index - 1) >> 1
		if _less(_heap[index], _heap[parent]):
			var tmp = _heap[parent]
			_heap[parent] = _heap[index]
			_heap[index] = tmp
			index = parent
		else:
			break


func _sift_down(index: int) -> void:
	var count := _heap.size()
	while true:
		var left := index * 2 + 1
		var right := left + 1
		var smallest := index
		if left < count and _less(_heap[left], _heap[smallest]):
			smallest = left
		if right < count and _less(_heap[right], _heap[smallest]):
			smallest = right
		if smallest == index:
			break
		var tmp = _heap[smallest]
		_heap[smallest] = _heap[index]
		_heap[index] = tmp
		index = smallest

func get_state() -> Array:
	var result := []
	for event in _heap:
		result.append(event.duplicate(true))
	result.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return _less(a, b)
	)
	return result


func set_state(events: Array) -> void:
	_heap.clear()
	_next_seq = 0
	for raw in events:
		var event: Dictionary = raw.duplicate(true)
		var seq := int(event.get("seq", _next_seq))
		event["seq"] = seq
		_next_seq = maxi(_next_seq, seq + 1)
		_heap.append(event)
	for i in range((_heap.size() >> 1) - 1, -1, -1):
		_sift_down(i)


func reset_debug_stats() -> void:
	debug_schedule_calls = 0
	debug_schedule_usec = 0
	debug_alloc_usec = 0
	debug_insert_usec = 0
	debug_pop_calls = 0
	debug_pop_usec = 0
	debug_less_calls = 0
	debug_heap_size_max = 0
