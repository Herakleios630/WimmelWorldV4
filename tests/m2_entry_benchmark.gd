extends Node

const BENCHMARK_VERSION := 1
const ENTRY_TICK := 43800
const WARMUP_TICKS := 60
const WINDOW_TICKS := 300
const TARGET_POPULATION := 10000
const SNAPSHOT_PATH := "user://ww_m2_entry_snapshot.json"

var _mode := "run"

func _ready() -> void:
	var env_mode := OS.get_environment("WW_BENCH_MODE")
	if env_mode != "":
		_mode = env_mode
	if _mode == "generate":
		await _generate()
	else:
		await _run_snapshot()

func _make_main() -> Node:
	var main = preload("res://demo/main.tscn").instantiate()
	main._large_world = true
	main.production_world = true
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)
	var system = main.being_system
	var extra: int = TARGET_POPULATION - system.beings.size()
	system.spawn_random(extra, main.sim)
	system.assign_life(main.sim)
	main.sim.clock.set_speed_index(3)
	main.sim.clock.set_time_of_day(8, 0)
	main.sim.ensure_started()
	return main

func _capture(main) -> Dictionary:
	return {
		"benchmark_version": BENCHMARK_VERSION,
		"entry_tick": ENTRY_TICK,
		"sim": main.sim.snapshot(),
		"map": main.world.get_state(),
	}

func _clear_caches(main) -> void:
	main.pathfinder.clear_caches()
	main.pathfinder.rebuild()
	main.being_system.road_graph.clear_route_cache()


func _restore(main, state: Dictionary) -> bool:
	if int(state.get("benchmark_version", -1)) != BENCHMARK_VERSION:
		print("BENCH_SNAPSHOT_INCOMPATIBLE version=", state.get("benchmark_version"))
		return false
	main.world.set_state(state.get("map", {}))
	main.pathfinder.rebuild()
	main.world.buildings_dirty = true
	main.sim.restore(state.get("sim", {}))
	return true

func _generate() -> void:
	var started := Time.get_ticks_msec()
	var main = await _make_main()
	main.sim.advance_to(ENTRY_TICK)
	var entry := _capture(main)
	var path := ProjectSettings.globalize_path(SNAPSHOT_PATH)
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(JSON.stringify(entry))
	file.close()
	print("BENCH_GENERATE build_ms=", Time.get_ticks_msec() - started, " tick=", main.sim.get_tick(), " path=", path)

	# Normal continuation from the entry state.
	_clear_caches(main)
	main.sim.advance_to(ENTRY_TICK + WARMUP_TICKS + WINDOW_TICKS)
	var normal := _capture(main)
	var normal_text := _normalized(normal)

	var restored_main = await _make_main()
	var ok := _restore(restored_main, entry)
	if not ok:
		get_tree().quit(2)
		return
	var restored_entry := _capture(restored_main)
	if _normalized(entry) != _normalized(restored_entry):
		print("BENCH_ENTRY_DIFF ", _first_diff(entry, restored_entry, "root"))
	_check(_normalized(entry) == _normalized(restored_entry), "snapshot entry restore matches captured entry")
	_clear_caches(restored_main)
	restored_main.sim.advance_to(ENTRY_TICK + WARMUP_TICKS + WINDOW_TICKS)
	var restored := _capture(restored_main)
	if normal_text != _normalized(restored):
		print("BENCH_VALIDATE_DIFF ", _first_diff(normal, restored, "root"))
	_check(normal_text == _normalized(restored), "snapshot restore matches normal continuation")
	main.queue_free()
	restored_main.queue_free()
	get_tree().quit()

func _run_snapshot() -> void:
	if not FileAccess.file_exists(ProjectSettings.globalize_path(SNAPSHOT_PATH)):
		print("BENCH_SNAPSHOT_MISSING fallback=normal_short_window")
		await _run_normal_fallback()
		return
	var file := FileAccess.open(ProjectSettings.globalize_path(SNAPSHOT_PATH), FileAccess.READ)
	var parsed = JSON.parse_string(file.get_as_text())
	file.close()
	if typeof(parsed) != TYPE_DICTIONARY:
		print("BENCH_SNAPSHOT_INVALID fallback=normal_short_window")
		await _run_normal_fallback()
		return
	var main = await _make_main()
	if not _restore(main, parsed):
		print("BENCH_SNAPSHOT_INCOMPATIBLE fallback=normal_short_window")
		await _run_normal_fallback()
		return
	main.pathfinder.rebuild()
	await _measure_window(main, parsed, true)
	await _measure_window(main, parsed, false)
	main.queue_free()
	get_tree().quit()

func _run_normal_fallback() -> void:
	var main = await _make_main()
	main.sim.advance_to(ENTRY_TICK)
	main.pathfinder.rebuild()
	await _measure_window(main, {}, true)
	main.queue_free()
	get_tree().quit()

func _measure_window(main, entry: Dictionary, profiling: bool) -> void:
	if not entry.is_empty():
		if not _restore(main, entry):
			return
		_clear_caches(main)
	else:
		_clear_caches(main)
	var warmup_ticks := WARMUP_TICKS
	var window_ticks := WINDOW_TICKS
	var warmup_env := OS.get_environment("WW_BENCH_WARMUP")
	if warmup_env != "":
		warmup_ticks = int(warmup_env)
	var window_env := OS.get_environment("WW_BENCH_WINDOW")
	if window_env != "":
		window_ticks = int(window_env)
	main.sim.advance_to(ENTRY_TICK + warmup_ticks)
	main.sim.profile_events = profiling
	main.sim.reset_debug_stats()
	main.sim.scheduler.reset_debug_stats()
	main.sim.scheduler.profile_enabled = profiling
	main.being_system.debug_trace_sources = profiling
	main.being_system.debug_trace_events = profiling
	main.being_system.segment_cost_cache_enabled = OS.get_environment("WW_BENCH_SEGMENT_CACHE") != "0"
	main.being_system.stable_work_enabled = OS.get_environment("WW_BENCH_STABLE_WORK") == "1"
	var before_heap: int = main.sim.scheduler.size()
	var total_before: int = main.sim.total_processed
	var max_step_us := 0
	var max_step_tick := 0
	var max_step_events := 0
	var spikes := 0
	var step_count := 0
	var events_per_tick: Array = []
	var top_steps: Array = []
	var previous_processed: int = total_before
	var window_start := Time.get_ticks_usec()
	for target in range(ENTRY_TICK + warmup_ticks + 1, ENTRY_TICK + warmup_ticks + window_ticks + 1):
		if profiling:
			main.being_system.reset_step_trace()
		var step_started := Time.get_ticks_usec()
		main.sim.advance_to(target)
		var step_usec := Time.get_ticks_usec() - step_started
		step_count += 1
		events_per_tick.append(main.sim.total_processed - previous_processed)
		previous_processed = main.sim.total_processed
		if profiling:
			top_steps.append({
				"tick": target,
				"usec": step_usec,
				"events": main.sim.last_processed,
				"sources": main.being_system.debug_step_sources.duplicate(),
				"reasons": main.being_system.debug_step_reasons.duplicate(),
				"reason_usec": main.being_system.debug_step_reason_usec.duplicate(),
				"path_calls": main.being_system.debug_step_path_calls,
				"path_search_usec": main.being_system.debug_step_path_search_usec,
				"path_copy_usec": main.being_system.debug_step_path_copy_usec,
				"path_duration_usec": main.being_system.debug_step_path_duration_usec,
				"path_set_usec": main.being_system.debug_step_path_set_usec,
			})
			top_steps.sort_custom(func(a, b): return int(a["usec"]) > int(b["usec"]))
			if top_steps.size() > 5:
				top_steps.resize(5)
		if step_usec > max_step_us:
			max_step_us = step_usec
			max_step_tick = target
			max_step_events = main.sim.last_processed
		if step_usec > 100000:
			spikes += 1
	var elapsed := Time.get_ticks_usec() - window_start
	var max_chunk_events := 0
	var max_chunk_start := 0
	var chunk_ticks := 18
	for i in range(0, maxi(0, events_per_tick.size() - chunk_ticks + 1)):
		var chunk_total := 0
		for j in range(i, mini(events_per_tick.size(), i + chunk_ticks)):
			chunk_total += int(events_per_tick[j])
		if chunk_total > max_chunk_events:
			max_chunk_events = chunk_total
			max_chunk_start = ENTRY_TICK + warmup_ticks + 1 + i
	main.sim.scheduler.profile_enabled = false
	var stale_future := _count_stale_future(main)
	var scheduler = main.sim.scheduler
	print(
		"BENCH_WINDOW profiling=", profiling,
		" wall_us=", elapsed,
		" steps=", step_count,
		" warmup_ticks=", warmup_ticks,
		" window_ticks=", window_ticks,
		" processed=", main.sim.total_processed - total_before,
		" scheduled=", scheduler.debug_schedule_calls,
		" new_per_processed=", float(scheduler.debug_schedule_calls) / float(maxi(1, main.sim.total_processed - total_before)),
		" heap_before=", before_heap,
		" heap_end=", scheduler.size(),
		" heap_max=", scheduler.debug_heap_size_max,
		" stale_future=", stale_future,
		" max_step_us=", max_step_us,
		" max_step_tick=", max_step_tick,
		" max_step_events=", max_step_events,
		" max_chunk_events=", max_chunk_events,
		" max_chunk_start_tick=", max_chunk_start,
		" spikes_100ms=", spikes,
		" schedule_us=", scheduler.debug_schedule_usec,
		" alloc_us=", scheduler.debug_alloc_usec,
		" insert_us=", scheduler.debug_insert_usec,
		" pop_us=", scheduler.debug_pop_usec,
		" less=", scheduler.debug_less_calls,
		" event_usec=", main.sim.debug_event_usec,
		" on_advance_usec=", main.sim.debug_on_advance_usec,
		" stale_processed=", main.being_system.debug_stale_being_events,
		" top_steps=", top_steps,
		" source_counts=", main.being_system.debug_source_counts,
		" source_usec=", main.being_system.debug_source_usec,
		" processed_sources=", main.being_system.debug_processed_source_counts,
		" default_profile=", main.being_system.debug_profile_snapshot(),
		" default_activity=", main.being_system.debug_default_activity_result,
		" arrival_activity=", main.being_system.debug_arrival_activity_result
	)

func _count_stale_future(main) -> int:
	var stale := 0
	var events: Array = main.sim.scheduler.get_state()
	for event in events:
		if StringName(event.get("kind", &"")) != &"being":
			continue
		var data: Dictionary = event.get("data", {})
		var being = main.being_system._by_id.get(int(data.get("id", -1)), null)
		if being == null or int(data.get("epoch", -1)) != being.event_epoch:
			stale += 1
	return stale

func _normalized(state: Dictionary) -> String:
	return JSON.stringify(JSON.parse_string(JSON.stringify(state)))


func _first_diff(a, b, path: String) -> String:
	if typeof(a) != typeof(b):
		return path + " type " + str(typeof(a)) + " != " + str(typeof(b))
	if typeof(a) == TYPE_DICTIONARY:
		for key in a:
			if not b.has(key):
				return path + "." + str(key) + " missing in restored"
			var diff := _first_diff(a[key], b[key], path + "." + str(key))
			if diff != "":
				return diff
		for key in b:
			if not a.has(key):
				return path + "." + str(key) + " missing in normal"
		return ""
	if typeof(a) == TYPE_ARRAY:
		if a.size() != b.size():
			return path + " size " + str(a.size()) + " != " + str(b.size())
		for i in a.size():
			var diff := _first_diff(a[i], b[i], path + "[" + str(i) + "]")
			if diff != "":
				return diff
		return ""
	if str(a) != str(b):
		return path + " " + str(a) + " != " + str(b)
	return ""

func _check(condition: bool, message: String) -> void:
	if condition:
		print("BENCH_CHECK ok ", message)
	else:
		printerr("BENCH_CHECK FAIL ", message)
		get_tree().quit(3)