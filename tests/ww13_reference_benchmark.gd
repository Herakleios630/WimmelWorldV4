extends Node

const SEED := 823
const WORKERS := 100
const TICKS := 600

func _ready() -> void:
	var build_started := Time.get_ticks_usec()
	var map := WWWorldMap.new()
	map.setup(Vector2i(48, 32))
	for x in range(1, 47):
		for y in range(1, 31):
			map.set_walkable(x, y, true)
	var tree_a := WWResourceNode.new(&"tree", 10000, 0.0)
	var tree_b := WWResourceNode.new(&"tree", 10000, 0.0)
	map.add_resource(Vector2i(12, 12), tree_a)
	map.add_resource(Vector2i(34, 12), tree_b)
	var wp_a := WWBuilding.new(&"woodcutter", Vector2i(8, 8), Vector2i(2, 2), Color.GREEN, 0, 50, &"woodcutter")
	var wp_b := WWBuilding.new(&"woodcutter", Vector2i(28, 8), Vector2i(2, 2), Color.GREEN, 0, 50, &"woodcutter")
	wp_a.entrance = Vector2i(10, 9)
	wp_b.entrance = Vector2i(30, 9)
	map.add_building(wp_a)
	map.add_building(wp_b)
	map.rebuild_spawn_points()
	var sim := WWWorldSim.new(SEED)
	var system := WWBeingSystem.new(map, WWPathfinder.new(map))
	system.performance_mode = true
	system.wood_accounting_enabled = OS.get_environment("WW13_ACCOUNTING") == "1"
	sim.add_system(system)
	for i in WORKERS:
		var workplace := wp_a if i < 50 else wp_b
		var being := WWBeing.new()
		being.id = i + 1
		being.activity = &"work"
		being.job = &"woodcutter"
		being.work_building = 0 if i < 50 else 1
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
	var cold_us := Time.get_ticks_usec() - build_started
	var warm_started := Time.get_ticks_usec()
	sim.advance_to(sim.clock.tick_index + TICKS)
	var warm_us := Time.get_ticks_usec() - warm_started
	var active := 0
	var wages := 0
	for being in system.beings:
		if being.alive and being.activity == &"work":
			active += 1
		wages += being.money
	print(
		"WW13_REF seed=", SEED, " workers=", WORKERS, " ticks=", TICKS,
		" cold_us=", cold_us, " warm_us=", warm_us,
		" active=", active, " wood_a=", wp_a.get_stock(WWGoods.WOOD),
		" wood_b=", wp_b.get_stock(WWGoods.WOOD), " wages=", wages,
		" trees=", tree_a.amount + tree_b.amount,
		" events=", sim.total_processed,
		" account_terms=", system.debug_wood_account_terms,
		" contributions=", system.debug_wood_account_contributions
	)
	get_tree().quit()