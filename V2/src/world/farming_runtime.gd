extends RefCounted

## Deterministic annual field state (V2).
##
## A field is fallow at world start. It can be sown only in the spring sowing
## window, grows through the year and becomes ripe in the autumn harvest
## window. Harvest resets it to fallow. Crops not harvested before the end of
## the harvest window are lost.
##
## The runtime does not own a clock, scheduler, RNG or economy. Callers pass
## explicit absolute sim days from SimCalendar. This keeps the state fully
## deterministic and saveable without a second time source.

const SimCalendarScript = preload("res://src/kernel/sim_calendar.gd")
const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")

const STATE_VERSION: int = 1
const HARVEST_GRAIN: int = BalanceProfileScript.FIELD_YIELD_GRAIN
const PLOW_WORK: int = 3
const SOW_WORK: int = 2
const MAINTENANCE_WORK: int = 1
const HARVEST_WORK: int = 2

const STATE_FALLOW: String = "fallow"
const STATE_SOWN: String = "sown"
const STATE_GROWING: String = "growing"
const STATE_PLOWING: String = "plowing"
const STATE_PLOWED: String = "plowed"
const STATE_SOWING: String = "sowing"
const STATE_HARVESTING: String = "harvesting"
const STATE_RIPE: String = "ripe"

var _fields: Dictionary = {}


func load_fields(records: Array) -> bool:
	_fields.clear()
	var next: Dictionary = {}
	for raw in records:
		if not (raw is Dictionary):
			return false
		var record: Dictionary = raw
		if String(record.get("kind", "")) != "field":
			continue
		var id: String = String(record.get("id", ""))
		if id.is_empty() or next.has(id):
			return false
		var crop_type: String = String(record.get("crop_type", "grain"))
		if crop_type.is_empty():
			return false
		var state: String = String(record.get("crop_state", STATE_FALLOW))
		if state not in [
			STATE_FALLOW,
			STATE_PLOWING,
			STATE_PLOWED,
			STATE_SOWING,
			STATE_SOWN,
			STATE_GROWING,
			STATE_RIPE,
			STATE_HARVESTING,
		]:
			return false
		next[id] = {
			"id": id,
			"crop_type": crop_type,
			"crop_state": state,
			"sown_absolute_day": int(record.get("sown_absolute_day", 0)),
			"crop_progress_days": maxi(0, int(record.get("crop_progress_days", 0))),
			"last_harvest_year": int(record.get("last_harvest_year", -1)),
			"work_done": maxi(0, int(record.get("work_done", 0))),
			"work_required": maxi(0, int(record.get("work_required", 0))),
			"maintenance_done": bool(record.get("maintenance_done", true)),
			"maintenance_work": maxi(0, int(record.get("maintenance_work", 0))),
		}
	_fields = next
	return true


func field_count() -> int:
	return _fields.size()


func field_ids() -> Array[String]:
	var result: Array[String] = []
	for key in _fields.keys():
		result.append(String(key))
	result.sort()
	return result


func get_field(id: String) -> Dictionary:
	if not _fields.has(id):
		return {}
	return (_fields[id] as Dictionary).duplicate(true)


## Sows a fallow field during the calendar sowing window.
func sow(id: String, absolute_day: int) -> bool:
	if not _fields.has(id):
		return false
	if not SimCalendarScript.is_sowing_day(absolute_day):
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) not in [STATE_FALLOW, STATE_PLOWED]:
		return false
	field["crop_state"] = STATE_SOWN
	field["sown_absolute_day"] = absolute_day
	field["crop_progress_days"] = 0
	field["maintenance_done"] = true
	field["maintenance_work"] = 0
	_fields[id] = field
	return true


## Starts plowing a fallow field in the calendar sowing window. Plowing needs
## PLOW_WORK worker actions before the field can be sown.
func begin_plowing(id: String, absolute_day: int) -> bool:
	if not _fields.has(id) or not SimCalendarScript.is_sowing_day(absolute_day):
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_FALLOW:
		return false
	field["crop_state"] = STATE_PLOWING
	field["work_done"] = 0
	field["work_required"] = PLOW_WORK
	_fields[id] = field
	return true


## Adds one worker's plowing progress. Returns true when plowing just completed.
func apply_plow_work(id: String, units: int = 1) -> bool:
	if not _fields.has(id) or units <= 0:
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_PLOWING:
		return false
	field["work_done"] = int(field.get("work_done", 0)) + units
	var required: int = int(field.get("work_required", PLOW_WORK))
	if int(field["work_done"]) < required:
		_fields[id] = field
		return false
	field["crop_state"] = STATE_PLOWED
	field["work_done"] = 0
	field["work_required"] = 0
	_fields[id] = field
	return true


## Starts sowing a plowed field. Sowing needs SOW_WORK worker actions and only
## becomes SOWN when the work is complete.
func begin_sowing(id: String, absolute_day: int) -> bool:
	if not _fields.has(id) or not SimCalendarScript.is_sowing_day(absolute_day):
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_PLOWED:
		return false
	field["crop_state"] = STATE_SOWING
	field["sown_absolute_day"] = absolute_day
	field["work_done"] = 0
	field["work_required"] = SOW_WORK
	_fields[id] = field
	return true


## Adds one worker's sowing progress. Returns true when sowing just completed.
func apply_sow_work(id: String, units: int = 1) -> bool:
	if not _fields.has(id) or units <= 0:
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_SOWING:
		return false
	field["work_done"] = int(field.get("work_done", 0)) + units
	var required: int = int(field.get("work_required", SOW_WORK))
	if int(field["work_done"]) < required:
		_fields[id] = field
		return false
	field["crop_state"] = STATE_SOWN
	field["crop_progress_days"] = 0
	field["work_done"] = 0
	field["work_required"] = 0
	field["maintenance_done"] = false
	field["maintenance_work"] = 0
	_fields[id] = field
	return true


## Adds one worker's field-care progress during GROWING. A field must be
## maintained before it can be harvested.
func apply_maintenance_work(id: String, units: int = 1) -> bool:
	if not _fields.has(id) or units <= 0:
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_GROWING:
		return false
	if bool(field.get("maintenance_done", false)):
		return false
	field["maintenance_work"] = int(field.get("maintenance_work", 0)) + units
	if int(field["maintenance_work"]) < MAINTENANCE_WORK:
		_fields[id] = field
		return false
	field["maintenance_done"] = true
	field["maintenance_work"] = 0
	_fields[id] = field
	return true


## Starts harvesting a ripe field. The field must have been maintained during
## growth. The field does not become fallow yet.
func begin_harvest(id: String, absolute_day: int) -> bool:
	if not _fields.has(id) or not SimCalendarScript.is_harvest_day(absolute_day):
		return false
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_RIPE:
		return false
	if not bool(field.get("maintenance_done", false)):
		return false
	field["crop_state"] = STATE_HARVESTING
	field["work_done"] = 0
	field["work_required"] = HARVEST_WORK
	_fields[id] = field
	return true


## Adds one worker's harvest progress. Returns {completed, grain, field_id}.
func apply_harvest_work(
	id: String, units: int = 1, absolute_day: int = -1
) -> Dictionary:
	if not _fields.has(id) or units <= 0:
		return {"completed": false, "grain": 0, "field_id": id}
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_HARVESTING:
		return {"completed": false, "grain": 0, "field_id": id}
	field["work_done"] = int(field.get("work_done", 0)) + units
	var required: int = int(field.get("work_required", HARVEST_WORK))
	if int(field["work_done"]) < required:
		_fields[id] = field
		return {"completed": false, "grain": 0, "field_id": id}
	field["crop_state"] = STATE_FALLOW
	field["crop_progress_days"] = 0
	field["work_done"] = 0
	field["work_required"] = 0
	field["maintenance_done"] = true
	field["maintenance_work"] = 0
	field["last_harvest_year"] = (
		SimCalendarScript.year_for_day(absolute_day) if absolute_day > 0 else -1
	)
	_fields[id] = field
	return {
		"completed": true,
		"grain": HARVEST_GRAIN,
		"field_id": id,
		"crop_type": String(field["crop_type"]),
	}


## Advances crop states to an absolute sim day. Returns
## {became_ripe, lost, harvested_ready}.
func advance_to_absolute_day(absolute_day: int) -> Dictionary:
	var became_ripe: int = 0
	var lost: int = 0
	var ready: int = 0
	for id in field_ids():
		var field: Dictionary = _fields[id]
		var state: String = String(field["crop_state"])
		if state in [STATE_PLOWING, STATE_PLOWED, STATE_SOWING]:
			continue
		if state == STATE_HARVESTING:
			if _after_harvest_window(field, absolute_day):
				field["crop_state"] = STATE_FALLOW
				field["crop_progress_days"] = 0
				field["work_done"] = 0
				field["work_required"] = 0
				lost += 1
				_fields[id] = field
			continue
		if state == STATE_FALLOW or state == STATE_RIPE:
			if state == STATE_RIPE:
				ready += 1
				if _after_harvest_window(field, absolute_day):
					field["crop_state"] = STATE_FALLOW
					field["crop_progress_days"] = 0
					lost += 1
					ready -= 1
				_fields[id] = field
			continue
		var sown_day: int = int(field["sown_absolute_day"])
		if sown_day <= 0 or absolute_day < sown_day:
			continue
		var progress: int = mini(
			SimCalendarScript.GROW_DAYS, absolute_day - sown_day
		)
		field["crop_progress_days"] = progress
		if _after_harvest_window(field, absolute_day):
			field["crop_state"] = STATE_FALLOW
			field["crop_progress_days"] = 0
			lost += 1
			_fields[id] = field
			continue
		var sow_year: int = SimCalendarScript.year_for_day(sown_day)
		var harvest_start: int = SimCalendarScript.harvest_start_absolute(sow_year)
		if (
			absolute_day >= harvest_start
			and progress >= SimCalendarScript.GROW_DAYS
		):
			if state != STATE_RIPE:
				became_ripe += 1
			field["crop_state"] = STATE_RIPE
			ready += 1
		elif state == STATE_SOWN:
			field["crop_state"] = STATE_GROWING
		_fields[id] = field
	return {
		"became_ripe": became_ripe,
		"lost": lost,
		"harvested_ready": ready,
	}


## Harvests a ripe field only inside the autumn harvest window.
func harvest(id: String, absolute_day: int) -> Dictionary:
	if not _fields.has(id):
		return {"ok": false, "reason": "unknown_field", "grain": 0}
	if not SimCalendarScript.is_harvest_day(absolute_day):
		return {"ok": false, "reason": "outside_harvest_window", "grain": 0}
	var field: Dictionary = _fields[id]
	if String(field["crop_state"]) != STATE_RIPE:
		return {"ok": false, "reason": "not_ripe", "grain": 0}
	if not bool(field.get("maintenance_done", false)):
		return {"ok": false, "reason": "not_maintained", "grain": 0}
	field["crop_state"] = STATE_FALLOW
	field["maintenance_done"] = true
	field["maintenance_work"] = 0
	field["crop_progress_days"] = 0
	field["last_harvest_year"] = SimCalendarScript.year_for_day(absolute_day)
	_fields[id] = field
	return {
		"ok": true,
		"reason": "",
		"grain": HARVEST_GRAIN,
		"field_id": id,
		"crop_type": String(field["crop_type"]),
	}


func get_state() -> Dictionary:
	return {
		"state_version": STATE_VERSION,
		"fields": _fields.duplicate(true),
	}


func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		return false
	var fields: Variant = state.get("fields", {})
	if not (fields is Dictionary):
		return false
	var next: Dictionary = {}
	for raw_id in (fields as Dictionary).keys():
		var id: String = String(raw_id)
		var raw: Variant = fields[raw_id]
		if not (raw is Dictionary):
			return false
		var record: Dictionary = raw
		var crop_state: String = String(record.get("crop_state", STATE_FALLOW))
		if crop_state not in [
			STATE_FALLOW,
			STATE_PLOWING,
			STATE_PLOWED,
			STATE_SOWING,
			STATE_SOWN,
			STATE_GROWING,
			STATE_RIPE,
			STATE_HARVESTING,
		]:
			return false
		next[id] = {
			"id": id,
			"crop_type": String(record.get("crop_type", "grain")),
			"crop_state": crop_state,
			"sown_absolute_day": int(record.get("sown_absolute_day", 0)),
			"crop_progress_days": maxi(0, int(record.get("crop_progress_days", 0))),
			"last_harvest_year": int(record.get("last_harvest_year", -1)),
			"work_done": maxi(0, int(record.get("work_done", 0))),
			"work_required": maxi(0, int(record.get("work_required", 0))),
			"maintenance_done": bool(record.get("maintenance_done", true)),
			"maintenance_work": maxi(0, int(record.get("maintenance_work", 0))),
		}
	_fields = next
	return true


func _after_harvest_window(field: Dictionary, absolute_day: int) -> bool:
	var sown_day: int = int(field["sown_absolute_day"])
	if sown_day <= 0:
		return false
	var year: int = SimCalendarScript.year_for_day(sown_day)
	return absolute_day > SimCalendarScript.harvest_end_absolute(year)
