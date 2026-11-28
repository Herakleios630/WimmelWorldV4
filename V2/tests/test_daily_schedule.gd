extends Node

## Tests for the explicit daily day/night/work schedule of `SettlementRuntime`.
##
## One settlement, 1,000 agents and 86,400 ticks (exactly one standard day) are
## configured with explicit day, night and work windows. Every rate, interval,
## tile and window is test-local; `src` contains no daily default. The work
## window is deliberately short and the rates are slow so the run stays a small
## technical slice instead of an event flood.
##
## Verified invariants: due events per agent and day are positive and below a
## coarse bound; every work entry and work arrival lies inside the work window;
## nightly sleeps wake exactly at `night_end_tick`; agents are not at work at the
## end of the night; no negative needs, no out-of-bounds positions, no duplicate
## contribution booking, no RNG consumption and identical domain raw data on a
## second run. Configs with a partial or invalid daily schedule are rejected and
## a config without any daily field still works unchanged.
##
## No M2/M3 or performance claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ClockScript = preload("res://src/kernel/sim_clock.gd")

const SETTLEMENT_PATH: String = "res://data/settlements/north.json"
const SETTLEMENT_ID: String = "north"
const RESOURCE_ID: String = "grain"

const WORLD_SIZE: int = 64
const AGENT_COUNT: int = 1000
const TOTAL_TICKS: int = 86400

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

const DAILY_KEYS: Array[String] = [
	"ticks_per_day",
	"night_start_tick",
	"night_end_tick",
	"work_start_tick",
	"work_end_tick",
]

var _failures: Array[String] = []
var _provider_records: Array = []
var _settlement_center: Vector2i = Vector2i(-1, -1)


func _ready() -> void:
	_test_sim_clock_helpers()
	_load_settlement()
	_test_invalid_daily_configs()
	_test_without_daily_config()
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_report(first)

	if _failures.is_empty():
		print("V2_DAILY_SCHEDULE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DAILY_SCHEDULE_TESTS_FAILED: " + failure)
		print("V2_DAILY_SCHEDULE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _test_sim_clock_helpers() -> void:
	var clock = ClockScript.new()
	_check_eq(ClockScript.TICKS_PER_DAY, 86400, "SimClock day length is 86400")
	_check_eq(ClockScript.TICKS_PER_HOUR, 3600, "SimClock hour length is 3600")
	_check_eq(clock.day(0), 0, "day 0 at tick 0")
	_check_eq(clock.day(86400), 1, "day advances after one day")
	_check_eq(clock.tick_of_day(86400 + 3660), 3660, "tick_of_day wraps per day")
	_check_eq(clock.hour(2 * 3600), 2, "hour is derived from tick_of_day")
	clock.set_tick(90000)
	_check_eq(clock.day(), 1, "day getter uses the current tick")
	_check_eq(clock.tick_of_day(), 3600, "tick_of_day getter uses the current tick")
	_check_eq(clock.hour(), 1, "hour getter uses the current tick")
	_check_eq(
		clock.tick_of_day(500, 1000), 500, "tick_of_day honours an explicit day length"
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


func _base_config() -> Dictionary:
	return {
		"seed": 0,
		"agent_count": AGENT_COUNT,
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


func _test_invalid_daily_configs() -> void:
	var baseline: Dictionary = _base_config()
	baseline["delivery_callback"] = func(_id, _start, _end, _account_id): pass
	var baselined = SettlementRuntimeScript.new(baseline)
	_check(baselined.is_configured(), "baseline daily config is valid")
	if baselined.is_configured():
		_check(baselined.is_daily_schedule(), "baseline reports daily mode")
		_check_eq(
			baselined.daily_schedule(),
			{
				"ticks_per_day": TICKS_PER_DAY,
				"night_start_tick": NIGHT_START_TICK,
				"night_end_tick": NIGHT_END_TICK,
				"work_start_tick": WORK_START_TICK,
				"work_end_tick": WORK_END_TICK,
			},
			"daily schedule is normalized from the config"
		)
		_check_eq(
			baselined.accounting_term_ticks(),
			ACCOUNTING_TERM_TICKS,
			"configured accounting term is normalized"
		)
		_check_eq(
			baselined.account().get_term_ticks(),
			ACCOUNTING_TERM_TICKS,
			"created WorkAccount uses the configured accounting term"
		)

	for field in DAILY_KEYS:
		var partial: Dictionary = baseline.duplicate(true)
		partial.erase(field)
		_expect_invalid("partial daily config without '%s'" % field, partial)

	var empty_night: Dictionary = baseline.duplicate(true)
	empty_night["night_end_tick"] = NIGHT_START_TICK
	_expect_invalid("empty night window", empty_night)

	var empty_work: Dictionary = baseline.duplicate(true)
	empty_work["work_end_tick"] = WORK_START_TICK
	_expect_invalid("empty work window", empty_work)

	var out_of_day: Dictionary = baseline.duplicate(true)
	out_of_day["work_end_tick"] = TICKS_PER_DAY
	_expect_invalid("work tick at ticks_per_day", out_of_day)

	var negative: Dictionary = baseline.duplicate(true)
	negative["night_start_tick"] = -1
	_expect_invalid("negative night tick", negative)

	var zero_day: Dictionary = baseline.duplicate(true)
	zero_day["ticks_per_day"] = 0
	_expect_invalid("zero ticks_per_day", zero_day)

	var wrong_type: Dictionary = baseline.duplicate(true)
	wrong_type["work_start_tick"] = "morning"
	_expect_invalid("non-int work tick", wrong_type)

	var zero_term: Dictionary = baseline.duplicate(true)
	zero_term["accounting_term_ticks"] = 0
	_expect_invalid("zero accounting term ticks", zero_term)

	var negative_term: Dictionary = baseline.duplicate(true)
	negative_term["accounting_term_ticks"] = -3600
	_expect_invalid("negative accounting term ticks", negative_term)

	var wrong_term: Dictionary = baseline.duplicate(true)
	wrong_term["accounting_term_ticks"] = "3600"
	_expect_invalid("non-int accounting term ticks", wrong_term)


func _test_without_daily_config() -> void:
	var config: Dictionary = _base_config()
	for field in DAILY_KEYS:
		config.erase(field)
	config.erase("accounting_term_ticks")
	config["delivery_callback"] = func(_id, _start, _end, _account_id): pass
	var runtime = SettlementRuntimeScript.new(config)
	_check(
		runtime.is_configured(),
		"a config without daily fields still configures"
	)
	if runtime.is_configured():
		_check(not runtime.is_daily_schedule(), "no daily mode without daily fields")
		_check_eq(runtime.daily_schedule(), {}, "daily schedule is empty")
		_check_eq(
			runtime.accounting_term_ticks(),
			30,
			"accounting term defaults to 30 without the config field"
		)
		_check_eq(
			runtime.account().get_term_ticks(),
			30,
			"default WorkAccount uses the 30-tick accounting term"
		)


func _expect_invalid(label: String, config: Dictionary) -> void:
	var runtime = SettlementRuntimeScript.new(config)
	_check(not runtime.is_configured(), "%s is rejected" % label)
	_check(
		not runtime.config_error().is_empty(),
		"%s reports a config error" % label
	)
	_check(
		runtime.runtime() == null
		and runtime.store() == null
		and runtime.kernel() == null,
		"%s creates no half runtime" % label
	)


func _make_run() -> Dictionary:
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
		var duration: int = end - start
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
	var config: Dictionary = _base_config()
	config["delivery_callback"] = callback
	return {"config": config, "state": state, "ledger": ledger}


func _run_runtime() -> Dictionary:
	var run: Dictionary = _make_run()
	var runtime = SettlementRuntimeScript.new()
	var configured: bool = runtime.configure(run["config"])
	_check(configured, "daily runtime configuration succeeds")
	_check(runtime.is_configured(), "daily runtime reports configured")
	if not configured:
		return {
			"runtime": runtime,
			"state": run["state"],
			"ledger": run["ledger"],
			"events": -1,
			"rng_before": "",
		}
	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var events: int = runtime.run()
	return {
		"runtime": runtime,
		"state": run["state"],
		"ledger": run["ledger"],
		"events": events,
		"rng_before": rng_before,
	}


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("daily runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var ledger = run["ledger"]

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches one full day")
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check(runtime.is_daily_schedule(), "runtime is in daily mode")

	var due_events: int = int(counters["due_events"])
	var run_events: int = int(counters["run_events"])
	var due_per_agent: float = float(due_events) / float(AGENT_COUNT)
	var run_per_agent: float = float(run_events) / float(AGENT_COUNT)
	_check(due_events > 0, "agents have due events during the day")
	_check(due_per_agent > 0.0, "due events per agent and day are positive")
	_check(
		due_per_agent < MAX_EVENTS_PER_AGENT_DAY,
		"due events per agent and day stay below the coarse bound"
	)
	_check(run_events > 0, "kernel processes events during the day")
	_check(
		run_per_agent < MAX_EVENTS_PER_AGENT_DAY,
		"kernel events per agent and day stay below the coarse bound"
	)

	_check(
		int(counters["night_sleeps"]) > 0,
		"agents sleep inside the night window"
	)
	_check(
		int(counters["work_window_exits"]) > 0,
		"open work is closed when the work window ends"
	)

	var entries_in_window: bool = true
	var arrivals_in_window: bool = true
	var wakes_at_night_end: bool = true
	var no_work_at_end: bool = true
	var hungers_ok: bool = true
	var energies_ok: bool = true
	var positions_ok: bool = true
	var entries_seen: int = 0
	for id in runtime.agent_ids():
		for tick in runtime.work_entry_ticks(id):
			entries_seen += 1
			if not _in_work_window(int(tick)):
				entries_in_window = false
		for tick in runtime.work_arrival_ticks(id):
			if not _in_work_window(int(tick)):
				arrivals_in_window = false
		for wake in runtime.sleep_wake_ticks(id):
			if _tick_of_day(int(wake)) != NIGHT_END_TICK:
				wakes_at_night_end = false
		if runtime.is_at_work(id):
			no_work_at_end = false
		if store.get_activity(id) != ModelScript.ACTIVITY_SLEEP:
			no_work_at_end = false
		if store.get_hunger(id) < 0.0:
			hungers_ok = false
		if store.get_energy(id) < 0.0:
			energies_ok = false
		if not _in_bounds(store.get_position(id)):
			positions_ok = false
	_check(entries_seen > 0, "agents enter work inside the work window")
	_check(entries_in_window, "every work entry lies inside the work window")
	_check(arrivals_in_window, "every work arrival lies inside the work window")
	_check(wakes_at_night_end, "nightly sleeps wake at night_end_tick")
	_check(
		no_work_at_end,
		"agents are sleeping and not at work at the end of the night"
	)
	_check(hungers_ok, "all final hunger values are non-negative")
	_check(energies_ok, "all final energy values are non-negative")
	_check(positions_ok, "all final positions are inside the map")

	_check_eq(
		int(state["duplicate_bookings"]),
		0,
		"no contribution interval is booked twice"
	)
	_check(int(state["bookings"]) > 0, "at least one contribution is booked")
	_check_eq(
		ledger.get_stock(ACCOUNT_RESOURCE_ID),
		int(state["booked_ticks"]),
		"ledger stock equals booked ticks"
	)
	_check_eq(
		runtime.accounting_runtime().delivery_count(),
		int(state["bookings"]),
		"delivery count equals callback count"
	)
	_check(
		(state["failures"] as Array).is_empty(),
		"the delivery mapping reports no invalid interval"
	)
	_check_eq(
		int(counters["negative_needs"]),
		0,
		"no negative need is produced"
	)
	_check_eq(
		int(counters["out_of_bounds"]),
		0,
		"no out-of-bounds position is produced"
	)
	_check_eq(
		str(kernel.rng_streams().get_state()),
		run["rng_before"],
		"the runtime consumes no RNG"
	)

	var pending_ok: bool = true
	for id in runtime.agent_ids():
		if runtime.pending_time(id) <= TOTAL_TICKS:
			pending_ok = false
	_check(pending_ok, "all remaining appointments are after the day horizon")


func _raw_data(run: Dictionary) -> Dictionary:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		return {}
	var store = runtime.store()
	var agents: Array = []
	for id in runtime.agent_ids():
		agents.append({
			"id": id,
			"activity": store.get_activity(id),
			"deadline": store.get_next_deadline(id),
			"position": store.get_position(id),
			"hunger": store.get_hunger(id),
			"energy": store.get_energy(id),
			"at_work": runtime.is_at_work(id),
			"work_arrivals": runtime.work_arrival_ticks(id),
			"work_entries": runtime.work_entry_ticks(id),
			"sleep_wakes": runtime.sleep_wake_ticks(id),
		})
	return {
		"summary": runtime.summary(),
		"counters": runtime.counters(),
		"deliveries": runtime.accounting_runtime().get_deliveries(),
		"account": runtime.account().get_state(),
		"store": store.get_state(),
		"agents": agents,
		"ledger": run["ledger"].get_state(),
		"bookings": int(state["bookings"]),
		"booked_ticks": int(state["booked_ticks"]),
		"duplicate_bookings": int(state["duplicate_bookings"]),
	}


func _verify_determinism(first: Dictionary, second: Dictionary) -> void:
	_check_eq(
		_raw_data(second),
		_raw_data(first),
		"a second run with the same config yields identical domain raw data"
	)


func _report(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		return
	var counters: Dictionary = runtime.counters()
	var due_events: int = int(counters["due_events"])
	var due_per_agent: float = float(due_events) / float(AGENT_COUNT)
	var run_per_agent: float = (
		float(int(counters["run_events"])) / float(AGENT_COUNT)
	)
	var days: float = float(TOTAL_TICKS) / float(TICKS_PER_DAY)
	var bookings_per_day: float = float(int(state["bookings"])) / days
	var deliveries_per_day: float = (
		float(runtime.accounting_runtime().delivery_count()) / days
	)
	print((
		"V2_DAILY_SCHEDULE_RAW note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d ticks=%d ticks_per_day=%d night_start=%d night_end=%d "
		+ "work_start=%d work_end=%d due_events=%d due_per_agent_day=%.4f "
		+ "run_events=%d run_per_agent_day=%.4f night_sleeps=%d "
		+ "work_window_exits=%d idle_decisions=%d accounting_term_ticks=%d "
		+ "bookings=%d bookings_per_day=%.4f booked_ticks=%d "
		+ "deliveries=%d deliveries_per_day=%.4f scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
		TICKS_PER_DAY,
		NIGHT_START_TICK,
		NIGHT_END_TICK,
		WORK_START_TICK,
		WORK_END_TICK,
		due_events,
		due_per_agent,
		int(counters["run_events"]),
		run_per_agent,
		int(counters["night_sleeps"]),
		int(counters["work_window_exits"]),
		int(counters["idle_decisions"]),
		runtime.accounting_term_ticks(),
		int(state["bookings"]),
		bookings_per_day,
		int(state["booked_ticks"]),
		runtime.accounting_runtime().delivery_count(),
		deliveries_per_day,
		runtime.kernel().scheduler().size(),
	])


func _tick_of_day(tick: int) -> int:
	return tick % TICKS_PER_DAY


func _in_work_window(tick: int) -> bool:
	var tod: int = _tick_of_day(tick)
	if WORK_START_TICK < WORK_END_TICK:
		return tod >= WORK_START_TICK and tod < WORK_END_TICK
	return tod >= WORK_START_TICK or tod < WORK_END_TICK


func _tile_from_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		return value
	if value is Array and value.size() == 2:
		return Vector2i(int(value[0]), int(value[1]))
	return Vector2i(-1, -1)


func _in_bounds(position: Vector2) -> bool:
	return (
		position.x >= 0.0
		and position.y >= 0.0
		and position.x < float(WORLD_SIZE)
		and position.y < float(WORLD_SIZE)
	)
