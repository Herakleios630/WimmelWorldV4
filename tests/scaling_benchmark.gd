extends Node


func _ready() -> void:
	var started := Time.get_ticks_msec()
	var populations: Array = [1000, 2500, 5000, 10000]
	var selected := OS.get_environment("WW_SCALE_POP")
	if selected != "":
		populations = [int(selected)]
	var warmup := int(OS.get_environment("WW_SCALE_WARMUP"))
	var hour := int(OS.get_environment("WW_SCALE_HOUR"))
	if hour <= 0:
		hour = 8
	for population in populations:
		await _run_profile(population, warmup, hour)
	print("SCALE total_ms=", Time.get_ticks_msec() - started)
	get_tree().quit()


func _run_profile(population: int, warmup: int, hour: int) -> void:
	print("SCALE phase=build_start requested=", population)
	var build_started := Time.get_ticks_msec()
	var main = preload("res://demo/main.tscn").instantiate()
	main._large_world = true
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)
	main.sim.profile_events = OS.get_environment("WW_PROFILE_EVENTS") != "0"
	var build_ms := Time.get_ticks_msec() - build_started
	print("SCALE phase=build_done requested=", population, " ms=", build_ms)
	var system = main.being_system
	var extra := maxi(0, population - system.beings.size())
	var houses: Array = []
	var workplaces: Array = []
	for building in main.world.buildings:
		if building.type == &"house":
			houses.append(building)
		elif building.is_workplace() and building.entrance.x >= 0:
			workplaces.append(building)
	if not houses.is_empty():
		var per_house := int(ceil(float(population) / float(houses.size()))) + 2
		for house in houses:
			house.capacity = maxi(house.capacity, per_house)
	if not workplaces.is_empty():
		var per_workplace := int(ceil(float(population) / float(workplaces.size()))) + 2
		for workplace in workplaces:
			workplace.work_slots = maxi(workplace.work_slots, per_workplace)

	var spawn_started := Time.get_ticks_msec()
	system.spawn_random(extra, main.sim)
	var spawn_ms := Time.get_ticks_msec() - spawn_started
	print("SCALE phase=spawn_done requested=", population, " extra=", extra, " ms=", spawn_ms)

	var assign_started := Time.get_ticks_msec()
	system.assign_life(main.sim)
	var assign_ms := Time.get_ticks_msec() - assign_started
	var filtered_unreachable := 0
	if OS.get_environment("WW_SCALE_REACHABLE_ONLY") == "1":
		for being in system.beings:
			if being.work_tile.x >= 0 and being.home_tile.x >= 0:
				if not main.pathfinder.are_connected(being.home_tile, being.work_tile):
					being.job = &"unemployed"
					being.work_tile = Vector2i(-1, -1)
					being.work_building = -1
					filtered_unreachable += 1
	print(
		"SCALE phase=assign_done requested=", population,
		" ms=", assign_ms, " filtered_unreachable=", filtered_unreachable
	)

	main.sim.clock.set_speed_index(3)
	main.sim.clock.set_time_of_day(hour, 0)
	var warmup_ms := 0
	if warmup > 0:
		print("SCALE phase=warmup_start requested=", population, " warmup=", warmup)
		var warmup_started := Time.get_ticks_msec()
		main.sim.advance_to(main.sim.clock.tick_index + warmup)
		warmup_ms = Time.get_ticks_msec() - warmup_started
		print(
			"SCALE phase=warmup_done requested=", population,
			" ms=", warmup_ms, " events_total=", main.sim.total_processed,
			" being_event_usec=", system.debug_event_usec,
			" path_calls=", main.pathfinder.debug_calls,
			" direct_calls=", main.pathfinder.debug_direct_calls,
			" path_hits=", main.pathfinder.debug_cache_hits,
			" path_usec=", main.pathfinder.debug_usec,
			" calls_by_context=", main.pathfinder.debug_calls_by_context,
			" hits_by_context=", main.pathfinder.debug_hits_by_context,
			" misses_by_context=", main.pathfinder.debug_misses_by_context,
			" direct_by_context=", main.pathfinder.debug_direct_by_context,
			" cache_invalidations=", main.pathfinder.debug_cache_invalidations,
			" cache_size_clears=", main.pathfinder.debug_cache_size_clears,
			" cache_clear_total=", main.pathfinder.debug_cache_clear_total,
			" usec_by_context=", main.pathfinder.debug_usec_by_context,
			" length_by_context=", main.pathfinder.debug_length_by_context,
			" points_by_context=", main.pathfinder.debug_points_by_context,
			" reason_calls=", system.debug_reason_calls,
			" reason_usec=", system.debug_reason_usec,
			" settle_usec=", system.debug_settle_usec,
			" reevaluate_usec=", system.debug_reevaluate_usec,
			" desired_usec=", system.debug_desired_usec,
			" schedule_usec=", system.debug_schedule_usec,
			" sync_usec=", system.debug_sync_usec,
			" at_target_usec=", system.debug_at_target_usec,
			" perform_usec=", system.debug_perform_usec,
			" assign_usec=", system.debug_assign_usec
		)
		main.pathfinder.reset_debug_stats()
		system.reset_debug_stats()
		main.sim.reset_debug_stats()
		print("SCALE phase=measure_stats_reset")

	var start_tick: int = main.sim.clock.tick_index
	var end_tick: int = start_tick + 300
	print("SCALE phase=measure_start requested=", population)
	var events_before: int = main.sim.total_processed
	var sim_started := Time.get_ticks_msec()
	main.sim.advance_to(end_tick)
	var sim_ms := Time.get_ticks_msec() - sim_started
	print(
		"SCALE phase=measure_done requested=", population,
		" ms=", sim_ms, " events=", main.sim.total_processed - events_before
	)

	var alive := 0
	var employed := 0
	var homeless := 0
	var moving := 0
	var activity_work := 0
	var activity_work_unreachable := 0
	var at_workplace := 0
	var inside := 0
	var unreachable: int = system.debug_unreachable_work_beings.size()
	var unreachable_places: int = system.debug_unreachable_work_places.size()
	var produced: int = system.debug_produced_amount
	for being in system.beings:
		if not being.alive:
			continue
		alive += 1
		if being.job not in [&"unemployed", &"beggar"]:
			employed += 1
		if being.homeless:
			homeless += 1
		if being.inside:
			inside += 1
		if being.activity == &"work":
			activity_work += 1
			if system.debug_unreachable_work_beings.has(being.id):
				activity_work_unreachable += 1
			if being.is_path_done() and not being.homeless:
				if main.world.world_to_tile(being.position) == being.work_tile:
					at_workplace += 1
		if not being.is_path_done():
			moving += 1
	print(
		"SCALE requested=", population,
		" alive=", alive,
		" employed=", employed,
		" activity_work=", activity_work,
		" activity_work_unreachable=", activity_work_unreachable,
		" unreachable_same_settlement=", system.debug_unreachable_same_settlement,
		" unreachable_different_settlement=", system.debug_unreachable_different_settlement,
		" unreachable_by_workplace=", system.debug_unreachable_by_workplace,
		" at_workplace=", at_workplace,
		" unreachable_beings=", unreachable,
		" unreachable_workplaces=", unreachable_places,
		" produced=", produced,
		" production_batches=", system.debug_production_batches,
		" unreachable_same_component=", system.debug_unreachable_same_component,
		" unreachable_different_component=", system.debug_unreachable_different_component,
		" unreachable_target_blocked=", system.debug_unreachable_target_blocked,
		" jobs_rejected_unreachable=", system.debug_jobs_rejected_unreachable,
		" inside=", inside,
		" homeless=", homeless,
		" moving=", moving,
		" animals=", main.animal_system.animals.size(),
		" houses=", houses.size(),
		" workplaces=", workplaces.size(),
		" filtered_unreachable=", filtered_unreachable,
		" warmup=", warmup,
		" hour=", hour,
		" build_ms=", build_ms,
		" spawn_ms=", spawn_ms,
		" assign_ms=", assign_ms,
		" warmup_ms=", warmup_ms,
		" sim_ms=", sim_ms,
		" ticks=", end_tick - start_tick,
		" events_total=", main.sim.total_processed,
		" max_events_advance=", main.sim.max_processed_per_advance,
		" event_kinds=", main.sim.last_event_kinds,
		" events_last=", main.sim.last_processed,
		" measure_path_calls=", main.pathfinder.debug_calls,
		" measure_path_usec=", main.pathfinder.debug_usec,
		" measure_path_hits=", main.pathfinder.debug_cache_hits,
		" measure_direct=", main.pathfinder.debug_direct_calls,
		" measure_context_calls=", main.pathfinder.debug_calls_by_context,
		" measure_context_misses=", main.pathfinder.debug_misses_by_context,
		" measure_context_hits=", main.pathfinder.debug_hits_by_context,
		" measure_cache_invalidations=", main.pathfinder.debug_cache_invalidations,
		" measure_cache_size_clears=", main.pathfinder.debug_cache_size_clears,
		" measure_cache_clear_total=", main.pathfinder.debug_cache_clear_total,
		" measure_route_cache_clears=", main.being_system.road_graph.debug_route_cache_clears if main.being_system.road_graph != null else 0,
		" measure_route_cache_size_clears=", main.being_system.road_graph.debug_route_cache_size_clears if main.being_system.road_graph != null else 0,
		" measure_route_cache_clear_total=", main.being_system.road_graph.debug_route_cache_clear_total if main.being_system.road_graph != null else 0,
		" measure_usec_by_context=", main.pathfinder.debug_usec_by_context,
		" measure_length_by_context=", main.pathfinder.debug_length_by_context,
		" measure_points_by_context=", main.pathfinder.debug_points_by_context,
		" measure_being_event_usec=", system.debug_event_usec,
		" measure_reason_usec=", system.debug_reason_usec,
		" measure_event_usec=", main.sim.debug_event_usec,
		" measure_event_usec_by_kind=", main.sim.debug_event_usec_by_kind,
		" measure_system_usec=", main.sim.debug_system_usec,
		" measure_settle_profile=", {
			"calls": system.debug_settle_calls,
			"wages": system.debug_settle_wages_usec,
			"harvest": system.debug_settle_harvest_usec,
			"hunt": system.debug_settle_hunt_usec,
			"slaughter": system.debug_settle_slaughter_usec,
			"build": system.debug_settle_build_usec,
			"production_batches": system.debug_production_batches,
			"resource_scans": system.debug_resource_scan_calls,
			"resource_scan_usec": system.debug_resource_scan_usec,
			"resource_scan_tiles": system.debug_resource_scan_tiles,
		},
		" measure_being_breakdown=", {
			"desired": system.debug_desired_usec,
			"schedule": system.debug_schedule_usec,
			"settle": system.debug_settle_usec,
			"reevaluate": system.debug_reevaluate_usec,
			"assign": system.debug_assign_usec,
			"sync": system.debug_sync_usec,
			"at_target": system.debug_at_target_usec,
			"perform": system.debug_perform_usec,
		},
		" measure_on_advance_usec=", main.sim.debug_on_advance_usec,
		" profile_events=", main.sim.profile_events,
		" unreachable_examples=", system.debug_unreachable_examples
	)
	remove_child(main)
	main.queue_free()
	await get_tree().process_frame
