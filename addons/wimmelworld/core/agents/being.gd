class_name WWBeing
extends RefCounted

## A single intelligent individual. M1 only knows movement; needs, traits,
## schedules and relationships are added in later milestones.

var id: int = 0
var position := Vector2.ZERO
var prev_position := Vector2.ZERO
var speed: float = 1.2
var path := PackedVector2Array()
var path_index: int = 0
var target_tile := Vector2i(-1, -1)
var idle_ticks: int = 0
var facing: int = 1
var travelled: float = 0.0
var color_seed: int = 0
var home_tile := Vector2i(-1, -1)
var job: StringName = &"unemployed"
var work_tile := Vector2i(-1, -1)
var work_progress: int = 0
var activity: StringName = &"wander"
var homeless: bool = false
var inside: bool = false
var money: int = 5
var work_building: int = -1
var haul_from: int = -1
var haul_to: int = -1
var haul_good: StringName = &""
var haul_amount: int = 0
var carrying: int = 0
var build_site: int = -1
var needs := {"hunger": 0.0, "energy": 1.0}

# Event-driven state.
var needs_time: int = 0
var hunger_rate: float = 1.0 / 21600.0
var energy_rate: float = -1.0 / 57600.0
var path_start_time: int = 0
var path_end_time: int = 0
var path_durations := PackedFloat32Array()
var path_total_time: float = 0.0
var event_epoch: int = 0
var last_work_time: int = -1
var last_build_time: int = -1
var work_seconds: float = 0.0
var wage_seconds: float = 0.0
var force_reevaluate: bool = false
var last_hunt_time: int = -1
var last_slaughter_time: int = -1
var last_schedule_source: StringName = &""

var sex: StringName = &"female"
var age_days: int = 20 * 365
var alive: bool = true
var partner_id: int = -1
var parent_ids: Array = []
var pregnant: bool = false
var pregnancy_days: int = 0
var birth_cooldown_days: int = 0
var divorce_cooldown_days: int = 0
var faction_id: int = 0
var settlement_id: int = -1
var travel_origin: int = -1
var travel_destination: int = -1
var travel_return_at: int = 0
var species_id: StringName = &"human"
var adult_age_days: int = 16 * 365
var elder_age_days: int = 60 * 365
var max_age_days: int = 100 * 365
var gestation_days: int = 280
var daily_fertility: float = 0.002
var birth_cooldown_default: int = 180
var reproduction_mode: StringName = &"sexual"
var spore_cap: int = 0
var trait_ids: Array = []
var trait_modifiers: Dictionary = {}
var soldier_faction: int = -1
var ranged: bool = false
var attack_range: float = 2.5
var attack_damage: float = 0.06
var health: float = 1.0
var last_attack_time: int = -1


func tick_position() -> void:
	prev_position = position


func is_path_done() -> bool:
	return path.is_empty() or path_index >= path.size()


func set_path(points: PackedVector2Array) -> void:
	path = points
	path_index = 0
	if not path.is_empty() and position.distance_to(path[0]) < 0.01:
		path_index = 1
	if not path.is_empty():
		var last := path[path.size() - 1]
		target_tile = Vector2i(floori(last.x), floori(last.y))


func clear_path() -> void:
	path = PackedVector2Array()
	path_index = 0
	target_tile = Vector2i(-1, -1)


func move(delta_seconds: float, speed_factor: float = 1.0) -> void:
	if is_path_done() or speed_factor <= 0.0:
		return

	var remaining := speed * delta_seconds * speed_factor
	while remaining > 0.0 and path_index < path.size():
		var target := path[path_index]
		var offset := target - position
		var dist := offset.length()

		if dist <= 0.0001:
			path_index += 1
			continue

		if dist <= remaining:
			position = target
			travelled += dist
			remaining -= dist
			path_index += 1
		else:
			var step := offset / dist * remaining
			position += step
			travelled += remaining
			if absf(step.x) > 0.0001:
				facing = 1 if step.x > 0.0 else -1
			remaining = 0.0


func is_child() -> bool:
	return age_days < adult_age_days


func is_adult() -> bool:
	return age_days >= adult_age_days and age_days < elder_age_days


func is_elder() -> bool:
	return age_days >= elder_age_days


func get_needs_at(time: float) -> Dictionary:
	var dt := maxf(0.0, time - float(needs_time))
	return {
		"hunger": clampf(float(needs.get("hunger", 0.0)) + hunger_rate * dt, 0.0, 1.0),
		"energy": clampf(float(needs.get("energy", 1.0)) + energy_rate * dt, 0.0, 1.0),
	}


func sync_needs(time: float) -> void:
	var next_time := int(floor(time))
	var dt := maxf(0.0, time - float(needs_time))
	if dt <= 0.0 and next_time == needs_time:
		return
	needs["hunger"] = clampf(float(needs.get("hunger", 0.0)) + hunger_rate * dt, 0.0, 1.0)
	needs["energy"] = clampf(float(needs.get("energy", 1.0)) + energy_rate * dt, 0.0, 1.0)
	needs_time = next_time


func get_position_at(time: float) -> Vector2:
	if path.is_empty():
		return position
	if time <= float(path_start_time) or path.size() == 1:
		return path[0]
	if time >= float(path_end_time):
		return path[path.size() - 1]

	var elapsed := time - float(path_start_time)
	var segment_count := path.size() - 1
	var low := 0
	var high := segment_count
	while low < high:
		var mid := (low + high) >> 1
		var end_time := path_total_time
		if mid < path_durations.size():
			end_time = path_durations[mid]
		if elapsed <= end_time:
			high = mid
		else:
			low = mid + 1
	var segment := mini(low, segment_count - 1)
	var segment_end := path_total_time
	if segment < path_durations.size():
		segment_end = path_durations[segment]
	var previous := 0.0
	if segment > 0 and segment - 1 < path_durations.size():
		previous = path_durations[segment - 1]
	var duration := maxf(segment_end - previous, 0.0001)
	var ratio := clampf((elapsed - previous) / duration, 0.0, 1.0)
	return path[segment].lerp(path[segment + 1], ratio)


func sync_position(time: float) -> void:
	position = get_position_at(time)
	prev_position = position


func set_timed_path(points: PackedVector2Array, durations: PackedFloat32Array, start_time: int) -> void:
	path = points
	path_durations = durations
	path_start_time = start_time
	path_total_time = 0.0
	if not durations.is_empty():
		path_total_time = durations[durations.size() - 1]
	path_end_time = start_time + int(ceil(path_total_time))
	path_index = 0
	if not path.is_empty():
		var last := path[path.size() - 1]
		target_tile = Vector2i(floori(last.x), floori(last.y))


func is_path_active_at(time: float) -> bool:
	return not path.is_empty() and time < float(path_end_time)


func clear_timed_path() -> void:
	path = PackedVector2Array()
	path_durations = PackedFloat32Array()
	path_start_time = 0
	path_end_time = 0
	path_total_time = 0.0


func get_state() -> Dictionary:
	var flat := []
	for p in path:
		flat.append(p.x)
		flat.append(p.y)
	return {
		"id": id,
		"position": [position.x, position.y],
		"speed": speed,
		"path": flat,
		"path_index": path_index,
		"target_tile": [target_tile.x, target_tile.y],
		"idle_ticks": idle_ticks,
		"facing": facing,
		"travelled": travelled,
		"color_seed": color_seed,
		"home_tile": [home_tile.x, home_tile.y],
		"job": String(job),
		"work_tile": [work_tile.x, work_tile.y],
		"work_progress": work_progress,
		"activity": String(activity),
		"homeless": homeless,
		"inside": inside,
		"money": money,
		"work_building": work_building,
		"haul_from": haul_from,
		"haul_to": haul_to,
		"haul_good": String(haul_good),
		"haul_amount": haul_amount,
		"carrying": carrying,
		"build_site": build_site,
		"needs": needs.duplicate(),
		"needs_time": needs_time,
		"path_start_time": path_start_time,
		"path_end_time": path_end_time,
		"path_durations": Array(path_durations),
		"path_total_time": path_total_time,
		"event_epoch": event_epoch,
		"force_reevaluate": force_reevaluate,
		"last_schedule_source": String(last_schedule_source),
		"last_work_time": last_work_time,
		"last_build_time": last_build_time,
		"work_seconds": work_seconds,
		"wage_seconds": wage_seconds,
		"last_hunt_time": last_hunt_time,
		"last_slaughter_time": last_slaughter_time,
		"sex": String(sex),
		"age_days": age_days,
		"alive": alive,
		"partner_id": partner_id,
		"parent_ids": parent_ids.duplicate(),
		"pregnant": pregnant,
		"pregnancy_days": pregnancy_days,
		"birth_cooldown_days": birth_cooldown_days,
		"divorce_cooldown_days": divorce_cooldown_days,
		"faction_id": faction_id,
		"settlement_id": settlement_id,
		"travel_origin": travel_origin,
		"travel_destination": travel_destination,
		"travel_return_at": travel_return_at,
		"species_id": String(species_id),
		"adult_age_days": adult_age_days,
		"elder_age_days": elder_age_days,
		"max_age_days": max_age_days,
		"gestation_days": gestation_days,
		"daily_fertility": daily_fertility,
		"birth_cooldown_default": birth_cooldown_default,
		"reproduction_mode": String(reproduction_mode),
		"spore_cap": spore_cap,
		"trait_ids": trait_ids.duplicate(),
		"trait_modifiers": trait_modifiers.duplicate(),
		"soldier_faction": soldier_faction,
		"ranged": ranged,
		"attack_range": attack_range,
		"attack_damage": attack_damage,
		"health": health,
		"last_attack_time": last_attack_time,
	}


func set_state(state: Dictionary) -> void:
	id = int(state.get("id", 0))
	var pos: Array = state.get("position", [0.0, 0.0])
	position = Vector2(float(pos[0]), float(pos[1]))
	prev_position = position
	speed = float(state.get("speed", 1.2))

	path = PackedVector2Array()
	var flat: Array = state.get("path", [])
	var i := 0
	while i + 1 < flat.size():
		path.append(Vector2(float(flat[i]), float(flat[i + 1])))
		i += 2

	path_index = int(state.get("path_index", 0))
	var target: Array = state.get("target_tile", [-1, -1])
	target_tile = Vector2i(int(target[0]), int(target[1]))
	idle_ticks = int(state.get("idle_ticks", 0))
	facing = int(state.get("facing", 1))
	travelled = float(state.get("travelled", 0.0))
	color_seed = int(state.get("color_seed", 0))
	var home: Array = state.get("home_tile", [-1, -1])
	home_tile = Vector2i(int(home[0]), int(home[1]))
	job = StringName(state.get("job", "unemployed"))
	var work: Array = state.get("work_tile", [-1, -1])
	work_tile = Vector2i(int(work[0]), int(work[1]))
	work_progress = int(state.get("work_progress", 0))
	activity = StringName(state.get("activity", "wander"))
	homeless = bool(state.get("homeless", false))
	inside = bool(state.get("inside", false))
	money = int(state.get("money", 5))
	work_building = int(state.get("work_building", -1))
	haul_from = int(state.get("haul_from", -1))
	haul_to = int(state.get("haul_to", -1))
	haul_good = StringName(state.get("haul_good", ""))
	haul_amount = int(state.get("haul_amount", 0))
	carrying = int(state.get("carrying", 0))
	build_site = int(state.get("build_site", -1))
	var need_state: Dictionary = state.get("needs", {})
	needs = {
		"hunger": float(need_state.get("hunger", 0.0)),
		"energy": float(need_state.get("energy", 1.0)),
	}
	needs_time = int(state.get("needs_time", 0))
	if activity == &"sleep":
		hunger_rate = (1.0 / 21600.0) * 0.4
		energy_rate = 1.0 / 28800.0
	else:
		hunger_rate = 1.0 / 21600.0
		energy_rate = -1.0 / 57600.0
	path_start_time = int(state.get("path_start_time", 0))
	path_end_time = int(state.get("path_end_time", 0))
	path_durations = PackedFloat32Array()
	for value in state.get("path_durations", []):
		path_durations.append(float(value))
	path_total_time = float(state.get("path_total_time", 0.0))
	event_epoch = int(state.get("event_epoch", 0))
	force_reevaluate = bool(state.get("force_reevaluate", false))
	last_schedule_source = StringName(state.get("last_schedule_source", ""))
	last_work_time = int(state.get("last_work_time", -1))
	last_build_time = int(state.get("last_build_time", -1))
	work_seconds = float(state.get("work_seconds", 0.0))
	wage_seconds = float(state.get("wage_seconds", 0.0))
	last_hunt_time = int(state.get("last_hunt_time", -1))
	last_slaughter_time = int(state.get("last_slaughter_time", -1))
	sex = StringName(state.get("sex", "female"))
	age_days = int(state.get("age_days", 20 * 365))
	alive = bool(state.get("alive", true))
	partner_id = int(state.get("partner_id", -1))
	parent_ids = state.get("parent_ids", []).duplicate()
	pregnant = bool(state.get("pregnant", false))
	pregnancy_days = int(state.get("pregnancy_days", 0))
	birth_cooldown_days = int(state.get("birth_cooldown_days", 0))
	divorce_cooldown_days = int(state.get("divorce_cooldown_days", 0))
	faction_id = int(state.get("faction_id", 0))
	settlement_id = int(state.get("settlement_id", -1))
	travel_origin = int(state.get("travel_origin", -1))
	travel_destination = int(state.get("travel_destination", -1))
	travel_return_at = int(state.get("travel_return_at", 0))
	species_id = StringName(state.get("species_id", "human"))
	adult_age_days = int(state.get("adult_age_days", 16 * 365))
	elder_age_days = int(state.get("elder_age_days", 60 * 365))
	max_age_days = int(state.get("max_age_days", 100 * 365))
	gestation_days = int(state.get("gestation_days", 280))
	daily_fertility = float(state.get("daily_fertility", 0.002))
	birth_cooldown_default = int(state.get("birth_cooldown_default", 180))
	reproduction_mode = StringName(state.get("reproduction_mode", "sexual"))
	spore_cap = int(state.get("spore_cap", 0))
	trait_ids = state.get("trait_ids", []).duplicate()
	trait_modifiers = state.get("trait_modifiers", {}).duplicate()
	soldier_faction = int(state.get("soldier_faction", -1))
	ranged = bool(state.get("ranged", false))
	attack_range = float(state.get("attack_range", 2.5))
	attack_damage = float(state.get("attack_damage", 0.06))
	health = float(state.get("health", 1.0))
	last_attack_time = int(state.get("last_attack_time", -1))
