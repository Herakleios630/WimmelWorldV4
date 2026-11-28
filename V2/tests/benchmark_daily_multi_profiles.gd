extends Node

## Optional V2 technical 1k/10k daily multi-production profiles for
## `SettlementRuntime`.
##
## This is a technical load measurement only, not an M2 or M3 acceptance run and
## not a general performance claim. Both profiles use the identical explicit
## configuration for North+South from the V2 settlement data over exactly one
## standard day (86,400 ticks); only `agent_count` differs (1,000 vs 10,000).
##
## Fixed deterministic load per profile:
## - seed = SEED (same for both profiles)
## - two settlements, two accounts (resource_id 1 = grain, 2 = wood), two
##   workplaces with distinct test-local `job_id`s
## - explicit day, night and work windows and slow test-local need rates
## - no hidden defaults from `src`; every value is test-local
## - one `BusinessLedger` per account with a test-local one-unit-per-tick
##   mapping that books the account's own resource and one wage unit per
##   delivered interval (never used by production code)
##
## Time budget: each tick is measured separately via `runtime.advance_to(tick)`.
## The first WARMUP_TICKS are not measured. Percentiles use nearest-rank on the
## sorted measured per-tick samples. No RNG, clock mutation, UI or camera side
## state is introduced. The 1k profile runs a second time (not reported) to
## confirm reproducible domain values. No M2/M3 claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const NORTH_PATH: String = "res://data/settlements/north.json"
const SOUTH_PATH: String = "res://data/settlements/south.json"
const NORTH_ID: String = "north"
const SOUTH_ID: String = "south"

const SEED: int = 20261108

const WORLD_SIZE: int = 64
const TOTAL_TICKS: int = 86400
const WARMUP_TICKS: int = 3600

const TICKS_PER_DAY: int = 86400
const NIGHT_START_TICK: int = 79200
const NIGHT_END_TICK: int = 21600
const WORK_START_TICK: int = 28800
const WORK_END_TICK: int = 57600

const DECISION_INTERVAL: int = 3600
const ACCOUNTING_TERM_TICKS: int = 3600
const FIRST_DUE_SPAN: int = 1
const TICKS_PER_TILE: int = 2
const HUNGER_RATE: float = 0.002
const ENERGY_RATE: float = 0.0005
const SLEEP_RECOVERY: float = 50.0
const MAX_ENERGY: float = 100.0
const START_HUNGER_BASE: float = 5.0
const START_HUNGER_SPAN: int = 1
const START_ENERGY_BASE: float = 90.0
const START_ENERGY_SPAN: int = 1

const NORTH_ACCOUNT_ID: int = 1
const SOUTH_ACCOUNT_ID: int = 2
const NORTH_ACCOUNT_RESOURCE_ID: int = 1
const SOUTH_ACCOUNT_RESOURCE_ID: int = 2
const ACCOUNT_CAPACITY: int = 1000000000
const ACCOUNT_CASH: int = 1000000000
const UNITS_PER_TICK: int = 1

const NORTH_WORKPLACE_ID: String = "north_grain_farm"
const SOUTH_WORKPLACE_ID: String = "south_woodcutting"
const NORTH_JOB_ID: String = "grain_farmer"
const SOUTH_JOB_ID: String = "woodcutter"

const ACCOUNT_IDS = [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]

const MAX_EVENTS_PER_AGENT_DAY: float = 40.0
const MAX_REASONABLE_EVENTS: int = 50000000

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _workplaces: Array = []
var _centers: Dictionary = {}


func _ready() -> void:
	print((
		"V2_DAILY_MULTI_PROFILES_BENCH "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1 "
		+ "seed=%d total_ticks=%d warmup_ticks=%d measured_ticks=%d"
	) % [
		SEED,
		TOTAL_TICKS,
		WARMUP_TICKS,
		TOTAL_TICKS - WARMUP_TICKS,
	])
	_load_data()
	var first_1k: Dictionary = _run_profile(1000, true)
	var profile_10k: Dictionary = _run_profile(10000, true)
	var repeat_1k: Dictionary = _run_profile(1000, false)
	_verify_reproducible(first_1k, repeat_1k)

	if _failures.is_empty():
		print("V2_DAILY_MULTI_PROFILES_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DAILY_MULTI_PROFILES_BENCH_FAILED: " + failure)
		print("V2_DAILY_MULTI_PROFILES_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _load_data() -> void:
	var catalog = SettlementCatalogScript.new()
	_check(
		catalog.load_from_paths([NORTH_PATH, SOUTH_PATH]),
		"north and south settlement data load"
	)
	_check(catalog.is_valid(), "north and south settlement data are valid")
	var north: Dictionary = catalog.get_settlement(NORTH_ID)
	var south: Dictionary = catalog.get_settlement(SOUTH_ID)
	_check(not north.is_empty(), "north settlement exists in V2 data")
	_check(not south.is_empty(), "south settlement exists in V2 data")
	_centers[NORTH_ID] = _tile_from_value(north.get("center", []))
	_centers[SOUTH_ID] = _tile_from_value(south.get("center", []))
	_check_eq(
		_centers[NORTH_ID], Vector2i(12, 12), "north center comes from V2 data"
	)
	_check_eq(
		_centers[SOUTH_ID], Vector2i(20, 20), "south center comes from V2 data"
	)

	_providers = catalog.providers()
	_check_eq(_providers.size(), 2, "catalog declares one provider per settlement")

	_settlements = [
		{
			"id": NORTH_ID,
			"center": _centers[NORTH_ID],
			"account_id": NORTH_ACCOUNT_ID,
		},
		{
			"id": SOUTH_ID,
			"center": _centers[SOUTH_ID],
			"account_id": SOUTH_ACCOUNT_ID,
		},
	]
	_accounts = [
		{
			"id": NORTH_ACCOUNT_ID,
			"resource_id": NORTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
		{
			"id": SOUTH_ACCOUNT_ID,
			"resource_id": SOUTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
	]
	_workplaces = [
		{
			"id": NORTH_WORKPLACE_ID,
			"settlement_id": NORTH_ID,
			"tile": Vector2i(13, 12),
			"job_id": NORTH_JOB_ID,
		},
		{
			"id": SOUTH_WORKPLACE_ID,
			"settlement_id": SOUTH_ID,
			"tile": Vector2i(19, 19),
			"job_id": SOUTH_JOB_ID,
		},
	]


func _label(population: int) -> String:
	if population % 1000 == 0:
		return "%dk" % (population / 1000)
	return str(population)


func _base_config(population: int) -> Dictionary:
	return {
		"seed": SEED,
		"agent_count": population,
		"world_size": WORLD_SIZE,
		"terrain_world": false,
		"total_ticks": TOTAL_TICKS,
		"settlements": _settlements.duplicate(true),
		"accounts": _accounts.duplicate(true),
		"providers": _providers.duplicate(true),
		"workplaces": _workplaces.duplicate(true),
		"delivery_callback": Callable(),
		"delivery_log_limit": 0,
		"accounting_term_ticks": ACCOUNTING_TERM_TICKS,
		"decision_interval": DECISION_INTERVAL,
		"first_due_span": FIRST_DUE_SPAN,
		"ticks_per_tile": TICKS_PER_TILE,
		"hunger_rate": HUNGER_RATE,
		"energy_rate": ENERGY_RATE,
		"sleep_recovery": SLEEP_RECOVERY,
		"max_energy": MAX_ENERGY,
		"start_hunger_base": START_HUNGER_BASE,
		"start_hunger_span": START_HUNGER_SPAN,
		"start_energy_base": START_ENERGY_BASE,
		"start_energy_span": START_ENERGY_SPAN,
		"ticks_per_day": TICKS_PER_DAY,
		"night_start_tick": NIGHT_START_TICK,
		"night_end_tick": NIGHT_END_TICK,
		"work_start_tick": WORK_START_TICK,
		"work_end_tick": WORK_END_TICK,
	}


func _make_run(population: int) -> Dictionary:
	var ledgers: Dictionary = {
		NORTH_ACCOUNT_ID: BusinessLedgerScript.new([
			{
				"id": NORTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
			{
				"id": SOUTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
		], ACCOUNT_CASH),
		SOUTH_ACCOUNT_ID: BusinessLedgerScript.new([
			{
				"id": NORTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
			{
				"id": SOUTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
		], ACCOUNT_CASH),
	}
	var resource_by_account: Dictionary = {
		NORTH_ACCOUNT_ID: NORTH_ACCOUNT_RESOURCE_ID,
		SOUTH_ACCOUNT_ID: SOUTH_ACCOUNT_RESOURCE_ID,
	}
	var state: Dictionary = {
		"bookings": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"booked_ticks": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"duplicate_bookings": 0,
		"keys": {},
		"failures": [],
	}
	var callback = func(id, start, end, account_id):
		var duration: int = int(end) - int(start)
		if duration <= 0:
			state["failures"].append(
				"non-positive accounting contribution interval"
			)
			return
		if not ledgers.has(account_id):
			state["failures"].append("delivery for unknown account")
			return
		var key: String = "%d|%d|%d|%d" % [account_id, id, start, end]
		var count: int = int(state["keys"].get(key, 0)) + 1
		state["keys"][key] = count
		if count > 1:
			state["duplicate_bookings"] = int(state["duplicate_bookings"]) + 1
		var resource_id: int = int(resource_by_account.get(account_id, -1))
		ledgers[account_id].settle_claims([
			{
				"produce": [
					{
						"resource_id": resource_id,
						"amount": duration * UNITS_PER_TICK,
					},
				],
				"consume": [],
				"wage": duration * UNITS_PER_TICK,
			},
		])
		state["bookings"][account_id] = int(
			state["bookings"][account_id]
		) + 1
		state["booked_ticks"][account_id] = int(
			state["booked_ticks"][account_id]
		) + duration
	var config: Dictionary = _base_config(population)
	config["delivery_callback"] = callback
	return {"config": config, "state": state, "ledgers": ledgers}


func _run_profile(population: int, report: bool) -> Dictionary:
	var label: String = _label(population)
	var run: Dictionary = _make_run(population)
	var runtime = SettlementRuntimeScript.new()
	var setup_started: int = Time.get_ticks_usec()
	var configured: bool = runtime.configure(run["config"])
	var setup_us: int = Time.get_ticks_usec() - setup_started
	_check(configured, "%s runtime configuration succeeds" % label)
	_check(runtime.is_configured(), "%s runtime reports configured" % label)
	if not configured:
		return {}

	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var samples: Array = []
	var total_events: int = 0
	for tick in range(1, TOTAL_TICKS + 1):
		var started: int = Time.get_ticks_usec()
		var processed: int = runtime.advance_to(tick)
		var elapsed: int = Time.get_ticks_usec() - started
		total_events += processed
		if tick > WARMUP_TICKS:
			samples.append(elapsed)
	var rng_after: String = str(runtime.kernel().rng_streams().get_state())

	var sorted_samples: Array = samples.duplicate()
	sorted_samples.sort()
	var total_us: int = 0
	for sample in samples:
		total_us += int(sample)
	var max_us: int = (
		int(sorted_samples[sorted_samples.size() - 1])
		if not sorted_samples.is_empty()
		else -1
	)

	var counters: Dictionary = runtime.counters()
	var account_counters: Dictionary = counters["accounts"]
	var state: Dictionary = run["state"]
	var bookings: Dictionary = {}
	var booked_ticks: Dictionary = {}
	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in ACCOUNT_IDS:
		bookings[aid] = int(state["bookings"][aid])
		booked_ticks[aid] = int(state["booked_ticks"][aid])
		total_bookings += int(bookings[aid])
		total_booked_ticks += int(booked_ticks[aid])

	var due_events: int = int(counters["due_events"])
	var result: Dictionary = {
		"label": label,
		"population": population,
		"seed": SEED,
		"setup_us": setup_us,
		"measured_ticks": samples.size(),
		"total_us": total_us,
		"p50_us": _percentile(sorted_samples, 50),
		"p95_us": _percentile(sorted_samples, 95),
		"p99_us": _percentile(sorted_samples, 99),
		"max_us": max_us,
		"events": int(counters["run_events"]),
		"advanced_events": total_events,
		"due_events": due_events,
		"due_per_agent_day": float(due_events) / float(population),
		"run_per_agent_day": (
			float(int(counters["run_events"])) / float(population)
		),
		"counters": counters,
		"account_counters": account_counters,
		"bookings": bookings,
		"booked_ticks": booked_ticks,
		"ledgers": run["ledgers"],
		"total_bookings": total_bookings,
		"total_booked_ticks": total_booked_ticks,
		"deliveries": runtime.accounting_runtime().delivery_count(),
		"scheduler_remaining": runtime.kernel().scheduler().size(),
		"static_memory_bytes": int(OS.get_static_memory_usage()),
		"alive": runtime.store().count_alive(),
		"tick": runtime.kernel().tick_index(),
		"settlements": runtime.settlements().size(),
		"accounts": runtime.accounts().size(),
		"workplaces": runtime.workplaces().size(),
		"duplicate_bookings": int(state["duplicate_bookings"]),
		"callback_failures": state["failures"].duplicate(),
		"rng_before": rng_before,
		"rng_after": rng_after,
	}
	if report:
		_report(label, result, runtime, bookings, booked_ticks)
	_verify(label, result)
	return result


func _percentile(sorted_samples: Array, percentile: int) -> int:
	var count: int = sorted_samples.size()
	if count == 0:
		return -1
	var rank: int = int(ceil(float(percentile) * float(count) / 100.0))
	if rank < 1:
		rank = 1
	elif rank > count:
		rank = count
	return int(sorted_samples[rank - 1])


func _report(
	label: String,
	result: Dictionary,
	runtime,
	bookings: Dictionary,
	booked_ticks: Dictionary
) -> void:
	var counters: Dictionary = result["counters"]
	print((
		"V2_DAILY_MULTI_PROFILES_BENCH_RAW profile=%s "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM population=%d seed=%d "
		+ "setup_us=%d measured_ticks=%d total_us=%d p50_us=%d p95_us=%d "
		+ "p99_us=%d max_us=%d events=%d due_events=%d "
		+ "due_per_agent_day=%.4f run_per_agent_day=%.4f night_sleeps=%d "
		+ "work_window_exits=%d accounting_term_ticks=%d bookings=%d "
		+ "booked_ticks=%d deliveries=%d scheduler_remaining=%d "
		+ "static_memory_bytes=%d negative_needs=%d out_of_bounds=%d"
	) % [
		label,
		int(result["population"]),
		int(result["seed"]),
		int(result["setup_us"]),
		int(result["measured_ticks"]),
		int(result["total_us"]),
		int(result["p50_us"]),
		int(result["p95_us"]),
		int(result["p99_us"]),
		int(result["max_us"]),
		int(result["events"]),
		int(result["due_events"]),
		float(result["due_per_agent_day"]),
		float(result["run_per_agent_day"]),
		int(counters["night_sleeps"]),
		int(counters["work_window_exits"]),
		runtime.accounting_term_ticks(),
		int(result["total_bookings"]),
		int(result["total_booked_ticks"]),
		int(result["deliveries"]),
		int(result["scheduler_remaining"]),
		int(result["static_memory_bytes"]),
		int(counters["negative_needs"]),
		int(counters["out_of_bounds"]),
	])
	var account_counters: Dictionary = result["account_counters"]
	var ledgers: Dictionary = result["ledgers"]
	for aid in ACCOUNT_IDS:
		var c: Dictionary = account_counters[aid]
		var own_resource: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		print((
			"V2_DAILY_MULTI_PROFILES_BENCH_ACCOUNT_RAW profile=%s "
			+ "account_id=%d job=%s resource_id=%d work_entries=%d "
			+ "work_exits=%d work_arrivals=%d deliveries=%d "
			+ "delivered_ticks=%d bookings=%d booked_ticks=%d stock=%d cash=%d"
		) % [
			label,
			aid,
			_job_id_for(
				NORTH_ID if aid == NORTH_ACCOUNT_ID else SOUTH_ID
			),
			own_resource,
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["work_arrivals"]),
			int(c["deliveries"]),
			int(c["delivered_ticks"]),
			int(bookings[aid]),
			int(booked_ticks[aid]),
			ledgers[aid].get_stock(own_resource),
			ledgers[aid].get_cash(),
		])


func _verify(label: String, result: Dictionary) -> void:
	var population: int = int(result["population"])
	var counters: Dictionary = result["counters"]
	var account_counters: Dictionary = result["account_counters"]
	var settlement_counters: Dictionary = counters["settlements"]

	_check_eq(int(result["tick"]), TOTAL_TICKS, "%s clock reaches one day" % label)
	_check_eq(int(result["alive"]), population, "%s all agents stay alive" % label)
	_check_eq(int(result["settlements"]), 2, "%s two settlements" % label)
	_check_eq(int(result["accounts"]), 2, "%s two accounts" % label)
	_check_eq(int(result["workplaces"]), 2, "%s two workplaces" % label)
	_check_eq(
		int(result["measured_ticks"]),
		TOTAL_TICKS - WARMUP_TICKS,
		"%s measured ticks" % label
	)
	_check_eq(
		int(result["events"]),
		int(result["advanced_events"]),
		"%s event count equals advanced events" % label
	)
	_check(
		int(result["events"]) >= 0 and int(result["events"]) < MAX_REASONABLE_EVENTS,
		"%s event count stays bounded" % label
	)
	_check(int(result["due_events"]) > 0, "%s due events exist" % label)
	_check(
		float(result["due_per_agent_day"]) > 0.0
		and float(result["due_per_agent_day"]) < MAX_EVENTS_PER_AGENT_DAY,
		"%s due events per agent and day stay below the coarse bound" % label
	)
	_check(
		float(result["run_per_agent_day"]) > 0.0
		and float(result["run_per_agent_day"]) < MAX_EVENTS_PER_AGENT_DAY,
		"%s run events per agent and day stay below the coarse bound" % label
	)
	_check(
		int(counters["night_sleeps"]) > 0,
		"%s agents sleep at night" % label
	)
	_check(
		int(counters["work_window_exits"]) > 0,
		"%s work is closed at the work-window edge" % label
	)

	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		_check(
			int(c["work_entries"]) > 0 and int(c["work_arrivals"]) > 0,
			"%s settlement %s is active" % [label, sid]
		)
		_check_eq(
			int(c["negative_needs"]),
			0,
			"%s settlement %s negative_needs" % [label, sid]
		)
		_check_eq(
			int(c["out_of_bounds"]),
			0,
			"%s settlement %s out_of_bounds" % [label, sid]
		)

	for aid in ACCOUNT_IDS:
		var c: Dictionary = account_counters[aid]
		var bookings: int = int(result["bookings"][aid])
		var booked_ticks: int = int(result["booked_ticks"][aid])
		_check(bookings > 0, "%s account %d books contributions" % [label, aid])
		_check(booked_ticks > 0, "%s account %d books worked ticks" % [label, aid])
		_check(
			int(c["work_entries"]) > 0 and int(c["work_arrivals"]) > 0,
			"%s account %d is active" % [label, aid]
		)
		_check_eq(
			int(c["deliveries"]),
			bookings,
			"%s account %d delivery count equals callback count" % [label, aid]
		)
		_check_eq(
			int(c["delivered_ticks"]),
			booked_ticks,
			"%s account %d delivered ticks equal booked ticks" % [label, aid]
		)

	_check_eq(
		int(result["duplicate_bookings"]),
		0,
		"%s no contribution interval is booked twice" % label
	)
	_check(
		(result["callback_failures"] as Array).is_empty(),
		"%s callback reports no invalid interval" % label
	)
	_check_eq(
		int(result["deliveries"]),
		int(result["total_bookings"]),
		"%s total deliveries equal callback count" % label
	)
	_check_eq(
		int(counters["negative_needs"]), 0, "%s negative_needs is zero" % label
	)
	_check_eq(
		int(counters["out_of_bounds"]), 0, "%s out_of_bounds is zero" % label
	)
	_check_eq(
		str(result["rng_after"]),
		str(result["rng_before"]),
		"%s runtime consumes no RNG" % label
	)
	_check(
		int(result["scheduler_remaining"]) >= 0
		and int(result["scheduler_remaining"]) <= 4 * population + 8,
		"%s scheduler has no unbounded pending backlog" % label
	)

	var p50: int = int(result["p50_us"])
	var p95: int = int(result["p95_us"])
	var p99: int = int(result["p99_us"])
	var max_us: int = int(result["max_us"])
	_check(p50 >= 0, "%s p50 present" % label)
	_check(p95 >= 0, "%s p95 present" % label)
	_check(p99 >= 0, "%s p99 present" % label)
	_check(
		p50 <= p95 and p95 <= p99 and p99 <= max_us,
		"%s percentiles ordered" % label
	)


func _domain_signature(result: Dictionary) -> Dictionary:
	return {
		"population": int(result["population"]),
		"seed": int(result["seed"]),
		"tick": int(result["tick"]),
		"alive": int(result["alive"]),
		"counters": result["counters"],
		"bookings": result["bookings"],
		"booked_ticks": result["booked_ticks"],
		"total_bookings": int(result["total_bookings"]),
		"total_booked_ticks": int(result["total_booked_ticks"]),
		"deliveries": int(result["deliveries"]),
		"scheduler_remaining": int(result["scheduler_remaining"]),
		"duplicate_bookings": int(result["duplicate_bookings"]),
		"events": int(result["events"]),
		"due_events": int(result["due_events"]),
	}


func _verify_reproducible(first: Dictionary, second: Dictionary) -> void:
	if first.is_empty() or second.is_empty():
		_check(false, "1k reproducibility runs are both configured")
		return
	_check_eq(
		_domain_signature(second),
		_domain_signature(first),
		"a second 1k run yields identical domain values"
	)


func _job_id_for(sid: String) -> String:
	if sid == NORTH_ID:
		return NORTH_JOB_ID
	if sid == SOUTH_ID:
		return SOUTH_JOB_ID
	return ""


func _tile_from_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		return value
	if value is Array and value.size() == 2:
		return Vector2i(int(value[0]), int(value[1]))
	return Vector2i(-1, -1)
