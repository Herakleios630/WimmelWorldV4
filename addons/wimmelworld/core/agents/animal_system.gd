class_name WWAnimalSystem
extends WWSystem

## Wild and livestock animals. Animals are event-driven like beings: wild
## animals wander to walkable spots, livestock stay near a farm and produce
## food daily. At high speed the renderer hides them (simulation continues).

const EVENT_WANDER := &"animal_wander"
const EVENT_ARRIVE := &"animal_arrive"
const EVENT_DAY := &"animal_day"
const SPACE_PER_ANIMAL := {
	&"rabbit": 70.0,
	&"deer": 180.0,
	&"wolf": 700.0,
}

const SPECIES := {
	&"deer": {
		"speed": 1.5, "lifespan_days": 1800.0, "color": Color(0.55, 0.35, 0.20),
		"size": 1.2, "livestock": false, "prey": true, "predator": false,
		"food_per_day": 0, "meat_yield": 8, "repro_chance": 0.04, "population_cap": 300,
	},
	&"rabbit": {
		"speed": 1.2, "lifespan_days": 900.0, "color": Color(0.75, 0.65, 0.50),
		"size": 0.7, "livestock": false, "prey": true, "predator": false,
		"food_per_day": 0, "meat_yield": 3, "repro_chance": 0.09, "population_cap": 600,
	},
	&"wolf": {
		"speed": 1.8, "lifespan_days": 2000.0, "color": Color(0.40, 0.40, 0.45),
		"size": 1.1, "livestock": false, "prey": false, "predator": true,
		"food_per_day": 0, "meat_yield": 10, "repro_chance": 0.03, "population_cap": 100,
	},
	&"cow": {
		"speed": 0.8, "lifespan_days": 2000.0, "color": Color(0.85, 0.80, 0.70),
		"size": 1.3, "livestock": true, "prey": false, "predator": false,
		"food_per_day": 3, "meat_yield": 20, "repro_chance": 0.04, "farm_target": 3,
	},
	&"chicken": {
		"speed": 1.0, "lifespan_days": 700.0, "color": Color(0.90, 0.80, 0.45),
		"size": 0.6, "livestock": true, "prey": false, "predator": false,
		"food_per_day": 1, "meat_yield": 4, "repro_chance": 0.10, "farm_target": 5,
	},
	&"pig": {
		"speed": 0.9, "lifespan_days": 1200.0, "color": Color(0.85, 0.55, 0.55),
		"size": 1.1, "livestock": true, "prey": false, "predator": false,
		"food_per_day": 0, "meat_yield": 25, "repro_chance": 0.05, "farm_target": 2,
	},
}

var map: WWWorldMap
var pathfinder: WWPathfinder
var animals: Array = []
var performance_mode := false
var minimum_initial_animals := 0

var _next_id := 1
var _by_id: Dictionary = {}


func _init(p_map: WWWorldMap, p_pathfinder: WWPathfinder) -> void:
	map = p_map
	pathfinder = p_pathfinder


func on_start(world: WWWorldSim) -> void:
	_by_id.clear()
	_next_id = 1

	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"farm" or building.entrance.x < 0:
			continue
		_spawn_livestock(&"cow", 2, i, world, building.entrance)
		_spawn_livestock(&"chicken", 3, i, world, building.entrance)
		_spawn_livestock(&"pig", 2, i, world, building.entrance)

	var area_scale := clampf(float(map.spawn_points.size()) / 8000.0, 0.5, 10.0)
	_spawn_wild(&"deer", maxi(3, int(round(5.0 * area_scale))), world)
	_spawn_wild(&"rabbit", maxi(4, int(round(7.0 * area_scale))), world)
	_spawn_wild(&"wolf", maxi(1, int(round(1.2 * area_scale))), world)
	var missing_animals := maxi(0, minimum_initial_animals - animals.size())
	if missing_animals > 0:
		_spawn_wild(&"rabbit", missing_animals, world)

	for animal in animals:
		_schedule_wander(
			animal, world,
			world.clock.tick_index + world.rng.randi_range(10, 120)
		)

	world.schedule_event(world.clock.tick_index + 86400, EVENT_DAY, {})


func enter_fast_forward(_world: WWWorldSim) -> void:
	for animal in animals:
		animal.event_epoch += 1
		animal.clear_timed_path()


func exit_fast_forward(world: WWWorldSim) -> void:
	for animal in animals:
		if animal.alive:
			_schedule_wander(animal, world, world.clock.tick_index + 10)


func handled_event_kinds() -> Array:
	return [EVENT_WANDER, EVENT_ARRIVE, EVENT_DAY]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	var kind: StringName = event["kind"]
	if world.fast_forward and (kind == EVENT_WANDER or kind == EVENT_ARRIVE):
		return
	if kind == EVENT_WANDER:
		_handle_wander(world, event)
	elif kind == EVENT_ARRIVE:
		_handle_arrive(world, event)
	elif kind == EVENT_DAY:
		_handle_day(world, event)


func on_advance(_world: WWWorldSim, target: int) -> void:
	for animal in animals:
		if animal.alive and not animal.path.is_empty():
			animal.sync_position(target)


func _handle_wander(world: WWWorldSim, event: Dictionary) -> void:
	var animal: WWAnimal = _resolve(event)
	if animal == null or not animal.alive:
		return
	var now := int(event["time"])
	animal.sync_position(now)

	var livestock := _is_livestock(animal)
	var home_tile := map.world_to_tile(animal.home_position)
	if livestock:
		home_tile = _pasture_tile(animal, home_tile)
	var current := map.world_to_tile(animal.position)
	var radius := 7 if livestock else 12
	var previous_context: StringName = pathfinder.debug_context
	pathfinder.debug_context = StringName(
		"animal:" + String(animal.species) + ":wander"
	)
	for _attempt in 10:
		var tile: Vector2i
		if livestock:
			tile = home_tile + Vector2i(
				world.rng.randi_range(-radius, radius),
				world.rng.randi_range(-radius, radius)
			)
			if not map.is_walkable_tile(tile.x, tile.y):
				continue
		else:
			tile = map.spawn_points[
				world.rng.randi_range(0, map.spawn_points.size() - 1)
			]
			if absi(tile.x - home_tile.x) > radius or absi(tile.y - home_tile.y) > radius:
				continue
		if tile == current:
			continue
		var points := pathfinder.find_clear_path(current, tile)
		if points.size() > 1:
			_assign_path(animal, points, now)
			_schedule_event(animal, world, animal.path_end_time, EVENT_ARRIVE)
			pathfinder.debug_context = previous_context
			return
	pathfinder.debug_context = previous_context
	_schedule_wander(animal, world, now + (30 if livestock else 120))


func _pasture_tile(animal: WWAnimal, fallback: Vector2i) -> Vector2i:
	if animal.owner_building < 0 or animal.owner_building >= map.buildings.size():
		return fallback
	var farm: WWBuilding = map.buildings[animal.owner_building]
	var best := fallback
	var best_distance := INF
	for building in map.buildings:
		if building.type != &"field" or building.settlement_id != farm.settlement_id:
			continue
		if building.entrance.x < 0:
			continue
		var distance := farm.origin.distance_squared_to(building.origin)
		if distance < best_distance:
			best_distance = distance
			best = building.entrance
	return best


func _handle_arrive(world: WWWorldSim, event: Dictionary) -> void:
	var animal: WWAnimal = _resolve(event)
	if animal == null or not animal.alive:
		return
	var now := int(event["time"])
	animal.sync_position(now)
	var route := animal.path
	for i in range(0, route.size(), 4):
		var tile := map.world_to_tile(route[i])
		if map.add_wear(tile.x, tile.y, 2.0):
			pathfinder.update_tile(tile)
			world.events.emit_event(&"road_formed", {"x": tile.x, "y": tile.y})
	animal.clear_timed_path()
	_schedule_wander(animal, world, now + world.rng.randi_range(30, 180))


func _handle_day(world: WWWorldSim, event: Dictionary) -> void:
	var now := int(event["time"])
	var snapshot := animals.duplicate()

	for animal in snapshot:
		animal.age_days += 1.0
		var def: Dictionary = SPECIES.get(animal.species, {})
		if animal.age_days > float(def.get("lifespan_days", 1000.0)):
			animal.alive = false
		if not animal.alive:
			continue

		if bool(def.get("prey", false)):
			if (
				animal.age_days >= 365.0
				and _count_species(animal.species, -1) < carrying_capacity(animal.species)
			):
				if world.rng.chance(float(def.get("repro_chance", 0.0))):
					_spawn_child(animal, world)
		elif bool(def.get("predator", false)):
			animal.hunger += 0.3
			var prey := _find_prey(animal)
			if prey != null:
				prey.alive = false
				animal.hunger = 0.0
				animal.days_starving = 0
				world.events.emit_event(&"animal_hunted", {
					"x": prey.position.x,
					"y": prey.position.y,
				})
			else:
				if animal.hunger >= 1.0:
					animal.days_starving += 1
				else:
					animal.days_starving = 0
				if animal.days_starving >= 3:
					animal.alive = false

			var prey_count := (
				_count_species(&"rabbit", -1) + _count_species(&"deer", -1)
			)
			var wolf_count := _count_species(&"wolf", -1)
			if (
				animal.alive
				and animal.hunger < 0.3
				and animal.age_days >= 2.0 * 365.0
				and wolf_count < carrying_capacity(&"wolf")
				and prey_count > wolf_count * 8
			):
				if world.rng.chance(float(def.get("repro_chance", 0.0))):
					_spawn_child(animal, world)
		elif bool(def.get("livestock", false)):
			if animal.owner_building >= 0 and animal.owner_building < map.buildings.size():
				var farm: WWBuilding = map.buildings[animal.owner_building]
				farm.add_stock(WWGoods.FOOD, int(def.get("food_per_day", 0)))
				if animal.age_days >= 365.0 and _count_species_owned(
					animal.species, animal.owner_building
				) < int(def.get("farm_target", 2)):
					if world.rng.chance(float(def.get("repro_chance", 0.0))):
						_spawn_child(animal, world)

	for i in range(animals.size() - 1, -1, -1):
		if not animals[i].alive:
			_by_id.erase(animals[i].id)
			animals.remove_at(i)

	_maybe_reintroduce(world)
	world.schedule_event(now + 86400, EVENT_DAY, {})


func carrying_capacity(species: StringName) -> int:
	var def: Dictionary = SPECIES.get(species, {})
	var hard_cap := int(def.get("population_cap", 40))
	if bool(def.get("livestock", false)):
		return hard_cap
	var space: float = float(SPACE_PER_ANIMAL.get(species, 200.0))
	var habitat := maxi(map.spawn_points.size(), 1)
	return clampi(int(float(habitat) / space), 4, hard_cap)


func species_counts() -> Dictionary:
	var counts := {}
	for species in SPECIES:
		if bool(SPECIES[species].get("livestock", false)):
			continue
		counts[species] = _count_species(species, -1)
	return counts


func livestock_count() -> int:
	var count := 0
	for animal in animals:
		if animal.alive and animal.owner_building >= 0:
			count += 1
	return count


func _maybe_reintroduce(world: WWWorldSim) -> void:
	if _count_species(&"rabbit", -1) <= 0 and world.rng.chance(0.05):
		_spawn_wild(&"rabbit", 2, world)
		world.events.emit_event(&"wildlife_returned", {"species": "rabbit"})
	if _count_species(&"deer", -1) <= 0 and world.rng.chance(0.03):
		_spawn_wild(&"deer", 2, world)
		world.events.emit_event(&"wildlife_returned", {"species": "deer"})
	var prey_count := (
		_count_species(&"rabbit", -1) + _count_species(&"deer", -1)
	)
	if _count_species(&"wolf", -1) <= 0 and prey_count >= 8 and world.rng.chance(0.02):
		_spawn_wild(&"wolf", 1, world)
		world.events.emit_event(&"wildlife_returned", {"species": "wolf"})


func _count_species(species: StringName, owner_filter: int) -> int:
	var count := 0
	for animal in animals:
		if animal.alive and animal.species == species and animal.owner_building == owner_filter:
			count += 1
	return count


func _count_species_owned(species: StringName, owner: int) -> int:
	return _count_species(species, owner)


func _find_prey(wolf: WWAnimal) -> WWAnimal:
	var best: WWAnimal = null
	var best_distance := INF
	for animal in animals:
		if not animal.alive or animal.owner_building >= 0:
			continue
		if animal.species != &"rabbit" and animal.species != &"deer":
			continue
		var d := wolf.position.distance_squared_to(animal.position)
		if d < best_distance:
			best_distance = d
			best = animal
	return best


## Hunter action: cull the nearest wild animal, preferring wolves.
func cull_near(pos: Vector2, radius: float, preferred: StringName = &"") -> int:
	if preferred != &"" and _count_species(preferred, -1) > 2:
		var preferred_best: WWAnimal = null
		var preferred_distance := radius * radius
		for animal in animals:
			if not animal.alive or animal.owner_building >= 0 or animal.species != preferred:
				continue
			var d := pos.distance_squared_to(animal.position)
			if d < preferred_distance:
				preferred_distance = d
				preferred_best = animal
		if preferred_best != null:
			preferred_best.alive = false
			return int(SPECIES.get(preferred_best.species, {}).get("meat_yield", 0))

	var best: WWAnimal = null
	var best_distance := radius * radius

	var wolves := _count_species(&"wolf", -1)
	if wolves > 2:
		for animal in animals:
			if not animal.alive or animal.owner_building >= 0 or animal.species != &"wolf":
				continue
			var d := pos.distance_squared_to(animal.position)
			if d < best_distance:
				best_distance = d
				best = animal

	if best == null:
		var rabbits := _count_species(&"rabbit", -1)
		var deer := _count_species(&"deer", -1)
		for animal in animals:
			if not animal.alive or animal.owner_building >= 0:
				continue
			if animal.species == &"rabbit" and rabbits <= 15:
				continue
			if animal.species == &"deer" and deer <= 8:
				continue
			var d := pos.distance_squared_to(animal.position)
			if d < best_distance:
				best_distance = d
				best = animal

	if best == null:
		return 0
	best.alive = false
	return int(SPECIES.get(best.species, {}).get("meat_yield", 0))


## Butcher action: slaughter one surplus livestock animal.
func slaughter_livestock_near(pos: Vector2, radius: float) -> int:
	var best: WWAnimal = null
	var best_distance := radius * radius
	var owned_counts := {}
	for animal in animals:
		if not animal.alive or animal.owner_building < 0:
			continue
		var key := "%s:%d" % [animal.species, animal.owner_building]
		owned_counts[key] = int(owned_counts.get(key, 0)) + 1

	for animal in animals:
		if not animal.alive or animal.owner_building < 0:
			continue
		var def: Dictionary = SPECIES.get(animal.species, {})
		if not bool(def.get("livestock", false)):
			continue
		var min_count := 2 if animal.species == &"chicken" else 1
		var owned_key := "%s:%d" % [animal.species, animal.owner_building]
		if int(owned_counts.get(owned_key, 0)) <= min_count:
			continue
		var d := pos.distance_squared_to(animal.position)
		if d < best_distance:
			best_distance = d
			best = animal

	if best == null:
		return 0
	best.alive = false
	return int(SPECIES.get(best.species, {}).get("meat_yield", 0))


func _spawn_wild(species: StringName, count: int, world: WWWorldSim) -> void:
	for _i in count:
		if map.spawn_points.is_empty():
			return
		var tile: Vector2i = map.spawn_points[
			world.rng.randi_range(0, map.spawn_points.size() - 1)
		]
		var pos := map.tile_center(tile)
		_create_animal(species, pos, -1, world)


func _spawn_livestock(
	species: StringName, count: int, farm: int, world: WWWorldSim, entrance: Vector2i
) -> void:
	for i in count:
		var offset := Vector2(
			world.rng.randf_range(-1.5, 1.5),
			world.rng.randf_range(-1.0, 1.0)
		)
		_create_animal(species, map.tile_center(entrance) + offset, farm, world)


func _spawn_child(parent: WWAnimal, world: WWWorldSim) -> void:
	var offset := Vector2(
		world.rng.randf_range(-1.0, 1.0),
		world.rng.randf_range(-1.0, 1.0)
	)
	_create_animal(parent.species, parent.position + offset, parent.owner_building, world)


func _create_animal(
	species: StringName, pos: Vector2, owner: int, world: WWWorldSim
) -> void:
	var animal := WWAnimal.new()
	animal.id = _next_id
	_next_id += 1
	animal.species = species
	animal.position = pos
	animal.prev_position = pos
	animal.home_position = pos
	animal.owner_building = owner
	animal.color_seed = world.rng.randi_range(0, 1000000)
	animals.append(animal)
	_by_id[animal.id] = animal


func _assign_path(animal: WWAnimal, points: PackedVector2Array, now: int) -> void:
	var route := PackedVector2Array()
	route.append(animal.position)
	for i in range(1, points.size()):
		route.append(points[i])
	if route.size() < 2:
		return
	var def: Dictionary = SPECIES.get(animal.species, {})
	var speed := float(def.get("speed", 1.0))
	var durations := PackedFloat32Array()
	var total := 0.0
	for i in range(1, route.size()):
		var a := route[i - 1]
		var b: Vector2 = route[i]
		var tile: Vector2i = map.world_to_tile(b)
		var factor := map.get_speed_factor(tile.x, tile.y)
		var duration := a.distance_to(b) / maxf(0.001, speed * factor)
		total += duration
		durations.append(total)
	animal.set_timed_path(route, durations, now)


func _schedule_wander(animal: WWAnimal, world: WWWorldSim, time: int) -> void:
	_schedule_event(animal, world, time, EVENT_WANDER)


func _schedule_event(
	animal: WWAnimal, world: WWWorldSim, time: int, kind: StringName
) -> void:
	animal.event_epoch += 1
	world.schedule_event(maxi(time, world.clock.tick_index), kind, {
		"id": animal.id,
		"epoch": animal.event_epoch,
	})


func _resolve(event: Dictionary) -> WWAnimal:
	var data: Dictionary = event["data"]
	var animal: WWAnimal = _by_id.get(int(data.get("id", -1)))
	if animal == null:
		return null
	if int(data.get("epoch", -1)) != animal.event_epoch:
		return null
	return animal


func _is_livestock(animal: WWAnimal) -> bool:
	return bool(SPECIES.get(animal.species, {}).get("livestock", false))


func _find_building(type: StringName) -> int:
	for i in map.buildings.size():
		if map.buildings[i].type == type:
			return i
	return -1


func get_state() -> Dictionary:
	var list := []
	for animal in animals:
		if animal.alive:
			list.append(animal.get_state())
	return {"next_id": _next_id, "animals": list}


func set_state(state: Dictionary) -> void:
	_next_id = int(state.get("next_id", 1))
	animals.clear()
	_by_id.clear()
	for entry in state.get("animals", []):
		var animal := WWAnimal.new()
		animal.set_state(entry)
		animals.append(animal)
		_by_id[animal.id] = animal
