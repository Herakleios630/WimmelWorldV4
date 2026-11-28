extends RefCounted

## Deterministic aggregate livestock management (V2).
##
## A herd is the simulation unit. Individual animals are only display
## representatives generated from the aggregate herd; they never consume,
## produce, move autonomously or receive events.
##
## Age is modeled as three aggregate cohorts: calves, yearlings and adults.
## Daily feeding/care/production runs in one batch. Breeding, maturation and
## slaughter run once per sim year (day 365, 730, ...). The runtime owns no
## clock, scheduler, RNG or file I/O; callers pass absolute days and mutable
## feed stock.

const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")
const STATE_VERSION: int = 1

const SPECIES_CATTLE: String = "cattle"
const FEED_PER_ANIMAL_DAY: int = BalanceProfileScript.LIVESTOCK_FEED_PER_ANIMAL_DAY
const MILK_PER_ADULT_DAY: int = 1
const MEAT_PER_SLAUGHTERED_ADULT: int = 1
const CITY_COUNT: int = 12
const VILLAGE_COUNT: int = 6
const MAX_VISUAL_ANIMALS: int = 8
const MAX_HEALTH: int = 100
const HEALTH_GAIN_FED: int = 1
const HEALTH_LOSS_HUNGRY: int = 5
const START_FEED_DAYS: int = BalanceProfileScript.LIVESTOCK_START_FEED_DAYS

const LIFECYCLE_DAYS: int = 365
const BREEDING_MIN_ADULTS: int = 8
const BREEDING_HEALTH_MIN: int = 70
const BREEDING_CALVES_PER_YEAR: int = 1
const SLAUGHTER_KEEP_ADULTS: int = 8

var _herds: Dictionary = {}


## Creates one aggregate herd per farm. Farms are authoritative sites; no
## animals are generated for wild areas.
func load_world(world_content: Dictionary, settlements: Array) -> bool:
	_herds.clear()
	var kinds: Dictionary = {}
	for raw in settlements:
		if not (raw is Dictionary):
			return false
		var settlement: Dictionary = raw
		kinds[String(settlement.get("id", ""))] = String(
			settlement.get("kind", "village")
		)
	var next: Dictionary = {}
	for raw_building in world_content.get("buildings", []):
		if not (raw_building is Dictionary):
			continue
		var building: Dictionary = raw_building
		if String(building.get("kind", "")) != "farm":
			continue
		var id: String = String(building.get("id", ""))
		var sid: String = String(building.get("settlement_id", ""))
		if id.is_empty() or not kinds.has(sid) or next.has(id):
			continue
		var site_value = building.get("entrance", building.get("tile", Vector2i.ZERO))
		if not (site_value is Vector2i):
			site_value = building.get("tile", Vector2i.ZERO)
		var herd_id: String = "herd_%s" % id
		var count: int = (
			CITY_COUNT if String(kinds[sid]) == "city" else VILLAGE_COUNT
		)
		next[herd_id] = {
			"id": herd_id,
			"farm_id": id,
			"settlement_id": sid,
			"site": site_value,
			"species": SPECIES_CATTLE,
			"count": count,
			"calves": 0,
			"yearlings": 0,
			"adults": count,
			"health": MAX_HEALTH,
			"care_done": false,
			"care_day": 0,
			"last_processed_day": 0,
			"last_lifecycle_year": 0,
			"dead": false,
			"fed_days": 0,
			"hungry_days": 0,
			"births": 0,
			"slaughtered": 0,
			"pending_slaughter": 0,
		}
	_herds = next
	return true


## Provisional bootstrap: one year of feed per herd, expressed in the same
## plant-food units used by the daily batch.
func starting_feed_by_settlement() -> Dictionary:
	var result: Dictionary = {}
	for id in herd_ids():
		var herd: Dictionary = _herds[id]
		var sid: String = String(herd["settlement_id"])
		result[sid] = (
			int(result.get(sid, 0))
			+ _total_count(herd) * FEED_PER_ANIMAL_DAY * START_FEED_DAYS
		)
	return result


func herd_count() -> int:
	return _herds.size()


func herd_ids() -> Array[String]:
	var result: Array[String] = []
	for key in _herds.keys():
		result.append(String(key))
	result.sort()
	return result


func get_herd(id: String) -> Dictionary:
	if not _herds.has(id):
		return {}
	return (_herds[id] as Dictionary).duplicate(true)


func herds_for_settlement(settlement_id: String) -> Array:
	var result: Array = []
	for id in herd_ids():
		if String(_herds[id].get("settlement_id", "")) == settlement_id:
			result.append((_herds[id] as Dictionary).duplicate(true))
	return result


## Marks one day's care as done. Multiple workers in the same day are
## idempotent; care affects the next daily production batch.
## Performs one farmer slaughter action for all currently pending surplus
## adults. Returns {completed, slaughtered, meat, settlement_id}.
func mark_slaughter(id: String) -> Dictionary:
	if not _herds.has(id):
		return {"completed": false, "slaughtered": 0, "meat": 0}
	var herd: Dictionary = _herds[id]
	var pending: int = maxi(0, int(herd.get("pending_slaughter", 0)))
	if pending <= 0 or bool(herd.get("dead", false)):
		return {"completed": false, "slaughtered": 0, "meat": 0}
	var amount: int = mini(pending, int(herd.get("adults", 0)))
	if amount <= 0:
		herd["pending_slaughter"] = 0
		_herds[id] = herd
		return {"completed": false, "slaughtered": 0, "meat": 0}
	herd["adults"] = int(herd["adults"]) - amount
	herd["pending_slaughter"] = pending - amount
	herd["count"] = _total_count(herd)
	herd["slaughtered"] = int(herd.get("slaughtered", 0)) + amount
	_herds[id] = herd
	return {
		"completed": true,
		"slaughtered": amount,
		"meat": amount * MEAT_PER_SLAUGHTERED_ADULT,
		"settlement_id": String(herd["settlement_id"]),
	}


func mark_care(id: String, absolute_day: int) -> bool:
	if not _herds.has(id) or absolute_day <= 0:
		return false
	var herd: Dictionary = _herds[id]
	if bool(herd.get("dead", false)) or _total_count(herd) <= 0:
		return false
	if bool(herd.get("care_done", false)):
		return false
	herd["care_done"] = true
	herd["care_day"] = absolute_day
	_herds[id] = herd
	return true


## Feeds, settles and optionally advances the annual lifecycle for all herds.
## `feed_stock` is settlement id -> available plant food and is mutated by
## consumed feed. Care is consumed from the previous working day, then reset.
##
## Returns {feed_consumed, shortages, deaths, production, meat, births,
## slaughtered, cared_herds}.
func advance_to_day(absolute_day: int, feed_stock: Dictionary) -> Dictionary:
	var feed_consumed: Dictionary = {}
	var shortages: int = 0
	var shortages_by_settlement: Dictionary = {}
	var deaths: int = 0
	var production: Dictionary = {}
	var meat: Dictionary = {}
	var births: int = 0
	var slaughtered: int = 0
	var cared_herds: int = 0
	for id in herd_ids():
		var herd: Dictionary = _herds[id]
		if int(herd.get("last_processed_day", 0)) >= absolute_day:
			continue
		var count: int = _total_count(herd)
		if count <= 0 or bool(herd.get("dead", false)):
			herd["last_processed_day"] = absolute_day
			herd["care_done"] = false
			_herds[id] = herd
			continue
		var sid: String = String(herd["settlement_id"])
		var demand: int = count * FEED_PER_ANIMAL_DAY
		var available: int = maxi(0, int(feed_stock.get(sid, 0)))
		var consumed: int = mini(available, demand)
		if consumed > 0:
			feed_stock[sid] = available - consumed
			feed_consumed[sid] = int(feed_consumed.get(sid, 0)) + consumed
		var fed: bool = consumed >= demand and demand > 0
		var cared: bool = bool(herd.get("care_done", false))
		if cared:
			cared_herds += 1
		if fed:
			herd["fed_days"] = int(herd.get("fed_days", 0)) + 1
			herd["health"] = mini(MAX_HEALTH, int(herd.get("health", 0)) + HEALTH_GAIN_FED)
		else:
			herd["hungry_days"] = int(herd.get("hungry_days", 0)) + 1
			herd["health"] = maxi(0, int(herd.get("health", 0)) - HEALTH_LOSS_HUNGRY)
			shortages += 1
			shortages_by_settlement[sid] = (
				int(shortages_by_settlement.get(sid, 0)) + 1
			)
		if int(herd["health"]) <= 0:
			herd["dead"] = true
			herd["calves"] = 0
			herd["yearlings"] = 0
			herd["adults"] = 0
			herd["count"] = 0
			deaths += 1
		else:
			if fed and cared and int(herd["adults"]) > 0:
				production[sid] = (
					int(production.get(sid, 0))
					+ int(herd["adults"]) * MILK_PER_ADULT_DAY
				)
			if absolute_day % LIFECYCLE_DAYS == 0:
				var lifecycle: Dictionary = _advance_lifecycle(herd, absolute_day)
				births += int(lifecycle.get("births", 0))
				slaughtered += int(lifecycle.get("slaughtered", 0))
				var meat_amount: int = int(lifecycle.get("meat", 0))
				if meat_amount > 0:
					meat[sid] = int(meat.get(sid, 0)) + meat_amount
		herd["last_processed_day"] = absolute_day
		herd["care_done"] = false
		_herds[id] = herd
	return {
		"feed_consumed": feed_consumed,
		"shortages": shortages,
		"shortages_by_settlement": shortages_by_settlement,
		"deaths": deaths,
		"production": production,
		"meat": meat,
		"births": births,
		"slaughtered": slaughtered,
		"cared_herds": cared_herds,
	}


## Deterministic display-only animals. The returned list is capped per herd;
## `count` remains the authoritative herd size. Positions only depend on the
## world seed, herd id and visual index.
func visual_markers(world_seed: int) -> Array:
	var markers: Array = []
	for id in herd_ids():
		var herd: Dictionary = _herds[id]
		var count: int = _total_count(herd)
		var visible: int = mini(MAX_VISUAL_ANIMALS, count)
		var site: Vector2i = herd["site"]
		for index in range(visible):
			var hash_value: int = _mix(
				world_seed ^ _hash_string(id) ^ (index * 2654435761)
			)
			var dx: int = int(hash_value % 5) - 2
			var dy: int = int((hash_value / 5) % 3) - 1
			markers.append({
				"id": "%s_visual_%d" % [id, index],
				"herd_id": id,
				"species": String(herd["species"]),
				"position": Vector2(float(site.x) + float(dx), float(site.y) + float(dy)),
				"visual_index": index,
				"herd_count": count,
			})
	return markers


func get_state() -> Dictionary:
	return {
		"state_version": STATE_VERSION,
		"herds": _herds.duplicate(true),
	}


func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		return false
	var raw_herds: Variant = state.get("herds", {})
	if not (raw_herds is Dictionary):
		return false
	var next: Dictionary = {}
	for raw_id in (raw_herds as Dictionary).keys():
		var id: String = String(raw_id)
		var raw: Variant = raw_herds[raw_id]
		if not (raw is Dictionary):
			return false
		var herd: Dictionary = raw
		var site_value = herd.get("site", Vector2i.ZERO)
		if not (site_value is Vector2i):
			return false
		var total: int = maxi(0, int(herd.get("count", 0)))
		var adults: int = maxi(0, int(herd.get("adults", total)))
		var calves: int = maxi(0, int(herd.get("calves", 0)))
		var yearlings: int = maxi(0, int(herd.get("yearlings", 0)))
		if adults + calves + yearlings != total:
			total = adults + calves + yearlings
		next[id] = {
			"id": id,
			"farm_id": String(herd.get("farm_id", "")),
			"settlement_id": String(herd.get("settlement_id", "")),
			"site": site_value,
			"species": String(herd.get("species", SPECIES_CATTLE)),
			"count": total,
			"calves": calves,
			"yearlings": yearlings,
			"adults": adults,
			"health": clampi(int(herd.get("health", MAX_HEALTH)), 0, MAX_HEALTH),
			"care_done": bool(herd.get("care_done", false)),
			"care_day": int(herd.get("care_day", 0)),
			"last_processed_day": int(herd.get("last_processed_day", 0)),
			"last_lifecycle_year": int(herd.get("last_lifecycle_year", 0)),
			"dead": bool(herd.get("dead", false)),
			"fed_days": maxi(0, int(herd.get("fed_days", 0))),
			"hungry_days": maxi(0, int(herd.get("hungry_days", 0))),
			"births": maxi(0, int(herd.get("births", 0))),
			"slaughtered": maxi(0, int(herd.get("slaughtered", 0))),
			"pending_slaughter": maxi(0, int(herd.get("pending_slaughter", 0))),
		}
	_herds = next
	return true


func _advance_lifecycle(herd: Dictionary, absolute_day: int) -> Dictionary:
	var year: int = int(absolute_day / LIFECYCLE_DAYS) + 1
	if int(herd.get("last_lifecycle_year", 0)) >= year:
		return {}
	herd["adults"] = int(herd.get("adults", 0)) + int(herd.get("yearlings", 0))
	herd["yearlings"] = int(herd.get("calves", 0))
	herd["calves"] = 0
	var births: int = 0
	if (
		int(herd["adults"]) >= BREEDING_MIN_ADULTS
		and int(herd["health"]) >= BREEDING_HEALTH_MIN
	):
		herd["calves"] = int(herd["calves"]) + BREEDING_CALVES_PER_YEAR
		births = BREEDING_CALVES_PER_YEAR
	var surplus: int = maxi(0, int(herd["adults"]) - SLAUGHTER_KEEP_ADULTS)
	if surplus > 0:
		herd["pending_slaughter"] = int(herd.get("pending_slaughter", 0)) + surplus
	herd["count"] = _total_count(herd)
	herd["births"] = int(herd.get("births", 0)) + births
	herd["last_lifecycle_year"] = year
	return {
		"births": births,
		"slaughter_pending": surplus,
	}


func _total_count(herd: Dictionary) -> int:
	return (
		maxi(0, int(herd.get("calves", 0)))
		+ maxi(0, int(herd.get("yearlings", 0)))
		+ maxi(0, int(herd.get("adults", herd.get("count", 0))))
	)


func _hash_string(value: String) -> int:
	var result: int = 2166136261
	for i in range(value.length()):
		result = _mix(result ^ value.unicode_at(i))
	return result


func _mix(value: int) -> int:
	var result: int = value & 0xFFFFFFFF
	result = (result ^ (result >> 16)) * 0x45D9F3B
	result = result & 0xFFFFFFFF
	result = (result ^ (result >> 16)) * 0x45D9F3B
	result = result & 0xFFFFFFFF
	return result ^ (result >> 16)
