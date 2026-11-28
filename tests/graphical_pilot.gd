extends Node

const PILOT_SECONDS := 30.0

var _main
var _started_usec := 0
var _started_tick := 0
var _frame_times: Array = []
var _events_start := 0
var _max_events := 0
var _phase := "near"


func _ready() -> void:
	_main = preload("res://demo/main.tscn").instantiate()
	_main._large_world = true
	add_child(_main)
	await get_tree().process_frame
	_main.set_process(false)
	_main.sim.clock.set_speed_index(3)
	_main.sim.clock.set_time_of_day(8, 0)
	_main.sim.advance_to(_main.sim.clock.tick_index + 60)
	_main.sim.reset_debug_stats()
	_main.being_system.reset_debug_stats()
	if is_instance_valid(_main.camera):
		_main.camera.zoom = Vector2(2.0, 2.0)
	_started_tick = _main.sim.clock.tick_index
	_events_start = _main.sim.total_processed
	_started_usec = Time.get_ticks_usec()
	_main.set_process(true)


func _process(delta: float) -> void:
	if _main == null:
		return
	var elapsed := float(Time.get_ticks_usec() - _started_usec) / 1000000.0
	_frame_times.append(delta * 1000.0)
	_max_events = maxi(_max_events, _main.sim.last_processed)
	if elapsed > 10.0 and elapsed <= 20.0 and _phase == "near":
		_phase = "far"
		if is_instance_valid(_main.camera):
			_main.camera.zoom = Vector2(0.75, 0.75)
	elif elapsed > 20.0 and _phase == "far":
		_phase = "near2"
		if is_instance_valid(_main.camera):
			_main.camera.zoom = Vector2(2.0, 2.0)
	if elapsed >= PILOT_SECONDS:
		_finish(elapsed)


func _finish(elapsed: float) -> void:
	set_process(false)
	_frame_times.sort()
	var p50 := _percentile(0.50)
	var p95 := _percentile(0.95)
	var p99 := _percentile(0.99)
	var maximum := int(_frame_times[_frame_times.size() - 1]) if not _frame_times.is_empty() else 0
	var actual_ticks: int = _main.sim.clock.tick_index - _started_tick
	var expected_ticks: int = int(elapsed * WWClock.BASE_TICKS_PER_REAL_SECOND * _main.sim.clock.time_scale)
	print(
		"GRAPHICAL_PILOT speed=", _main.sim.clock.speed_index,
		" real_s=", elapsed,
		" sim_ticks=", actual_ticks,
		" expected_ticks=", expected_ticks,
		" backlog_ticks=", maxi(0, expected_ticks - actual_ticks),
		" events=", _main.sim.total_processed - _events_start,
		" max_events_advance=", _max_events,
		" frames=", _frame_times.size(),
		" frame_p50_ms=", p50,
		" frame_p95_ms=", p95,
		" frame_p99_ms=", p99,
		" frame_max_ms=", maximum,
		" activity_work=", _activity_count(&"work"),
		" unreachable=", _main.being_system.debug_unreachable_work_beings.size(),
		" produced=", _main.being_system.debug_produced_amount
	)
	_main.queue_free()
	get_tree().quit()


func _percentile(fraction: float) -> int:
	if _frame_times.is_empty():
		return 0
	var index := clampi(int(floor(float(_frame_times.size() - 1) * fraction)), 0, _frame_times.size() - 1)
	return int(_frame_times[index])


func _activity_count(activity: StringName) -> int:
	var count := 0
	for being in _main.being_system.beings:
		if being.alive and being.activity == activity:
			count += 1
	return count
