extends Node

## Headless test runner (M0 core + M1 world/movement).
## Run with:
##   godot --headless --path . res://tests/test_runner.tscn

const WWWoodWorkAccountScript = preload("res://addons/wimmelworld/core/economy/wood_work_account.gd")

var _checks := 0
var _failures := 0


func _ready() -> void:
	print("=== WimmelWorld tests ===")
	_test_clock_basics()
	_test_clock_speeds()
	_test_low_speed_stepping()
	_test_rng_determinism()
	_test_rng_streams()
	_test_event_bus()
	_test_event_scheduler()
	_test_advance_to_events()
	_test_registry()
	_test_data_catalog()
	_test_world_determinism()
	_test_save_load_roundtrip()
	_test_worldgen_determinism()
	_test_world_content()
	_test_continent_geometry()
	_test_pathfinding()
	_test_terrain_and_roads()
	_test_pathfinding_prefers_cheaper_terrain()
	_test_direct_path_safety()
	_test_navigation_cache_invalidation()
	_test_wall_connection_becomes_gate()
	_test_home_collection_uses_validated_entrance()
	_test_resource_index_determinism()
	_test_resource_index_matches_reference()
	_test_being_path_state_roundtrip()
	_test_offscreen_journey_save_restore()
	_test_being_movement()
	_test_being_needs()
	_test_daily_schedule()
	_test_housing_capacity()
	_test_sleep_inside()
	_test_forage()
	_test_building_stock()
	_test_economy_starting_money()
	_test_economy_wages_and_minting()
	_test_economy_taxes_and_inflation()
	_test_job_assignment()
	_test_work_production()
	_test_shop_buying()
	_test_carrier_transport()
	_test_nature_regrowth()
	_test_event_mode_basic()
	_test_event_arrival_not_delayed_by_interval()
	_test_event_batch_independence()
	_test_demo_step_batch_sizes()
	_test_event_long_path_followup_and_batches()
	_test_critical_events_not_delayed()
	_test_event_work()
	_test_default_fastpath_guards()
	_test_default_fastpath_matches_full()
	_test_food_source_spatial_index()
	_test_transport_source_filter()
	_test_market_index_reference()
	_test_segment_cost_cache()
	_test_stable_work_schedule()
	_test_stable_work_accounting()
	_test_ww13_wood_reference()
	_test_ww13_account_rotation()
	_test_ww13_integrated_accounting()
	_test_ww13_integrated_boundaries()
	_test_field_growth()
	_test_field_harvest()
	_test_animals()
	_test_animal_ecology_actions()
	_test_dead_animal_pending_events()
	_test_animal_capacity_scale()
	_test_factions()
	_test_war_border_shift()
	_test_war_soldiers()
	_test_war_diplomacy()
	_test_faction_council()
	_test_faction_trade_and_treasury()
	_test_necromancer()
	_test_undead_faction()
	_test_large_world_scale()
	_test_settlements_and_local_wander()
	_test_faction_settlement_templates()
	_test_worldgen_connectivity_fixed_seeds()
	_test_city_walls_and_reachability()
	_test_large_balance_setup()
	_test_caravans()
	_test_b4_foreign_trade()
	_test_road_graph_routing()
	_test_local_jobs_and_migration()
	_test_orks()
	_test_siege()
	_test_soldier_combat()
	_test_ranged_soldier()
	_test_soldier_front_targets()
	_test_soldier_battle_integration()
	_test_demographics_birth()
	_test_demographics_death()
	_test_couples_stay_together()
	_test_map_persistence()
	_test_fast_forward()
	_test_roads_heal_over_two_days()
	_test_construction_creates_house()
	_test_settlement_planner()
	_test_being_world_determinism()
	_test_being_save_load()
	print("")
	if _failures == 0:
		print("ALL TESTS PASSED (%d checks)" % _checks)
	else:
		printerr("TESTS FAILED: %d of %d checks" % [_failures, _checks])
	get_tree().quit(_failures)


func _test_clock_basics() -> void:
	var clock := WWClock.new()
	_check(is_equal_approx(clock.get_time_scale(), 1.5), "clock starts at 20 minutes per simulated day")
	clock.set_time_scale(1.0)
	_check(clock.advance(1.0) == 48, "1 real second at 1x is 48 sim-second ticks")
	_check(clock.get_tick_index() == 48, "tick index matches advanced time")
	_check(clock.get_hour() == 0 and clock.get_minute() == 0, "48 sim seconds is still 00:00")

	clock.reset()
	clock.set_time_scale(1.0)
	clock.advance(1800.0)
	_check(clock.get_tick_index() == 86400, "30 real minutes at 1x is one full sim day")
	_check(clock.get_day() == 1, "day counter advanced")
	_check(clock.get_seconds_of_day() == 0, "midnight after a full day")

	clock.reset()
	clock.advance_ticks(WWClock.SECONDS_PER_HOUR + 2 * WWClock.SECONDS_PER_MINUTE)
	_check(clock.get_hour() == 1 and clock.get_minute() == 2, "hour/minute derived from ticks")

	clock.set_time_of_day(6, 0)
	_check(clock.get_hour() == 6 and clock.get_minute() == 0, "set_time_of_day jumps to 06:00")
	_check(clock.get_day() == 0, "set_time_of_day keeps the current day")


func _test_clock_speeds() -> void:
	var clock := WWClock.new()
	clock.set_time_scale(4.0)
	_check(clock.get_time_scale() == 4.0, "custom time scale 4 = 4x")
	_check(clock.advance(1.0) == 192, "4x runs four times the ticks")

	clock.set_time_scale(0.0)
	_check(clock.is_paused(), "paused clock reports paused")
	_check(clock.advance(10.0) == 0, "paused clock does not advance")

	clock.set_speed_index(WWClock.DEFAULT_SPEED_INDEX)
	_check(is_equal_approx(clock.get_time_scale(), 1.5), "default preset is 20 minutes per day")
	_check(is_equal_approx(WWClock.SPEED_PRESETS[3], 1.5), "speed key 3 is 20 minutes per day")
	_check(is_equal_approx(WWClock.SPEED_PRESETS[5], 2.5), "speed key 5 is 12 minutes per day")
	_check(is_equal_approx(WWClock.SPEED_PRESETS[9], 60.0), "speed key 9 is 30 seconds per day")
	_check(
		WWClock.SPEED_PRESETS[1] < WWClock.SPEED_PRESETS[2]
		and WWClock.SPEED_PRESETS[2] < WWClock.SPEED_PRESETS[3],
		"speed keys 1 and 2 are much slower than 3"
	)
	clock.set_speed_index(6)
	_check(is_equal_approx(clock.get_time_scale(), 6.0), "preset 6 is 5 minutes per day")


func _test_low_speed_stepping() -> void:
	var sim := WWWorldSim.new(1)
	sim.event_driven = true
	sim.clock.set_speed_index(1)
	for _i in 60:
		sim.step(1.0 / 60.0)
	_check(sim.get_tick() >= 5, "slow speed still advances event-driven time")
	var before := sim.get_tick()
	sim.clock.set_speed_index(3)
	for _i in 60:
		sim.step(1.0 / 60.0)
	_check(sim.get_tick() > before, "default speed advances event-driven time")


func _test_rng_determinism() -> void:
	var a := WWRng.new(42)
	var b := WWRng.new(42)
	var same := true
	for _i in 200:
		if a.next_u32() != b.next_u32():
			same = false
			break
	_check(same, "same seed produces identical number streams")
	_check(WWRng.new(43).next_u32() != WWRng.new(42).next_u32(), "different seeds diverge")


func _test_rng_streams() -> void:
	var first := WWRng.new(99).derive(1).next_u32()
	var first_again := WWRng.new(99).derive(1).next_u32()
	var other := WWRng.new(99).derive(2).next_u32()
	_check(first == first_again, "derived streams are deterministic")
	_check(first != other, "different stream ids diverge")


func _test_event_bus() -> void:
	var bus := WWEventBus.new()
	var received: Array = []
	var callback := func(event: Dictionary) -> void:
		received.append(event)

	bus.subscribe(&"test_event", callback)
	bus.tick = 7
	bus.emit_event(&"test_event", {"value": 3})
	_check(received.size() == 1, "subscriber receives emitted event")
	_check(received[0].get("tick", -1) == 7, "event carries the current tick")
	_check(received[0].get("data", {}).get("value", 0) == 3, "event carries payload data")

	bus.unsubscribe(&"test_event", callback)
	bus.emit_event(&"test_event", {})
	_check(received.size() == 1, "unsubscribed listener no longer fires")
	_check(bus.get_history().size() == 2, "event history is recorded")


func _test_event_scheduler() -> void:
	var scheduler := WWEventScheduler.new()
	scheduler.schedule(30, &"c")
	scheduler.schedule(10, &"a")
	scheduler.schedule(10, &"b")
	_check(scheduler.peek_time() == 10, "scheduler peeks the earliest time")

	var order := []
	while not scheduler.is_empty():
		order.append(scheduler.pop()["kind"])
	_check(order == [&"a", &"b", &"c"], "scheduler orders by time then sequence")

	scheduler.schedule(5, &"x")
	scheduler.schedule(5, &"y")
	var restored := WWEventScheduler.new()
	restored.set_state(scheduler.get_state())
	_check(restored.pop()["kind"] == &"x", "scheduler state roundtrips")
	_check(restored.pop()["kind"] == &"y", "scheduler keeps tie order after restore")


func _test_advance_to_events() -> void:
	var world := WWWorldSim.new(1)
	var recorder := EventRecorder.new()
	world.add_system(recorder)
	world.schedule_event(20, &"second")
	world.schedule_event(10, &"first")
	world.schedule_event(10, &"tie")

	var processed := world.advance_to(15)
	_check(processed == 2, "advance_to processes due events")
	_check(recorder.kinds == [&"first", &"tie"], "events resolve by time then sequence")
	_check(world.get_tick() == 15, "advance_to lands exactly on the target time")
	_check(recorder.last_advance == 15, "on_advance receives the target time")

	processed = world.advance_to(25)
	_check(processed == 1 and recorder.kinds.size() == 3, "advance_to processes later events")
	_check(recorder.kinds[2] == &"second", "later event resolves in order")

	var world_a := WWWorldSim.new(7)
	var rec_a := EventRecorder.new()
	world_a.add_system(rec_a)
	world_a.schedule_event(10, &"a")
	world_a.schedule_event(20, &"b")
	var snapshot := world_a.snapshot()

	var world_b := WWWorldSim.new(99)
	var rec_b := EventRecorder.new()
	world_b.add_system(rec_b)
	world_b.restore(snapshot)
	world_a.advance_to(30)
	world_b.advance_to(30)
	_check(rec_a.kinds == rec_b.kinds, "pending events survive snapshot/restore")
	_check(world_a.get_tick() == world_b.get_tick(), "restored clock matches")


func _test_registry() -> void:
	var registry := WWRegistry.new()
	registry.register(&"races", &"human", {"name": "Human", "lifespan": 80})
	registry.register(&"races", &"elf", {"name": "Elf", "lifespan": 400})
	_check(registry.has_def(&"races", &"human"), "registry stores definitions")
	_check(registry.get_ids(&"races").size() == 2, "registry lists ids")

	var restored := WWRegistry.new()
	restored.set_state(registry.get_state())
	_check(restored.get_def(&"races", &"elf").get("lifespan", 0) == 400, "registry state roundtrips")


func _test_data_catalog() -> void:
	var definitions := WWDataCatalog.get_factions()
	_check(definitions.size() == 3, "faction JSON definitions load")
	var aurora: Dictionary = definitions[0]
	_check(
		str(aurora.get("id", "")) == "aurora"
		and Array(aurora.get("political_traits", [])).size() == 5,
		"factions define five political traits"
	)
	var has_optional_ork := false
	for definition in definitions:
		if str(definition.get("id", "")) == "ork_warband":
			has_optional_ork = bool(definition.get("optional", false))
	_check(has_optional_ork, "the ork faction is an optional JSON module")
	var human := WWDataCatalog.get_species(&"human")
	_check(not human.is_empty(), "human species data loads")
	var rng := WWRng.new(1201)
	var personal := WWDataCatalog.select_personal_traits(rng)
	_check(personal.size() >= 3 and personal.size() <= 5, "citizens receive 3-5 personal traits")
	var unique := {}
	for trait_id in personal:
		unique[trait_id] = true
	_check(unique.size() == personal.size(), "personal traits are unique")

	var being := WWBeing.new()
	WWDataCatalog.apply_species(being, &"human")
	WWDataCatalog.apply_personal_traits(being, rng)
	_check(being.adult_age_days == 5840, "species defines adulthood")
	_check(not being.trait_ids.is_empty(), "personal traits are stored on beings")


func _test_world_determinism() -> void:
	var world_a := WWWorldSim.new(1234)
	var world_b := WWWorldSim.new(1234)
	world_a.add_system(CounterSystem.new())
	world_b.add_system(CounterSystem.new())
	world_a.step_ticks(1000)
	world_b.step_ticks(1000)
	_check(
		JSON.stringify(world_a.snapshot()) == JSON.stringify(world_b.snapshot()),
		"identical seeds produce identical world snapshots"
	)
	var total_a: int = world_a.get_systems()[0].total
	var total_b: int = world_b.get_systems()[0].total
	_check(total_a == total_b and total_a > 0, "systems advance identically")


func _test_save_load_roundtrip() -> void:
	var path := "user://ww_test_save.json"
	var world_a := WWWorldSim.new(777)
	world_a.add_system(CounterSystem.new())
	world_a.step_ticks(250)
	var snapshot_before := JSON.stringify(world_a.snapshot())
	_check(WWSaveManager.save_to_file(path, world_a) == OK, "save writes to disk")

	var world_b := WWWorldSim.new(1)
	world_b.add_system(CounterSystem.new())
	_check(WWSaveManager.load_from_file(path, world_b) == OK, "load reads from disk")
	_check(
		JSON.stringify(world_b.snapshot()) == snapshot_before,
		"loaded world matches saved snapshot"
	)
	_check(
		world_b.scheduler.get_next_seq() == world_a.scheduler.get_next_seq(),
		"scheduler next sequence survives save/load"
	)

	world_a.step_ticks(100)
	world_b.step_ticks(100)
	_check(
		JSON.stringify(world_a.snapshot()) == JSON.stringify(world_b.snapshot()),
		"continued simulation stays deterministic after load"
	)

	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))


func _make_world(seed_value: int, size: Vector2i) -> WWWorldMap:
	var config := WWWorldGenConfig.new(seed_value, size)
	config.building_count = 4
	var generator := WWWorldGenerator.new()
	return generator.generate(config)


func _make_blank_map(size: Vector2i) -> WWWorldMap:
	var map := WWWorldMap.new()
	map.setup(size)
	for y in size.y:
		for x in size.x:
			map.set_biome(x, y, WWBiomes.Type.GRASS)
			map.set_walkable(x, y, true)
	map.rebuild_spawn_points()
	return map


func _find_water(map: WWWorldMap) -> Vector2i:
	for y in map.size.y:
		for x in map.size.x:
			if map.get_biome(x, y) == WWBiomes.Type.WATER:
				return Vector2i(x, y)
	return Vector2i(-1, -1)


func _test_worldgen_determinism() -> void:
	var a := _make_world(4242, Vector2i(64, 48))
	var b := _make_world(4242, Vector2i(64, 48))
	_check(a.biomes == b.biomes, "worldgen biomes are deterministic")
	_check(a.heights == b.heights, "worldgen heights are deterministic")
	_check(a.resources.size() == b.resources.size(), "worldgen resource count is deterministic")
	_check(a.buildings.size() == b.buildings.size(), "worldgen building count is deterministic")
	_check(a.spawn_points.size() == b.spawn_points.size(), "worldgen spawn points are deterministic")
	_check(a.roads == b.roads, "worldgen roads are deterministic")


func _test_world_content() -> void:
	var map := _make_world(777, Vector2i(64, 48))
	var water := 0
	var walkable := 0
	for y in map.size.y:
		for x in map.size.x:
			if map.get_biome(x, y) == WWBiomes.Type.WATER:
				water += 1
			if map.is_walkable_tile(x, y):
				walkable += 1
	_check(water > 0, "generated world contains water")
	_check(walkable > 0, "generated world has walkable land")
	_check(map.spawn_points.size() > 0, "generated world has spawn points")
	_check(map.buildings.size() > 0, "generated world has buildings")
	var double_houses := 0
	for building in map.buildings:
		if building.capacity >= 8:
			double_houses += 1
	_check(double_houses > 0, "generated world has larger houses")
	var road_count := 0
	for i in map.roads.size():
		if map.roads[i] != 0:
			road_count += 1
	_check(road_count > 0, "generated world has built roads")
	var water_tile := _find_water(map)
	if water_tile.x >= 0:
		_check(not map.is_walkable_tile(water_tile.x, water_tile.y), "water tiles are not walkable")


func _test_continent_geometry() -> void:
	var config := WWWorldGenConfig.new(973, Vector2i(128, 96))
	config.continent = true
	var map := WWWorldGenerator.new().generate(config)
	var edge_total := 0
	var edge_water := 0
	for x in map.size.x:
		for y in [0, map.size.y - 1]:
			edge_total += 1
			if map.get_biome(x, y) == WWBiomes.Type.WATER:
				edge_water += 1
	for y in range(1, map.size.y - 1):
		for x in [0, map.size.x - 1]:
			edge_total += 1
			if map.get_biome(x, y) == WWBiomes.Type.WATER:
				edge_water += 1
	_check(
		edge_water * 2 > edge_total,
		"the continent is surrounded by water"
	)

	var sim := WWWorldSim.new(973)
	var factions := WWFactionSystem.new(map)
	factions.on_start(sim)
	var neutral := 0
	for value in factions.owner:
		if int(value) == WWFactionSystem.NEUTRAL_OWNER:
			neutral += 1
	_check(neutral > 0, "a neutral wilderness zone separates the countries")


func _test_pathfinding() -> void:
	var map := _make_world(123, Vector2i(64, 48))
	var pathfinder := WWPathfinder.new(map)
	if map.spawn_points.size() < 2:
		_check(false, "not enough spawn points for pathfinding test")
		return

	var start: Vector2i = map.spawn_points[0]
	var reachable := false
	for tile in map.spawn_points:
		if tile == start:
			continue
		var path := pathfinder.find_path(start, tile)
		if path.size() > 1:
			reachable = true
			_check(true, "pathfinding finds a reachable goal")
			var all_walkable := true
			for point in path:
				var cell := map.world_to_tile(point)
				if not map.is_walkable_tile(cell.x, cell.y):
					all_walkable = false
			_check(all_walkable, "path only uses walkable tiles")
			break
	_check(reachable, "pathfinding found a reachable goal")

	var water := _find_water(map)
	if water.x >= 0:
		_check(pathfinder.find_path(start, water).is_empty(), "no path into water")


func _test_terrain_and_roads() -> void:
	var map := WWWorldMap.new()
	map.setup(Vector2i(8, 8))
	for y in 8:
		for x in 8:
			map.set_biome(x, y, WWBiomes.Type.GRASS)
			map.set_walkable(x, y, true)
	map.set_biome(1, 1, WWBiomes.Type.SAND)
	map.set_biome(2, 1, WWBiomes.Type.SWAMP)
	map.set_biome(3, 1, WWBiomes.Type.FOREST)

	_check(map.get_travel_cost(0, 0) < map.get_travel_cost(1, 1), "sand costs more than grass")
	_check(map.get_travel_cost(1, 1) < map.get_travel_cost(2, 1), "swamp costs more than sand")
	_check(map.get_speed_factor(0, 0) > map.get_speed_factor(1, 1), "grass is faster than sand")
	_check(map.get_speed_factor(1, 1) > map.get_speed_factor(2, 1), "sand is faster than swamp")

	var tile := Vector2i(4, 4)
	for _i in int(WWWorldMap.ROAD_WEAR_THRESHOLD):
		map.add_wear(tile.x, tile.y, 1.0)
	_check(map.is_road(tile.x, tile.y), "repeated use forms a road")
	_check(map.road_kind[map.index(tile.x, tile.y)] == 2, "paths from use are trodden")
	_check(map.get_travel_cost(tile.x, tile.y) < map.get_travel_cost(0, 0), "roads are cheaper than grass")
	_check(map.get_speed_factor(tile.x, tile.y) > map.get_speed_factor(0, 0), "roads are faster than grass")

	for _i in 30:
		map.decay_wear(1.0)
	_check(not map.is_road(tile.x, tile.y), "unused trodden paths heal")

	var built := Vector2i(5, 5)
	map.set_road(built.x, built.y, true)
	for _i in 100:
		map.decay_wear(1.0)
	_check(map.is_road(built.x, built.y), "built roads do not heal")


func _test_pathfinding_prefers_cheaper_terrain() -> void:
	var map := WWWorldMap.new()
	map.setup(Vector2i(12, 5))
	for y in 5:
		for x in 12:
			map.set_biome(x, y, WWBiomes.Type.GRASS)
			map.set_walkable(x, y, true)
	for x in range(4, 8):
		map.set_biome(x, 2, WWBiomes.Type.SWAMP)

	var pathfinder := WWPathfinder.new(map)
	var path := pathfinder.find_path(Vector2i(0, 2), Vector2i(11, 2))
	_check(path.size() > 1, "pathfinding finds a detour around swamp")
	var crossed_swamp := false
	for point in path:
		var tile := map.world_to_tile(point)
		if map.get_biome(tile.x, tile.y) == WWBiomes.Type.SWAMP:
			crossed_swamp = true
	_check(not crossed_swamp, "path avoids expensive swamp when a detour exists")

	for x in range(4, 8):
		for _i in int(WWWorldMap.ROAD_WEAR_THRESHOLD):
			map.add_wear(x, 2, 1.0)
		pathfinder.update_tile(Vector2i(x, 2))

	var road_path := pathfinder.find_path(Vector2i(0, 2), Vector2i(11, 2))
	var used_road := false
	for point in road_path:
		var tile := map.world_to_tile(point)
		if map.is_road(tile.x, tile.y):
			used_road = true
	_check(used_road, "pathfinding prefers roads when they are available")



func _test_direct_path_safety() -> void:
	var map := _make_blank_map(Vector2i(12, 12))
	map.set_walkable(2, 2, false)
	var pathfinder := WWPathfinder.new(map)
	var direct := pathfinder._direct_path(Vector2i(1, 1), Vector2i(3, 3))
	_check(direct.is_empty(), "direct path refuses a blocked diagonal")
	map.set_walkable(2, 2, true)
	map.set_biome(2, 2, WWBiomes.Type.SWAMP)
	var costly := pathfinder._direct_path(Vector2i(1, 1), Vector2i(3, 3))
	_check(costly.is_empty(), "direct path refuses expensive terrain")
	var side_blocked := _make_blank_map(Vector2i(12, 12))
	side_blocked.set_walkable(2, 1, false)
	side_blocked.set_walkable(1, 2, false)
	var side_pathfinder := WWPathfinder.new(side_blocked)
	var corner := side_pathfinder._direct_path(Vector2i(1, 1), Vector2i(3, 3))
	_check(corner.is_empty(), "direct path refuses blocked diagonal sides")
	var free := _make_blank_map(Vector2i(12, 12))
	var free_pathfinder := WWPathfinder.new(free)
	var open_diagonal := free_pathfinder._direct_path(Vector2i(1, 1), Vector2i(3, 3))
	_check(open_diagonal.size() > 1, "direct path allows free diagonal sides")
	var path := pathfinder.find_path(Vector2i(1, 1), Vector2i(3, 3))
	var walkable := true
	for point in path:
		var tile := map.world_to_tile(point)
		if not map.is_walkable_tile(tile.x, tile.y):
			walkable = false
	_check(walkable, "fallback path never crosses blocked tiles")



func _test_navigation_cache_invalidation() -> void:
	var map := _make_blank_map(Vector2i(12, 12))
	for y in 12:
		map.set_walkable(5, y, false)
	var pathfinder := WWPathfinder.new(map)
	_check(
		pathfinder.find_path(Vector2i(1, 6), Vector2i(9, 6)).is_empty(),
		"closed barrier has no path"
	)
	_check(
		not pathfinder.are_connected(Vector2i(1, 6), Vector2i(9, 6)),
		"closed barrier is disconnected"
	)
	map.set_walkable(5, 6, true)
	_check(
		pathfinder.find_path(Vector2i(1, 6), Vector2i(9, 6)).size() > 1,
		"opening a tile invalidates negative path cache"
	)
	_check(
		pathfinder.are_connected(Vector2i(1, 6), Vector2i(9, 6)),
		"opening a tile refreshes connectivity"
	)
	map.set_walkable(5, 6, false)
	_check(
		pathfinder.find_path(Vector2i(1, 6), Vector2i(9, 6)).is_empty(),
		"closing a tile invalidates cached path"
	)
	var before := pathfinder.debug_cache_invalidations
	map.mark_buildings_dirty()
	pathfinder.find_path(Vector2i(1, 6), Vector2i(9, 6))
	_check(
		pathfinder.debug_cache_invalidations > before,
		"building change invalidates path cache"
	)
	var one_side := _make_blank_map(Vector2i(12, 12))
	one_side.set_walkable(2, 1, false)
	var one_side_pathfinder := WWPathfinder.new(one_side)
	_check(
		one_side_pathfinder._direct_path(Vector2i(1, 1), Vector2i(3, 3)).is_empty(),
		"direct path refuses one blocked diagonal side"
	)
	_check(
		one_side_pathfinder.find_path(Vector2i(1, 1), Vector2i(3, 3)).size() > 1,
		"component check matches an A* detour around one blocked side"
	)



func _test_home_collection_uses_validated_entrance() -> void:
	var map := _make_blank_map(Vector2i(20, 20))
	var house := WWBuilding.new(&"house", Vector2i(5, 5), Vector2i(3, 2), Color.WHITE, 3)
	house.entrance = Vector2i(8, 5)
	map.add_building(house)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var homes := system._collect_home_tiles()
	_check(homes.size() == 3, "home collection keeps house capacity")
	_check(
		not homes.is_empty() and homes[0] == house.entrance,
		"home collection uses the validated building entrance"
	)


func _test_resource_index_determinism() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	map.add_resource(Vector2i(8, 10), WWResourceNode.new(&"tree", 5))
	map.add_resource(Vector2i(10, 8), WWResourceNode.new(&"tree", 5))
	map.add_resource(Vector2i(12, 10), WWResourceNode.new(&"tree", 5))
	map.add_resource(Vector2i(10, 12), WWResourceNode.new(&"tree", 5))
	var pathfinder := WWPathfinder.new(map)
	var system := WWBeingSystem.new(map, pathfinder)
	var pos := Vector2(10.5, 10.5)
	var first := system._find_resource_near(pos, &"tree")
	var second := system._find_resource_near(pos, &"tree")
	_check(first == second, "resource lookup is deterministic for ties")
	_check(first == Vector2i(8, 10), "resource tie prefers x then y")
	map.resources[first].amount = 0
	_check(
		system._find_resource_near(pos, &"tree") == Vector2i(10, 8),
		"resource lookup skips depleted nodes"
	)
	map.add_resource(Vector2i(11, 11), WWResourceNode.new(&"tree", 5))
	_check(
		system._find_resource_near(pos, &"tree") == Vector2i(11, 11),
		"resource index sees newly added resources"
	)



func _test_resource_index_matches_reference() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	for spec in [
		[Vector2i(4, 16), 5], [Vector2i(16, 4), 5],
		[Vector2i(12, 16), 5], [Vector2i(16, 12), 5],
		[Vector2i(28, 16), 5], [Vector2i(16, 28), 5],
	]:
		map.add_resource(spec[0], WWResourceNode.new(&"berry", int(spec[1])))
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var positions := [Vector2(16.5, 16.5), Vector2(10.5, 16.5), Vector2(25.5, 16.5)]
	for pos in positions:
		_check(
			system._find_resource_near(pos, &"berry") == _reference_resource(map, pos, &"berry"),
			"resource index matches reference at %s" % pos
		)
	map.resources[Vector2i(4, 16)].amount = 0
	_check(
		system._find_resource_near(Vector2(16.5, 16.5), &"berry")
		== _reference_resource(map, Vector2(16.5, 16.5), &"berry"),
		"resource index matches reference with depleted node"
	)
	map.add_resource(Vector2i(17, 17), WWResourceNode.new(&"berry", 5))
	_check(
		system._find_resource_near(Vector2(16.5, 16.5), &"berry")
		== _reference_resource(map, Vector2(16.5, 16.5), &"berry"),
		"resource index matches reference with new node"
	)
	map.resources.erase(Vector2i(17, 17))
	map.resources_version += 1
	_check(
		system._find_resource_near(Vector2(16.5, 16.5), &"berry")
		== _reference_resource(map, Vector2(16.5, 16.5), &"berry"),
		"resource index matches reference with removed node"
	)
	var state := map.get_state()
	var loaded := _make_blank_map(Vector2i(32, 32))
	loaded.set_state(state)
	var loaded_system := WWBeingSystem.new(loaded, WWPathfinder.new(loaded))
	_check(
		loaded_system._find_resource_near(Vector2(16.5, 16.5), &"berry")
		== _reference_resource(loaded, Vector2(16.5, 16.5), &"berry"),
		"resource index matches reference after save/load"
	)


func _reference_resource(map: WWWorldMap, pos: Vector2, type: StringName) -> Vector2i:
	var best := Vector2i(-1, -1)
	var best_distance := 40.0 * 40.0
	for tile in map.resources:
		var node: WWResourceNode = map.resources[tile]
		if node == null or node.type != type or node.amount <= 0:
			continue
		var distance := pos.distance_squared_to(map.tile_center(tile))
		if distance > 40.0 * 40.0:
			continue
		if (
			distance < best_distance
			or (
				is_equal_approx(distance, best_distance)
				and (
					best.x < 0
					or tile.x < best.x
					or (tile.x == best.x and tile.y < best.y)
				)
			)
		):
			best_distance = distance
			best = tile
	return best



func _test_wall_connection_becomes_gate() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var wall := WWBuilding.new(&"wall", Vector2i(7, 8), Vector2i.ONE)
	wall.structure = true
	map.add_building(wall)
	var x := 7
	var y := 8
	if x < 0 or y < 0:
		return
	WWWorldGenerator.new()._open_wall_as_gate(map, wall, Vector2i(7, 8))
	_check(wall.type == &"gate", "wall connection becomes a gate")
	_check(map.is_walkable_tile(7, 8), "connected gate is walkable")
	_check(not wall.blocks_movement, "connected gate has no blocking collision")
	_check(map.building_tiles.get(Vector2i(7, 8)) == wall, "gate stays in the building index")


func _test_being_path_state_roundtrip() -> void:
	var being := WWBeing.new()
	being.id = 5
	being.position = Vector2(1.5, 1.5)
	var points := PackedVector2Array([Vector2(1.5, 1.5), Vector2(4.5, 1.5)])
	being.set_timed_path(points, PackedFloat32Array([12.0]), 100)
	being.work_seconds = 17.5
	being.wage_seconds = 3599.0
	var restored := WWBeing.new()
	restored.set_state(being.get_state())
	_check(restored.path.size() == 2, "being path points survive save state")
	_check(restored.path_end_time == 112, "being path end time survives save state")
	_check(restored.path_total_time == 12.0, "being path duration survives save state")
	_check(restored.work_seconds == 17.5, "work batch remainder survives save state")
	_check(restored.wage_seconds == 3599.0, "wage remainder survives save state")


func _test_offscreen_journey_save_restore() -> void:
	var being := WWBeing.new()
	being.id = 77
	being.position = Vector2(1.5, 1.5)
	being.speed = 2.0
	var points := PackedVector2Array([Vector2(1.5, 1.5), Vector2(11.5, 1.5)])
	being.set_timed_path(points, PackedFloat32Array([5.0]), 100)
	var saved := being.get_state()
	var restored := WWBeing.new()
	restored.set_state(saved)
	restored.sync_position(102.5)
	_check(
		restored.position.x > 1.5 and restored.position.x < 11.5,
		"offscreen journey continues after save/load midway"
	)
	_check(restored.is_path_active_at(102.5), "restored journey is still active")
	restored.sync_position(105.0)
	_check(restored.position.distance_to(Vector2(11.5, 1.5)) < 0.01, "journey reaches its target after restore")
	_check(not restored.is_path_active_at(105.0), "restored journey ends at its scheduled time")

func _test_being_movement() -> void:
	var map := _make_world(321, Vector2i(64, 48))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(321)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(4, sim)
	system.assign_life(sim)
	sim.clock.advance_ticks(12 * 3600)
	_check(system.beings.size() == 4, "beings spawn on walkable tiles")

	var start_positions: Array = []
	var all_walkable := true
	for being in system.beings:
		start_positions.append(being.position)
		var tile := map.world_to_tile(being.position)
		if not map.is_walkable_tile(tile.x, tile.y):
			all_walkable = false
	_check(all_walkable, "spawned beings stand on walkable tiles")

	sim.step_ticks(400)
	var moved := 0
	for i in system.beings.size():
		if system.beings[i].position.distance_to(start_positions[i]) > 0.1:
			moved += 1
	_check(moved > 0, "beings move along paths over time")


func _test_being_needs() -> void:
	var map := _make_world(2468, Vector2i(64, 48))
	var sim := WWWorldSim.new(2468)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)
	sim.clock.advance_ticks(12 * 3600)

	var hunger_before := float(being.needs["hunger"])
	var energy_before := float(being.needs["energy"])
	sim.step_ticks(3600)
	_check(float(being.needs["hunger"]) > hunger_before, "hunger rises over sim time")
	_check(float(being.needs["energy"]) < energy_before, "energy falls over sim time")
	_check(being.activity == &"wander", "non-beggar unemployed beings roam during work hours")

	being.job = &"beggar"
	sim.step_ticks(1)
	_check(being.activity == &"beg", "beggars beg during work hours")
	being.job = &"unemployed"

	being.position = map.tile_center(being.home_tile)
	being.prev_position = being.position
	being.clear_path()
	being.needs["hunger"] = 0.95
	var food_before := system.get_home_food(being.home_tile)
	sim.step_ticks(1)
	_check(food_before > 0, "home has food before eating")
	_check(system.get_home_food(being.home_tile) == food_before - 1, "eating consumes home food")
	_check(float(being.needs["hunger"]) < 0.1, "eating reduces hunger")

	sim.clock.advance_ticks(10 * 3600)
	being.needs["energy"] = 0.5
	being.position = map.tile_center(being.home_tile)
	being.prev_position = being.position
	being.clear_path()
	var energy_before_sleep := float(being.needs["energy"])
	sim.step_ticks(3600)
	_check(float(being.needs["energy"]) > energy_before_sleep, "sleeping restores energy")
	_check(being.activity == &"sleep", "beings sleep at night")


func _test_daily_schedule() -> void:
	var map := _make_world(1357, Vector2i(64, 48))
	var sim := WWWorldSim.new(1357)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)

	sim.step_ticks(1)
	_check(being.activity == &"sleep", "beings sleep at night")

	sim.clock.advance_ticks(12 * 3600)
	sim.step_ticks(1)
	_check(being.activity == &"wander", "unemployed non-beggars roam during the day")

	being.job = &"beggar"
	sim.step_ticks(1)
	_check(being.activity == &"beg", "beggars beg during the day")


func _test_housing_capacity() -> void:
	var map := _make_world(4321, Vector2i(64, 48))
	for i in map.buildings.size():
		map.buildings[i].capacity = 1

	var sim := WWWorldSim.new(4321)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(6, sim)
	system.assign_life(sim)

	var homeless := 0
	for being in system.beings:
		if being.homeless:
			homeless += 1
	_check(homeless > 0, "beings without a free bed are homeless")


func _test_sleep_inside() -> void:
	var map := _make_world(2469, Vector2i(64, 48))
	var sim := WWWorldSim.new(2469)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 0.5
	being.position = map.tile_center(being.home_tile)
	being.prev_position = being.position
	being.clear_path()

	sim.clock.set_time_of_day(22, 0)
	sim.step_ticks(1)
	_check(being.activity == &"sleep", "housed being sleeps at night")
	_check(being.inside, "sleeping beings disappear into their house")

	sim.clock.set_time_of_day(9, 0)
	sim.step_ticks(1)
	_check(not being.inside, "beings reappear when they wake up")


func _test_forage() -> void:
	var map := _make_world(2467, Vector2i(64, 48))
	var sim := WWWorldSim.new(2467)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)
	being.money = 0
	system.set_home_food(being.home_tile, 0)
	being.needs["hunger"] = 0.95
	sim.clock.set_time_of_day(12, 0)

	sim.step_ticks(1)
	_check(being.activity == &"forage", "hungry non-beggars forage instead of begging")
	_check(being.target_tile.x >= 0, "foraging has a food target")
	var berry = map.get_resource(being.target_tile)
	_check(berry != null and berry.type == &"berry", "foraging targets a berry bush")

	if berry != null:
		var target := being.target_tile
		var amount_before: int = berry.amount
		var home_before := system.get_home_food(being.home_tile)
		being.position = map.tile_center(target)
		being.prev_position = being.position
		being.clear_path()
		being.target_tile = target
		sim.step_ticks(1)
		_check(system.get_home_food(being.home_tile) > home_before, "foraging brings food home")
		_check(berry.amount < amount_before, "foraging depletes the berry bush")


func _test_building_stock() -> void:
	var building := WWBuilding.new()
	_check(building.get_stock(WWGoods.WOOD) == 0, "new building starts empty")
	building.add_stock(WWGoods.WOOD, 5)
	_check(building.get_stock(WWGoods.WOOD) == 5, "building stores goods")
	_check(building.take_stock(WWGoods.WOOD, 2) == 2, "building releases goods")
	_check(building.get_stock(WWGoods.WOOD) == 3, "stock is updated")

	var restored := WWBuilding.new()
	restored.set_state(building.get_state())
	_check(restored.get_stock(WWGoods.WOOD) == 3, "building stock roundtrips")


func _test_economy_starting_money() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var sim := WWWorldSim.new(700)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	system.spawn_random(2, sim)
	system.assign_life(sim)

	_check(economy.treasury == WWEconomySystem.STARTING_TREASURY, "treasury starts with its starting money")
	for being in system.beings:
		_check(being.money == WWEconomySystem.STARTING_BEING_MONEY, "beings start with starting money")
	_check(
		economy.money_supply() == WWEconomySystem.STARTING_TREASURY + 2 * WWEconomySystem.STARTING_BEING_MONEY,
		"money supply starts closed"
	)


func _test_economy_wages_and_minting() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var sim := WWWorldSim.new(701)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.money = 0
	economy.treasury = 10
	economy.minted_today = 0
	economy.pay_wage(being, 1)
	_check(
		being.money == 1 and economy.treasury == 9 and economy.minted_today == 0,
		"wages are paid from the treasury"
	)

	economy.treasury = 0
	economy.minted_today = 0
	var supply_before := economy.money_supply()
	economy.pay_wage(being, 1)
	_check(being.money == 2, "short treasury mints to pay wages")
	_check(economy.minted_today == 1, "minting is tracked")
	_check(economy.money_supply() == supply_before + 1, "minting increases money supply")

	economy.treasury = 0
	economy.minted_today = WWEconomySystem.MINT_LIMIT_PER_DAY
	economy.pay_wage(being, 1)
	_check(being.money == 2, "wages stop when the mint limit is reached")


func _test_economy_taxes_and_inflation() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var sim := WWWorldSim.new(702)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.money = 5
	economy.treasury = 10
	economy.collect_taxes()
	_check(being.money == 4, "taxes drain being money")
	_check(economy.treasury == 11, "taxes go to the treasury")

	economy.treasury = 1000
	being.money = 1000
	economy.price_index = 1.0
	economy.update_prices()
	_check(economy.price_index > 1.0, "money supply raises the price index")
	_check(economy.food_price > WWEconomySystem.BASE_FOOD_PRICE, "inflation raises food prices")


func _test_job_assignment() -> void:
	var map := _make_world(999, Vector2i(64, 48))
	var sim := WWWorldSim.new(999)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(20, sim)
	system.assign_life(sim)

	var employed := 0
	var carriers := 0
	var builders := 0
	for being in system.beings:
		if being.job != &"unemployed" and being.job != &"beggar":
			employed += 1
			_check(
				being.work_tile.x >= 0 or being.job == &"carrier" or being.job == &"builder",
				"employed beings have a work target"
			)
		if being.job == &"carrier":
			carriers += 1
		if being.job == &"builder":
			builders += 1
	_check(employed > 0, "workplaces create jobs")
	_check(carriers > 0, "carrier jobs are assigned")
	_check(builders > 0, "builder job is assigned")


func _test_work_production() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var tree := WWResourceNode.new(&"tree", 40, 0.0)
	map.add_resource(Vector2i(12, 12), tree)

	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color(0.45, 0.55, 0.30), 0, 3, &"woodcutter"
	)
	map.add_building(workplace)
	workplace.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var sim := WWWorldSim.new(111)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.money = 0
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.clear_path()
	sim.clock.set_time_of_day(12, 0)

	sim.step_ticks(3600)
	_check(workplace.get_stock(WWGoods.WOOD) >= 4, "work produces wood at the workplace")
	_check(tree.amount < 40, "production depletes the tree")
	_check(being.money >= 1, "working earns money")


func _test_shop_buying() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var market := WWBuilding.new(
		&"market",
		Vector2i(8, 8),
		Vector2i(2, 2),
		Color(0.62, 0.46, 0.72),
		0,
		1,
		&"shopkeeper",
		{WWGoods.FOOD: 20}
	)
	map.add_building(market)
	market.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var sim := WWWorldSim.new(222)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	economy.treasury = 50
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)
	being.money = 10
	being.home_tile = map.world_to_tile(being.position)
	system.set_home_food(being.home_tile, 0)
	being.needs["hunger"] = 0.95
	being.position = map.tile_center(market.entrance)
	being.prev_position = being.position
	being.clear_path()
	sim.clock.set_time_of_day(12, 0)

	var money_before := being.money
	var stock_before := market.get_stock(WWGoods.FOOD)
	var treasury_before := economy.treasury
	sim.step_ticks(1)
	_check(being.money < money_before, "buying food costs money")
	_check(market.get_stock(WWGoods.FOOD) < stock_before, "buying food consumes market stock")
	_check(system.get_home_food(being.home_tile) > 0, "bought food ends up at home")
	_check(economy.treasury > treasury_before, "market sales go to the treasury")


func _test_carrier_transport() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var source := WWBuilding.new(
		&"gatherer",
		Vector2i(4, 4),
		Vector2i(2, 2),
		Color(0.40, 0.65, 0.35),
		0,
		3,
		&"gatherer",
		{WWGoods.FOOD: 10}
	)
	map.add_building(source)
	source.entrance = Vector2i(6, 5)

	var market := WWBuilding.new(
		&"market",
		Vector2i(14, 14),
		Vector2i(2, 2),
		Color(0.62, 0.46, 0.72),
		0,
		1,
		&"shopkeeper",
		{WWGoods.FOOD: 0}
	)
	map.add_building(market)
	market.entrance = Vector2i(16, 15)
	map.rebuild_spawn_points()

	var sim := WWWorldSim.new(333)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"carrier"
	being.work_building = -1
	being.work_tile = Vector2i(-1, -1)
	being.money = 0
	being.position = map.tile_center(source.entrance)
	being.prev_position = being.position
	being.clear_path()
	sim.clock.set_time_of_day(12, 0)

	sim.step_ticks(1)
	_check(being.carrying > 0, "carrier picks up goods")
	_check(source.get_stock(WWGoods.FOOD) < 10, "source stock is reduced")
	_check(being.haul_to >= 0, "carrier has a destination")

	being.position = map.tile_center(market.entrance)
	being.prev_position = being.position
	being.clear_path()
	being.target_tile = market.entrance
	var market_before := market.get_stock(WWGoods.FOOD)
	sim.step_ticks(1)
	_check(market.get_stock(WWGoods.FOOD) > market_before, "carrier delivers to the market")
	_check(being.carrying == 0, "carrier unloads goods")


func _test_nature_regrowth() -> void:
	var map := _make_blank_map(Vector2i(8, 8))
	var tree := WWResourceNode.new(&"tree", 10, 24.0)
	tree.max_amount = 20
	map.add_resource(Vector2i(4, 4), tree)

	var sim := WWWorldSim.new(444)
	sim.add_system(WWNatureSystem.new(map))
	sim.step_ticks(WWNatureSystem.REGROW_INTERVAL_TICKS)
	_check(tree.amount > 10, "nature regrows depleted resources")


func _test_event_mode_basic() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(810)
	var system := WWBeingSystem.new(map, pathfinder)
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	sim.add_system(WWRoadSystem.new(map, pathfinder))
	sim.add_system(WWNatureSystem.new(map))

	system.spawn_random(1, sim)
	system.assign_life(sim)
	var being: WWBeing = system.beings[0]
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)
	being.idle_ticks = 0

	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	var start := being.position
	sim.step_ticks(4 * 3600)

	_check(sim.get_tick() == 10 * 3600, "event mode reaches the target time")
	sim.snapshot()
	_check(being.needs_time == sim.get_tick(), "event mode syncs needs for snapshots to the target time")
	_check(float(being.needs["hunger"]) > 0.0, "needs advance in event mode")
	_check(
		being.position.distance_to(start) > 0.05 or not being.path.is_empty(),
		"beings act in event mode"
	)


func _test_event_arrival_not_delayed_by_interval() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var sim := WWWorldSim.new(990)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.performance_mode = true
	sim.add_system(system)

	var being := WWBeing.new()
	being.id = 42
	being.position = map.tile_center(Vector2i(1, 1))
	being.prev_position = being.position
	var points := PackedVector2Array([
		map.tile_center(Vector2i(1, 1)),
		map.tile_center(Vector2i(10, 1)),
	])
	var durations := PackedFloat32Array([60.0])
	being.set_timed_path(points, durations, 1000)
	being.activity = &"wander"
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0

	for speed in [1, 3]:
		sim.clock.set_speed_index(speed)
		sim.scheduler.clear()
		system._schedule_next(being, sim, 1000)
		_check(
			sim.scheduler.peek_time() == being.path_end_time,
			"arrival is scheduled at path end at speed %d" % speed
		)




	system.beings.append(being)
	system._by_id[being.id] = being
	sim.event_driven = true
	sim.ensure_started()
	sim.scheduler.clear()
	being.set_timed_path(points, durations, 0)
	being.activity = &"wander"
	system._schedule_next(being, sim, 0)
	sim.advance_to(60)
	_check(
		being.position.distance_to(map.tile_center(Vector2i(10, 1))) < 0.01,
		"arrival event is processed at the scheduled path end"
	)

func _test_event_batch_independence() -> void:
	var map_a := _make_world(991, Vector2i(32, 24))
	var map_b := _make_world(991, Vector2i(32, 24))
	var sim_a := WWWorldSim.new(991)
	var sim_b := WWWorldSim.new(991)
	sim_a.event_driven = true
	sim_b.event_driven = true
	var system_a := WWBeingSystem.new(map_a, WWPathfinder.new(map_a))
	var system_b := WWBeingSystem.new(map_b, WWPathfinder.new(map_b))
	sim_a.add_system(system_a)
	sim_b.add_system(system_b)
	system_a.spawn_random(3, sim_a)
	system_b.spawn_random(3, sim_b)
	system_a.assign_life(sim_a)
	system_b.assign_life(sim_b)

	sim_a.advance_to(200)
	for tick in range(1, 201):
		sim_b.advance_to(tick)
	_check(
		JSON.stringify(sim_a.snapshot()) == JSON.stringify(sim_b.snapshot()),
		"different event batch sizes converge at the same tick"
	)


func _test_demo_step_batch_sizes() -> void:
	var map_a := _make_world(992, Vector2i(32, 24))
	var map_b := _make_world(992, Vector2i(32, 24))
	var sim_a := WWWorldSim.new(992)
	var sim_b := WWWorldSim.new(992)
	sim_a.event_driven = true
	sim_b.event_driven = true
	var system_a := WWBeingSystem.new(map_a, WWPathfinder.new(map_a))
	var system_b := WWBeingSystem.new(map_b, WWPathfinder.new(map_b))
	sim_a.add_system(system_a)
	sim_b.add_system(system_b)
	system_a.spawn_random(3, sim_a)
	system_b.spawn_random(3, sim_b)
	system_a.assign_life(sim_a)
	system_b.assign_life(sim_b)
	sim_a.clock.set_speed_index(3)
	sim_b.clock.set_speed_index(3)

	sim_a.step(1.0)
	for _i in 20:
		sim_b.step(0.05)
	_check(
		JSON.stringify(sim_a.snapshot()) == JSON.stringify(sim_b.snapshot()),
		"demo step size does not change the world at equal real time"
	)



func _test_event_long_path_followup_and_batches() -> void:
	var map := _make_blank_map(Vector2i(32, 16))
	var sim := WWWorldSim.new(994)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.performance_mode = true
	sim.add_system(system)
	sim.event_driven = true
	sim.ensure_started()
	var being := WWBeing.new()
	being.id = 77
	being.position = map.tile_center(Vector2i(1, 1))
	being.prev_position = being.position
	being.activity = &"wander"
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0
	var points := PackedVector2Array([
		map.tile_center(Vector2i(1, 1)),
		map.tile_center(Vector2i(20, 1)),
	])
	being.set_timed_path(points, PackedFloat32Array([60.0]), 0)
	system.beings.append(being)
	system._by_id[being.id] = being
	sim.scheduler.clear()
	system._schedule_next(being, sim, 0)
	sim.advance_to(59)
	_check(being.is_path_active_at(59), "long path is still active before arrival")
	sim.advance_to(60)
	_check(
		being.position.distance_to(points[1]) < 0.01,
		"long path arrival is processed at the exact scheduler time"
	)
	_check(sim.last_event_kinds.has(&"being"), "long path arrival is a being event")
	_check(not sim.scheduler.is_empty(), "long path arrival schedules a follow-up event")
	_check(
		sim.scheduler.peek_time() >= 60,
		"follow-up event is not scheduled before the arrival"
	)
	var map_b := _make_blank_map(Vector2i(32, 16))
	var sim_b := WWWorldSim.new(994)
	var system_b := WWBeingSystem.new(map_b, WWPathfinder.new(map_b))
	system_b.performance_mode = true
	sim_b.add_system(system_b)
	sim_b.event_driven = true
	sim_b.ensure_started()
	var being_b := WWBeing.new()
	being_b.set_state(being.get_state())
	being_b.position = map_b.tile_center(Vector2i(1, 1))
	being_b.prev_position = being_b.position
	being_b.set_timed_path(PackedVector2Array([
		map_b.tile_center(Vector2i(1, 1)),
		map_b.tile_center(Vector2i(20, 1)),
	]), PackedFloat32Array([60.0]), 0)
	system_b.beings.append(being_b)
	system_b._by_id[being_b.id] = being_b
	sim_b.scheduler.clear()
	system_b._schedule_next(being_b, sim_b, 0)
	for tick in range(1, 61):
		sim_b.advance_to(tick)
	_check(
		not sim_b.scheduler.is_empty()
		and sim_b.scheduler.peek_time() == sim.scheduler.peek_time(),
		"long path one-tick batches schedule the same follow-up"
	)


func _test_critical_events_not_delayed() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var sim := WWWorldSim.new(993)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.performance_mode = true
	sim.add_system(system)
	sim.clock.set_speed_index(3)
	var being := WWBeing.new()
	being.id = 7
	being.position = map.tile_center(Vector2i(2, 2))
	being.prev_position = being.position
	being.activity = &"wander"
	being.needs["hunger"] = 0.6999
	being.needs["energy"] = 1.0
	being.hunger_rate = 0.01
	being.energy_rate = 0.0
	sim.scheduler.clear()
	system._schedule_next(being, sim, 1000)
	_check(
		sim.scheduler.peek_time() >= 1001 and sim.scheduler.peek_time() < 1100,
		"urgent hunger is not delayed by the global interval"
	)

	being.force_reevaluate = true
	sim.scheduler.clear()
	system._schedule_next(being, sim, 1000)
	var forced_time := sim.scheduler.peek_time()
	_check(
		forced_time >= 1100,
		"force_reevaluate keeps the global performance interval"
	)

	being.force_reevaluate = false
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0
	being.path = PackedVector2Array()
	sim.scheduler.clear()
	system._schedule_next(being, sim, 25190)
	_check(
		sim.scheduler.peek_time() == 25200,
		"phase change is not delayed by the global interval"
	)

func _test_event_work() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var tree := WWResourceNode.new(&"tree", 40, 0.0)
	map.add_resource(Vector2i(12, 12), tree)

	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color(0.45, 0.55, 0.30), 0, 3, &"woodcutter"
	)
	map.add_building(workplace)
	workplace.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(811)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.clear_path()
	being.money = 0
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0

	sim.event_driven = true
	sim.clock.set_time_of_day(8, 0)
	sim.step_ticks(2 * 3600)

	_check(workplace.get_stock(WWGoods.WOOD) > 0, "event work produces goods")
	_check(being.money >= 1, "event work pays wages")
	_check(tree.amount < 40, "event work depletes resources")



func _test_default_fastpath_guards() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color(0.45, 0.55, 0.30), 0, 3, &"woodcutter"
	)
	map.add_building(workplace)
	workplace.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(814)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var being := WWBeing.new()
	being.id = 1
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.activity = &"work"
	being.target_tile = workplace.entrance
	being.work_tile = workplace.entrance
	being.job = &"woodcutter"
	being.work_building = 0
	being.needs = {"hunger": 0.0, "energy": 1.0}
	sim.clock.set_time_of_day(12, 0)

	_check(system._can_default_work_fastpath(being, sim), "valid work at target is fastpath-eligible")

	being.needs["hunger"] = WWBeingSystem.HUNGER_URGENT + 0.01
	_check(not system._can_default_work_fastpath(being, sim), "hunger threshold blocks fastpath")
	being.needs["hunger"] = 0.0
	being.needs["energy"] = WWBeingSystem.ENERGY_TIRED - 0.01
	_check(not system._can_default_work_fastpath(being, sim), "energy threshold blocks fastpath")
	being.needs["energy"] = 1.0
	sim.clock.set_time_of_day(22, 0)
	_check(not system._can_default_work_fastpath(being, sim), "night/phase blocks fastpath")
	sim.clock.set_time_of_day(12, 0)
	being.job = &"unemployed"
	_check(not system._can_default_work_fastpath(being, sim), "job loss blocks fastpath")
	being.job = &"woodcutter"
	being.work_building = -1
	_check(not system._can_default_work_fastpath(being, sim), "invalid workplace blocks fastpath")
	being.work_building = 0
	being.activity = &"wander"
	_check(not system._can_default_work_fastpath(being, sim), "non-work activity blocks fastpath")
	being.activity = &"work"
	being.path = PackedVector2Array([map.tile_center(workplace.entrance)])
	being.path_end_time = 100
	being.path_start_time = 0
	_check(not system._can_default_work_fastpath(being, sim), "active path blocks fastpath")
	being.clear_timed_path()
	being.travel_destination = 0
	_check(not system._can_default_work_fastpath(being, sim), "active travel blocks fastpath")
	being.travel_destination = -1
	being.inside = true
	_check(not system._can_default_work_fastpath(being, sim), "inside state blocks fastpath")


func _test_default_fastpath_matches_full() -> void:
	var fast := _make_fastpath_scene(true)
	var full := _make_fastpath_scene(false)
	var sim_fast: WWWorldSim = fast["sim"]
	var sim_full: WWWorldSim = full["sim"]
	var system_fast: WWBeingSystem = fast["system"]
	sim_fast.advance_to(sim_fast.clock.tick_index + 4 * 3600)
	sim_full.advance_to(sim_full.clock.tick_index + 4 * 3600)
	_check(system_fast.debug_default_fastpath > 0, "default work fastpath is exercised")
	_check(
		JSON.stringify(sim_fast.snapshot()) == JSON.stringify(sim_full.snapshot()),
		"default work fastpath matches the full decision path"
	)

	var path := "user://ww_fastpath_save.json"
	_check(WWSaveManager.save_to_file(path, sim_fast) == OK, "fastpath save writes to disk")
	var loaded: WWWorldSim = _make_fastpath_scene(true)["sim"]
	_check(WWSaveManager.load_from_file(path, loaded) == OK, "fastpath save loads from disk")
	_check(
		JSON.stringify(JSON.parse_string(JSON.stringify(loaded.snapshot()))) == JSON.stringify(JSON.parse_string(JSON.stringify(sim_fast.snapshot()))),
		"fastpath save/load preserves the world snapshot"
	)
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))


func _make_fastpath_scene(fastpath_enabled: bool) -> Dictionary:
	var map := _make_blank_map(Vector2i(24, 24))
	var tree := WWResourceNode.new(&"tree", 40, 0.0)
	map.add_resource(Vector2i(12, 12), tree)
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color(0.45, 0.55, 0.30), 0, 3, &"woodcutter"
	)
	map.add_building(workplace)
	workplace.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(815)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.default_fastpath_enabled = fastpath_enabled
	system.debug_trace_sources = true
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)
	var being: WWBeing = system.beings[0]
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.target_tile = workplace.entrance
	being.activity = &"work"
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.clear_path()
	being.needs = {"hunger": 0.0, "energy": 1.0}
	sim.event_driven = true
	sim.clock.set_time_of_day(8, 0)
	sim.ensure_started()
	return {"sim": sim, "system": system, "being": being}


func _test_food_source_spatial_index() -> void:
	var map := _make_blank_map(Vector2i(64, 64))
	map.rebuild_spawn_points()
	var berry_a := WWResourceNode.new(&"berry", 10, 0.0)
	var berry_b := WWResourceNode.new(&"berry", 10, 0.0)
	var berry_c := WWResourceNode.new(&"berry", 10, 0.0)
	var berry_d := WWResourceNode.new(&"berry", 10, 0.0)
	var ring_a := WWResourceNode.new(&"berry", 10, 0.0)
	var ring_b := WWResourceNode.new(&"berry", 10, 0.0)
	map.add_resource(Vector2i(15, 10), ring_a)
	map.add_resource(Vector2i(16, 10), ring_b)
	map.add_resource(Vector2i(10, 10), berry_a)
	map.add_resource(Vector2i(50, 10), berry_b)
	map.add_resource(Vector2i(10, 50), berry_c)
	map.add_resource(Vector2i(30, 30), berry_d)
	var sim := WWWorldSim.new(819)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system._rebuild_food_sources()
	var being := WWBeing.new()
	being.id = 1
	being.position = map.tile_center(Vector2i(40, 40))
	being.settlement_id = -1
	var reference := _food_source_reference(system, being)
	_check(system._find_food_source(being) == reference, "food bucket index matches linear reference")
	var rng_before := JSON.stringify(sim.rng.get_state())
	_check(system._find_food_source(being) == system._find_food_source(being), "food search is stable")
	_check(JSON.stringify(sim.rng.get_state()) == rng_before, "food search does not consume RNG")

	being.position = Vector2(16.0, 10.5)
	_check(system._find_food_source(being) == _food_source_reference(system, being), "equal-distance food tie across ring boundary matches reference")
	ring_a.amount = 0
	ring_b.amount = 0
	being.position = map.tile_center(Vector2i(30, 10))
	_check(system._find_food_source(being) == _food_source_reference(system, being), "equal-distance food tie matches reference")
	being.position = map.tile_center(Vector2i(40, 40))
	berry_b.amount = 0
	_check(system._find_food_source(being) == _food_source_reference(system, being), "empty berry is skipped identically")
	berry_b.amount = 10
	var house := WWBuilding.new(&"house", Vector2i(4, 4), Vector2i(2, 2), Color.WHITE, 2)
	map.add_building(house)
	_check(system._find_food_source(being) == _food_source_reference(system, being), "building change keeps food result")
	berry_a.amount = 0
	berry_b.amount = 0
	berry_c.amount = 0
	berry_d.amount = 0
	_check(system._find_food_source(being) == Vector2i(-1, -1), "empty food stock returns no source")
	berry_d.amount = 10
	being.position = map.tile_center(Vector2i(30, 30))
	_check(system._find_food_source(being) == Vector2i(30, 30), "nearest food source is selected")
	being.position = map.tile_center(Vector2i(30, 30))
	var other := WWBeing.new()
	other.id = 2
	other.position = being.position
	other.settlement_id = -1
	_check(system._find_food_source(other) == system._find_food_source(being), "competing beings see the same source")


func _food_source_reference(system: WWBeingSystem, being: WWBeing) -> Vector2i:
	var candidates: Array = system.food_sources_by_settlement.get(
		being.settlement_id, system.food_sources
	)
	if candidates.is_empty():
		candidates = system.food_sources
	var best := Vector2i(-1, -1)
	var best_distance := INF
	for i in candidates.size():
		var tile: Vector2i = candidates[i]
		var node = system.map.get_resource(tile)
		if node == null or node.amount <= 0:
			continue
		var distance := being.position.distance_squared_to(system.map.tile_center(tile))
		if distance < best_distance:
			best_distance = distance
			best = tile
	return best


func _test_transport_source_filter() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var house := WWBuilding.new(&"house", Vector2i(2, 2), Vector2i(2, 2), Color.WHITE, 2)
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(6, 6), Vector2i(2, 2), Color.GREEN, 0, 2, &"woodcutter"
	)
	var field := WWBuilding.new(&"field", Vector2i(10, 10), Vector2i(2, 2), Color.YELLOW)
	map.add_building(house)
	map.add_building(workplace)
	map.add_building(field)
	workplace.entrance = Vector2i(7, 7)
	field.entrance = Vector2i(11, 11)
	house.stock = {WWGoods.FOOD: 20}
	workplace.stock = {WWGoods.WOOD: 20}
	field.stock = {WWGoods.FOOD: 20}
	var sim := WWWorldSim.new(820)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	_check(
		system._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == _transport_source_reference(system, WWGoods.FOOD, -1, -1, -1),
		"transport source filter matches reference with stocked house"
	)
	house.stock.clear()
	_check(
		system._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == 2,
		"transport source filter skips empty house and finds field"
	)
	workplace.stock.clear()
	field.stock.clear()
	_check(system._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == -1, "transport source filter handles empty stock")
	workplace.stock = {WWGoods.WOOD: 20}
	system._reserve(1, WWGoods.WOOD, 20)
	_check(system._find_source_for_good(WWGoods.WOOD, -1, -1, -1) == -1, "transport source filter respects reservations")
	system.transport_candidate_index_enabled = false
	_check(
		system._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == _transport_source_reference(system, WWGoods.FOOD, -1, -1, -1),
		"transport source index matches linear reference when disabled"
	)
	system.transport_candidate_index_enabled = true
	_check(
		system._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == _transport_source_reference(system, WWGoods.FOOD, -1, -1, -1),
		"transport source index matches linear reference when enabled"
	)
	var added := WWBuilding.new(
		&"woodcutter", Vector2i(14, 14), Vector2i(2, 2), Color.GREEN, 0, 2, &"woodcutter"
	)
	added.entrance = Vector2i(15, 15)
	added.stock = {WWGoods.STONE: 20}
	map.add_building(added)
	_check(
		system._find_source_for_good(WWGoods.STONE, -1, -1, -1) == map.buildings.size() - 1,
		"transport source index rebuilds after building change"
	)


func _transport_source_reference(
	system: WWBeingSystem, good: StringName, market: int, storage: int, settlement_id: int
) -> int:
	for i in system.map.buildings.size():
		if i == market or i == storage:
			continue
		var candidate: WWBuilding = system.map.buildings[i]
		if candidate.type == &"construction" or candidate.entrance.x < 0:
			continue
		if settlement_id >= 0 and candidate.settlement_id != settlement_id:
			continue
		if system._available_stock(i, good) >= WWBeingSystem.MIN_TRANSPORT_LOAD:
			return i
	return -1


func _test_market_index_reference() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var a := WWBuilding.new(&"market", Vector2i(2, 2), Vector2i(2, 2), Color.WHITE, 0, 1, &"shopkeeper")
	var b := WWBuilding.new(&"market", Vector2i(6, 6), Vector2i(2, 2), Color.WHITE, 0, 1, &"shopkeeper")
	var c := WWBuilding.new(&"market", Vector2i(10, 10), Vector2i(2, 2), Color.WHITE, 0, 1, &"shopkeeper")
	a.settlement_id = 0
	b.settlement_id = 0
	c.settlement_id = 1
	map.add_building(a)
	map.add_building(b)
	map.add_building(c)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	_check(system._market_for_settlement(0) == 0, "market index keeps first own-settlement market")
	_check(system._market_for_settlement(1) == 2, "market index finds other settlement market")
	_check(system._market_for_settlement(9) == 0, "market index falls back to global first market")
	_check(system._market_for_settlement(-1) == 0, "market index handles global lookup")
	var d := WWBuilding.new(&"market", Vector2i(14, 14), Vector2i(2, 2), Color.WHITE, 0, 1, &"shopkeeper")
	d.settlement_id = 2
	map.add_building(d)
	_check(system._market_for_settlement(2) == 3, "market index rebuilds after building change")
	map.mark_buildings_dirty()
	b.type = &"house"
	_check(system._market_for_settlement(0) == -1 or system._market_for_settlement(0) == 0, "market index handles type change")


func _test_segment_cost_cache() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.debug_trace_sources = true
	var points := PackedVector2Array([
		map.tile_center(Vector2i(2, 2)),
		map.tile_center(Vector2i(4, 2)),
		map.tile_center(Vector2i(6, 2)),
		map.tile_center(Vector2i(8, 2)),
	])
	var a := WWBeing.new()
	a.position = map.tile_center(Vector2i(1, 2))
	a.speed = 1.2
	var b := WWBeing.new()
	b.position = a.position
	b.speed = 1.2
	var c := WWBeing.new()
	c.position = a.position
	c.speed = 1.8
	system.segment_cost_cache_enabled = true
	system._assign_timed_path(a, points, 100)
	system._assign_timed_path(b, points, 100)
	_check(a.path_durations.size() == b.path_durations.size(), "segment cache keeps path segment count")
	var equal := true
	for i in a.path_durations.size():
		if not is_equal_approx(a.path_durations[i], b.path_durations[i]):
			equal = false
	_check(equal, "segment cache returns identical durations")
	_check(a.path_start_time == 100 and b.path_start_time == 100, "individual start time remains separate")
	system._assign_timed_path(c, points, 200)
	_check(c.speed == 1.8 and c.path_start_time == 200, "individual speed and start time remain separate")
	system.segment_cost_cache_enabled = false
	var d := WWBeing.new()
	d.position = a.position
	d.speed = 1.2
	system._assign_timed_path(d, points, 300)
	var reference_equal := true
	for i in a.path_durations.size():
		if not is_equal_approx(a.path_durations[i], d.path_durations[i]):
			reference_equal = false
	_check(reference_equal, "segment cache matches uncached reference")
	map.path_version += 1
	var e := WWBeing.new()
	e.position = a.position
	e.speed = 1.2
	system.segment_cost_cache_enabled = true
	system._assign_timed_path(e, points, 400)
	var invalidated_equal := true
	for i in a.path_durations.size():
		if not is_equal_approx(a.path_durations[i], e.path_durations[i]):
			invalidated_equal = false
	_check(invalidated_equal, "segment cache invalidates with map navigation version")
	system.segment_cost_cache_enabled = true
	system._segment_cost_version = map.buildings_version
	system._segment_cost_road_version = map.road_version
	system._segment_cost_path_version = map.path_version
	for i in range(WWBeingSystem.SEGMENT_COST_CACHE_LIMIT + 1):
		system._segment_costs[Vector4i(i, 0, 0, 0)] = 1.0
	var budget_being := WWBeing.new()
	budget_being.position = points[0]
	budget_being.speed = 1.2
	system._assign_timed_path(budget_being, points, 500)
	_check(system._segment_costs.size() <= WWBeingSystem.SEGMENT_COST_CACHE_LIMIT, "segment cache respects memory budget")


func _test_stable_work_schedule() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 2, &"woodcutter"
	)
	workplace.entrance = Vector2i(10, 9)
	map.add_building(workplace)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(821)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	var being := WWBeing.new()
	being.id = 1
	being.activity = &"work"
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.target_tile = workplace.entrance
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.needs = {"hunger": 0.0, "energy": 1.0}
	being.home_tile = workplace.entrance
	system.beings.append(being)
	system._by_id[being.id] = being
	sim.event_driven = true
	sim.clock.set_time_of_day(12, 0)
	system.stable_work_enabled = true
	_check(system._can_stable_work(being, sim), "stable work is eligible at work target")
	system._schedule_stable_work(being, sim, 1000)
	_check(sim.scheduler.size() == 1, "stable work schedules one logical event")
	_check(sim.scheduler.peek_time() >= 1100, "stable work keeps the accounting interval")
	being.needs["hunger"] = 0.6999
	system._schedule_stable_work(being, sim, 1000)
	var events: Array = sim.scheduler.get_state()
	var hunger_source := false
	for event in events:
		if StringName(event.get("data", {}).get("source", &"")) == &"hunger":
			hunger_source = true
	_check(hunger_source, "hunger gets an earlier stable-work wake")
	being.job = &"carrier"
	_check(not system._can_stable_work(being, sim), "carrier is excluded from stable work")
	being.job = &"woodcutter"
	being.activity = &"eat"
	_check(not system._can_stable_work(being, sim), "non-work activity is excluded from stable work")


func _test_stable_work_accounting() -> void:
	var normal := _make_stable_accounting_scene(false)
	var stable := _make_stable_accounting_scene(true)
	var sim_normal: WWWorldSim = normal["sim"]
	var sim_stable: WWWorldSim = stable["sim"]
	sim_normal.advance_to(sim_normal.clock.tick_index + 500)
	sim_stable.advance_to(sim_stable.clock.tick_index + 500)
	var wp_normal: WWBuilding = normal["workplace"]
	var wp_stable: WWBuilding = stable["workplace"]
	_check(wp_normal.get_stock(WWGoods.WOOD) == wp_stable.get_stock(WWGoods.WOOD), "stable work preserves intermediate production")
	var being_normal: WWBeing = normal["being"]
	var being_stable: WWBeing = stable["being"]
	_check(being_normal.money == being_stable.money, "stable work preserves intermediate wages")
	_check(is_equal_approx(being_normal.work_seconds, being_stable.work_seconds), "stable work preserves work batch remainder")
	_check(is_equal_approx(being_normal.wage_seconds, being_stable.wage_seconds), "stable work preserves wage remainder")

func _make_stable_accounting_scene(stable: bool) -> Dictionary:
	var map := _make_blank_map(Vector2i(24, 24))
	var tree := WWResourceNode.new(&"tree", 100, 0.0)
	map.add_resource(Vector2i(12, 12), tree)
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 2, &"woodcutter"
	)
	workplace.entrance = Vector2i(10, 9)
	map.add_building(workplace)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(822)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.performance_mode = true
	system.stable_work_enabled = stable
	sim.add_system(system)
	var being := WWBeing.new()
	being.id = 1
	being.activity = &"work"
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.target_tile = workplace.entrance
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.home_tile = workplace.entrance
	being.needs = {"hunger": 0.0, "energy": 1.0}
	system.beings.append(being)
	system._by_id[being.id] = being
	sim.event_driven = true
	sim.clock.set_time_of_day(12, 0)
	sim.ensure_started()
	return {"sim": sim, "system": system, "being": being, "workplace": workplace}


func _test_ww13_wood_reference() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var tree_a := WWResourceNode.new(&"tree", 100, 0.0)
	var tree_b := WWResourceNode.new(&"tree", 100, 0.0)
	map.add_resource(Vector2i(12, 12), tree_a)
	map.add_resource(Vector2i(22, 12), tree_b)
	var wp_a := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 3, &"woodcutter"
	)
	var wp_b := WWBuilding.new(
		&"woodcutter", Vector2i(16, 8), Vector2i(2, 2), Color.GREEN, 0, 3, &"woodcutter"
	)
	wp_a.entrance = Vector2i(10, 9)
	wp_b.entrance = Vector2i(18, 9)
	map.add_building(wp_a)
	map.add_building(wp_b)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(823)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	for i in 6:
		var being := WWBeing.new()
		being.id = i + 1
		var wp_index := 0 if i < 3 else 1
		var workplace := wp_a if wp_index == 0 else wp_b
		being.activity = &"work"
		being.job = &"woodcutter"
		being.work_building = wp_index
		being.work_tile = workplace.entrance
		being.target_tile = workplace.entrance
		being.position = map.tile_center(workplace.entrance)
		being.prev_position = being.position
		being.home_tile = workplace.entrance
		being.needs = {"hunger": 0.0, "energy": 1.0}
		system.beings.append(being)
		system._by_id[being.id] = being
	sim.event_driven = true
	sim.clock.set_time_of_day(12, 0)
	sim.ensure_started()
	sim.advance_to(sim.clock.tick_index + 600)
	var active := 0
	var wages := 0
	for being in system.beings:
		if being.alive and being.activity == &"work":
			active += 1
		wages += being.money
		_check(being.work_seconds >= 0.0 and being.work_seconds < WWBeingSystem.WORK_BATCH_TICKS, "WW-13 work remainder stays bounded")
		_check(being.wage_seconds >= 0.0 and being.wage_seconds < WWBeingSystem.WAGE_INTERVAL, "WW-13 wage remainder stays bounded")
	_check(active == 6, "WW-13 multiple workers remain actively working")
	_check(wp_a.get_stock(WWGoods.WOOD) > 0 and wp_b.get_stock(WWGoods.WOOD) > 0, "WW-13 both workplaces produce wood")
	_check(tree_a.amount < 100 and tree_b.amount < 100, "WW-13 normal resources are consumed")
	_check(wages > 0, "WW-13 workers receive wages")


func _test_ww13_account_rotation() -> void:
	var account = WWWoodWorkAccountScript.new(1)
	account.enter(10, 100)
	account.enter(20, 110)
	account.enter(30, 120)
	var first := account.materialize(150)
	_check(first.size() == 3, "account materializes all open participants")
	_check(first[0]["id"] == 10 and first[1]["id"] == 20 and first[2]["id"] == 30, "account uses stable entry order")
	_check(account.cursor_id == 20, "cursor advances after first contributor")
	account.exit(20, 160)
	account.enter(40, 140)
	var second := account.materialize(180)
	var ids := []
	for entry in second:
		ids.append(entry["id"])
	_check(ids.has(20), "exited participant pending contribution is materialized")
	var contributions_20 := 0
	for entry in second:
		if entry["id"] == 20:
			contributions_20 = entry["intervals"].size()
	_check(contributions_20 == 1, "exited participant is not duplicated")
	var third := account.materialize(210)
	var ids_third := []
	for entry in third:
		ids_third.append(entry["id"])
	_check(not ids_third.has(20), "materialized exited participant is removed")
	_check(account.get_state()["cursor_id"] == account.cursor_id, "account cursor is serializable")
	var restored = WWWoodWorkAccountScript.new()
	restored.set_state(account.get_state())
	_check(restored.get_state() == account.get_state(), "account state survives save/load")


func _test_ww13_integrated_accounting() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var tree := WWResourceNode.new(&"tree", 1000, 0.0)
	map.add_resource(Vector2i(12, 12), tree)
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 4, &"woodcutter"
	)
	workplace.entrance = Vector2i(10, 9)
	map.add_building(workplace)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(824)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.wood_accounting_enabled = true
	system.performance_mode = true
	sim.add_system(system)
	for i in 2:
		var being := WWBeing.new()
		being.id = i + 1
		being.activity = &"work"
		being.job = &"woodcutter"
		being.work_building = 0
		being.work_tile = workplace.entrance
		being.target_tile = workplace.entrance
		being.position = map.tile_center(workplace.entrance)
		being.prev_position = being.position
		being.home_tile = workplace.entrance
		being.needs = {"hunger": 0.0, "energy": 1.0}
		system.beings.append(being)
		system._by_id[being.id] = being
	sim.event_driven = true
	sim.clock.set_time_of_day(12, 0)
	sim.ensure_started()
	sim.advance_to(sim.clock.tick_index + 600)
	_check(workplace.get_stock(WWGoods.WOOD) > 0, "integrated account produces wood")
	_check(system.debug_wood_account_terms > 0, "integrated account processes terms")
	_check(system.debug_wood_account_contributions > 0, "integrated account processes contributions")
	var wages := 0
	for being in system.beings:
		wages += being.money
	_check(wages > 0, "integrated account pays wages")


func _test_ww13_integrated_boundaries() -> void:
	var full := _make_ww13_integrated_scene(60, 100)
	full["sim"].advance_to(full["sim"].clock.tick_index + 600)
	var full_wp: WWBuilding = full["workplace"]
	_check(full_wp.get_stock(WWGoods.WOOD) <= WWBeingSystem.WORKPLACE_STOCK_CAP, "WW-13 full storage stays capped")
	var empty := _make_ww13_integrated_scene(0, 0)
	empty["sim"].advance_to(empty["sim"].clock.tick_index + 600)
	var empty_wp: WWBuilding = empty["workplace"]
	_check(empty_wp.get_stock(WWGoods.WOOD) == 0, "WW-13 missing resource produces nothing")
	_check(empty["tree"].amount == 0, "WW-13 missing resource is not consumed twice")

func _make_ww13_integrated_scene(stock: int, tree_amount: int) -> Dictionary:
	var map := _make_blank_map(Vector2i(24, 24))
	var tree := WWResourceNode.new(&"tree", tree_amount, 0.0)
	map.add_resource(Vector2i(12, 12), tree)
	var workplace := WWBuilding.new(
		&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 2, &"woodcutter"
	)
	workplace.entrance = Vector2i(10, 9)
	map.add_building(workplace)
	map.rebuild_spawn_points()
	workplace.stock[WWGoods.WOOD] = stock
	var sim := WWWorldSim.new(825)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.wood_accounting_enabled = true
	system.performance_mode = true
	sim.add_system(system)
	var being := WWBeing.new()
	being.id = 1
	being.activity = &"work"
	being.job = &"woodcutter"
	being.work_building = 0
	being.work_tile = workplace.entrance
	being.target_tile = workplace.entrance
	being.position = map.tile_center(workplace.entrance)
	being.prev_position = being.position
	being.home_tile = workplace.entrance
	being.needs = {"hunger": 0.0, "energy": 1.0}
	system.beings.append(being)
	system._by_id[being.id] = being
	sim.event_driven = true
	sim.clock.set_time_of_day(12, 0)
	sim.ensure_started()
	return {"sim": sim, "system": system, "being": being, "workplace": workplace, "tree": tree}

func _test_field_growth() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var field := WWBuilding.new(
		&"field", Vector2i(6, 6), Vector2i(2, 2), Color(0.64, 0.72, 0.28), 0, 2, &"farmer"
	)
	map.add_building(field)
	field.entrance = Vector2i(8, 7)

	var sim := WWWorldSim.new(820)
	sim.add_system(WWFarmingSystem.new(map))
	sim.step_ticks(24 * 3600)
	_check(field.crop_ripe, "fields grow ripe after a day")


func _test_field_harvest() -> void:
	var map := _make_blank_map(Vector2i(16, 16))
	var field := WWBuilding.new(
		&"field", Vector2i(6, 6), Vector2i(2, 2), Color(0.64, 0.72, 0.28), 0, 2, &"farmer"
	)
	field.crop_ripe = true
	map.add_building(field)
	field.entrance = Vector2i(8, 7)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(821)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)
	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"farmer"
	being.work_building = 0
	being.work_tile = field.entrance
	being.position = map.tile_center(field.entrance)
	being.prev_position = being.position
	being.clear_path()
	being.needs["hunger"] = 0.0
	being.needs["energy"] = 1.0

	sim.event_driven = true
	sim.clock.set_time_of_day(8, 0)
	sim.step_ticks(3600)
	_check(field.get_stock(WWGoods.FOOD) > 0, "farmer harvests a ripe field")
	_check(not field.crop_ripe, "harvest resets the field")


func _test_animals() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var farm := WWBuilding.new(
		&"farm", Vector2i(8, 8), Vector2i(2, 2), Color(0.58, 0.44, 0.30), 0, 0, &"", {}
	)
	map.add_building(farm)
	farm.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(830)
	var animals := WWAnimalSystem.new(map, pathfinder)
	sim.add_system(animals)
	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	sim.step_ticks(1)

	_check(animals.animals.size() > 0, "animals spawn")
	var wild := 0
	var livestock := 0
	for animal in animals.animals:
		if animal.owner_building >= 0:
			livestock += 1
		else:
			wild += 1
	_check(wild > 0, "wild animals spawn")
	_check(livestock > 0, "livestock spawns near the farm")

	sim.step_ticks(600)
	var moved := false
	for animal in animals.animals:
		if animal.owner_building < 0:
			if animal.position.distance_to(animal.home_position) > 0.05 or not animal.path.is_empty():
				moved = true
				break
	_check(moved, "wild animals wander")
	var livestock_moved := false
	for animal in animals.animals:
		if animal.owner_building >= 0:
			if animal.position.distance_to(animal.home_position) > 0.05 or not animal.path.is_empty():
				livestock_moved = true
				break
	_check(livestock_moved, "livestock wander on their pasture")

	var food_before := farm.get_stock(WWGoods.FOOD)
	sim.step_ticks(86400)
	_check(farm.get_stock(WWGoods.FOOD) > food_before, "livestock produce food")


func _test_animal_ecology_actions() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var farm := WWBuilding.new(
		&"farm", Vector2i(8, 8), Vector2i(2, 2), Color(0.58, 0.44, 0.30), 0, 0, &"", {}
	)
	map.add_building(farm)
	farm.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(831)
	var animals := WWAnimalSystem.new(map, pathfinder)
	sim.add_system(animals)
	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	sim.step_ticks(1)

	var wild_before := 0
	var livestock_before := 0
	for animal in animals.animals:
		if animal.owner_building < 0:
			wild_before += 1
		else:
			livestock_before += 1

	var meat := animals.cull_near(Vector2.ZERO, 1000.0)
	_check(meat > 0, "hunters can cull wild animals")
	var wild_after := 0
	for animal in animals.animals:
		if animal.alive and animal.owner_building < 0:
			wild_after += 1
	_check(wild_after < wild_before, "culling reduces wild animals")

	var meat2 := animals.slaughter_livestock_near(Vector2.ZERO, 1000.0)
	_check(meat2 > 0, "butchers can slaughter surplus livestock")
	var livestock_after := 0
	for animal in animals.animals:
		if animal.alive and animal.owner_building >= 0:
			livestock_after += 1
	_check(livestock_after < livestock_before, "slaughter reduces livestock")
	for _i in 20:
		animals.slaughter_livestock_near(Vector2.ZERO, 1000.0)
	var count_after_repeated := 0
	var owner_species := {}
	for animal in animals.animals:
		if not animal.alive or animal.owner_building < 0:
			continue
		count_after_repeated += 1
		var key := "%s:%d" % [animal.species, animal.owner_building]
		owner_species[key] = int(owner_species.get(key, 0)) + 1
	var minimums_ok := true
	for key in owner_species:
		var species := StringName(str(key).split(":")[0])
		var required := 2 if species == &"chicken" else 1
		if int(owner_species[key]) < required:
			minimums_ok = false
	_check(minimums_ok, "repeated slaughter respects livestock minimums")
	_check(count_after_repeated <= livestock_after, "repeated slaughter never adds livestock")

	var rabbits_before := 0
	for animal in animals.animals:
		if animal.alive and animal.owner_building < 0 and animal.species == &"rabbit":
			rabbits_before += 1
	var preferred_meat := animals.cull_near(Vector2.ZERO, 1000.0, &"rabbit")
	var rabbits_after := 0
	for animal in animals.animals:
		if animal.alive and animal.owner_building < 0 and animal.species == &"rabbit":
			rabbits_after += 1
	_check(
		preferred_meat > 0 and rabbits_after < rabbits_before,
		"hunt decree prefers the requested species"
	)



func _test_dead_animal_pending_events() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var sim := WWWorldSim.new(832)
	var animals := WWAnimalSystem.new(map, WWPathfinder.new(map))
	sim.add_system(animals)
	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	sim.ensure_started()
	sim.scheduler.clear()
	animals._create_animal(&"deer", map.tile_center(Vector2i(4, 4)), -1, sim)
	var animal: WWAnimal = animals.animals[animals.animals.size() - 1]
	animals._schedule_event(animal, sim, sim.clock.tick_index + 10, WWAnimalSystem.EVENT_WANDER)
	animals._schedule_event(animal, sim, sim.clock.tick_index + 20, WWAnimalSystem.EVENT_ARRIVE)
	animal.alive = false
	var rng_before := JSON.stringify(sim.rng.get_state())
	var position_before := animal.position
	var count_before := animals.animals.size()
	sim.advance_to(sim.clock.tick_index + 30)
	_check(animal.position == position_before, "dead animal ignores pending movement events")
	_check(animals.animals.size() == count_before, "dead animal pending events create no replacement animals")
	_check(sim.scheduler.is_empty(), "dead animal pending events do not reschedule")
	_check(JSON.stringify(sim.rng.get_state()) == rng_before, "dead animal pending events consume no RNG")
	animals._handle_day(sim, {"time": sim.clock.tick_index, "data": {}})
	_check(not animals.animals.has(animal), "dead animal is removed by the lifecycle cleanup")


func _test_animal_capacity_scale() -> void:
	var small_map := _make_blank_map(Vector2i(32, 32))
	var small_pathfinder := WWPathfinder.new(small_map)
	var small := WWAnimalSystem.new(small_map, small_pathfinder)
	var small_rabbits := small.carrying_capacity(&"rabbit")
	var small_deer := small.carrying_capacity(&"deer")
	_check(
		small_rabbits > 0 and small_rabbits > small_deer,
		"small habitats have species-specific carrying capacity"
	)

	var large_map := _make_blank_map(Vector2i(128, 96))
	var large_pathfinder := WWPathfinder.new(large_map)
	var large := WWAnimalSystem.new(large_map, large_pathfinder)
	_check(
		large.carrying_capacity(&"rabbit") > small_rabbits,
		"larger habitats support more prey"
	)
	_check(
		large.species_counts().has(&"rabbit"),
		"ecology exposes wild species counts"
	)


func _test_factions() -> void:
	var config := WWWorldGenConfig.new(950, Vector2i(128, 96))
	config.two_settlements = true
	config.building_count = 3
	var map := WWWorldGenerator.new().generate(config)
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(950)
	sim.clock.set_time_of_day(6, 0)

	var world_system := WWWorldSystem.new(map)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(world_system)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	_check(factions.factions.size() == 2, "two factions exist")
	var border_tiles := 0
	for value in factions.border:
		if value != 0:
			border_tiles += 1
	_check(border_tiles > 0, "the two countries have a border")
	var owners := {}
	for value in factions.owner:
		owners[int(value)] = true
	_check(owners.has(0) and owners.has(1), "both territories exist")

	var buildings_0 := 0
	var buildings_1 := 0
	for building in map.buildings:
		if building.faction_id == 0:
			buildings_0 += 1
		else:
			buildings_1 += 1
	_check(buildings_0 > 0 and buildings_1 > 0, "buildings are split between factions")

	var beings_0 := 0
	var beings_1 := 0
	for being in beings.beings:
		if being.faction_id == 0:
			beings_0 += 1
		else:
			beings_1 += 1
	_check(beings_0 > 0 and beings_1 > 0, "beings are split between factions")

	factions.set_hunt_preference(0, &"wolf")
	_check(factions.get_hunt_preference(0) == &"wolf", "hunt decree can be changed")


func _test_war_border_shift() -> void:
	var map := _make_world(960, Vector2i(96, 64))
	var sim := WWWorldSim.new(960)
	sim.clock.set_time_of_day(6, 0)
	var factions := WWFactionSystem.new(map)
	factions.auto_wars = false
	sim.add_system(factions)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	var before_front: Array = Array(factions.front_x)
	factions.get_faction(0)["army"] = 30.0
	factions.get_faction(1)["army"] = 1.0
	factions.declare_war(0, 1)

	var total_shifts := 0
	for _i in 10:
		total_shifts += factions.resolve_war_day(sim)

	var changed := false
	for y in factions.front_x.size():
		if factions.front_x[y] != int(before_front[y]):
			changed = true
	_check(changed, "war shifts the border")
	_check(total_shifts > 0, "war advances the front")

	var border_count := 0
	for value in factions.border:
		if value != 0:
			border_count += 1
	_check(border_count > 0, "border is rebuilt after the war")

	if factions.is_at_war():
		factions.war_days = 100
		factions.resolve_war_day(sim)
	_check(not factions.is_at_war(), "wars end in peace")

	var state := JSON.stringify(factions.get_state())
	var restored := WWFactionSystem.new(map)
	restored.set_state(factions.get_state())
	_check(JSON.stringify(restored.get_state()) == state, "faction war state roundtrips")


func _test_war_soldiers() -> void:
	var map := _make_world(961, Vector2i(96, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(961)
	sim.clock.set_time_of_day(6, 0)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	factions.get_faction(0)["army"] = 30.0
	factions.get_faction(1)["army"] = 8.0
	factions.declare_war(0, 1, sim)
	_check(factions.soldier_count(0) > 0, "war recruits resident soldiers for Aurora")
	_check(factions.soldier_count(1) > 0, "war recruits resident soldiers for Dornwald")

	var has_soldier_job := false
	for being in beings.beings:
		if being.alive and being.soldier_faction >= 0 and being.job == &"soldier":
			has_soldier_job = true
			break
	_check(has_soldier_job, "soldiers have the soldier job")

	var before := factions.soldier_count(0)
	beings.apply_war_casualties(0, 1, sim)
	_check(factions.soldier_count(0) < before, "war casualties hit soldiers first")

	factions.make_peace(sim)
	_check(
		factions.soldier_count(0) == 0 and factions.soldier_count(1) == 0,
		"peace releases all soldiers"
	)


func _test_war_diplomacy() -> void:
	var map := _make_blank_map(Vector2i(96, 64))
	var sim := WWWorldSim.new(969)
	var factions := WWFactionSystem.new(map)
	factions.on_start(sim)
	factions.declare_war(0, 1, sim)
	factions.war_goal = &"tribute"
	factions.war_score = 1.0
	factions.get_faction(0)["influence"] = 10.0
	factions.get_faction(1)["influence"] = 20.0
	factions.make_peace(sim)
	_check(not factions.is_at_war(), "a peace treaty ends the war")
	_check(factions.last_tribute > 0.0, "a tribute war extracts tribute")
	_check(
		float(factions.get_faction(0)["influence"]) > 10.0
		and float(factions.get_faction(1)["influence"]) < 20.0,
		"tribute moves influence to the winner"
	)

	factions.declare_war(0, 1, sim)
	factions.get_faction(0)["influence"] = 20.0
	_check(
		factions.enact_decree(0, &"peace_offer", sim),
		"politics can propose peace"
	)
	_check(not factions.is_at_war(), "a peace offer ends the war")

	var restored := WWFactionSystem.new(map)
	restored.set_state(factions.get_state())
	_check(
		StringName(restored.war_goal) == factions.war_goal
		and is_equal_approx(restored.last_tribute, factions.last_tribute),
		"war diplomacy state roundtrip"
	)


func _test_faction_council() -> void:
	var map := _make_world(965, Vector2i(96, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(965)
	sim.clock.set_time_of_day(6, 0)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	var west := factions.get_faction(0)
	west["influence"] = 20.0
	west["morale"] = 0.5
	_check(factions.enact_decree(0, &"festival", sim), "council can hold a festival")
	_check(
		float(west["influence"]) < 20.0 and float(west["morale"]) > 0.5,
		"festival spends influence and raises morale"
	)

	west["influence"] = 20.0
	_check(factions.enact_decree(0, &"trade_pact", sim), "peace allows a trade pact")
	_check(factions.get_relation(0, 1) == &"trade", "trade pact changes the relation")

	factions.declare_war(0, 1, sim)
	west["influence"] = 20.0
	var before := factions.soldier_count(0)
	_check(factions.enact_decree(0, &"conscription", sim), "war allows conscription")
	_check(factions.soldier_count(0) > before, "conscription recruits extra soldiers")
	_check(
		not factions.enact_decree(0, &"festival", sim),
		"festivals are blocked during war"
	)

	west["influence"] = 0.0
	factions._hold_council(sim)
	_check(float(west["influence"]) > 0.0, "the council gathers influence daily")

	var restored := WWFactionSystem.new(map)
	restored.set_state(factions.get_state())
	_check(
		float(restored.get_faction(0)["influence"]) == float(west["influence"])
		and StringName(restored.get_faction(0)["decree"]) == StringName(west["decree"]),
		"faction politics roundtrip"
	)


func _test_faction_trade_and_treasury() -> void:
	var map := _make_blank_map(Vector2i(64, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(982)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.include_optional_factions = true
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	sim.event_driven = true
	factions.on_start(sim)

	_check(factions.factions.size() == 3, "X factions can be loaded from data")
	var west := factions.get_faction(0)
	var east := factions.get_faction(1)
	_check(
		west.has("treasury") and float(west["treasury"]) > 0.0,
		"factions own a treasury"
	)
	factions.set_relation(0, 1, &"trade")
	var west_before := float(west["treasury"])
	var east_before := float(east["treasury"])
	factions._collect_faction_income(sim)
	_check(
		float(west["treasury"]) > west_before
		and float(east["treasury"]) > east_before,
		"trade relations produce treasury income"
	)

	west["influence"] = 20.0
	_check(factions.enact_decree(0, &"embargo", sim), "politics can impose an embargo")
	_check(
		factions.get_relation(0, 1) == &"embargo",
		"embargo replaces the trade relation"
	)
	var restored := WWFactionSystem.new(map)
	restored.set_state(factions.get_state())
	_check(
		float(restored.get_faction(0)["treasury"]) == float(west["treasury"]),
		"faction treasury roundtrips"
	)


func _test_necromancer() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var cemetery := WWBuilding.new(
		&"cemetery", Vector2i(6, 6), Vector2i(3, 2), Color(0.4, 0.42, 0.4), 0, 0, &"", {}
	)
	map.add_building(cemetery)
	cemetery.entrance = Vector2i(9, 7)
	cemetery.grave_count = 4
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(966)
	var beings := WWBeingSystem.new(map, pathfinder)
	var necromancer := WWNecromancerSystem.new(map)
	necromancer.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(necromancer)
	beings.spawn_random(4, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	var raised := necromancer.raise_undead(sim, 4)
	_check(raised == 4 and necromancer.undead.size() == 4, "necromancer raises the dead")
	_check(cemetery.grave_count == 0, "raised graves are consumed")

	var defender: WWBeing = null
	var victim: WWBeing = null
	for being in beings.beings:
		if not being.alive:
			continue
		if defender == null:
			defender = being
		elif victim == null:
			victim = being
	_check(defender != null and victim != null, "living defenders exist")
	if defender != null and victim != null:
		defender.age_days = 30 * 365
		victim.age_days = 30 * 365
		defender.health = 1.0
		victim.health = 1.0

		var unit: WWUndead = necromancer.undead[0]
		unit.position = map.tile_center(Vector2i(15, 15))
		defender.position = map.tile_center(Vector2i(16, 15))
		defender.prev_position = defender.position
		for _i in 5:
			beings.apply_undead_attack(defender, sim)
		_check(
			necromancer.undead.size() == 3,
			"living defenders can destroy an undead"
		)

		var attacker_unit: WWUndead = necromancer.undead[0]
		attacker_unit.position = map.tile_center(Vector2i(20, 15))
		victim.position = map.tile_center(Vector2i(21, 15))
		victim.prev_position = victim.position
		defender.position = map.tile_center(Vector2i(30, 30))
		necromancer._tick_undead(sim)
		_check(victim.health < 1.0, "undead attack the living")

	var restored := WWNecromancerSystem.new(map)
	restored.set_state(necromancer.get_state())
	_check(
		restored.undead.size() == necromancer.undead.size()
		and restored.active == necromancer.active,
		"necromancer state roundtrip"
	)


func _test_undead_faction() -> void:
	var map := _make_blank_map(Vector2i(32, 32))
	var cemetery := WWBuilding.new(
		&"cemetery", Vector2i(6, 6), Vector2i(3, 2), Color(0.4, 0.42, 0.4), 0, 0, &"", {}
	)
	map.add_building(cemetery)
	cemetery.entrance = Vector2i(9, 7)
	cemetery.grave_count = 4
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(967)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	var necromancer := WWNecromancerSystem.new(map)
	factions.set_being_system(beings)
	factions.set_necromancer_system(necromancer)
	sim.add_system(beings)
	sim.add_system(factions)
	sim.add_system(necromancer)
	beings.spawn_random(4, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	_check(necromancer.awaken(sim), "the necromancer can awaken")
	_check(factions.factions.size() == 3, "the undead become a third faction")
	_check(
		factions.is_undead_active() and factions.is_undead_war(),
		"the undead faction starts at war with the living"
	)
	_check(
		factions.get_relation(0, 2) == &"war"
		and factions.get_relation(1, 2) == &"war",
		"living factions are at war with the undead"
	)
	_check(
		necromancer.undead.size() == 3
		and float(factions.get_faction(2)["army"]) == 3.0,
		"the undead army tracks raised units"
	)
	var undead_faction := factions.get_faction(2)
	undead_faction["influence"] = 20.0
	var raised_before := necromancer.undead.size()
	_check(factions.enact_decree(2, &"raise_dead", sim), "the undead council can raise the dead")
	_check(
		necromancer.undead.size() > raised_before,
		"the council ritual grows the undead army"
	)
	undead_faction["influence"] = 20.0
	var west_morale := float(factions.get_faction(0)["morale"])
	_check(factions.enact_decree(2, &"terror", sim), "the undead council can spread terror")
	_check(
		float(factions.get_faction(0)["morale"]) < west_morale,
		"terror weakens the living"
	)
	_check(factions.crypt_active, "the undead faction owns a crypt")
	_check(
		factions.faction_at(factions.crypt_center) == 2,
		"the crypt lies inside undead territory"
	)
	factions._rebuild_from_front()
	_check(
		factions.faction_at(factions.crypt_center) == 2,
		"crypt territory survives border rebuilds"
	)
	_check(
		necromancer.undead[0].position.distance_to(
			map.tile_center(factions.crypt_center)
		) < 10.0,
		"undead rise at the crypt"
	)

	var crypt_before := factions.crypt_radius
	undead_faction["influence"] = 20.0
	_check(factions.enact_decree(2, &"expand_crypt", sim), "the crypt can be expanded")
	_check(factions.crypt_radius > crypt_before, "crypt expansion grows its territory")
	_check(
		factions.faction_at(factions.crypt_center + Vector2i(factions.crypt_radius, 0)) == 2,
		"expanded crypt tiles belong to the undead"
	)

	cemetery.grave_count = 4
	factions.crypt_radius = 5
	necromancer.raise_undead(sim, 4)
	for unit in necromancer.undead:
		var expected := 0.4
		var expected_damage := 0.08
		if unit.kind == &"ghoul":
			expected = 0.5
			expected_damage = 0.10
		elif unit.kind == &"wraith":
			expected = 0.6
			expected_damage = 0.12
		elif unit.kind == &"bone_archer":
			expected = 0.35
			expected_damage = 0.05
		elif unit.kind == &"lich":
			expected = 2.4
			expected_damage = 0.16
		_check(
			is_equal_approx(unit.max_health, expected)
			and is_equal_approx(unit.damage, expected_damage),
			"undead variants use their own stats"
		)

	undead_faction["influence"] = 30.0
	factions.crypt_radius = 5
	_check(factions.enact_decree(2, &"summon_lich", sim), "a deep crypt can summon a lich")
	_check(necromancer.has_lich(), "the lich joins the undead army")
	_check(
		not factions.enact_decree(2, &"summon_lich", sim),
		"only one lich can exist"
	)

	var west := factions.get_faction(0)
	west["influence"] = 20.0
	_check(factions.enact_decree(0, &"coalition", sim), "living factions can form a coalition")
	_check(
		factions.is_allied() and factions.get_relation(0, 1) == &"alliance",
		"the coalition becomes an alliance"
	)

	west["influence"] = 20.0
	var undead_before := necromancer.undead.size()
	_check(factions.enact_decree(0, &"consecration", sim), "politics can consecrate graves")
	_check(
		necromancer.undead.size() < undead_before,
		"consecration destroys an undead"
	)

	west["influence"] = 20.0
	_check(factions.enact_decree(0, &"armistice", sim), "politics can offer an armistice")
	_check(
		not factions.is_undead_war() and factions.get_relation(0, 2) == &"peace"
		and not necromancer.is_hostile(),
		"the armistice makes the undead neutral"
	)

	factions.make_peace_with_undead(sim)
	_check(
		not factions.is_undead_war() and factions.get_relation(0, 2) == &"peace",
		"the undead war can end politically"
	)

	var restored := WWFactionSystem.new(map)
	restored.set_state(factions.get_state())
	_check(
		restored.is_undead_active()
		and not restored.get_faction(2).is_empty()
		and restored.factions.size() == 3
		and restored.crypt_active
		and restored.crypt_radius == factions.crypt_radius,
		"undead faction state roundtrip"
	)


func _test_large_world_scale() -> void:
	var config := WWWorldGenConfig.new(968, Vector2i(192, 144))
	config.settlement_count = 6
	config.building_count = 30
	config.workplaces_per_settlement = 2
	config.house_capacity_multiplier = 4.0
	var generator := WWWorldGenerator.new()
	var map := generator.generate(config)
	_check(map.buildings.size() > 80, "large world generates many buildings")
	var generated_walls := 0
	var generated_keeps := 0
	for building in map.buildings:
		if building.type == &"wall":
			generated_walls += 1
		elif building.type == &"keep":
			generated_keeps += 1
	_check(
		generated_walls > 0 and generated_keeps > 0,
		"large world generates walls and keeps"
	)

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(968)
	sim.clock.set_time_of_day(6, 0)
	var world_system := WWWorldSystem.new(map)
	var beings := WWBeingSystem.new(map, pathfinder)
	var economy := WWEconomySystem.new(beings)
	beings.economy = economy
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(world_system)
	sim.add_system(beings)
	sim.add_system(economy)
	sim.add_system(factions)
	beings.spawn_random(500, sim)
	beings.assign_life(sim)

	_check(beings.beings.size() == 500, "the world supports a 500-being population")
	_check(
		beings._collect_home_tiles().size() >= 1000,
		"large world has housing for 1000 residents"
	)
	sim.event_driven = true
	sim.advance_to(7 * 3600)
	var alive := 0
	for being in beings.beings:
		if being.alive:
			alive += 1
	_check(alive > 0, "the 500-being simulation advances")


func _test_settlements_and_local_wander() -> void:
	var config := WWWorldGenConfig.new(974, Vector2i(128, 96))
	config.settlement_count = 6
	config.building_count = 6
	config.workplaces_per_settlement = 1
	var map := WWWorldGenerator.new().generate(config)
	_check(map.settlements.size() == 6, "six settlements are generated")

	var cities := {0: 0, 1: 0}
	var villages := {0: 0, 1: 0}
	for settlement in map.settlements:
		if settlement.settlement_type == &"city":
			cities[settlement.faction_id] += 1
		else:
			villages[settlement.faction_id] += 1
	_check(
		cities[0] == 1 and cities[1] == 1
		and villages[0] == 2 and villages[1] == 2,
		"each faction starts with one city and two villages"
	)
	var assigned := 0
	for building in map.buildings:
		if building.settlement_id >= 0:
			assigned += 1
	_check(assigned > 0, "buildings belong to settlements")

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(974)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)
	var being: WWBeing = system.beings[0]
	var city: WWSettlement = map.settlements[2]
	for settlement in map.settlements:
		if settlement.settlement_type == &"city":
			city = settlement
			break
	var house: WWBuilding = null
	for building in map.buildings:
		if building.type == &"house" and building.settlement_id == city.id:
			house = building
			break
	_check(house != null, "the city contains houses")
	var city_has_market := false
	var village_specialties := 0
	var village_specialty_workplace := false
	for building in map.buildings:
		var settlement := map.get_settlement(building.settlement_id)
		if settlement == null:
			continue
		if settlement.id == city.id and building.type == &"market":
			city_has_market = true
		if settlement.settlement_type == &"village":
			if settlement.specialty != &"none":
				village_specialties += 1
			if (
				(settlement.specialty == &"wood" and building.type == &"woodcutter")
				or (settlement.specialty == &"stone" and building.type == &"quarry")
				or (settlement.specialty == &"gather" and building.type == &"gatherer")
				or (settlement.specialty == &"hunt" and building.type == &"hunter_lodge")
				or (settlement.specialty == &"farm" and building.type == &"field")
			):
				village_specialty_workplace = true
	_check(city_has_market, "the city provides a market")
	_check(village_specialties > 0, "villages receive specialties")
	_check(village_specialty_workplace, "village specialties create matching workplaces")
	if house != null:
		being.home_tile = house.entrance
		being.homeless = false
		being.settlement_id = city.id
		var target := system._wander_target(being, sim.rng)
		_check(
			target.x >= 0
			and map.tile_center(target).distance_to(city.center) <= city.radius + 1.0,
			"idle wandering stays inside the settlement"
		)
		_check(city.links.size() == 2, "the city links to its two villages")
		var village: WWSettlement = map.get_settlement(city.links[0])
		if village != null:
			being.position = city.center
			being.travel_origin = city.id
			being.travel_destination = village.id
			being.travel_return_at = sim.clock.tick_index + 8 * 3600
			var outbound := system._travel_activity(being, sim)
			_check(outbound.get("activity", &"") == &"travel", "citizens travel between settlements")

			being.position = village.center
			var visiting := system._travel_activity(being, sim)
			_check(visiting.get("activity", &"") == &"visit", "citizens visit the destination settlement")

			being.travel_return_at = sim.clock.tick_index - 1
			var returning := system._travel_activity(being, sim)
			_check(
				returning.get("activity", &"") == &"travel"
				and map.tile_center(returning.get("target", Vector2i(-1, -1))).distance_to(
					city.center
				) <= city.radius + 1.0,
				"citizens return to their home settlement"
			)


func _test_faction_settlement_templates() -> void:
	var config := WWWorldGenConfig.new(978, Vector2i(128, 96))
	config.use_faction_templates = true
	config.include_optional_factions = true
	config.building_count = 6
	var map := WWWorldGenerator.new().generate(config)
	_check(map.settlements.size() == 7, "faction templates generate all settlements")
	var cities := {0: 0, 1: 0, 3: 0}
	var villages := {0: 0, 1: 0, 3: 0}
	var camps := 0
	var aurora_specialties := {}
	for settlement in map.settlements:
		if settlement.settlement_type == &"city":
			cities[settlement.faction_id] += 1
		elif settlement.settlement_type == &"camp":
			camps += 1
		else:
			villages[settlement.faction_id] += 1
			if settlement.faction_id == 0:
				aurora_specialties[settlement.specialty] = true
	_check(
		cities[0] == 1 and cities[1] == 1
		and villages[0] == 2 and villages[1] == 2
		and camps == 1,
		"faction JSON controls city, village and camp counts"
	)
	_check(
		aurora_specialties.has(&"farm") and aurora_specialties.has(&"wood"),
		"faction JSON controls village specialties"
	)



func _test_worldgen_connectivity_fixed_seeds() -> void:
	var seeds := [940, 941, 942]
	for seed_value in seeds:
		var config := WWWorldGenConfig.new(seed_value, Vector2i(128, 96))
		config.settlement_count = 4
		config.building_count = 6
		config.workplaces_per_settlement = 1
		config.village_workplaces_per_settlement = 1
		var map := WWWorldGenerator.new().generate(config)
		var pathfinder := WWPathfinder.new(map)
		var anchors := {}
		var houses := 0
		var workplaces := 0
		var house_capacity := 0
		var work_slots := 0
		var occupied := {}
		var overlap := 0
		for building in map.buildings:
			if building.type != &"house" and not building.is_workplace():
				continue
			for tile in building.get_footprint():
				if occupied.has(tile):
					overlap += 1
				occupied[tile] = true
			if building.entrance.x < 0:
				continue
			if building.type == &"house":
				houses += 1
				house_capacity += building.capacity
			else:
				workplaces += 1
				work_slots += building.work_slots
			if not anchors.has(building.settlement_id):
				anchors[building.settlement_id] = building.entrance
		var disconnected := 0
		for building in map.buildings:
			if building.type != &"house" and not building.is_workplace():
				continue
			var anchor: Vector2i = anchors.get(building.settlement_id, Vector2i(-1, -1))
			if (
				building.entrance.x < 0
				or anchor.x < 0
				or not pathfinder.are_connected(anchor, building.entrance)
			):
				disconnected += 1
		_check(disconnected == 0, "fixed seed %d has connected houses/workplaces" % seed_value)
		_check(houses > 0 and workplaces > 0, "fixed seed %d keeps houses/workplaces" % seed_value)
		_check(house_capacity > 0 and work_slots > 0, "fixed seed %d keeps capacities" % seed_value)
		_check(overlap == 0, "fixed seed %d has no building overlap" % seed_value)
		var map_again := WWWorldGenerator.new().generate(config)
		_check(
			_world_signature(map) == _world_signature(map_again),
			"world generation is deterministic for seed %d" % seed_value
		)


func _world_signature(map: WWWorldMap) -> String:
	var parts: Array = []
	for settlement in map.settlements:
		parts.append("S:%s:%s" % [settlement.id, settlement.center])
	for building in map.buildings:
		parts.append("B:%s:%s:%s:%s:%s:%s" % [
			building.type, building.origin, building.size,
			building.capacity, building.work_slots, building.entrance
		])
	parts.sort()
	return "|".join(parts)

func _test_city_walls_and_reachability() -> void:
	var config := WWWorldGenConfig.new(980, Vector2i(128, 96))
	config.use_faction_templates = true
	config.include_optional_factions = true
	config.building_count = 6
	var map := WWWorldGenerator.new().generate(config)
	var city: WWSettlement = null
	var village: WWSettlement = null
	for settlement in map.settlements:
		if settlement.faction_id != 0:
			continue
		if settlement.settlement_type == &"city":
			city = settlement
		elif settlement.settlement_type == &"village" and village == null:
			village = settlement
	_check(city != null and village != null, "city wall test has settlements")
	if city != null:
		var walls := 0
		var gates := 0
		var gate_tile := Vector2i(-1, -1)
		var gate_origins: Array = []
		var wall_tiles := {}
		var wall_min := Vector2i(map.size)
		var wall_max := Vector2i(-1, -1)
		for building in map.buildings:
			if building.settlement_id != city.id:
				continue
			if building.type == &"wall":
				walls += 1
				wall_tiles[building.origin] = true
				wall_min.x = mini(wall_min.x, building.origin.x)
				wall_min.y = mini(wall_min.y, building.origin.y)
				wall_max.x = maxi(wall_max.x, building.origin.x)
				wall_max.y = maxi(wall_max.y, building.origin.y)
			elif building.type == &"gate":
				gates += 1
				gate_origins.append(building.origin)
				wall_tiles[building.origin] = true
				if gate_tile.x < 0 and map.is_walkable_tile(
					building.origin.x, building.origin.y
				):
					gate_tile = building.origin
		_check(walls > 10, "the city has an enclosing wall")
		_check(gates > 0, "the city wall has gates")
		_check(gate_tile.x >= 0, "city gates are walkable")
		var all_gates_walkable := true
		for building in map.buildings:
			if building.type == &"gate" and not map.is_walkable_tile(
				building.origin.x, building.origin.y
			):
				all_gates_walkable = false
		_check(all_gates_walkable, "no gate is placed on water")
		var gates_separated := true
		for i in gate_origins.size():
			for j in range(i + 1, gate_origins.size()):
				var a: Vector2i = gate_origins[i]
				var b: Vector2i = gate_origins[j]
				if maxi(absi(a.x - b.x), absi(a.y - b.y)) <= 1:
					gates_separated = false
		_check(gates_separated, "two gates are never directly adjacent")

		var visited := {}
		if gate_tile.x >= 0:
			var queue := [gate_tile]
			visited[gate_tile] = true
			while not queue.is_empty():
				var tile: Vector2i = queue.pop_back()
				for direction in [
					Vector2i(1, 0), Vector2i(-1, 0),
					Vector2i(0, 1), Vector2i(0, -1),
				]:
					var next: Vector2i = tile + direction
					if visited.has(next):
						continue
					if not map.is_walkable_tile(next.x, next.y):
						continue
					visited[next] = true
					queue.append(next)
		var reachable := 0
		var city_houses := 0
		for building in map.buildings:
			if building.type != &"house" or building.settlement_id != city.id:
				continue
			city_houses += 1
			if visited.has(building.entrance):
				reachable += 1
		_check(
			city_houses > 0 and reachable == city_houses,
			"all city houses are reachable through gates"
		)
		var has_temple := false
		var cemetery_outside := false
		var house_in_wall := false
		for building in map.buildings:
			if building.type == &"house" and building.settlement_id == city.id:
				for footprint in building.get_footprint():
					if wall_tiles.has(footprint):
						house_in_wall = true
						break
			if building.type == &"temple" and building.settlement_id == city.id:
				has_temple = true
			if building.type == &"cemetery" and building.settlement_id == city.id:
				var center := Vector2(building.origin) + Vector2(building.size) * 0.5
				if (
					center.x < float(wall_min.x)
					or center.y < float(wall_min.y)
					or center.x > float(wall_max.x)
					or center.y > float(wall_max.y)
				):
					cemetery_outside = true
		_check(has_temple, "the city contains a temple")
		_check(not house_in_wall, "houses never overlap the city wall")
		_check(cemetery_outside, "the cemetery lies outside the city wall")

		var structures_separate := true
		for index in city.building_ids:
			if map.buildings[int(index)].structure:
				structures_separate = false
		for index in city.structure_ids:
			if not map.buildings[int(index)].structure:
				structures_separate = false
		_check(structures_separate, "walls and gates are structures, not buildings")

		var cemetery: WWBuilding = null
		for building in map.buildings:
			if building.type == &"cemetery" and building.settlement_id == city.id:
				cemetery = building
				break
		if cemetery != null:
			var capacity_before := cemetery.grave_capacity()
			for _i in 12:
				cemetery.add_grave()
			_check(
				cemetery.grave_capacity() > capacity_before,
				"cemeteries grow with individual graves and crypts"
			)
			var occupied := cemetery.grave_count
			cemetery.take_grave()
			_check(cemetery.grave_count == occupied - 1, "individual graves can be consumed")

	if village != null:
		var watchtowers := 0
		for building in map.buildings:
			if (
				building.type == &"watchtower"
				and village.center.distance_to(
					Vector2(building.origin) + Vector2(building.size) * 0.5
				) <= village.radius + 2.0
			):
				watchtowers += 1
		_check(watchtowers > 0, "villages receive a watchtower instead of walls")


func _test_large_balance_setup() -> void:
	var config := WWWorldGenConfig.new(979, Vector2i(128, 96))
	config.use_faction_templates = true
	config.include_optional_factions = true
	config.building_count = 8
	config.job_slots_multiplier = 3.0
	config.house_capacity_multiplier = 2.0
	var map := WWWorldGenerator.new().generate(config)
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(979)
	var beings := WWBeingSystem.new(map, pathfinder)
	var economy := WWEconomySystem.new(beings)
	beings.economy = economy
	sim.add_system(beings)
	sim.add_system(economy)
	beings.spawn_random(200, sim)
	beings.assign_life(sim)

	var human_settlements := 0
	var markets := 0
	var fields := 0
	for settlement in map.settlements:
		if settlement.faction_id < 2:
			human_settlements += 1
	for building in map.buildings:
		if building.type == &"market":
			markets += 1
		elif building.type == &"field":
			fields += 1
	_check(markets >= human_settlements, "every human settlement has a local market")
	_check(fields > 0, "large settlements provide food fields")

	var employed := 0
	var local_carriers := 0
	for being in beings.beings:
		if being.alive and being.job not in [&"unemployed", &"beggar"]:
			employed += 1
		if being.job == &"carrier" and being.settlement_id >= 0:
			local_carriers += 1
	_check(employed > 100, "scaled workplaces provide many jobs")
	_check(local_carriers >= human_settlements, "settlements receive local carriers")


func _test_caravans() -> void:
	var config := WWWorldGenConfig.new(981, Vector2i(128, 96))
	config.settlement_count = 6
	config.building_count = 6
	var map := WWWorldGenerator.new().generate(config)
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(981)
	sim.event_driven = true
	var caravans := WWCaravanSystem.new(map, pathfinder)
	sim.add_system(caravans)
	sim.advance_to(sim.clock.tick_index)

	caravans.dispatch(sim)
	_check(caravans.caravans.size() > 0, "trade caravans are dispatched")
	if caravans.caravans.is_empty():
		return
	var caravan: WWTradeCaravan = caravans.caravans[0]
	var source_before: int = map.buildings[caravan.from_building].get_stock(caravan.good)
	var target_before: int = map.buildings[caravan.to_building].get_stock(caravan.good)
	var max_end := caravan.end_time
	for other in caravans.caravans:
		max_end = maxi(max_end, other.end_time)
	sim.advance_to(max_end)
	_check(
		map.buildings[caravan.to_building].get_stock(caravan.good)
		> target_before,
		"caravans deliver goods to their destination"
	)
	var still_present := false
	for current in caravans.caravans:
		if current.id == caravan.id:
			still_present = true
	_check(not still_present, "arrived caravans are removed")


func _test_b4_foreign_trade() -> void:
	var map := _make_blank_map(Vector2i(64, 48))
	var city_a := WWSettlement.new()
	city_a.center = Vector2(16, 16)
	city_a.settlement_type = &"city"
	city_a.faction_id = 0
	map.add_settlement(city_a)
	var city_b := WWSettlement.new()
	city_b.center = Vector2(48, 16)
	city_b.settlement_type = &"city"
	city_b.faction_id = 1
	map.add_settlement(city_b)
	var market_a := WWBuilding.new(
		&"market", Vector2i(12, 12), Vector2i(2, 2), Color.WHITE, 0, 0, &"shopkeeper",
		{WWGoods.FOOD: 40}
	)
	market_a.settlement_id = city_a.id
	market_a.entrance = Vector2i(11, 13)
	map.add_building(market_a)
	var market_b := WWBuilding.new(
		&"market", Vector2i(50, 12), Vector2i(2, 2), Color.WHITE, 0, 0, &"shopkeeper",
		{WWGoods.FOOD: 10}
	)
	market_b.settlement_id = city_b.id
	market_b.entrance = Vector2i(49, 13)
	map.add_building(market_b)

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(985)
	sim.event_driven = true
	var caravans := WWCaravanSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	caravans.faction_system = factions
	sim.add_system(caravans)
	sim.add_system(factions)
	sim.advance_to(sim.clock.tick_index)
	factions.set_relation(0, 1, &"trade")
	caravans.dispatch(sim)
	var foreign := 0
	for caravan in caravans.caravans:
		if caravan.foreign:
			foreign += 1
	_check(foreign > 0, "trade pacts produce foreign caravans")
	if foreign > 0:
		var foreign_caravan: WWTradeCaravan = null
		for caravan in caravans.caravans:
			if caravan.foreign:
				foreign_caravan = caravan
				break
		var target_before := market_b.get_stock(WWGoods.FOOD)
		sim.advance_to(foreign_caravan.end_time)
		_check(
			market_b.get_stock(WWGoods.FOOD) > target_before,
			"foreign caravans physically deliver goods"
		)

	caravans.caravans.clear()
	factions.set_relation(0, 1, &"embargo")
	caravans.dispatch(sim)
	foreign = 0
	for caravan in caravans.caravans:
		if caravan.foreign:
			foreign += 1
	_check(foreign == 0, "embargo stops foreign caravans")


func _test_road_graph_routing() -> void:
	var config := WWWorldGenConfig.new(976, Vector2i(128, 96))
	config.settlement_count = 6
	config.building_count = 6
	var map := WWWorldGenerator.new().generate(config)
	var pathfinder := WWPathfinder.new(map)
	var graph := WWRoadGraph.new(map)
	var city: WWSettlement = null
	var village: WWSettlement = null
	for settlement in map.settlements:
		if settlement.settlement_type == &"city" and settlement.faction_id == 0:
			city = settlement
		elif settlement.settlement_type == &"village" and settlement.faction_id == 0:
			village = settlement
	_check(city != null and village != null, "road test has city and village")
	if city != null and village != null:
		var city_point := Vector2i(city.center)
		var village_point := Vector2i(village.center)
		for tile in city.poi_tiles:
			if map.is_road(tile.x, tile.y):
				city_point = tile
				break
		for tile in village.poi_tiles:
			if map.is_road(tile.x, tile.y):
				village_point = tile
				break
		var route := graph.find_route(
			map.tile_center(city_point), map.tile_center(village_point), pathfinder
		)
		_check(route.size() > 1, "the road graph finds a settlement route")
		var road_points := 0
		for point in route:
			var tile := map.world_to_tile(point)
			if map.is_road(tile.x, tile.y):
				road_points += 1
		_check(road_points > 0, "inter-settlement travel prefers roads")


func _test_local_jobs_and_migration() -> void:
	var config := WWWorldGenConfig.new(977, Vector2i(128, 96))
	config.settlement_count = 6
	config.building_count = 6
	var map := WWWorldGenerator.new().generate(config)
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(977)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(30, sim)
	system.assign_life(sim)

	var local_jobs := 0
	for being in system.beings:
		if not being.alive or being.work_building < 0 or being.settlement_id < 0:
			continue
		var workplace: WWBuilding = map.buildings[being.work_building]
		if workplace.settlement_id == being.settlement_id:
			local_jobs += 1
	_check(local_jobs > 0, "jobs are assigned within the home settlement")

	var city: WWSettlement = null
	var other: WWSettlement = null
	for settlement in map.settlements:
		if settlement.settlement_type == &"city" and city == null:
			city = settlement
		elif settlement.settlement_type == &"village" and other == null:
			other = settlement
	_check(city != null and other != null, "migration test has settlements")
	if city != null and other != null:
		var free_home := system._free_home_in_settlement(city.id)
		_check(free_home.x >= 0, "the city has free housing")
		var mover: WWBeing = null
		for being in system.beings:
			if being.alive and being.settlement_id == other.id:
				mover = being
				break
		if mover != null and free_home.x >= 0:
			mover.homeless = true
			mover.home_tile = Vector2i(-1, -1)
			system._assign_homeless_to_free_homes()
			_check(
				not mover.homeless and map.get_settlement(mover.settlement_id) != null,
				"homeless citizens migrate into free settlement housing"
			)


func _test_orks() -> void:
	var config := WWWorldGenConfig.new(975, Vector2i(128, 96))
	config.settlement_count = 6
	config.building_count = 6
	config.ork_camp = true
	var map := WWWorldGenerator.new().generate(config)
	var ork_camp: WWSettlement = null
	var spore_beds := 0
	for settlement in map.settlements:
		if settlement.faction_id == 3:
			ork_camp = settlement
	for building in map.buildings:
		if building.type == &"spore_bed":
			spore_beds += 1
	_check(ork_camp != null, "the optional ork camp is generated")
	_check(spore_beds > 0, "the ork camp contains a spore bed")

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(975)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.include_optional_factions = true
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	_check(factions.factions.size() == 3, "optional JSON factions are loaded")
	_check(not factions.get_faction(3).is_empty(), "the ork faction exists")
	if ork_camp != null:
		_check(
			factions.faction_at(Vector2i(ork_camp.center)) == 3,
			"the ork camp has its own territory"
		)
		var spawned := beings.spawn_settlement_population(
			ork_camp.id, 4, &"ork", 3, sim
		)
		_check(spawned == 4, "orks spawn at their camp")
		var parent: WWBeing = null
		for being in beings.beings:
			if being.species_id == &"ork":
				parent = being
				break
		_check(parent != null, "ork citizens use the ork species")
		if parent != null:
			var before := beings.beings.size()
			parent.daily_fertility = 1.0
			parent.birth_cooldown_days = 0
			beings._birth_spore(parent, sim, sim.clock.tick_index)
			_check(beings.beings.size() == before + 1, "spore reproduction creates an ork")
			var child: WWBeing = beings.beings[beings.beings.size() - 1]
			_check(
				child.species_id == &"ork" and child.faction_id == 3,
				"spore offspring inherit species and faction"
			)


func _test_siege() -> void:
	var map := _make_blank_map(Vector2i(64, 64))
	var keep := WWBuilding.new(
		&"keep", Vector2i(20, 20), Vector2i(3, 3), Color(0.36, 0.36, 0.40), 0
	)
	keep.max_health = 2.0
	keep.health = 2.0
	keep.entrance = Vector2i(19, 21)
	map.add_building(keep)
	var wall := WWBuilding.new(
		&"wall", Vector2i(20, 16), Vector2i(3, 1), Color(0.48, 0.47, 0.45), 0
	)
	wall.max_health = 1.0
	wall.health = 1.0
	wall.entrance = Vector2i(19, 17)
	map.add_building(wall)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(971)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(1, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	keep.faction_id = 1
	wall.faction_id = 1
	factions.declare_war(0, 1, sim)
	var soldier: WWBeing = beings.beings[0]
	soldier.soldier_faction = 0
	soldier.faction_id = 0
	soldier.job = &"soldier"
	soldier.attack_damage = 0.1
	soldier.attack_range = 2.5
	soldier.position = map.tile_center(Vector2i(18, 17))
	soldier.prev_position = soldier.position

	_check(
		factions.get_siege_target(0, soldier.position) == wall,
		"walls are the first siege target"
	)
	beings.apply_siege_attack(soldier, sim)
	beings.apply_siege_attack(soldier, sim)
	_check(wall.destroyed, "soldiers can breach a wall")

	soldier.position = map.tile_center(Vector2i(18, 21))
	soldier.prev_position = soldier.position
	beings.apply_siege_attack(soldier, sim)
	beings.apply_siege_attack(soldier, sim)
	beings.apply_siege_attack(soldier, sim)
	_check(keep.destroyed, "a keep can fall to a siege")
	_check(not factions.is_at_war(), "destroying the keep ends the war")


func _test_soldier_combat() -> void:
	var map := _make_world(962, Vector2i(96, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(962)
	sim.clock.set_time_of_day(6, 0)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	factions.declare_war(0, 1, sim)
	var attacker: WWBeing = null
	var defender: WWBeing = null
	for being in beings.beings:
		if not being.alive or being.soldier_faction < 0:
			continue
		if being.soldier_faction == 0 and attacker == null:
			attacker = being
		elif being.soldier_faction == 1 and defender == null:
			defender = being

	_check(attacker != null and defender != null, "soldiers exist for both sides")
	if attacker != null:
		var order: Dictionary = beings._soldier_activity(attacker)
		_check(
			order.get("activity", &"") == &"march",
			"soldiers march toward the front during war"
		)
	if attacker != null and defender != null:
		attacker.position = map.tile_center(Vector2i(48, 32))
		attacker.prev_position = attacker.position
		defender.position = map.tile_center(Vector2i(49, 32))
		defender.prev_position = defender.position
		attacker.health = 1.0
		defender.health = 1.0
		var hits := 0
		for _i in 20:
			if beings.apply_soldier_attack(attacker, sim):
				hits += 1
		_check(hits > 0, "soldiers can attack adjacent enemies")
		_check(not defender.alive, "repeated hits kill a soldier")


func _test_ranged_soldier() -> void:
	var map := _make_blank_map(Vector2i(96, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(970)
	sim.clock.set_time_of_day(6, 0)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)
	factions.declare_war(0, 1, sim)

	var attacker: WWBeing = null
	var defender: WWBeing = null
	for being in beings.beings:
		if not being.alive or being.soldier_faction < 0:
			continue
		if being.soldier_faction == 0 and attacker == null:
			attacker = being
		elif being.soldier_faction == 1 and defender == null:
			defender = being
	_check(attacker != null and defender != null, "ranged test has two soldiers")
	if attacker != null and defender != null:
		for being in beings.beings:
			if being != attacker and being != defender:
				being.position = map.tile_center(Vector2i(1, 1))
				being.prev_position = being.position
		attacker.ranged = true
		attacker.attack_range = 7.0
		attacker.attack_damage = 0.05
		attacker.position = map.tile_center(Vector2i(48, 32))
		attacker.prev_position = attacker.position
		defender.position = map.tile_center(Vector2i(53, 32))
		defender.prev_position = defender.position
		defender.health = 1.0
		var before := defender.health
		_check(beings.apply_soldier_attack(attacker, sim), "archers can shoot at range")
		_check(defender.health < before, "ranged attacks deal damage")

		defender.position = map.tile_center(Vector2i(57, 32))
		defender.prev_position = defender.position
		_check(
			not beings.apply_soldier_attack(attacker, sim),
			"archers cannot hit beyond their range"
		)


func _test_soldier_front_targets() -> void:
	var map := _make_blank_map(Vector2i(96, 64))
	var sim := WWWorldSim.new(963)
	var factions := WWFactionSystem.new(map)
	factions.on_start(sim)
	factions.declare_war(0, 1)

	var west := factions.war_target(0, map.tile_center(Vector2i(10, 10)))
	var east := factions.war_target(1, map.tile_center(Vector2i(10, 10)))
	_check(factions.war_rally_y == 32, "soldiers rally at the middle of the border")
	_check(
		west.x >= 0 and east.x >= 0 and map.is_walkable_tile(west.x, west.y)
		and map.is_walkable_tile(east.x, east.y),
		"front targets are walkable"
	)
	_check(east.x > west.x, "soldiers target opposite sides of the front")

	var slot_a := factions.war_target(0, map.tile_center(Vector2i(10, 10)), 1)
	var slot_b := factions.war_target(0, map.tile_center(Vector2i(10, 10)), 2)
	_check(slot_a != slot_b, "soldiers hold distinct formation slots")
	var morale := float(factions.get_faction(0)["morale"])
	factions.on_soldier_lost(0, sim)
	_check(
		float(factions.get_faction(0)["morale"]) < morale
		and float(factions.get_faction(0)["war_exhaustion"]) > 0.0,
		"losses increase war exhaustion and lower morale"
	)


func _test_soldier_battle_integration() -> void:
	var map := _make_world(964, Vector2i(96, 64))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(964)
	sim.clock.set_time_of_day(6, 0)
	var beings := WWBeingSystem.new(map, pathfinder)
	var factions := WWFactionSystem.new(map)
	factions.set_being_system(beings)
	sim.add_system(beings)
	sim.add_system(factions)
	beings.spawn_random(20, sim)
	beings.assign_life(sim)
	sim.event_driven = true
	sim.advance_to(sim.clock.tick_index)

	factions.declare_war(0, 1, sim)
	var before := factions.soldier_count(0) + factions.soldier_count(1)

	sim.advance_to(12 * 3600)
	var damaged := false
	for being in beings.beings:
		if being.alive and being.soldier_faction >= 0 and being.health < 0.999:
			damaged = true
	var after := factions.soldier_count(0) + factions.soldier_count(1)
	_check(
		damaged or after < before,
		"soldiers fight when they meet at the front"
	)


func _test_demographics_birth() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var house := WWBuilding.new(
		&"house", Vector2i(8, 8), Vector2i(2, 2), Color(0.7, 0.5, 0.35), 4
	)
	map.add_building(house)
	house.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(840)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(2, sim)
	system.assign_life(sim)

	var mother: WWBeing = system.beings[0]
	var father: WWBeing = system.beings[1]
	mother.sex = &"female"
	father.sex = &"male"
	mother.age_days = 25 * 365
	father.age_days = 30 * 365
	mother.home_tile = house.entrance
	father.home_tile = house.entrance
	mother.homeless = false
	father.homeless = false
	mother.partner_id = father.id
	father.partner_id = mother.id
	mother.pregnant = true
	mother.pregnancy_days = 279
	system.set_home_food(house.entrance, 6)

	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	var before := system.beings.size()
	sim.step_ticks(18 * 3600)

	_check(system.births_total >= 1, "pregnancy produces a birth")
	_check(system.beings.size() > before, "a child is added")


func _test_demographics_death() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var cemetery := WWBuilding.new(
		&"cemetery", Vector2i(6, 6), Vector2i(3, 2), Color(0.4, 0.42, 0.4), 0, 0, &"", {}
	)
	map.add_building(cemetery)
	cemetery.entrance = Vector2i(9, 7)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(841)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.age_days = 110 * 365
	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	sim.step_ticks(18 * 3600)

	_check(not being.alive, "very old beings die")
	_check(system.deaths_total >= 1, "death is counted")
	_check(cemetery.grave_count == 1, "a grave is created")


func _test_couples_stay_together() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var house := WWBuilding.new(
		&"house", Vector2i(8, 8), Vector2i(2, 2), Color(0.7, 0.5, 0.35), 4
	)
	map.add_building(house)
	house.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(842)
	var system := WWBeingSystem.new(map, pathfinder)
	sim.add_system(system)
	system.spawn_random(2, sim)
	system.assign_life(sim)

	var a: WWBeing = system.beings[0]
	var b: WWBeing = system.beings[1]
	a.sex = &"female"
	b.sex = &"male"
	a.age_days = 25 * 365
	b.age_days = 30 * 365
	a.home_tile = house.entrance
	b.home_tile = house.entrance
	a.homeless = false
	b.homeless = false
	a.partner_id = b.id
	b.partner_id = a.id
	a.divorce_cooldown_days = 999
	b.divorce_cooldown_days = 999
	a.pregnancy_days = 0

	sim.event_driven = true
	sim.clock.set_time_of_day(6, 0)
	sim.step_ticks(18 * 3600)

	_check(a.partner_id == b.id and b.partner_id == a.id, "couples stay together across days")


func _test_map_persistence() -> void:
	var map_a := _make_world(900, Vector2i(64, 48))
	map_a.add_wear(5, 5, 30.0)
	map_a.set_road(6, 6, true)
	if not map_a.buildings.is_empty():
		map_a.buildings[0].add_stock(WWGoods.WOOD, 7)
		map_a.buildings[0].grave_count = 3

	var map_b := WWWorldMap.new()
	map_b.setup(map_a.size)
	map_b.set_state(map_a.get_state())
	_check(
		JSON.stringify(map_a.get_state()) == JSON.stringify(map_b.get_state()),
		"map state roundtrips"
	)

	var path_a := WWPathfinder.new(map_a)
	var sim_a := WWWorldSim.new(901)
	var world_a := WWWorldSystem.new(map_a)
	var sys_a := WWBeingSystem.new(map_a, path_a)
	sim_a.add_system(world_a)
	sim_a.add_system(sys_a)
	sys_a.spawn_random(5, sim_a)
	sys_a.assign_life(sim_a)
	sim_a.step_ticks(100)
	map_a.add_wear(7, 7, 20.0)
	var saved := WWSaveManager.to_json_string(sim_a)

	var map_c := WWWorldMap.new()
	map_c.setup(map_a.size)
	var sim_c := WWWorldSim.new(1)
	var world_c := WWWorldSystem.new(map_c)
	var sys_c := WWBeingSystem.new(map_c, WWPathfinder.new(map_c))
	sim_c.add_system(world_c)
	sim_c.add_system(sys_c)
	var err := WWSaveManager.from_json_string(saved, sim_c)
	_check(err == OK, "full world save parses")
	_check(
		JSON.stringify(sim_c.snapshot()) == JSON.stringify(sim_a.snapshot()),
		"full world snapshot roundtrips"
	)

	var keyframe := sim_a.snapshot()
	sim_a.step_ticks(100)
	sim_a.restore(keyframe)
	_check(
		JSON.stringify(sim_a.snapshot()) == JSON.stringify(keyframe),
		"keyframe restores exact state"
	)


func _test_fast_forward() -> void:
	var map := _make_world(850, Vector2i(64, 48))
	var pathfinder := WWPathfinder.new(map)
	var sim := WWWorldSim.new(850)
	sim.clock.set_time_of_day(6, 0)
	var system := WWBeingSystem.new(map, pathfinder)
	var economy := WWEconomySystem.new(system)
	system.economy = economy
	sim.add_system(system)
	sim.add_system(economy)
	sim.add_system(WWRoadSystem.new(map, pathfinder))
	sim.add_system(WWNatureSystem.new(map))
	sim.add_system(WWFarmingSystem.new(map))
	system.spawn_random(20, sim)
	system.assign_life(sim)

	sim.event_driven = true
	sim.fast_forward = true
	sim.advance_to(sim.clock.tick_index)
	var start := sim.clock.tick_index
	var started := Time.get_ticks_msec()
	sim.step_ticks(30 * 86400)
	var elapsed := Time.get_ticks_msec() - started

	_check(sim.get_tick() == start + 30 * 86400, "fast-forward reaches the target time")
	_check(elapsed < 60000, "fast-forward runs in reasonable time")
	_check(system.births_total >= 0 and system.deaths_total >= 0, "lifetime events stay valid")


func _test_roads_heal_over_two_days() -> void:
	var map := _make_blank_map(Vector2i(8, 8))
	var tile := Vector2i(4, 4)
	for _i in int(WWWorldMap.ROAD_WEAR_THRESHOLD):
		map.add_wear(tile.x, tile.y, 1.0)
	_check(map.is_road(tile.x, tile.y), "path exists before healing test")

	var sim := WWWorldSim.new(1)
	sim.add_system(WWRoadSystem.new(map, WWPathfinder.new(map)))
	sim.step_ticks(2 * WWClock.SECONDS_PER_DAY)
	_check(not map.is_road(tile.x, tile.y), "trodden paths heal within two unused days")


func _test_construction_creates_house() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var storage := WWBuilding.new(
		&"storage",
		Vector2i(4, 4),
		Vector2i(2, 2),
		Color(0.55, 0.50, 0.40),
		0,
		0,
		&"",
		{WWGoods.WOOD: 20, WWGoods.STONE: 10}
	)
	map.add_building(storage)
	storage.entrance = Vector2i(6, 5)

	var site := WWBuilding.new(
		&"construction",
		Vector2i(8, 8),
		Vector2i(2, 2),
		Color(0.55, 0.50, 0.42),
		0,
		0,
		&"",
		{WWGoods.WOOD: 4, WWGoods.STONE: 2}
	)
	site.build_wood = 4
	site.build_stone = 2
	site.build_time = 1
	site.build_capacity = 4
	map.add_building(site)
	site.entrance = Vector2i(10, 9)
	map.rebuild_spawn_points()

	var sim := WWWorldSim.new(555)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"builder"
	being.work_building = -1
	being.work_tile = Vector2i(-1, -1)
	being.build_site = 1
	being.homeless = true
	being.position = map.tile_center(site.entrance)
	being.prev_position = being.position
	being.clear_path()
	sim.clock.set_time_of_day(12, 0)

	sim.step_ticks(1)
	_check(site.type == &"house", "builder completes a construction site")
	_check(site.capacity == 4, "completed house gets its capacity")
	_check(not being.homeless, "homeless being is rehoused in the new house")


func _test_settlement_planner() -> void:
	var map := _make_blank_map(Vector2i(24, 24))
	var storage := WWBuilding.new(
		&"storage",
		Vector2i(4, 4),
		Vector2i(2, 2),
		Color(0.55, 0.50, 0.40),
		0,
		0,
		&"",
		{WWGoods.WOOD: 20, WWGoods.STONE: 10}
	)
	map.add_building(storage)
	storage.entrance = Vector2i(6, 5)
	map.rebuild_spawn_points()

	var sim := WWWorldSim.new(556)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	sim.add_system(system)
	system.spawn_random(1, sim)
	system.assign_life(sim)

	var being: WWBeing = system.beings[0]
	being.idle_ticks = 0
	being.job = &"builder"
	being.homeless = true
	sim.clock.set_time_of_day(12, 0)

	sim.step_ticks(WWBeingSystem.PLANNER_INTERVAL)
	var found := false
	for building in map.buildings:
		if building.type == &"construction":
			found = true
			break
	_check(found, "settlement planner starts a construction site for homeless beings")


func _test_being_world_determinism() -> void:
	var map_a := _make_world(555, Vector2i(64, 48))
	var map_b := _make_world(555, Vector2i(64, 48))
	var sim_a := WWWorldSim.new(555)
	var sim_b := WWWorldSim.new(555)
	var system_a := WWBeingSystem.new(map_a, WWPathfinder.new(map_a))
	var system_b := WWBeingSystem.new(map_b, WWPathfinder.new(map_b))
	sim_a.add_system(system_a)
	sim_b.add_system(system_b)
	system_a.spawn_random(5, sim_a)
	system_b.spawn_random(5, sim_b)
	system_a.assign_life(sim_a)
	system_b.assign_life(sim_b)
	sim_a.clock.advance_ticks(12 * 3600)
	sim_b.clock.advance_ticks(12 * 3600)
	sim_a.step_ticks(300)
	sim_b.step_ticks(300)
	_check(
		JSON.stringify(sim_a.snapshot()) == JSON.stringify(sim_b.snapshot()),
		"being simulation is deterministic"
	)


func _test_being_save_load() -> void:
	var path := "user://ww_beings_save.json"
	var map_a := _make_world(888, Vector2i(64, 48))
	var sim_a := WWWorldSim.new(888)
	var system_a := WWBeingSystem.new(map_a, WWPathfinder.new(map_a))
	sim_a.add_system(system_a)
	system_a.spawn_random(3, sim_a)
	system_a.assign_life(sim_a)
	sim_a.clock.advance_ticks(12 * 3600)
	sim_a.step_ticks(120)
	var before := JSON.stringify(sim_a.snapshot())
	_check(WWSaveManager.save_to_file(path, sim_a) == OK, "being save writes to disk")

	var map_b := _make_world(888, Vector2i(64, 48))
	var sim_b := WWWorldSim.new(1)
	var system_b := WWBeingSystem.new(map_b, WWPathfinder.new(map_b))
	sim_b.add_system(system_b)
	_check(WWSaveManager.load_from_file(path, sim_b) == OK, "being save loads from disk")
	_check(JSON.stringify(sim_b.snapshot()) == before, "loaded beings match saved snapshot")
	_check(
		system_b._find_food_source(system_b.beings[0]) == system_a._find_food_source(system_a.beings[0]),
		"food source index survives save/load"
	)
	_check(
		system_b._find_source_for_good(WWGoods.FOOD, -1, -1, -1) == system_a._find_source_for_good(WWGoods.FOOD, -1, -1, -1),
		"transport source index survives save/load"
	)

	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))



func _check(condition: bool, message: String) -> void:
	_checks += 1
	if condition:
		print("ok   - " + message)
	else:
		_failures += 1
		printerr("FAIL - " + message)


class EventRecorder extends RefCounted:
	var kinds: Array = []
	var last_advance := -1

	func handle_event(_world, event: Dictionary) -> void:
		kinds.append(event["kind"])

	func on_advance(_world, target: int) -> void:
		last_advance = target

	func get_state() -> Dictionary:
		return {"kinds": kinds.duplicate(), "last_advance": last_advance}

	func set_state(state: Dictionary) -> void:
		kinds = state.get("kinds", []).duplicate()
		last_advance = int(state.get("last_advance", -1))


class CounterSystem extends RefCounted:
	var total: int = 0

	func tick(world) -> void:
		total += world.rng.randi_range(0, 9)

	func get_state() -> Dictionary:
		return {"total": total}

	func set_state(state: Dictionary) -> void:
		total = int(state.get("total", 0))
