extends RefCounted

## Deterministic settlement x job cohort simulation.
##
## Cohorts are aggregate records. No individual agent events, movement, IDs or
## camera state are involved. Daily steps consume and produce grain from
## explicit job rates. This is a separate super-speed fidelity mode, not the
## detail SettlementRuntime.

const STATE_VERSION: int = 1
const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")

const FOOD_PER_PERSON_DAY: int = BalanceProfileScript.COHORT_FOOD_PER_PERSON_DAY
const GRAIN_PER_FARMER_DAY: int = BalanceProfileScript.COHORT_GRAIN_PER_FARMER_DAY
const HARVEST_DAY: int = 240
const FIELD_YIELD: int = BalanceProfileScript.FIELD_YIELD_GRAIN
const FEED_PER_ANIMAL_DAY: int = BalanceProfileScript.LIVESTOCK_FEED_PER_ANIMAL_DAY
const BIRTHS_PER_1000_YEAR: int = BalanceProfileScript.COHORT_BIRTHS_PER_1000_YEAR
const DEATHS_PER_1000_YEAR: int = BalanceProfileScript.COHORT_DEATHS_PER_1000_YEAR

var _cohorts: Dictionary = {}
var _food_stock: Dictionary = {}
var _hunger_days: Dictionary = {}
var _last_day: int = 0
var _food_per_person_day: int = FOOD_PER_PERSON_DAY
var _grain_per_farmer_day: int = GRAIN_PER_FARMER_DAY
var _fields: Dictionary = {}
var _herds: Dictionary = {}
var _harvested_year: Dictionary = {}
var _last_demography_year: Dictionary = {}
var _births_per_1000_year: int = BIRTHS_PER_1000_YEAR
var _deaths_per_1000_year: int = DEATHS_PER_1000_YEAR


func configure(
	records: Array,
	initial_food: Dictionary = {},
	food_per_person_day: int = FOOD_PER_PERSON_DAY,
	grain_per_farmer_day: int = GRAIN_PER_FARMER_DAY,
	fields_by_settlement: Dictionary = {},
	herds_by_settlement: Dictionary = {}
) -> bool:
	if food_per_person_day < 0 or grain_per_farmer_day < 0:
		return false
	_cohorts.clear()
	_food_stock.clear()
	_hunger_days.clear()
	for raw in records:
		if not (raw is Dictionary):
			return false
		var record: Dictionary = raw
		var sid: String = String(record.get("settlement_id", ""))
		var job: String = String(record.get("job_id", "unassigned"))
		var population: int = int(record.get("population", 0))
		if sid.is_empty() or job.is_empty() or population < 0:
			return false
		if not _cohorts.has(sid):
			_cohorts[sid] = {}
			_food_stock[sid] = maxi(0, int(initial_food.get(sid, 0)))
			_hunger_days[sid] = 0
			_fields[sid] = maxi(0, int(fields_by_settlement.get(sid, 0)))
			_herds[sid] = maxi(0, int(herds_by_settlement.get(sid, 0)))
			_harvested_year[sid] = -1
			_last_demography_year[sid] = 0
		var jobs: Dictionary = _cohorts[sid]
		jobs[job] = int(jobs.get(job, 0)) + population
	_food_per_person_day = food_per_person_day
	_grain_per_farmer_day = grain_per_farmer_day
	_last_day = 0
	return true


func settlement_ids() -> Array[String]:
	var result: Array[String] = []
	for sid in _cohorts.keys():
		result.append(String(sid))
	result.sort()
	return result


func population(sid: String) -> int:
	if not _cohorts.has(sid):
		return 0
	var total: int = 0
	for count in (_cohorts[sid] as Dictionary).values():
		total += int(count)
	return total


func workers(sid: String) -> int:
	if not _cohorts.has(sid):
		return 0
	var total: int = 0
	var jobs: Dictionary = _cohorts[sid]
	for job in jobs.keys():
		if String(job) != "unassigned" and String(job) != "children":
			total += int(jobs[job])
	return total


func total_population() -> int:
	var total: int = 0
	for sid in settlement_ids():
		total += population(sid)
	return total


func get_food_stock() -> Dictionary:
	return _food_stock.duplicate(true)


func food_stock(sid: String) -> int:
	return int(_food_stock.get(sid, 0))


func hunger_days(sid: String) -> int:
	return int(_hunger_days.get(sid, 0))


func last_day() -> int:
	return _last_day


func set_last_day(day: int) -> void:
	_last_day = maxi(0, day)


## Advances one or more whole days. No partial-day step is allowed.
func advance_days(days: int) -> Dictionary:
	if days < 0:
		return {}
	var consumed_total: int = 0
	var produced_total: int = 0
	var shortages: int = 0
	var births: int = 0
	var deaths: int = 0
	for _step in range(days):
		_last_day += 1
		for sid in settlement_ids():
			var jobs: Dictionary = _cohorts[sid]
			var production: int = int(jobs.get("farmer", 0)) * _grain_per_farmer_day
			var year: int = int((_last_day - 1) / 365) + 1
			if _last_day % 365 == HARVEST_DAY and int(_harvested_year[sid]) < year:
				production += int(_fields.get(sid, 0)) * FIELD_YIELD
				_harvested_year[sid] = year
			_food_stock[sid] = int(_food_stock[sid]) + production
			produced_total += production
			var herd_feed: int = int(_herds.get(sid, 0)) * FEED_PER_ANIMAL_DAY
			var available: int = int(_food_stock[sid])
			var fed: int = mini(available, herd_feed)
			_food_stock[sid] = available - fed
			var demand: int = population(sid) * _food_per_person_day
			available = int(_food_stock[sid])
			var consumed: int = mini(available, demand)
			_food_stock[sid] = available - consumed
			consumed_total += consumed
			if consumed < demand:
				shortages += 1
				_hunger_days[sid] = int(_hunger_days[sid]) + 1
			else:
				_hunger_days[sid] = 0
			if _last_day % 365 == 0:
				var demographic_year: int = int(_last_day / 365)
				if demographic_year > int(_last_demography_year.get(sid, 0)):
					var population_now: int = population(sid)
					var born: int = int(ceil(
						float(population_now) * float(_births_per_1000_year) / 1000.0
					))
					var died: int = int(ceil(
						float(population_now) * float(_deaths_per_1000_year) / 1000.0
					))
					_add_population(sid, "children", born)
					_remove_population(sid, died)
					births += born
					deaths += died
					_last_demography_year[sid] = demographic_year
	return {
		"days": days,
		"consumed": consumed_total,
		"produced": produced_total,
		"shortages": shortages,
		"births": births,
		"deaths": deaths,
	}


func _add_population(sid: String, job: String, amount: int) -> void:
	if amount <= 0 or not _cohorts.has(sid):
		return
	var jobs: Dictionary = _cohorts[sid]
	jobs[job] = int(jobs.get(job, 0)) + amount
	_cohorts[sid] = jobs


func _remove_population(sid: String, amount: int) -> void:
	if amount <= 0 or not _cohorts.has(sid):
		return
	var remaining: int = amount
	var jobs: Dictionary = _cohorts[sid]
	var keys: Array = jobs.keys()
	keys.sort_custom(
		func(a, b) -> bool:
			if String(a) == "children" and String(b) != "children":
				return false
			if String(b) == "children" and String(a) != "children":
				return true
			return String(a) < String(b)
	)
	for key in keys:
		if remaining <= 0:
			break
		var take: int = mini(remaining, int(jobs[key]))
		jobs[key] = int(jobs[key]) - take
		remaining -= take
		if int(jobs[key]) == 0:
			jobs.erase(key)
	_cohorts[sid] = jobs


func get_state() -> Dictionary:
	return {
		"state_version": STATE_VERSION,
		"cohorts": _cohorts.duplicate(true),
		"food_stock": _food_stock.duplicate(true),
		"hunger_days": _hunger_days.duplicate(true),
		"last_day": _last_day,
		"food_per_person_day": _food_per_person_day,
		"grain_per_farmer_day": _grain_per_farmer_day,
		"fields": _fields.duplicate(true),
		"herds": _herds.duplicate(true),
		"harvested_year": _harvested_year.duplicate(true),
		"last_demography_year": _last_demography_year.duplicate(true),
		"births_per_1000_year": _births_per_1000_year,
		"deaths_per_1000_year": _deaths_per_1000_year,
	}


func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		return false
	var cohorts_value: Variant = state.get("cohorts", {})
	var stock_value: Variant = state.get("food_stock", {})
	var hunger_value: Variant = state.get("hunger_days", {})
	if not (cohorts_value is Dictionary):
		return false
	if not (stock_value is Dictionary) or not (hunger_value is Dictionary):
		return false
	var next: Dictionary = {}
	for raw_sid in (cohorts_value as Dictionary).keys():
		var sid: String = String(raw_sid)
		var jobs_value: Variant = cohorts_value[raw_sid]
		if not (jobs_value is Dictionary):
			return false
		var jobs: Dictionary = {}
		for raw_job in (jobs_value as Dictionary).keys():
			jobs[String(raw_job)] = maxi(0, int(jobs_value[raw_job]))
		next[sid] = jobs
	_cohorts = next
	_food_stock = {}
	for key in stock_value.keys():
		_food_stock[String(key)] = maxi(0, int(stock_value[key]))
	_hunger_days = {}
	for key in hunger_value.keys():
		_hunger_days[String(key)] = maxi(0, int(hunger_value[key]))
	_last_day = maxi(0, int(state.get("last_day", 0)))
	_food_per_person_day = maxi(0, int(state.get("food_per_person_day", FOOD_PER_PERSON_DAY)))
	_grain_per_farmer_day = maxi(0, int(state.get("grain_per_farmer_day", GRAIN_PER_FARMER_DAY)))
	_fields = {}
	for key in state.get("fields", {}).keys():
		_fields[String(key)] = maxi(0, int(state["fields"][key]))
	_herds = {}
	for key in state.get("herds", {}).keys():
		_herds[String(key)] = maxi(0, int(state["herds"][key]))
	_harvested_year = {}
	for key in state.get("harvested_year", {}).keys():
		_harvested_year[String(key)] = int(state["harvested_year"][key])
	_last_demography_year = {}
	for key in state.get("last_demography_year", {}).keys():
		_last_demography_year[String(key)] = int(state["last_demography_year"][key])
	_births_per_1000_year = maxi(0, int(state.get("births_per_1000_year", BIRTHS_PER_1000_YEAR)))
	_deaths_per_1000_year = maxi(0, int(state.get("deaths_per_1000_year", DEATHS_PER_1000_YEAR)))
	return true
