extends Node

const PILOT_SECONDS := 30.0


func _ready() -> void:
	var main = preload("res://demo/main.tscn").instantiate()
	main._large_world = true
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)
	main.sim.clock.set_speed_index(3)
	main.sim.clock.set_time_of_day(8, 0)
	main.sim.advance_to(main.sim.clock.tick_index + 60)
	var system = main.being_system
	main.sim.reset_debug_stats()
	main.pathfinder.reset_debug_stats()
	system.reset_debug_stats()

	var start_tick: int = main.sim.clock.tick_index
	var start_events: int = main.sim.total_processed
	var start_usec := Time.get_ticks_usec()
	var previous_usec := start_usec
	var step_times: Array = []
	var total_step_usec := 0
	var max_step_usec := 0
	var max_events := 0
	var iterations := 0
	while true:
		var now := Time.get_ticks_usec()
		var elapsed := float(now - start_usec) / 1000000.0
		if elapsed >= PILOT_SECONDS:
			break
		var delta := minf(float(now - previous_usec) / 1000000.0, 0.25)
		previous_usec = now
		var step_started := Time.get_ticks_usec()
		main.sim.step(delta)
		var step_usec := Time.get_ticks_usec() - step_started
		total_step_usec += step_usec
		max_step_usec = maxi(max_step_usec, step_usec)
		step_times.append(step_usec)
		max_events = maxi(max_events, main.sim.last_processed)
		iterations += 1
	var real_seconds := float(Time.get_ticks_usec() - start_usec) / 1000000.0
	var actual_ticks: int = main.sim.clock.tick_index - start_tick
	var expected_ticks: int = int(real_seconds * WWClock.BASE_TICKS_PER_REAL_SECOND * main.sim.clock.time_scale)
	step_times.sort()
	var p50 := _percentile(step_times, 0.50)
	var p95 := _percentile(step_times, 0.95)
	var p99 := _percentile(step_times, 0.99)
	print(
		"PILOT speed=", main.sim.clock.speed_index,
		" real_s=", real_seconds,
		" sim_ticks=", actual_ticks,
		" expected_ticks=", expected_ticks,
		" backlog_ticks=", maxi(0, expected_ticks - actual_ticks),
		" events=", main.sim.total_processed - start_events,
		" max_events_advance=", max_events,
		" iterations=", iterations,
		" step_p50_us=", p50,
		" step_p95_us=", p95,
		" step_p99_us=", p99,
		" step_max_us=", max_step_usec,
		" step_total_us=", total_step_usec,
		" activity_work=", _activity_count(system, &"work"),
		" unreachable=", system.debug_unreachable_work_beings.size(),
		" produced=", system.debug_produced_amount
	)
	remove_child(main)
	main.queue_free()
	get_tree().quit()


func _percentile(values: Array, fraction: float) -> int:
	if values.is_empty():
		return 0
	var index := clampi(int(floor(float(values.size() - 1) * fraction)), 0, values.size() - 1)
	return int(values[index])


func _activity_count(system, activity: StringName) -> int:
	var count := 0
	for being in system.beings:
		if being.alive and being.activity == activity:
			count += 1
	return count
