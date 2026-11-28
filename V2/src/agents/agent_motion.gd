extends RefCounted

## Deterministic, frame-independent motion along an already supplied path
## (V2-204).
##
## The path is a list of points plus one positive integer duration per segment.
## Times are absolute simulation ticks: the first point is reached at
## `start_time`, the last point at `start_time + sum(durations)`. Position is a
## pure function of time. Segment lookup uses binary search over cumulative
## times; start and end values are returned exactly. This class performs no
## path search, no world access and no RNG.

const SAVE_VERSION: int = 1

var _points: Array[Vector2] = []
var _cumulative: Array[int] = []
var _valid: bool = false
var _last_probe_count: int = 0


func _init(points: Array = [], durations: Array = [], start_time: int = 0) -> void:
	if points.is_empty() and durations.is_empty():
		return
	setup(points, durations, start_time)


func setup(points: Array, durations: Array, start_time: int = 0) -> bool:
	_valid = false
	_points.clear()
	_cumulative.clear()
	_last_probe_count = 0
	if start_time < 0:
		push_error("AgentMotion.setup: start_time must be >= 0")
		return false
	if points.is_empty():
		push_error("AgentMotion.setup: at least one point is required")
		return false
	if durations.size() != points.size() - 1:
		push_error("AgentMotion.setup: durations must have points.size() - 1 entries")
		return false
	for i in range(points.size()):
		if not (points[i] is Vector2):
			push_error("AgentMotion.setup: point %d is not a Vector2" % i)
			return false
	for i in range(durations.size()):
		if typeof(durations[i]) != TYPE_INT or int(durations[i]) <= 0:
			push_error("AgentMotion.setup: duration %d must be a positive int" % i)
			return false

	var cumulative: Array[int] = [start_time]
	var time: int = start_time
	for i in range(durations.size()):
		time += int(durations[i])
		cumulative.append(time)
	for i in range(points.size()):
		_points.append(points[i])
	_cumulative = cumulative
	_valid = true
	return true


func clear() -> void:
	_valid = false
	_points.clear()
	_cumulative.clear()
	_last_probe_count = 0


func is_valid() -> bool:
	return _valid and not _points.is_empty()


func point_count() -> int:
	return _points.size()


func segment_count() -> int:
	return max(0, _points.size() - 1)


func start_time() -> int:
	if _cumulative.is_empty():
		return 0
	return _cumulative[0]


func end_time() -> int:
	if _cumulative.is_empty():
		return 0
	return _cumulative[_cumulative.size() - 1]


func last_probe_count() -> int:
	return _last_probe_count


func position_at(time: int) -> Vector2:
	_last_probe_count = 0
	if not is_valid():
		return Vector2.ZERO
	if _points.size() == 1:
		return _points[0]
	if time <= _cumulative[0]:
		return _points[0]
	var last_index: int = _points.size() - 1
	if time >= _cumulative[last_index]:
		return _points[last_index]

	var segment: int = _find_segment(time)
	var segment_start: int = _cumulative[segment]
	var segment_end: int = _cumulative[segment + 1]
	if time <= segment_start:
		return _points[segment]
	var span: int = segment_end - segment_start
	if span <= 0:
		return _points[segment + 1]
	var ratio: float = float(time - segment_start) / float(span)
	return _points[segment].lerp(_points[segment + 1], ratio)


func get_state() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"points": _points.duplicate(),
		"cumulative": _cumulative.duplicate(),
		"valid": _valid,
	}


## Replaces the whole motion on success. Unsupported versions and malformed
## records are rejected without touching the current motion.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("AgentMotion.set_state: unsupported state version")
		return false
	var points_data = state.get("points", null)
	var cumulative_data = state.get("cumulative", null)
	var valid_value = state.get("valid", null)
	if not (points_data is Array) or not (cumulative_data is Array):
		push_error("AgentMotion.set_state: points and cumulative must be arrays")
		return false
	if typeof(valid_value) != TYPE_BOOL:
		push_error("AgentMotion.set_state: valid must be a bool")
		return false
	var valid: bool = bool(valid_value)
	var points: Array[Vector2] = []
	var cumulative: Array[int] = []
	if not valid:
		if not points_data.is_empty() or not cumulative_data.is_empty():
			push_error("AgentMotion.set_state: invalid motion must have no data")
			return false
	else:
		if points_data.is_empty():
			push_error("AgentMotion.set_state: valid motion needs at least one point")
			return false
		if cumulative_data.size() != points_data.size():
			push_error("AgentMotion.set_state: cumulative size must match point count")
			return false
		for index in range(points_data.size()):
			var point = points_data[index]
			if not (point is Vector2):
				push_error("AgentMotion.set_state: point %d is not a Vector2" % index)
				return false
			points.append(point)
		for index in range(cumulative_data.size()):
			if typeof(cumulative_data[index]) != TYPE_INT:
				push_error("AgentMotion.set_state: cumulative %d is not an int" % index)
				return false
			var time: int = int(cumulative_data[index])
			if index == 0:
				if time < 0:
					push_error("AgentMotion.set_state: start time must be >= 0")
					return false
			elif time <= cumulative[index - 1]:
				push_error("AgentMotion.set_state: cumulative times must increase")
				return false
			cumulative.append(time)

	_points = points
	_cumulative = cumulative
	_valid = valid
	_last_probe_count = 0
	return true


func _find_segment(time: int) -> int:
	var low: int = 0
	var high: int = _points.size() - 2
	while low < high:
		_last_probe_count += 1
		var mid: int = (low + high + 1) >> 1
		if _cumulative[mid] <= time:
			low = mid
		else:
			high = mid - 1
	return low
