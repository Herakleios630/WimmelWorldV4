extends RefCounted

## Reusable, immutable route geometry (V2-502).
##
## A route is an ordered list of at least one `Vector2` point on a 4-neighbour
## grid. Geometry, start time, speed and travel time are kept separate:
## `RouteGeometry` owns only the points and their Manhattan segment lengths, while
## `travel_ticks()` and `make_motion()` derive time from a caller-supplied
## `ticks_per_tile`. The same geometry can therefore feed several independent
## `AgentMotion` instances with different start times and speeds.
##
## Segment lengths are deterministic Manhattan distances
## `abs(dx) + abs(dy)`, matching 4-neighbour grid geometry. Coordinates are
## expected to be integer valued; there are no diagonals, no smoothing, no
## shortcuts and no teleports. No path search, no world access, no RNG, no clock,
## no scheduler, no UI and no camera state is used here.
##
## Construction is all-or-nothing: on rejection the object holds no points and
## `is_valid()` returns false, never a half-filled route. Returned arrays and
## points are copies; the geometry never mutates after construction.

const MotionScript = preload("res://src/agents/agent_motion.gd")

var _points: Array[Vector2] = []
var _segment_lengths: Array[int] = []
var _valid: bool = false


func _init(points: Array = []) -> void:
	if points.is_empty():
		return
	_apply(points)


## Reconfigure this geometry from an A* grid path of `Vector2i` cells.
## Returns true on success. On failure the geometry is left invalid and empty.
func from_grid_path(path: Array) -> bool:
	_clear_state()
	if path.is_empty():
		push_error("RouteGeometry.from_grid_path: at least one point is required")
		return false
	var converted: Array = []
	for i in range(path.size()):
		if not (path[i] is Vector2i):
			push_error("RouteGeometry.from_grid_path: cell %d is not a Vector2i" % i)
			return false
		var cell: Vector2i = path[i]
		converted.append(Vector2(cell.x, cell.y))
	return _apply(converted)


func is_valid() -> bool:
	return _valid


func points() -> Array:
	return _points.duplicate()


func point_count() -> int:
	return _points.size()


func segment_count() -> int:
	return _segment_lengths.size()


func start_point() -> Vector2:
	if not _valid:
		return Vector2.ZERO
	return _points[0]


func goal_point() -> Vector2:
	if not _valid:
		return Vector2.ZERO
	return _points[_points.size() - 1]


func total_length() -> int:
	var total: int = 0
	for length in _segment_lengths:
		total += length
	return total


## Total travel time in ticks for a uniform `ticks_per_tile` speed.
## A single-point route yields 0. Invalid geometry or `ticks_per_tile < 1`
## is rejected with `-1`.
func travel_ticks(ticks_per_tile: int) -> int:
	if not _valid:
		push_error("RouteGeometry.travel_ticks: route is not valid")
		return -1
	if ticks_per_tile < 1:
		push_error("RouteGeometry.travel_ticks: ticks_per_tile must be >= 1")
		return -1
	return total_length() * ticks_per_tile


## Build an `AgentMotion` from this unchanged geometry. Each segment lasts
## `length * ticks_per_tile` ticks. Invalid geometry, a negative start time or
## `ticks_per_tile < 1` is rejected with `null`. The geometry is not modified.
func make_motion(start_time: int, ticks_per_tile: int) -> Variant:
	if not _valid:
		push_error("RouteGeometry.make_motion: route is not valid")
		return null
	if start_time < 0:
		push_error("RouteGeometry.make_motion: start_time must be >= 0")
		return null
	if ticks_per_tile < 1:
		push_error("RouteGeometry.make_motion: ticks_per_tile must be >= 1")
		return null
	var durations: Array = []
	for length in _segment_lengths:
		durations.append(length * ticks_per_tile)
	var motion = MotionScript.new(_points.duplicate(), durations, start_time)
	if not motion.is_valid():
		return null
	return motion


func _apply(points: Array) -> bool:
	_clear_state()
	if points.is_empty():
		push_error("RouteGeometry: at least one point is required")
		return false
	for i in range(points.size()):
		if not (points[i] is Vector2):
			push_error("RouteGeometry: point %d is not a Vector2" % i)
			return false

	var copied: Array[Vector2] = []
	for point in points:
		copied.append(point)

	var lengths: Array[int] = []
	for i in range(copied.size() - 1):
		var delta: Vector2 = copied[i + 1] - copied[i]
		var length: int = int(abs(delta.x) + abs(delta.y))
		if length <= 0:
			push_error("RouteGeometry: segment %d has zero Manhattan length" % i)
			return false
		lengths.append(length)

	_points = copied
	_segment_lengths = lengths
	_valid = true
	return true


func _clear_state() -> void:
	_valid = false
	_points = []
	_segment_lengths = []
