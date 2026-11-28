extends Node

## Optional V2 technical 1k/10k daily-schedule profiles for `SettlementRuntime`.
##
## This is a technical load measurement only, not an M2 or M3 acceptance run and
## not a general performance claim. Both profiles use an identical explicit
## configuration for one settlement over exactly one standard day (86,400
## ticks); only `agent_count` differs (1,000 vs 10,000).
##
## Fixed deterministic load per profile:
## - seed = SEED (same for both profiles)
## - explicit day, night and work windows, slow test-local need rates, an eight-hour
##   work window and one explicit workplace
## - no hidden defaults from `src`; every value is test-local
## - one `BusinessLedger` with a test-local one-unit-per-tick mapping that books
##   contributions (never used by production code)
##
## Time budget: each tick is measured separately via `runtime.advance_to(tick)`.
## The first WARMUP_TICKS are not measured. Percentiles use nearest-rank on the
## sorted measured per-tick samples. No RNG, clock mutation, UI or camera side
## state is introduced. The 1k profile runs a second time (not reported) to
## confirm reproducible domain values. No M2/M3 claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const SETTLEMENT_PATH: String = "res://data/settlements/north.json"
const SETTLEMENT_ID: String = "north"
const RESOURCE_ID: String = "grain"

const SEED: int = 20261108
const POPULATIONS = [1000, 10000]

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

const ACCOUNT_ID: int = 1
const ACCOUNT_RESOURCE_ID: int = 1
const ACCOUNT_CAPACITY: int = 1000000000
const ACCOUNT_CASH: int = 1000000000
const UNITS_PER_TICK: int = 1

const WORKPLACE_ID: String = "north_daily_workplace"
const WORKPLACE_TILE: Vector2i = Vector2i(13, 12)

const MAX_EVENTS_PER_AGENT_DAY: float = 40.0
const MAX_REASONABLE_EVENTS: int = 50000000

var _failures: Array[String] = []
var _provider_records: Array = []
var _settlement_center: Vector2i = Vector2i(-1, -1)


func _ready() -> void:
	print((
		"V2_DAILY_PROFILES_BENCH "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1 "
		+ "seed=%d total_ticks=%d warmup_ticks=%d measured_ticks=%d"
	) % [
		SEED,
		TOTAL_TICKS,
		WARMUP_TICKS,
		TOTAL_TICKS - WARMUP_TICKS,
	])
	_load_settlement()
	var first_1k: Dictionary = _run_profile(1000, true)
	var profile_10k: Dictionary = _run_profile(10000, true)
	var repeat_1k: Dictionary = _run_profile(1000, false)
	_verify_reproducible(first_1k, repeat_1k)

	if _failures.is_empty():
		print("V2_DAILY_PROFILES_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DAILY_PROFILES_BENCH_FAILED: " + failure)
		print("V2_DAILY_PROFILES_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _load_settlement() -> void:
	var catalog = SettlementCatalogScript.new()
	_check(
		catalog.load_from_paths([SETTLEMENT_PATH]),
		"north settlement data loads"
	)
	_check(catalog.is_valid(), "north settlement data is valid")
	var north: Dictionary = catalog.get_settlement(SETTLEMENT_ID)
	_check(not north.is_empty(), "north settlement exists in V2 data")
	_settlement_center = _tile_from_value(north.get("center", []))
	_check_eq(
		_settlement_center,
		Vector2i(12, 12),
		"north center comes from V2 data"
	)
	_provider_records = catalog.providers()
	_check_eq(_provider_records.size(), 1, "north declares exactly one provider")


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
		"settlement_id": SETTLEMENT_ID,
		"settlement_center": _settlement_center,
		"provider_resource_id": RESOURCE_ID,
		"provider_records": _provider_records.duplicate(true),
		"account_id": ACCOUNT_ID,
		"account_resource_id": ACCOUNT_RESOURCE_ID,
		"account_capacity": ACCOUNT_CAPACITY,
		"account_cash": ACCOUNT_CASH,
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
		"workplaces": [{
			"id": WORKPLACE_ID,
			"settlement_id": SETTLEMENT_ID,
			"tile": WORKPLACE_TILE,
		}],
		"ticks_per_day": TICKS_PER_DAY,
		"night_start_tick": NIGHT_START_TICK,
		"night_end_tick": NIGHT_END_TICK,
		"work_start_tick": WORK_START_TICK,
		"work_end_tick": WORK_END_TICK,
	}


func _make_run(population: int) -> Dictionary:
	var ledger = BusinessLedgerScript.new([
		{"id": ACCOUNT_RESOURCE_ID, "capacity": ACCOUNT_CAPACITY, "initial": 0},
	], ACCOUNT_CASH)
	var state: Dictionary = {
		"bookings": 0,
		"booked_ticks": 0,
		"duplicate_bookings": 0,
		"failures": [],
	}
	var callback = func(id, start, end, account_id):
		var duration: int = int(end) - int(start)
		if duration <= 0:
			state["failures"].append(
				"non-positive accounting contribution interval"
			)
			return
		ledger.settle_claims([
			{
				"produce": [
					{
						"resource_id": ACCOUNT_RESOURCE_ID,
						"amount": duration * UNITS_PER_TICK,
					},
				],
				"consume": [],
				"wage": duration * UNITS_PER_TICK,
			},
		])
		state["bookings"] = int(state["bookings"]) + 1
		state["booked_ticks"] = int(state["booked_ticks"]) + duration
	var config: Dictionary = _base_config(population)
	config["delivery_callback"] = callback
	return {"config": config, "state": state, "ledger": ledger}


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
	var state: Dictionary = run["state"]
	var due_events: int = int(counters["due_events"])
	var due_per_agent: float = float(due_events) / float(population)
	var run_per_agent: float = (
		float(int(counters["run_events"])) / float(population)
	)
	var days: float = float(TOTAL_TICKS) / float(TICKS_PER_DAY)
	var deliveries: int = runtime.accounting_runtime().delivery_count()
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
		"due_per_agent_day": due_per_agent,
		"run_per_agent_day": run_per_agent,
		"counters": counters,
		"bookings": int(state["bookings"]),
		"bookings_per_day": float(int(state["bookings"])) / days,
		"booked_ticks": int(state["booked_ticks"]),
		"accounting_term_ticks": runtime.accounting_term_ticks(),
		"deliveries": deliveries,
		"deliveries_per_day": float(deliveries) / days,
		"scheduler_remaining": runtime.kernel().scheduler().size(),
		"static_memory_bytes": int(OS.get_static_memory_usage()),
		"alive": runtime.store().count_alive(),
		"tick": runtime.kernel().tick_index(),
		"duplicate_bookings": int(state["duplicate_bookings"]),
		"callback_failures": state["failures"].duplicate(),
		"rng_before": rng_before,
		"rng_after": rng_after,
	}
	if report:
		_report(label, result)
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


func _report(label: String, result: Dictionary) -> void:
	var counters: Dictionary = result["counters"]
	print((
		"V2_DAILY_PROFILES_BENCH_RAW profile=%s "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM population=%d seed=%d "
		+ "setup_us=%d measured_ticks=%d total_us=%d p50_us=%d p95_us=%d "
		+ "p99_us=%d max_us=%d events=%d due_events=%d "
		+ "due_per_agent_day=%.4f run_per_agent_day=%.4f night_sleeps=%d "
		+ "work_window_exits=%d accounting_term_ticks=%d bookings=%d "
		+ "bookings_per_day=%.4f booked_ticks=%d deliveries=%d "
		+ "deliveries_per_day=%.4f scheduler_remaining=%d "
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
		int(result["accounting_term_ticks"]),
		int(result["bookings"]),
		float(result["bookings_per_day"]),
		int(result["booked_ticks"]),
		int(result["deliveries"]),
		float(result["deliveries_per_day"]),
		int(result["scheduler_remaining"]),
		int(result["static_memory_bytes"]),
		int(counters["negative_needs"]),
		int(counters["out_of_bounds"]),
	])


func _verify(label: String, result: Dictionary) -> void:
	var population: int = int(result["population"])
	var counters: Dictionary = result["counters"]

	_check_eq(int(result["tick"]), TOTAL_TICKS, "%s clock reaches one day" % label)
	_check_eq(int(result["alive"]), population, "%s all agents stay alive" % label)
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
		float(result["run_per_agent_day"]) < MAX_EVENTS_PER_AGENT_DAY,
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
	_check_eq(
		int(counters["negative_needs"]), 0, "%s negative_needs is zero" % label
	)
	_check_eq(
		int(counters["out_of_bounds"]), 0, "%s out_of_bounds is zero" % label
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
	_check(
		int(result["bookings"]) > 0,
		"%s at least one contribution is booked" % label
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
		"bookings": int(result["bookings"]),
		"booked_ticks": int(result["booked_ticks"]),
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


func _tile_from_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		return value
	if value is Array and value.size() == 2:
		return Vector2i(int(value[0]), int(value[1]))
	return Vector2i(-1, -1)
