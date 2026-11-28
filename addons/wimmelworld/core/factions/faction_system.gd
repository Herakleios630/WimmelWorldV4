class_name WWFactionSystem
extends WWSystem

## Two adjacent kingdoms with a wavy border, territory ownership and scripted
## decrees. No warfare yet; relations are data for the later conflict layer.

var map: WWWorldMap

## Weak references avoid cycles: BeingSystem owns the faction system.
var _being_system_ref: WeakRef
var _animal_system_ref: WeakRef
const EVENT_FACTION_DAY := &"faction_day"

var factions: Array = []
var include_optional_factions := false
const NEUTRAL_OWNER := 255
var owner := PackedByteArray()
var border := PackedByteArray()
var front_x := PackedInt32Array()

var at_war := false
var war_attacker := 0
var war_defender := 1
var war_days := 0
var war_score := 0.0
var war_goal := &"border"
var last_tribute := 0.0
var war_rally_y := -1
var auto_wars := true
var last_auto_war_day := -9999
var undead_active := false
var undead_war := false
var crypt_active := false
var crypt_center := Vector2i(-1, -1)
var crypt_radius := 3
const CRYPT_RADIUS_START := 3
const MAX_CRYPT_RADIUS := 7

var _necromancer_system_ref: WeakRef

const DECREE_COSTS := {
	&"none": 0.0,
	&"festival": 8.0,
	&"conscription": 6.0,
	&"trade_pact": 8.0,
	&"embargo": 4.0,
	&"consecration": 8.0,
	&"coalition": 8.0,
	&"armistice": 6.0,
	&"peace_offer": 4.0,
	&"raise_dead": 6.0,
	&"terror": 8.0,
	&"expand_crypt": 10.0,
	&"summon_lich": 18.0,
	&"hunt_deer": 2.0,
	&"hunt_rabbit": 2.0,
}


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func set_being_system(system) -> void:
	_being_system_ref = weakref(system)
	if system != null:
		system.faction_system = self


func set_animal_system(system) -> void:
	_animal_system_ref = weakref(system)


func set_necromancer_system(system) -> void:
	_necromancer_system_ref = weakref(system)
	if system != null:
		system.faction_system = self


func get_necromancer_system():
	if _necromancer_system_ref == null:
		return null
	return _necromancer_system_ref.get_ref()


func get_being_system():
	if _being_system_ref == null:
		return null
	return _being_system_ref.get_ref()


func get_animal_system():
	if _animal_system_ref == null:
		return null
	return _animal_system_ref.get_ref()


func _beings() -> Array:
	var system = get_being_system()
	if system == null:
		return []
	return system.beings


func on_start(world: WWWorldSim) -> void:
	if factions.is_empty():
		_create_factions()
	_build_territory()
	_assign_membership()
	if last_auto_war_day < -1000:
		last_auto_war_day = world.clock.get_day()
	world.schedule_event(
		_next_day_start(world.clock.tick_index), EVENT_FACTION_DAY, {}
	)


func handled_event_kinds() -> Array:
	return [EVENT_FACTION_DAY]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] != EVENT_FACTION_DAY:
		return
	_faction_day(world)
	world.schedule_event(world.clock.tick_index + 86400, EVENT_FACTION_DAY, {})


func _next_day_start(now: int) -> int:
	return (floori(float(now) / float(WWClock.SECONDS_PER_DAY)) + 1) * WWClock.SECONDS_PER_DAY


func _faction_day(world: WWWorldSim) -> void:
	_hold_council(world)
	_collect_faction_income(world)
	if not at_war:
		for faction in factions:
			if int(faction["id"]) == 2:
				continue
			faction["army"] = minf(
				float(faction["max_army"]), float(faction["army"]) + 0.5
			)
			faction["morale"] = minf(
				1.0,
				float(faction["morale"]) + 0.05 * maxf(0.2, float(faction["legitimacy"]))
			)

		if (
			auto_wars
			and world.clock.get_day() - last_auto_war_day >= 90
			and get_relation(0, 1) != &"alliance"
		):
			last_auto_war_day = world.clock.get_day()
			declare_war(0, 1, world)
			world.events.emit_event(&"war_started", {"attacker": 0, "defender": 1})
	else:
		resolve_war_day(world)
	if undead_active:
		_undead_faction_day(world)


func _collect_faction_income(_world: WWWorldSim) -> void:
	for faction in factions:
		if int(faction["id"]) == 2:
			continue
		var adults := 0
		for being in _beings():
			if being.alive and being.faction_id == int(faction["id"]) and being.is_adult():
				adults += 1
		faction["treasury"] = float(faction.get("treasury", 0.0)) + 0.02 * float(adults)
	for i in factions.size():
		for j in range(i + 1, factions.size()):
			var a: Dictionary = factions[i]
			var b: Dictionary = factions[j]
			if int(a["id"]) == 2 or int(b["id"]) == 2:
				continue
			var relation := get_relation(int(a["id"]), int(b["id"]))
			if relation == &"trade" or relation == &"alliance":
				var trade_income := 0.6
				a["treasury"] = float(a.get("treasury", 0.0)) + trade_income
				b["treasury"] = float(b.get("treasury", 0.0)) + trade_income


func _diplomatic_target(faction_id: int, trading: bool) -> int:
	for faction in factions:
		var other := int(faction["id"])
		if other == faction_id or other == 2:
			continue
		var relation := get_relation(faction_id, other)
		if trading and (relation == &"trade" or relation == &"alliance"):
			continue
		return other
	return -1


func _embargo_target(faction_id: int) -> int:
	for faction in factions:
		var other := int(faction["id"])
		if other == faction_id or other == 2:
			continue
		var relation := get_relation(faction_id, other)
		if relation == &"trade" or relation == &"alliance":
			return other
	return _diplomatic_target(faction_id, false)


func _undead_faction_day(world: WWWorldSim) -> void:
	var undead_faction := get_faction(2)
	if undead_faction.is_empty():
		return
	var army := 0
	var necromancer = get_necromancer_system()
	if necromancer != null:
		army = necromancer.undead.size()
	undead_faction["army"] = minf(
		float(undead_faction["max_army"]), float(army)
	)
	if army <= 0 and not _has_graves():
		make_peace_with_undead(world)


func awaken_undead(world: WWWorldSim = null) -> bool:
	if undead_active:
		return false
	if get_faction(0).is_empty() or get_faction(1).is_empty():
		factions.clear()
		_create_factions()
	if owner.size() != map.size.x * map.size.y:
		_build_territory()
	crypt_center = _choose_crypt_site()
	crypt_radius = CRYPT_RADIUS_START
	crypt_active = crypt_center.x >= 0
	undead_active = true
	undead_war = true
	if get_faction(2).is_empty():
		factions.append({
			"id": 2,
			"name": "Untote",
			"color": Color(0.56, 0.30, 0.66),
			"hunt_preference": &"",
			"relations": {0: &"war", 1: &"war"},
			"army": 0.0,
			"morale": 1.0,
			"max_army": 30.0,
			"influence": 0.0,
			"treasury": 0.0,
			"legitimacy": 1.0,
			"decree": &"none",
			"last_decree_day": -9999,
			"war_exhaustion": 0.0,
			"alignment": &"evil",
			"species_id": &"undead",
			"political_traits": [&"martial", &"expansionist", &"pious", &"communal", &"defensive"],
			"stats": {},
			"trait_modifiers": {},
		})
	set_relation(0, 2, &"war")
	set_relation(1, 2, &"war")
	_apply_crypt_territory()
	_rebuild_border()
	if world != null:
		world.events.emit_event(&"undead_faction_awakened", {
			"crypt_x": crypt_center.x,
			"crypt_y": crypt_center.y,
		})
	return true


func make_peace_with_undead(world: WWWorldSim = null) -> void:
	if not undead_active or not undead_war:
		return
	undead_war = false
	set_relation(0, 2, &"peace")
	set_relation(1, 2, &"peace")
	if world != null:
		world.events.emit_event(&"undead_peace", {})


func declare_undead_war(world: WWWorldSim = null) -> void:
	if not undead_active or undead_war:
		return
	undead_war = true
	set_relation(0, 2, &"war")
	set_relation(1, 2, &"war")
	if world != null:
		world.events.emit_event(&"undead_war_started", {})


func is_undead_active() -> bool:
	return undead_active


func is_undead_war() -> bool:
	return undead_war


func is_allied() -> bool:
	return get_relation(0, 1) == &"alliance"


func _has_graves() -> bool:
	for building in map.buildings:
		if building.type == &"cemetery" and building.grave_count > 0:
			return true
	return false


func _hold_council(world: WWWorldSim) -> void:
	for faction in factions:
		var faction_id := int(faction["id"])
		if faction_id == 2:
			_hold_undead_council(world, faction)
			continue
		var adults := 0
		for being in _beings():
			if being.alive and being.faction_id == faction_id and being.is_adult():
				adults += 1
		faction["influence"] = minf(
			60.0, float(faction.get("influence", 0.0)) + 0.25 * float(adults)
		)
		if (
			not at_war
			and get_relation(faction_id, 1 - faction_id) == &"trade"
		):
			faction["influence"] = minf(60.0, float(faction["influence"]) + 0.5)
		if world.clock.get_day() - int(faction.get("last_decree_day", -9999)) < 4:
			continue

		var influence := float(faction["influence"])
		if (
			undead_active
			and is_undead_war()
			and get_relation(0, 1) != &"alliance"
			and influence >= DECREE_COSTS[&"coalition"]
			and world.rng.chance(0.20)
		):
			if enact_decree(faction_id, &"coalition", world):
				continue
		if (
			undead_active
			and get_relation(faction_id, 2) == &"war"
			and influence >= DECREE_COSTS[&"consecration"]
			and world.rng.chance(0.25)
		):
			if enact_decree(faction_id, &"consecration", world):
				continue
		if at_war:
			if soldier_count(faction_id) < 5 and influence >= DECREE_COSTS[&"conscription"]:
				enact_decree(faction_id, &"conscription", world)
		else:
			var morale := float(faction["morale"])
			var relation := get_relation(faction_id, 1 - faction_id)
			if morale < 0.78 and influence >= DECREE_COSTS[&"festival"]:
				enact_decree(faction_id, &"festival", world)
			elif relation == &"peace" and influence >= DECREE_COSTS[&"trade_pact"]:
				enact_decree(faction_id, &"trade_pact", world)


func _hold_undead_council(world: WWWorldSim, faction: Dictionary) -> void:
	if not undead_active:
		return
	faction["influence"] = minf(
		60.0, float(faction.get("influence", 0.0)) + 0.10 * float(_grave_count())
	)
	if world.clock.get_day() - int(faction.get("last_decree_day", -9999)) < 4:
		return
	var necromancer = get_necromancer_system()
	var army := 0
	if necromancer != null:
		army = necromancer.undead.size()
	var power := float(faction.get("influence", 0.0))
	if undead_war:
		if army <= 2 and _grave_count() > 0 and power >= DECREE_COSTS[&"raise_dead"]:
			enact_decree(2, &"raise_dead", world)
		elif (
			crypt_radius < MAX_CRYPT_RADIUS
			and power >= DECREE_COSTS[&"expand_crypt"]
			and world.rng.chance(0.18)
		):
			enact_decree(2, &"expand_crypt", world)
		elif (
			crypt_radius >= 5
			and power >= DECREE_COSTS[&"summon_lich"]
			and necromancer != null
			and not necromancer.has_lich()
			and world.rng.chance(0.20)
		):
			enact_decree(2, &"summon_lich", world)
		elif power >= DECREE_COSTS[&"terror"] and world.rng.chance(0.15):
			enact_decree(2, &"terror", world)
	elif army <= 0 and _grave_count() > 0 and power >= DECREE_COSTS[&"raise_dead"]:
		enact_decree(2, &"raise_dead", world)
	elif (
		crypt_radius < MAX_CRYPT_RADIUS
		and power >= DECREE_COSTS[&"expand_crypt"]
		and world.rng.chance(0.20)
	):
		enact_decree(2, &"expand_crypt", world)


func _grave_count() -> int:
	var total := 0
	for building in map.buildings:
		if building.type == &"cemetery":
			total += building.grave_count
	return total


func enact_decree(faction_id: int, decree: StringName, world: WWWorldSim = null) -> bool:
	var faction := get_faction(faction_id)
	if faction.is_empty():
		return false
	if not DECREE_COSTS.has(decree):
		return false
	if at_war and decree in [&"festival", &"trade_pact"]:
		return false
	if not at_war and decree == &"conscription":
		return false
	if decree == &"consecration" and not undead_active:
		return false
	if faction_id == 2 and decree not in [
		&"none", &"raise_dead", &"terror", &"expand_crypt", &"summon_lich"
	]:
		return false
	if faction_id != 2 and decree in [
		&"raise_dead", &"terror", &"expand_crypt", &"summon_lich"
	]:
		return false
	if decree == &"raise_dead" and (not undead_active or _grave_count() <= 0):
		return false
	if decree == &"terror" and not undead_war:
		return false
	if decree == &"expand_crypt" and (
		not undead_active or not crypt_active or crypt_radius >= MAX_CRYPT_RADIUS
	):
		return false
	if decree == &"summon_lich":
		var necromancer = get_necromancer_system()
		if (
			not undead_active
			or necromancer == null
			or crypt_radius < 5
			or necromancer.has_lich()
		):
			return false
	if decree == &"coalition" and (
		not undead_active or get_relation(0, 1) == &"alliance"
	):
		return false
	if decree == &"armistice" and not undead_war:
		return false
	if decree == &"peace_offer" and not at_war:
		return false
	if decree == &"trade_pact" and _diplomatic_target(faction_id, true) < 0:
		return false
	if decree == &"embargo" and _embargo_target(faction_id) < 0:
		return false

	var cost: float = DECREE_COSTS[decree]
	if float(faction.get("influence", 0.0)) < cost:
		return false

	if decree == &"raise_dead":
		var necromancer = get_necromancer_system()
		if necromancer == null or necromancer.raise_undead(world, 2) <= 0:
			return false
	elif decree == &"terror":
		for living_id in [0, 1]:
			var living := get_faction(living_id)
			if living.is_empty():
				continue
			living["morale"] = maxf(0.1, float(living["morale"]) - 0.08)
			living["influence"] = maxf(0.0, float(living["influence"]) - 2.0)
	elif decree == &"expand_crypt":
		crypt_radius = mini(MAX_CRYPT_RADIUS, crypt_radius + 1)
		_apply_crypt_territory()
		_rebuild_border()
		if world != null:
			world.events.emit_event(&"crypt_expanded", {"radius": crypt_radius})
	elif decree == &"summon_lich":
		var necromancer = get_necromancer_system()
		if necromancer == null or not necromancer.summon_lich(world):
			return false
	elif decree == &"coalition":
		if at_war:
			make_peace(world)
		set_relation(0, 1, &"alliance")
		faction["morale"] = minf(1.0, float(faction["morale"]) + 0.10)
		faction["legitimacy"] = minf(
			1.5, float(faction["legitimacy"]) + 0.06
		)
	elif decree == &"armistice":
		make_peace_with_undead(world)
	elif decree == &"peace_offer":
		make_peace(world)
	elif decree == &"consecration":
		var necromancer = get_necromancer_system()
		var removed := 0
		if necromancer != null:
			removed = necromancer.consecrate(world, 2)
		else:
			for building in map.buildings:
				if building.type == &"cemetery" and building.grave_count > 0:
					var take := mini(2, building.grave_count)
					building.grave_count -= take
					removed += take
		if removed <= 0:
			return false
	elif decree == &"conscription":
		var recruited := _recruit_for(faction_id, 2, world)
		if recruited <= 0:
			return false
		faction["army"] = minf(
			float(faction["max_army"]), float(faction["army"]) + float(recruited)
		)
		faction["legitimacy"] = maxf(
			0.0, float(faction["legitimacy"]) - 0.05
		)
	elif decree == &"festival":
		faction["morale"] = minf(1.0, float(faction["morale"]) + 0.20)
		faction["legitimacy"] = minf(
			1.5, float(faction["legitimacy"]) + 0.08
		)
	elif decree == &"trade_pact":
		var target := _diplomatic_target(faction_id, true)
		if target < 0:
			return false
		set_relation(faction_id, target, &"trade")
	elif decree == &"embargo":
		var target := _embargo_target(faction_id)
		if target < 0:
			return false
		set_relation(faction_id, target, &"embargo")
	elif decree == &"hunt_deer":
		set_hunt_preference(faction_id, &"deer")
	elif decree == &"hunt_rabbit":
		set_hunt_preference(faction_id, &"rabbit")
	elif decree != &"none":
		return false

	faction["influence"] = maxf(0.0, float(faction["influence"]) - cost)
	faction["decree"] = decree
	faction["last_decree_day"] = world.clock.get_day() if world != null else 0
	if world != null:
		world.events.emit_event(&"decree_enacted", {
			"faction": faction_id,
			"decree": String(decree),
			"cost": cost,
		})
	return true


func _create_factions() -> void:
	var definitions: Array = WWDataCatalog.get_factions()
	var usable := []
	for definition in definitions:
		if bool(definition.get("optional", false)) and not include_optional_factions:
			continue
		usable.append(definition)
	if usable.size() >= 2:
		factions.clear()
		for index in usable.size():
			var definition: Dictionary = usable[index]
			var color_raw: Array = definition.get("color", [0.5, 0.5, 0.5])
			var traits := []
			for trait_id in definition.get("political_traits", []):
				traits.append(StringName(trait_id))
			factions.append({
				"id": int(definition.get("order", index)),
				"name": str(definition.get("name", "Fraktion")),
				"color": Color(
					float(color_raw[0]), float(color_raw[1]), float(color_raw[2])
				),
				"hunt_preference": StringName(definition.get("hunt_preference", "")),
				"relations": {},
				"army": 10.0,
				"morale": 1.0,
				"max_army": float(
					definition.get("military", {}).get("max_army", 30.0)
				),
				"influence": 10.0,
				"treasury": 24.0,
				"legitimacy": 1.0,
				"decree": &"none",
				"last_decree_day": -9999,
				"war_exhaustion": 0.0,
				"alignment": StringName(definition.get("alignment", "neutral")),
				"species_id": StringName(definition.get("species_id", "human")),
				"political_traits": traits,
				"stats": definition.get("stats", {}).duplicate(),
				"trait_modifiers": WWDataCatalog.faction_trait_modifiers(definition),
			})
		for faction in factions:
			var relations := {}
			for other in factions:
				if int(other["id"]) != int(faction["id"]):
					relations[int(other["id"])] = &"peace"
			faction["relations"] = relations
		return

	factions = [
		{
			"id": 0,
			"name": "Aurora",
			"color": Color(0.32, 0.48, 0.80),
			"hunt_preference": &"deer",
			"relations": {1: &"peace"},
			"army": 10.0,
			"morale": 1.0,
			"max_army": 30.0,
			"influence": 10.0,
			"treasury": 24.0,
			"legitimacy": 1.0,
			"decree": &"none",
			"last_decree_day": -9999,
			"war_exhaustion": 0.0,
			"alignment": &"good",
			"species_id": &"human",
			"political_traits": [],
			"stats": {},
			"trait_modifiers": {},
		},
		{
			"id": 1,
			"name": "Dornwald",
			"color": Color(0.75, 0.36, 0.30),
			"hunt_preference": &"rabbit",
			"relations": {0: &"peace"},
			"army": 10.0,
			"morale": 1.0,
			"max_army": 30.0,
			"influence": 10.0,
			"treasury": 24.0,
			"legitimacy": 1.0,
			"decree": &"none",
			"last_decree_day": -9999,
			"war_exhaustion": 0.0,
			"alignment": &"neutral",
			"species_id": &"human",
			"political_traits": [],
			"stats": {},
			"trait_modifiers": {},
		},
	]


func _build_territory() -> void:
	var width := map.size.x
	front_x.resize(map.size.y)
	for y in map.size.y:
		var wave := int(round(
			sin(float(y) * 0.18) * 3.0
			+ WWHash.hash01(0, y, 4242) * 2.0
		))
		front_x[y] = clampi(int(width / 2) + wave, 8, width - 8)
	_rebuild_from_front()


func _rebuild_from_front() -> void:
	var width := map.size.x
	var height := map.size.y
	var count := width * height
	owner.resize(count)
	border.resize(count)
	if front_x.size() != height:
		front_x.resize(height)

	var neutral_half := maxi(3, int(float(width) * 0.04))
	for y in height:
		var split := clampi(front_x[y], 8, width - 8)
		for x in width:
			if x < split - neutral_half:
				owner[y * width + x] = 0
			elif x > split + neutral_half:
				owner[y * width + x] = 1
			else:
				owner[y * width + x] = NEUTRAL_OWNER
			border[y * width + x] = 0

	_apply_crypt_territory()
	_apply_settlement_territories()
	_rebuild_border()


func _apply_settlement_territories() -> void:
	for settlement in map.settlements:
		if settlement.faction_id < 3:
			continue
		if get_faction(settlement.faction_id).is_empty():
			continue
		var radius := int(settlement.radius)
		for y in range(int(settlement.center.y) - radius, int(settlement.center.y) + radius + 1):
			for x in range(int(settlement.center.x) - radius, int(settlement.center.x) + radius + 1):
				if not map.in_bounds(x, y):
					continue
				var offset := Vector2(x - settlement.center.x, y - settlement.center.y)
				if offset.length_squared() > float(radius * radius) + 0.5:
					continue
				owner[y * map.size.x + x] = settlement.faction_id


func _apply_crypt_territory() -> void:
	if not crypt_active or crypt_center.x < 0:
		return
	var width := map.size.x
	var height := map.size.y
	for y in range(crypt_center.y - crypt_radius, crypt_center.y + crypt_radius + 1):
		for x in range(crypt_center.x - crypt_radius, crypt_center.x + crypt_radius + 1):
			if x < 0 or y < 0 or x >= width or y >= height:
				continue
			var offset := Vector2(x - crypt_center.x, y - crypt_center.y)
			if offset.length_squared() > float(crypt_radius * crypt_radius) + 0.5:
				continue
			owner[y * width + x] = 2


func _rebuild_border() -> void:
	var width := map.size.x
	var height := map.size.y
	for y in height:
		for x in width:
			var i := y * width + x
			var value := owner[i]
			var edge := false
			if x > 0 and owner[i - 1] != value:
				edge = true
			if x < width - 1 and owner[i + 1] != value:
				edge = true
			if y > 0 and owner[i - width] != value:
				edge = true
			if y < height - 1 and owner[i + width] != value:
				edge = true
			border[i] = 1 if edge else 0


func _choose_crypt_site() -> Vector2i:
	var width := map.size.x
	var height := map.size.y
	var best := Vector2i(-1, -1)
	var best_score := -INF
	var center := Vector2(width, height) * 0.5
	for y in range(CRYPT_RADIUS_START + 1, height - CRYPT_RADIUS_START - 1):
		for x in range(CRYPT_RADIUS_START + 1, width - CRYPT_RADIUS_START - 1):
			if not map.is_walkable_tile(x, y):
				continue
			var min_building_distance := INF
			for building in map.buildings:
				var building_center := Vector2(building.origin) + Vector2(building.size) * 0.5
				min_building_distance = minf(
					min_building_distance, Vector2(x, y).distance_to(building_center)
				)
			if min_building_distance < 8.0:
				continue
			var edge_distance := minf(
				minf(float(x), float(width - 1 - x)),
				minf(float(y), float(height - 1 - y))
			)
			if edge_distance < 4.0:
				continue
			var score := min_building_distance - Vector2(x, y).distance_to(center) * 0.12
			if score > best_score:
				best_score = score
				best = Vector2i(x, y)
	if best.x >= 0:
		return best
	var cemetery := _find_cemetery()
	if cemetery != null:
		return cemetery.entrance if cemetery.entrance.x >= 0 else cemetery.origin
	return Vector2i(width / 2, height / 2)


func _find_cemetery() -> WWBuilding:
	for building in map.buildings:
		if building.type == &"cemetery":
			return building
	return null


func _assign_membership() -> void:
	for building in map.buildings:
		assign_building(building)
	for being in _beings():
		assign_being(being)


func assign_building(building: WWBuilding) -> void:
	var tile := building.entrance if building.entrance.x >= 0 else building.origin
	var owner_id := faction_at(tile)
	if owner_id != NEUTRAL_OWNER and owner_id != 2 and not get_faction(owner_id).is_empty():
		building.faction_id = owner_id


func assign_being(being: WWBeing) -> void:
	if not being.alive:
		return
	var tile := being.position
	if not being.homeless and being.home_tile.x >= 0:
		tile = map.tile_center(being.home_tile)
	var owner_id := faction_at(map.world_to_tile(tile))
	if owner_id != NEUTRAL_OWNER and owner_id != 2 and not get_faction(owner_id).is_empty():
		being.faction_id = owner_id


func faction_at(tile: Vector2i) -> int:
	if not map.in_bounds(tile.x, tile.y):
		return 0
	var index := tile.y * map.size.x + tile.x
	if index < 0 or index >= owner.size():
		return 0
	return int(owner[index])


func get_owner(x: int, y: int) -> int:
	if not map.in_bounds(x, y):
		return 0
	return int(owner[y * map.size.x + x])


func is_border(x: int, y: int) -> bool:
	if not map.in_bounds(x, y):
		return false
	var index := y * map.size.x + x
	return index < border.size() and border[index] != 0


func get_faction(id: int) -> Dictionary:
	for faction in factions:
		if int(faction["id"]) == id:
			return faction
	return {}


func get_faction_name(id: int) -> String:
	var faction := get_faction(id)
	return str(faction.get("name", "?"))


func get_faction_color(id: int) -> Color:
	var faction := get_faction(id)
	return faction.get("color", Color.WHITE)


func get_hunt_preference(id: int) -> StringName:
	var faction := get_faction(id)
	return faction.get("hunt_preference", &"")


func set_hunt_preference(id: int, species: StringName) -> void:
	var faction := get_faction(id)
	if not faction.is_empty():
		faction["hunt_preference"] = species


func get_relation(a: int, b: int) -> StringName:
	var faction := get_faction(a)
	var relations: Dictionary = faction.get("relations", {})
	return relations.get(b, &"neutral")


func set_relation(a: int, b: int, state: StringName) -> void:
	var fa := get_faction(a)
	var fb := get_faction(b)
	if not fa.is_empty():
		var ra: Dictionary = fa.get("relations", {})
		ra[b] = state
		fa["relations"] = ra
	if not fb.is_empty():
		var rb: Dictionary = fb.get("relations", {})
		rb[a] = state
		fb["relations"] = rb


func is_at_war() -> bool:
	return at_war


func declare_war(attacker: int, defender: int, world: WWWorldSim = null) -> void:
	if at_war:
		return
	at_war = true
	war_attacker = attacker
	war_defender = defender
	war_days = 0
	war_score = 0.0
	last_tribute = 0.0
	war_goal = &"border"
	if world != null:
		var goals := [&"border", &"tribute", &"humiliation"]
		war_goal = goals[world.rng.randi_range(0, goals.size() - 1)]
	war_rally_y = map.size.y / 2
	var attacker_faction := get_faction(attacker)
	var defender_faction := get_faction(defender)
	if not attacker_faction.is_empty():
		attacker_faction["war_exhaustion"] = 0.0
	if not defender_faction.is_empty():
		defender_faction["war_exhaustion"] = 0.0
	set_relation(attacker, defender, &"war")
	if world != null:
		_recruit_soldiers(world)
		world.events.emit_event(&"war_started", {"attacker": attacker, "defender": defender})


func make_peace(world: WWWorldSim = null) -> void:
	if not at_war:
		return
	var winner := -1
	if war_score > 0.0:
		winner = 0
	elif war_score < 0.0:
		winner = 1
	if winner >= 0:
		var loser := 1 - winner
		var winner_faction := get_faction(winner)
		var loser_faction := get_faction(loser)
		if war_goal == &"tribute" and not winner_faction.is_empty() and not loser_faction.is_empty():
			var amount := minf(
				10.0, floorf(float(loser_faction.get("influence", 0.0)))
			)
			loser_faction["influence"] = maxf(
				0.0, float(loser_faction["influence"]) - amount
			)
			winner_faction["influence"] = minf(
				60.0, float(winner_faction["influence"]) + amount
			)
			last_tribute = amount
		elif war_goal == &"humiliation" and not loser_faction.is_empty():
			loser_faction["morale"] = maxf(
				0.1, float(loser_faction.get("morale", 1.0)) - 0.12
			)
	at_war = false
	war_rally_y = -1
	set_relation(war_attacker, war_defender, &"peace")
	if world != null:
		_release_soldiers(world)
		world.events.emit_event(&"peace_made", {
			"a": war_attacker,
			"b": war_defender,
			"goal": String(war_goal),
			"tribute": last_tribute,
		})


func resolve_war_day(world: WWWorldSim) -> int:
	if not at_war:
		return 0

	if get_being_system() != null:
		if soldier_count(0) <= 0 and soldier_count(1) <= 0:
			make_peace(world)
			return 0

	war_days += 1
	var west := get_faction(0)
	var east := get_faction(1)
	if west.is_empty() or east.is_empty():
		make_peace(world)
		return 0

	west["war_exhaustion"] = minf(1.0, float(west.get("war_exhaustion", 0.0)) + 0.025)
	east["war_exhaustion"] = minf(1.0, float(east.get("war_exhaustion", 0.0)) + 0.025)
	var west_power := maxf(0.0, float(west["army"])) * maxf(0.1, float(west["morale"]))
	var east_power := maxf(0.0, float(east["army"])) * maxf(0.1, float(east["morale"]))
	var direction := 1 if west_power >= east_power else -1
	var total := maxf(west_power + east_power, 1.0)
	var advantage := absf(west_power - east_power) / total
	var chance := 0.15 + advantage * 0.6
	var shifts := 0
	var width := map.size.x

	for y in map.size.y:
		if world.rng.chance(chance):
			var new_front := clampi(front_x[y] + direction, 8, width - 8)
			if new_front != front_x[y]:
				front_x[y] = new_front
				shifts += 1

	var west_loss := 0.3 + (east_power / total) * 1.5
	var east_loss := 0.3 + (west_power / total) * 1.5
	west["army"] = maxf(0.0, float(west["army"]) - west_loss)
	east["army"] = maxf(0.0, float(east["army"]) - east_loss)
	west["morale"] = maxf(0.2, float(west["morale"]) - 0.01)
	east["morale"] = maxf(0.2, float(east["morale"]) - 0.01)
	war_score += float(direction * shifts)

	if shifts > 0:
		_rebuild_from_front()
		_assign_membership()

	if shifts > 0 and world.rng.chance(0.2):
		var loser := 1 if direction > 0 else 0
		var beings = get_being_system()
		if beings != null:
			beings.apply_war_casualties(loser, 1, world)

	var exhausted := (
		float(west.get("war_exhaustion", 0.0)) >= 0.75
		or float(east.get("war_exhaustion", 0.0)) >= 0.75
	)
	if (
		war_days >= 45
		or float(west["army"]) <= 1.0
		or float(east["army"]) <= 1.0
		or (exhausted and world.rng.chance(0.30))
	):
		make_peace(world)

	world.events.emit_event(&"war_day", {
		"days": war_days,
		"shifts": shifts,
		"direction": direction,
	})
	return shifts


func on_soldier_lost(faction_id: int, _world: WWWorldSim = null) -> void:
	var faction := get_faction(faction_id)
	if faction.is_empty():
		return
	faction["morale"] = maxf(0.1, float(faction.get("morale", 1.0)) - 0.06)
	faction["war_exhaustion"] = minf(
		1.0, float(faction.get("war_exhaustion", 0.0)) + 0.04
	)


func war_target(faction_id: int, pos: Vector2, slot: int = 0) -> Vector2i:
	var tile := map.world_to_tile(pos)
	var desired_y := war_rally_y if war_rally_y >= 0 else tile.y
	var lane := slot % 3
	var rank := (slot >> 1) % 2
	desired_y += (lane - 1) * 2
	var y := clampi(desired_y, 0, map.size.y - 1)
	if y >= front_x.size():
		return Vector2i(-1, -1)
	var x := (
		front_x[y] - 2 - rank * 2
		if faction_id == 0
		else front_x[y] + 2 + rank * 2
	)
	x = clampi(x, 0, map.size.x - 1)
	var target := Vector2i(x, y)
	if map.is_walkable_tile(target.x, target.y):
		return target
	for radius in range(1, 7):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				var candidate := Vector2i(x + ox, y + oy)
				if map.is_walkable_tile(candidate.x, candidate.y):
					return candidate
	return Vector2i(-1, -1)


func get_siege_target(faction_id: int, pos: Vector2) -> WWBuilding:
	var best: WWBuilding = null
	var best_distance := INF
	for building in map.buildings:
		if building.destroyed or not building.is_fortification():
			continue
		if building.faction_id == faction_id:
			continue
		var tile: Vector2i = building.entrance
		if tile.x < 0:
			tile = building.origin + building.size / 2
		var distance := pos.distance_squared_to(map.tile_center(tile))
		if distance < best_distance:
			best_distance = distance
			best = building
	return best


func on_fortification_destroyed(building: WWBuilding, world: WWWorldSim) -> void:
	if building == null or building.destroyed:
		return
	building.destroyed = true
	building.health = 0.0
	map.buildings_dirty = true
	if building.type == &"keep":
		var winner := 1 - building.faction_id
		war_score = 10.0 if winner == 0 else -10.0
		var winner_faction := get_faction(winner)
		if not winner_faction.is_empty():
			winner_faction["morale"] = minf(
				1.0, float(winner_faction["morale"]) + 0.10
			)
		if world != null:
			world.events.emit_event(&"keep_destroyed", {
				"winner": winner,
				"x": building.origin.x,
				"y": building.origin.y,
			})
		make_peace(world)
	else:
		var defender := get_faction(building.faction_id)
		if not defender.is_empty():
			defender["morale"] = maxf(
				0.1, float(defender["morale"]) - 0.03
			)
			defender["war_exhaustion"] = minf(
				1.0, float(defender.get("war_exhaustion", 0.0)) + 0.02
			)
		if world != null:
			world.events.emit_event(&"wall_breached", {
				"faction": building.faction_id,
				"x": building.origin.x,
				"y": building.origin.y,
			})


func soldier_count(faction_id: int) -> int:
	var beings = get_being_system()
	if beings == null:
		return 0
	var count := 0
	for being in beings.beings:
		if being.alive and being.soldier_faction == faction_id:
			count += 1
	return count


func _recruit_soldiers(world: WWWorldSim) -> void:
	_recruit_for(war_attacker, 4, world)
	_recruit_for(war_defender, 4, world)


func _recruit_for(faction_id: int, amount: int, world: WWWorldSim) -> int:
	var beings = get_being_system()
	if beings == null or world == null:
		return 0
	var candidates := []
	for being in beings.beings:
		if (
			being.alive
			and being.faction_id == faction_id
			and being.is_adult()
			and being.soldier_faction < 0
		):
			candidates.append(being)
	world.rng.shuffle(candidates)
	var recruit := mini(amount, candidates.size())
	for i in recruit:
		var being: WWBeing = candidates[i]
		being.soldier_faction = faction_id
		being.ranged = being.id % 3 == 0
		being.attack_range = 7.0 if being.ranged else 2.5
		being.attack_damage = 0.05 if being.ranged else 0.06
		being.job = &"soldier"
		being.work_tile = Vector2i(-1, -1)
		being.work_building = -1
		being.activity = &"wander"
		being.clear_timed_path()
		being.force_reevaluate = true
	return recruit


func _release_soldiers(world: WWWorldSim) -> void:
	var beings = get_being_system()
	if beings != null:
		beings.release_soldiers(world)


func get_state() -> Dictionary:
	var faction_state := []
	for faction in factions:
		var color: Color = faction["color"]
		var relations := []
		for other in faction["relations"]:
			relations.append({"id": int(other), "state": String(faction["relations"][other])})
		faction_state.append({
			"id": int(faction["id"]),
			"name": faction["name"],
			"color": [color.r, color.g, color.b, color.a],
			"hunt_preference": String(faction["hunt_preference"]),
			"relations": relations,
			"army": float(faction.get("army", 10.0)),
			"morale": float(faction.get("morale", 1.0)),
			"max_army": float(faction.get("max_army", 30.0)),
			"influence": float(faction.get("influence", 0.0)),
			"treasury": float(faction.get("treasury", 0.0)),
			"legitimacy": float(faction.get("legitimacy", 1.0)),
			"decree": String(faction.get("decree", &"none")),
			"last_decree_day": int(faction.get("last_decree_day", -9999)),
			"war_exhaustion": float(faction.get("war_exhaustion", 0.0)),
			"alignment": String(faction.get("alignment", &"neutral")),
			"species_id": String(faction.get("species_id", &"human")),
			"political_traits": Array(faction.get("political_traits", [])),
			"stats": faction.get("stats", {}).duplicate(),
			"trait_modifiers": faction.get("trait_modifiers", {}).duplicate(),
		})
	return {
		"factions": faction_state,
		"owner": Array(owner),
		"border": Array(border),
		"front_x": Array(front_x),
		"at_war": at_war,
		"war_attacker": war_attacker,
		"war_defender": war_defender,
		"war_days": war_days,
		"war_score": war_score,
		"war_goal": String(war_goal),
		"last_tribute": last_tribute,
		"war_rally_y": war_rally_y,
		"auto_wars": auto_wars,
		"last_auto_war_day": last_auto_war_day,
		"undead_active": undead_active,
		"undead_war": undead_war,
		"crypt_active": crypt_active,
		"crypt_x": crypt_center.x,
		"crypt_y": crypt_center.y,
		"crypt_radius": crypt_radius,
	}


func set_state(state: Dictionary) -> void:
	factions.clear()
	for raw in state.get("factions", []):
		var color: Array = raw.get("color", [1.0, 1.0, 1.0, 1.0])
		var relations := {}
		for entry in raw.get("relations", []):
			relations[int(entry["id"])] = StringName(entry["state"])
		factions.append({
			"id": int(raw["id"]),
			"name": raw["name"],
			"color": Color(float(color[0]), float(color[1]), float(color[2]), float(color[3])),
			"hunt_preference": StringName(raw.get("hunt_preference", "")),
			"relations": relations,
			"army": float(raw.get("army", 10.0)),
			"morale": float(raw.get("morale", 1.0)),
			"max_army": float(raw.get("max_army", 30.0)),
			"influence": float(raw.get("influence", 0.0)),
			"treasury": float(raw.get("treasury", 0.0)),
			"legitimacy": float(raw.get("legitimacy", 1.0)),
			"decree": StringName(raw.get("decree", "none")),
			"last_decree_day": int(raw.get("last_decree_day", -9999)),
			"war_exhaustion": float(raw.get("war_exhaustion", 0.0)),
			"alignment": StringName(raw.get("alignment", "neutral")),
			"species_id": StringName(raw.get("species_id", "human")),
			"political_traits": Array(raw.get("political_traits", [])),
			"stats": raw.get("stats", {}).duplicate(),
			"trait_modifiers": raw.get("trait_modifiers", {}).duplicate(),
		})
	owner = PackedByteArray(state.get("owner", []))
	border = PackedByteArray(state.get("border", []))
	front_x = PackedInt32Array(state.get("front_x", []))
	at_war = bool(state.get("at_war", false))
	war_attacker = int(state.get("war_attacker", 0))
	war_defender = int(state.get("war_defender", 1))
	war_days = int(state.get("war_days", 0))
	war_score = float(state.get("war_score", 0.0))
	war_goal = StringName(state.get("war_goal", "border"))
	last_tribute = float(state.get("last_tribute", 0.0))
	war_rally_y = int(state.get("war_rally_y", -1))
	auto_wars = bool(state.get("auto_wars", true))
	last_auto_war_day = int(state.get("last_auto_war_day", -9999))
	undead_active = bool(state.get("undead_active", false)) or not get_faction(2).is_empty()
	undead_war = bool(state.get("undead_war", false))
	crypt_active = bool(state.get("crypt_active", false))
	crypt_center = Vector2i(
		int(state.get("crypt_x", -1)), int(state.get("crypt_y", -1))
	)
	crypt_radius = int(state.get("crypt_radius", CRYPT_RADIUS_START))
	if crypt_active:
		_apply_crypt_territory()
		_rebuild_border()
