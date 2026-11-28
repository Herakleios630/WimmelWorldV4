class_name WWNecromancerSystem
extends WWSystem

## The necromancer is a real third faction once the dead grow restless.
## Awakening is event-driven (enough graves + a day check), never a fixed
## ritual timer. After that, undead rise from deaths, war and explicit rituals;
## living politics can counter them with a consecration decree.

const EVENT_NECRO_DAY := &"necro_day"
const EVENT_UNDEAD_TICK := &"undead_tick"

const FIRST_EVENT_DAY := 3
const AWAKEN_GRAVES := 5
const AWAKEN_RAISE := 3
const MAX_UNDEAD := 8
const HUNT_RADIUS := 80.0

var map: WWWorldMap
var faction_system = null
var undead: Array = []
var active := false
var raised_total := 0
var slain_total := 0
var necromancer_position := Vector2.ZERO

var _being_system_ref: WeakRef
var _next_id := 1
var _tick_scheduled := false


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func set_being_system(system) -> void:
	_being_system_ref = weakref(system)
	if system != null:
		system.necromancer_system = self


func get_being_system():
	if _being_system_ref == null:
		return null
	return _being_system_ref.get_ref()


func on_start(world: WWWorldSim) -> void:
	_update_necromancer_position()
	world.schedule_event(
		_next_day_start(world.clock.tick_index), EVENT_NECRO_DAY, {}
	)


func handled_event_kinds() -> Array:
	return [EVENT_NECRO_DAY, EVENT_UNDEAD_TICK]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] == EVENT_NECRO_DAY:
		_necro_day(world)
		world.schedule_event(
			world.clock.tick_index + 86400, EVENT_NECRO_DAY, {}
		)
	elif event["kind"] == EVENT_UNDEAD_TICK:
		_tick_scheduled = false
		if world.fast_forward:
			return
		_tick_undead(world)
		if active:
			_schedule_tick(world)


func resume(world: WWWorldSim) -> void:
	if is_hostile() and not world.fast_forward:
		_schedule_tick(world)


func is_hostile() -> bool:
	if not active or undead.is_empty():
		return false
	if faction_system != null:
		return faction_system.is_undead_war()
	return true


func _necro_day(world: WWWorldSim) -> void:
	_update_necromancer_position()
	if active:
		_schedule_tick(world)
		return
	if world.clock.get_day() < FIRST_EVENT_DAY:
		return
	if _total_graves() >= AWAKEN_GRAVES:
		awaken(world)


func awaken(world: WWWorldSim = null) -> bool:
	if active:
		return false
	active = true
	if faction_system != null and not faction_system.is_undead_active():
		faction_system.awaken_undead(world)
	if world != null:
		world.events.emit_event(&"necromancer_awakened", {})
		raise_undead(world, AWAKEN_RAISE)
	return true


func raise_undead(world: WWWorldSim, count: int = 2) -> int:
	if world == null or world.fast_forward:
		return 0
	var cemetery := _find_cemetery()
	if cemetery == null:
		return 0
	var room := MAX_UNDEAD - undead.size()
	var wanted := mini(mini(count, cemetery.grave_count), room)
	if wanted <= 0:
		return 0
	var amount := 0
	for _i in wanted:
		if cemetery.take_grave():
			amount += 1

	if amount <= 0:
		return 0

	if not active:
		active = true
		if faction_system != null and not faction_system.is_undead_active():
			faction_system.awaken_undead(world)
	if faction_system != null and faction_system.is_undead_active():
		faction_system.declare_undead_war(world)

	_update_necromancer_position()
	var origin := cemetery.entrance
	if origin.x < 0:
		origin = cemetery.origin + cemetery.size / 2
	if faction_system != null and faction_system.crypt_active:
		origin = faction_system.crypt_center
		necromancer_position = map.tile_center(origin)
	for i in amount:
		var tile := _spawn_tile(origin, i)
		var unit := _make_undead(world)
		unit.id = _next_id
		_next_id += 1
		unit.position = map.tile_center(tile)
		unit.prev_position = unit.position
		undead.append(unit)
		raised_total += 1

	_update_faction_army()
	world.events.emit_event(&"undead_raised", {
		"count": amount,
		"x": necromancer_position.x,
		"y": necromancer_position.y,
	})
	_schedule_tick(world)
	return amount


func on_being_died(world: WWWorldSim) -> void:
	if not active or world == null or world.fast_forward:
		return
	if faction_system != null:
		var faction: Dictionary = faction_system.get_faction(2)
		if not faction.is_empty():
			faction["influence"] = minf(
				60.0, float(faction.get("influence", 0.0)) + 1.0
			)
	if undead.size() >= MAX_UNDEAD:
		return
	if _total_graves() <= 0:
		return
	if undead.is_empty() or world.rng.chance(0.55):
		raise_undead(world, 1)


func consecrate(world: WWWorldSim, count: int = 2) -> int:
	var cemetery := _find_cemetery()
	var removed := 0
	if cemetery != null and cemetery.grave_count > 0:
		for _i in count:
			if cemetery.take_grave():
				removed += 1
	var destroyed := 0
	if not undead.is_empty():
		kill_undead(undead[0], world)
		destroyed = 1
	if world != null and (removed > 0 or destroyed > 0):
		world.events.emit_event(&"graves_consecrated", {
			"graves": removed,
			"undead": destroyed,
		})
	return removed + destroyed


func nearest_undead(pos: Vector2, radius: float) -> WWUndead:
	var best: WWUndead = null
	var best_distance := radius * radius
	for unit in undead:
		var distance := pos.distance_squared_to(unit.position)
		if distance < best_distance:
			best_distance = distance
			best = unit
	return best


func has_threat_near(pos: Vector2, radius: float) -> bool:
	return is_hostile() and nearest_undead(pos, radius) != null


func kill_undead(unit: WWUndead, world: WWWorldSim) -> void:
	var index := undead.find(unit)
	if index < 0:
		return
	undead.remove_at(index)
	slain_total += 1
	_update_faction_army()
	if world != null:
		world.events.emit_event(&"undead_slain", {
			"x": unit.position.x,
			"y": unit.position.y,
		})
	if undead.is_empty():
		_tick_scheduled = false
		if faction_system != null:
			faction_system.make_peace_with_undead(world)


func _schedule_tick(world: WWWorldSim) -> void:
	if _tick_scheduled or not is_hostile() or world.fast_forward:
		return
	_tick_scheduled = true
	world.schedule_event(world.clock.tick_index + 1, EVENT_UNDEAD_TICK, {})


func _tick_undead(world: WWWorldSim) -> void:
	if not is_hostile():
		return
	var snapshot := undead.duplicate()
	for unit in snapshot:
		if not undead.has(unit):
			continue
		var target := _nearest_living(unit.position, HUNT_RADIUS)
		if target == null:
			continue
		unit.target = map.world_to_tile(target.position)
		if unit.position.distance_to(target.position) <= unit.attack_range:
			target.health = maxf(0.0, target.health - unit.damage)
			world.events.emit_event(&"undead_hit", {
				"x": target.position.x,
				"y": target.position.y,
				"health": target.health,
			})
			if target.health <= 0.0:
				var beings = get_being_system()
				if beings != null:
					beings._kill_being(target, world)
			continue
		_move_undead(unit, target.position)


func _move_undead(unit: WWUndead, destination: Vector2) -> void:
	var step := unit.position.move_toward(destination, unit.speed)
	if map.is_walkable_tile(
		map.world_to_tile(step).x, map.world_to_tile(step).y
	):
		unit.prev_position = unit.position
		unit.position = step
		return
	var x_step := Vector2(step.x, unit.position.y)
	if map.is_walkable_tile(
		map.world_to_tile(x_step).x, map.world_to_tile(x_step).y
	):
		unit.prev_position = unit.position
		unit.position = x_step
		return
	var y_step := Vector2(unit.position.x, step.y)
	if map.is_walkable_tile(
		map.world_to_tile(y_step).x, map.world_to_tile(y_step).y
	):
		unit.prev_position = unit.position
		unit.position = y_step


func _nearest_living(pos: Vector2, radius: float) -> WWBeing:
	var beings = get_being_system()
	if beings == null:
		return null
	var best_adult: WWBeing = null
	var best_child: WWBeing = null
	var best_adult_distance := radius * radius
	var best_child_distance := radius * radius
	for being in beings.beings:
		if not being.alive or being.inside:
			continue
		var distance := pos.distance_squared_to(being.position)
		if being.is_adult():
			if distance < best_adult_distance:
				best_adult_distance = distance
				best_adult = being
		elif distance < best_child_distance:
			best_child_distance = distance
			best_child = being
	return best_adult if best_adult != null else best_child


func _make_undead(world: WWWorldSim) -> WWUndead:
	var unit := WWUndead.new()
	var level := 3
	if faction_system != null:
		level = faction_system.crypt_radius
	var roll := world.rng.randf()
	if level >= 5 and roll < 0.12:
		unit.kind = &"wraith"
		unit.max_health = 0.60
		unit.damage = 0.12
		unit.speed = 1.10
		unit.attack_range = 2.0
	elif level >= 4 and roll < 0.28:
		unit.kind = &"bone_archer"
		unit.max_health = 0.35
		unit.damage = 0.05
		unit.speed = 0.90
		unit.ranged = true
		unit.attack_range = 6.0
	elif level >= 4 and roll < 0.55:
		unit.kind = &"ghoul"
		unit.max_health = 0.50
		unit.damage = 0.10
		unit.speed = 1.25
	else:
		unit.kind = &"skeleton"
		unit.max_health = 0.40
		unit.damage = 0.08
		unit.speed = 1.0
	unit.health = unit.max_health
	return unit


func has_lich() -> bool:
	for unit in undead:
		if unit.kind == &"lich":
			return true
	return false


func summon_lich(world: WWWorldSim) -> bool:
	if world == null or world.fast_forward or has_lich():
		return false
	if faction_system == null or not faction_system.crypt_active:
		return false
	if faction_system.crypt_radius < 5:
		return false
	active = true
	faction_system.declare_undead_war(world)
	var unit := WWUndead.new()
	unit.kind = &"lich"
	unit.id = _next_id
	_next_id += 1
	unit.max_health = 2.40
	unit.health = unit.max_health
	unit.damage = 0.16
	unit.speed = 0.75
	unit.ranged = true
	unit.attack_range = 6.0
	unit.position = map.tile_center(faction_system.crypt_center) + Vector2(0.0, 1.0)
	unit.prev_position = unit.position
	undead.append(unit)
	raised_total += 1
	_update_faction_army()
	_schedule_tick(world)
	world.events.emit_event(&"lich_summoned", {
		"x": unit.position.x,
		"y": unit.position.y,
	})
	return true


func _spawn_tile(origin: Vector2i, index: int) -> Vector2i:
	var candidates := []
	var seen := {}
	for radius in range(1, 7):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				var tile := origin + Vector2i(ox, oy)
				if seen.has(tile) or not map.is_walkable_tile(tile.x, tile.y):
					continue
				seen[tile] = true
				if _tile_occupied(tile):
					continue
				candidates.append(tile)
	if candidates.is_empty():
		return origin
	return candidates[index % candidates.size()]


func _tile_occupied(tile: Vector2i) -> bool:
	for unit in undead:
		if map.world_to_tile(unit.position) == tile:
			return true
	return false


func _find_cemetery() -> WWBuilding:
	for building in map.buildings:
		if building.type == &"cemetery":
			return building
	return null


func _total_graves() -> int:
	var total := 0
	for building in map.buildings:
		if building.type == &"cemetery":
			total += building.grave_count
	return total


func _update_necromancer_position() -> void:
	if faction_system != null and faction_system.crypt_active:
		necromancer_position = map.tile_center(faction_system.crypt_center)
		return
	var cemetery := _find_cemetery()
	if cemetery == null:
		return
	var tile := cemetery.entrance
	if tile.x < 0:
		tile = cemetery.origin + cemetery.size / 2
	necromancer_position = map.tile_center(tile)


func _update_faction_army() -> void:
	if faction_system == null:
		return
	var faction: Dictionary = faction_system.get_faction(2)
	if faction.is_empty():
		return
	faction["army"] = minf(
		float(faction.get("max_army", 30.0)), float(undead.size())
	)


func _next_day_start(now: int) -> int:
	return (floori(float(now) / float(WWClock.SECONDS_PER_DAY)) + 1) * WWClock.SECONDS_PER_DAY


func get_state() -> Dictionary:
	var units := []
	for unit in undead:
		units.append(unit.get_state())
	return {
		"undead": units,
		"active": active,
		"raised_total": raised_total,
		"slain_total": slain_total,
		"next_id": _next_id,
		"necromancer_x": necromancer_position.x,
		"necromancer_y": necromancer_position.y,
	}


func set_state(state: Dictionary) -> void:
	undead.clear()
	for raw in state.get("undead", []):
		var unit := WWUndead.new()
		unit.set_state(raw)
		undead.append(unit)
	active = bool(state.get("active", false))
	raised_total = int(state.get("raised_total", 0))
	slain_total = int(state.get("slain_total", 0))
	_next_id = int(state.get("next_id", 1))
	necromancer_position = Vector2(
		float(state.get("necromancer_x", 0.0)),
		float(state.get("necromancer_y", 0.0))
	)
	_tick_scheduled = false
	_update_faction_army()
