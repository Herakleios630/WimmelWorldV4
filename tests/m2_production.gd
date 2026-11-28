extends Node

const DEFAULT_DURATION := 300.0
const TARGET_POPULATION := 10000


func _ready() -> void:
	var duration := DEFAULT_DURATION
	var env_duration := OS.get_environment("WW_M2_DURATION")
	if env_duration != "":
		duration = float(env_duration)
	print("M2 phase=build_start")
	var build_started := Time.get_ticks_msec()
	var main = preload("res://demo/main.tscn").instantiate()
	main._large_world = true
	main.production_world = true
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)
	print("M2 phase=build_done ms=", Time.get_ticks_msec() - build_started)
	var system = main.being_system
	var extra: int = TARGET_POPULATION - system.beings.size()
	system.spawn_random(extra, main.sim)
	system.assign_life(main.sim)
	main.sim.clock.set_speed_index(3)
	main.sim.clock.set_time_of_day(8, 0)
	main.sim.ensure_started()
	print("M2 phase=assign_done alive=", system.beings.size(), " animals=", main.animal_system.animals.size())
	print("M2 phase=started tick=", main.sim.clock.tick_index, " animals=", main.animal_system.animals.size())
	var warmup := 60
	var warmup_env := OS.get_environment("WW_M2_WARMUP")
	if warmup_env != "":
		warmup = int(warmup_env)
	if warmup > 0:
		main.sim.advance_to(main.sim.clock.tick_index + warmup)
	print("M2 phase=warmup_done tick=", main.sim.clock.tick_index)
	main.sim.reset_debug_stats()
	main.sim.profile_events = OS.get_environment("WW_M2_PROFILE") == "1"
	var trace_sources := OS.get_environment("WW_M2_SOURCES") == "1"
	system.debug_trace_sources = trace_sources
	system.default_fastpath_enabled = OS.get_environment("WW_M2_FASTPATH") != "0"
	system.food_spatial_index_enabled = OS.get_environment("WW_M2_FOOD_INDEX") != "0"
	system.transport_source_filter_enabled = OS.get_environment("WW_M2_TRANSPORT_FILTER") != "0"
	system.transport_candidate_index_enabled = OS.get_environment("WW_M2_TRANSPORT_INDEX") != "0"
	system.market_index_enabled = OS.get_environment("WW_M2_MARKET_INDEX") != "0"
	system.segment_cost_cache_enabled = OS.get_environment("WW_M2_SEGMENT_CACHE") != "0"
	system.stable_work_enabled = OS.get_environment("WW_M2_STABLE_WORK") == "1"
	system.reset_debug_stats()

	var start_tick: int = main.sim.clock.tick_index
	var start_events: int = main.sim.total_processed
	var start_usec := Time.get_ticks_usec()
	var previous_usec := start_usec
	var step_times: Array = []
	var min_alive := 999999
	var min_animals := 999999
	var max_events := 0
	var iterations := 0
	var total_step_usec := 0
	var clamped_real_usec := 0
	var last_step_end_usec := start_usec
	var max_step_usec := 0
	var max_step_at := 0.0
	var max_step_events := 0
	var max_step_kinds: Dictionary = {}
	var spike_count := 0
	var window_events_start := 0
	var window_step_max := 0
	var next_window := 30.0
	var last_source_counts: Dictionary = {}
	var last_processed_source_counts: Dictionary = {}
	var last_source_usec: Dictionary = {}
	var last_profile: Dictionary = {}
	var trace_after := 180.0
	var trace_enabled := false
	while true:
		var now := Time.get_ticks_usec()
		var elapsed := float(now - start_usec) / 1000000.0
		if elapsed >= duration:
			break
		var raw_delta := float(now - previous_usec) / 1000000.0
		var delta := minf(raw_delta, 0.25)
		if raw_delta > 0.25:
			clamped_real_usec += int((raw_delta - 0.25) * 1000000.0)
		previous_usec = now
		if not trace_enabled and OS.get_environment("WW_M2_TRACE") == "1" and elapsed >= trace_after:
			trace_enabled = true
			system.debug_trace_events = true
			print("M2 trace_enabled real_s=", elapsed)
		if trace_enabled:
			system.reset_step_trace()
		var step_started := Time.get_ticks_usec()
		main.sim.step(delta)
		var step_usec := Time.get_ticks_usec() - step_started
		total_step_usec += step_usec
		last_step_end_usec = Time.get_ticks_usec() 
		window_step_max = maxi(window_step_max, step_usec)
		if step_usec > max_step_usec:
			max_step_usec = step_usec
			max_step_at = elapsed
			max_step_events = main.sim.last_processed
			max_step_kinds = main.sim.last_event_kinds.duplicate()
		if step_usec > 100000:
			spike_count += 1
			if spike_count <= 20:
				print("M2 spike real_s=", elapsed, " step_ms=", step_usec / 1000.0, " raw_ms=", raw_delta * 1000.0, " events=", main.sim.last_processed, " kinds=", main.sim.last_event_kinds)
				if trace_enabled:
					print("M2 trace reasons=", system.debug_step_reasons, " usec=", system.debug_step_reason_usec, " new_events=", system.debug_step_new_events, " sources=", system.debug_step_sources, " planned_samples=", system.debug_step_source_planned, " unique_ids=", _unique_id_count(system.debug_step_ids))
		step_times.append(step_usec)
		max_events = maxi(max_events, main.sim.last_processed)
		iterations += 1
		if elapsed >= next_window:
			var window_ticks: int = main.sim.clock.tick_index - start_tick
			var window_expected: int = int(elapsed * WWClock.BASE_TICKS_PER_REAL_SECOND * main.sim.clock.time_scale)
			print(
				"M2 window real_s=", elapsed,
				" sim_ticks=", window_ticks,
				" expected=", window_expected,
				" progress_pct=", (100.0 * float(window_ticks) / float(maxi(1, window_expected))),
				" clamped_us=", clamped_real_usec,
				" events_window=", main.sim.total_processed - window_events_start,
				" step_max_us=", window_step_max,
				" due=", main.sim.scheduler.count_due(main.sim.clock.tick_index)
			)
			if trace_sources:
				var planned := _dict_delta(system.debug_source_counts, last_source_counts)
				var processed := _dict_delta(system.debug_processed_source_counts, last_processed_source_counts)
				var source_usec := _dict_delta(system.debug_source_usec, last_source_usec)
				print("M2 sources_window real_s=", elapsed, " sim_tick=", main.sim.clock.tick_index, " planned=", planned, " processed=", processed, " usec=", source_usec)
				var profile: Dictionary = system.debug_profile_snapshot()
				print("M2 profile_window real_s=", elapsed, " delta=", _dict_delta(profile, last_profile))
				last_profile = profile
				last_source_counts = system.debug_source_counts.duplicate()
				last_processed_source_counts = system.debug_processed_source_counts.duplicate()
				last_source_usec = system.debug_source_usec.duplicate()
			next_window += 30.0
			window_events_start = main.sim.total_processed
			window_step_max = 0
		if iterations % 600 == 0:
			print("M2 phase=heartbeat real_s=", elapsed, " tick=", main.sim.clock.tick_index)
		if iterations % 30 == 0 or elapsed >= duration:
			var alive := 0
			for being in system.beings:
				if being.alive:
					alive += 1
			min_alive = mini(min_alive, alive)
			var animals := 0
			for animal in main.animal_system.animals:
				if animal.alive:
					animals += 1
			min_animals = mini(min_animals, animals)
	var real_seconds := float(Time.get_ticks_usec() - start_usec) / 1000000.0
	var actual_ticks: int = main.sim.clock.tick_index - start_tick
	var expected_ticks: int = int(real_seconds * WWClock.BASE_TICKS_PER_REAL_SECOND * main.sim.clock.time_scale)
	step_times.sort()
	var p50 := _percentile(step_times, 0.50)
	var p95 := _percentile(step_times, 0.95)
	var p99 := _percentile(step_times, 0.99)
	var alive := 0
	var employed := 0
	var homeless := 0
	var work := 0
	for being in system.beings:
		if not being.alive:
			continue
		alive += 1
		if being.job not in [&"unemployed", &"beggar"]:
			employed += 1
		if being.homeless:
			homeless += 1
		if being.activity == &"work":
			work += 1
	print(
		"M2 run speed=", main.sim.clock.speed_index,
		" real_s=", real_seconds,
		" sim_ticks=", actual_ticks,
		" expected_ticks=", expected_ticks,
		" progress_pct=", (100.0 * float(actual_ticks) / float(maxi(1, expected_ticks))),
		" backlog_ticks=", maxi(0, expected_ticks - actual_ticks),
		" events=", main.sim.total_processed - start_events,
		" max_events_advance=", max_events,
		" iterations=", iterations,
		" step_p50_us=", p50,
		" step_p95_us=", p95,
		" step_p99_us=", p99,
		" alive=", alive,
		" min_alive=", min_alive,
		" animals=", main.animal_system.animals.size(),
		" min_animals=", min_animals,
		" employed=", employed,
		" homeless=", homeless,
		" activity_work=", work,
		" produced=", system.debug_produced_amount,
		" clamped_real_usec=", clamped_real_usec,
		" last_step_end_usec=", last_step_end_usec,
		" due_events=", main.sim.scheduler.count_due(main.sim.clock.tick_index),
		" paused_seconds=", 0.0,
		" event_usec_by_kind=", main.sim.debug_event_usec_by_kind,
		" system_usec=", main.sim.debug_system_usec,
		" reason_usec=", system.debug_reason_usec,
		" settle_profile=", {
			"settle": system.debug_settle_usec,
			"wages": system.debug_settle_wages_usec,
			"hunt": system.debug_settle_hunt_usec,
			"slaughter": system.debug_settle_slaughter_usec,
			"resource_scan": system.debug_resource_scan_usec,
			"resource_scans": system.debug_resource_scan_calls,
		},
		" being_breakdown=", {
			"desired": system.debug_desired_usec,
			"schedule": system.debug_schedule_usec,
			"reevaluate": system.debug_reevaluate_usec,
			"assign": system.debug_assign_usec,
			"sync": system.debug_sync_usec,
		},
		" max_step_usec=", max_step_usec,
		" max_step_at_s=", max_step_at,
		" max_step_events=", max_step_events,
		" fastpath_calls=", system.default_fastpath_calls,
		" max_step_kinds=", max_step_kinds,
		" spike_count=", spike_count,
		" path_calls=", main.pathfinder.debug_calls,
		" path_usec=", main.pathfinder.debug_usec,
		" on_advance_usec=", main.sim.debug_on_advance_usec,
		" on_advance_by_system=", main.sim.debug_on_advance_by_system
	)
	if trace_sources:
		print("M2 sources_total planned=", system.debug_source_counts, " processed=", system.debug_processed_source_counts, " usec=", system.debug_source_usec)
		print("M2 profile_total=", system.debug_profile_snapshot(), " default_activity=", system.debug_default_activity_result, " arrival_activity=", system.debug_arrival_activity_result)
	main.queue_free()
	get_tree().quit()


func _percentile(values: Array, fraction: float) -> int:
	if values.is_empty():
		return 0
	var index := clampi(int(floor(float(values.size() - 1) * fraction)), 0, values.size() - 1)
	return int(values[index])


func _dict_delta(current: Dictionary, baseline: Dictionary) -> Dictionary:
	var delta := {}
	for key in current:
		var value := int(current[key]) - int(baseline.get(key, 0))
		if value != 0:
			delta[key] = value
	return delta


func _unique_id_count(groups: Dictionary) -> int:
	var ids := {}
	for key in groups:
		for id in groups[key]:
			ids[int(id)] = true
	return ids.size()
