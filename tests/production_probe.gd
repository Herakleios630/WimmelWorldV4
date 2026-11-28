extends Node


func _ready() -> void:
	var main = preload("res://demo/main.tscn").instantiate()
	main._large_world = true
	main.production_world = true
	add_child(main)
	await get_tree().process_frame
	main.set_process(false)
	var system = main.being_system
	var extra: int = 10000 - system.beings.size()
	system.spawn_random(extra, main.sim)
	system.assign_life(main.sim)
	main.sim.ensure_started()
	var houses := 0
	var house_capacity := 0
	var workplaces := 0
	var work_slots := 0
	var valid_houses := 0
	for building in main.world.buildings:
		if building.type == &"house":
			houses += 1
			house_capacity += building.capacity
			if building.entrance.x >= 0 and main.world.is_walkable_tile(building.entrance.x, building.entrance.y):
				valid_houses += 1
		if building.is_workplace():
			workplaces += 1
			work_slots += building.work_slots
	var homeless := 0
	var employed := 0
	for being in system.beings:
		if not being.alive:
			continue
		if being.homeless:
			homeless += 1
		if being.job not in [&"unemployed", &"beggar"]:
			employed += 1
	print(
		"PRODUCTION alive=", system.beings.size(),
		" houses=", houses, " valid_houses=", valid_houses,
		" house_capacity=", house_capacity,
		" workplaces=", workplaces, " work_slots=", work_slots,
		" employed=", employed, " homeless=", homeless,
		" animals=", main.animal_system.animals.size(),
		" jobs_rejected=", system.debug_jobs_rejected_unreachable,
		" build_size=", main.world.size
	)
	main.queue_free()
	get_tree().quit()
