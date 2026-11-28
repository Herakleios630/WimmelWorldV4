extends Node

## Technical V2 slice: multi-settlement daily production run.
##
## North+South from the V2 settlement data are configured with two settlements,
## two accounts (`resource_id` 1 = grain, 2 = wood), two workplaces carrying
## different `job_id`s (`grain_farmer`, `woodcutter`), 1,000 agents and 86,400
## ticks (exactly one standard day). The daily schedule matches
## `test_daily_schedule` (8h work, 8h night) with `accounting_term_ticks=3600`.
##
## Every rate, interval, amount, tile and job id is test-local; `src` contains no
## production or balance default. The delivery callback maps each account to its
## own resource (grain/wood) and books one produced unit and one wage unit per
## delivered tick. The job id is only metadata: it is assigned through the
## workplace and never selects work.
##
## Verified invariants: both settlements, jobs and accounts are active; due events
## per agent and day are positive and below a coarse bound; the two accounts stock
## different resources; every work entry/arrival lies inside the work window; no
## contribution interval is booked twice or overlaps; no RNG is consumed; a second
## run with the same config yields identical domain raw data.
##
## No M2/M3 or performance claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const NORTH_PATH: String = "res://data/settlements/north.json"
const SOUTH_PATH: String = "res://data/settlements/south.json"
const NORTH_ID: String = "north"
const SOUTH_ID: String = "south"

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

const MAX_EVENTS_PER_AGENT_DAY: float = 40.0

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _workplaces: Array = []
var _centers: Dictionary = {}


func _ready() -> void:
	_load_data()
	_test_invalid_job_configs()
	_test_missing_job_config()
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_report(first)

	if _failures.is_empty():
		print("V2_DAILY_MULTI_PRODUCTION_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DAILY_MULTI_PRODUCTION_TESTS_FAILED: " + failure)
		print("V2_DAILY_MULTI_PRODUCTION_TESTS_FAILED")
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
	var resource_by_settlement: Dictionary = {}
	for provider in _providers:
		resource_by_settlement[String(provider["settlement_id"])] = String(
			provider["resource_id"]
		)
	_check_eq(
		resource_by_settlement.get(NORTH_ID, ""),
		"grain",
		"north provider resolves the grain resource"
	)
	_check_eq(
		resource_by_settlement.get(SOUTH_ID, ""),
		"wood",
		"south provider resolves the wood resource"
	)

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


func _base_config() -> Dictionary:
	return {
		"seed": 0,
		"agent_count": AGENT_COUNT,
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


func _test_invalid_job_configs() -> void:
	var baseline: Dictionary = _base_config()
	baseline["delivery_callback"] = func(_id, _start, _end, _account_id): pass

	var empty_job: Dictionary = baseline.duplicate(true)
	var workplaces: Array = empty_job["workplaces"].duplicate(true)
	workplaces[0]["job_id"] = ""
	empty_job["workplaces"] = workplaces
	_expect_invalid("empty job_id", empty_job)

	var non_string_job: Dictionary = baseline.duplicate(true)
	workplaces = non_string_job["workplaces"].duplicate(true)
	workplaces[1]["job_id"] = 7
	non_string_job["workplaces"] = workplaces
	_expect_invalid("non-string job_id", non_string_job)

	var null_job: Dictionary = baseline.duplicate(true)
	workplaces = null_job["workplaces"].duplicate(true)
	workplaces[0]["job_id"] = null
	null_job["workplaces"] = workplaces
	_expect_invalid("null job_id", null_job)


func _test_missing_job_config() -> void:
	var config: Dictionary = _base_config()
	config["delivery_callback"] = func(_id, _start, _end, _account_id): pass
	var workplaces: Array = config["workplaces"].duplicate(true)
	for raw in workplaces:
		var record: Dictionary = raw
		record.erase("job_id")
	config["workplaces"] = workplaces
	var runtime = SettlementRuntimeScript.new(config)
	_check(
		runtime.is_configured(),
		"a workplace config without job_id still configures"
	)
	if not runtime.is_configured():
		return
	var records: Array = runtime.workplaces()
	var no_job_key: bool = true
	for raw in records:
		var record: Dictionary = raw
		if record.has("job_id"):
			no_job_key = false
	_check(no_job_key, "workplaces without job_id stay free of the job key")
	var job_free: bool = true
	for id in runtime.agent_ids():
		if not runtime.job_for(id).is_empty():
			job_free = false
	_check(job_free, "job_for is empty when no workplace declares job_id")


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
	var config: Dictionary = _base_config()
	config["delivery_callback"] = callback
	return {"config": config, "state": state, "ledgers": ledgers}


func _run_runtime() -> Dictionary:
	var run: Dictionary = _make_run()
	var runtime = SettlementRuntimeScript.new()
	var configured: bool = runtime.configure(run["config"])
	_check(configured, "daily multi runtime configuration succeeds")
	_check(runtime.is_configured(), "daily multi runtime reports configured")
	if not configured:
		return {
			"runtime": runtime,
			"state": run["state"],
			"ledgers": run["ledgers"],
			"events": -1,
			"rng_before": "",
		}
	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var events: int = runtime.run()
	return {
		"runtime": runtime,
		"state": run["state"],
		"ledgers": run["ledgers"],
		"events": events,
		"rng_before": rng_before,
	}


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("daily multi runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var settlement_counters: Dictionary = counters["settlements"]
	var account_counters: Dictionary = counters["accounts"]
	var accounting = runtime.accounting_runtime()

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches one full day")
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check(runtime.is_daily_schedule(), "runtime is in daily mode")
	_check_eq(runtime.settlements().size(), 2, "two settlements are configured")
	_check_eq(runtime.accounts().size(), 2, "two accounts are configured")
	_check_eq(runtime.workplaces().size(), 2, "two workplaces are configured")

	_verify_job_metadata(runtime)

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
	_check(
		run_per_agent > 0.0 and run_per_agent < MAX_EVENTS_PER_AGENT_DAY,
		"run events per agent and day stay inside the coarse bound"
	)

	var expected_settlements: Array[String] = [NORTH_ID, SOUTH_ID]
	var expected_accounts: Array[int] = [
		NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID
	]
	var assignment_ok: bool = true
	var jobs_by_agent: Dictionary = {NORTH_JOB_ID: 0, SOUTH_JOB_ID: 0}
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var slot: int = index % expected_settlements.size()
		if runtime.settlement_for(id) != expected_settlements[slot]:
			assignment_ok = false
		if runtime.account_for(id) != expected_accounts[slot]:
			assignment_ok = false
		var job: String = runtime.job_for(id)
		var expected_job: String = (
			NORTH_JOB_ID if slot == 0 else SOUTH_JOB_ID
		)
		if job != expected_job:
			assignment_ok = false
		jobs_by_agent[expected_job] = int(jobs_by_agent[expected_job]) + 1
	_check(
		assignment_ok,
		"settlement, account and job assignments are deterministic"
	)
	_check_eq(
		jobs_by_agent[NORTH_JOB_ID],
		AGENT_COUNT / 2,
		"the grain_farmer job holds half of the agents"
	)
	_check_eq(
		jobs_by_agent[SOUTH_JOB_ID],
		AGENT_COUNT / 2,
		"the woodcutter job holds half of the agents"
	)

	for sid in expected_settlements:
		var c: Dictionary = settlement_counters[sid]
		_check(
			int(c["work_arrivals"]) > 0,
			"settlement %s reaches its workplace" % sid
		)
		_check(
			int(c["work_entries"]) > 0,
			"settlement %s enters work" % sid
		)
		_check(
			int(c["provider_arrivals"]) > 0,
			"settlement %s reaches its provider" % sid
		)
		_check(
			int(c["night_sleeps"]) > 0,
			"settlement %s sleeps at night" % sid
		)

	_check(
		int(counters["work_window_exits"]) > 0,
		"open work is closed when the work window ends"
	)

	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in expected_accounts:
		var bookings: int = int(state["bookings"][aid])
		var booked_ticks: int = int(state["booked_ticks"][aid])
		total_bookings += bookings
		total_booked_ticks += booked_ticks
		_check(bookings > 0, "account %d books contributions" % aid)
		_check(booked_ticks > 0, "account %d books worked ticks" % aid)
		_check(
			int(account_counters[aid]["work_entries"]) > 0
			and int(account_counters[aid]["work_arrivals"]) > 0,
			"account %d is active" % aid
		)
		_check(
			int(account_counters[aid]["deliveries"]) == bookings,
			"account %d delivery count equals callback count" % aid
		)
		_check(
			int(account_counters[aid]["delivered_ticks"]) == booked_ticks,
			"account %d delivered ticks equal booked ticks" % aid
		)
		var own_resource: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		var other_resource: int = (
			SOUTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else NORTH_ACCOUNT_RESOURCE_ID
		)
		var ledger = run["ledgers"][aid]
		_check_eq(
			ledger.get_stock(own_resource),
			booked_ticks,
			"account %d stocks its own resource equal to booked ticks" % aid
		)
		_check_eq(
			ledger.get_stock(other_resource),
			0,
			"account %d does not stock the other resource" % aid
		)
		_check_eq(
			ledger.get_cash(),
			ACCOUNT_CASH - booked_ticks,
			"account %d ledger cash equals initial cash minus booked ticks"
			% aid
		)

	_check(total_bookings > 0, "at least one contribution is booked")
	_check(total_booked_ticks > 0, "at least one worked tick is booked")
	_check_eq(
		accounting.delivery_count(),
		total_bookings,
		"total delivery count equals callback count"
	)
	_check_eq(
		int(state["duplicate_bookings"]), 0, "no contribution interval is booked twice"
	)
	_check_eq(
		int(counters["negative_needs"]), 0, "no negative need is produced"
	)
	_check_eq(
		int(counters["out_of_bounds"]), 0, "no out-of-bounds position is produced"
	)
	_check(int(run["events"]) >= 0, "run returns a non-negative event count")
	_check(
		state["failures"].is_empty(),
		"the delivery mapping reports no invalid interval"
	)

	var entries_in_window: bool = true
	var arrivals_in_window: bool = true
	var entries_seen: int = 0
	for id in runtime.agent_ids():
		for tick in runtime.work_entry_ticks(id):
			entries_seen += 1
			if not _in_work_window(int(tick)):
				entries_in_window = false
		for tick in runtime.work_arrival_ticks(id):
			if not _in_work_window(int(tick)):
				arrivals_in_window = false
	_check(entries_seen > 0, "agents enter work inside the work window")
	_check(entries_in_window, "every work entry lies inside the work window")
	_check(arrivals_in_window, "every work arrival lies inside the work window")

	_check_eq(
		str(kernel.rng_streams().get_state()),
		run["rng_before"],
		"the runtime consumes no RNG"
	)

	var intervals_by_agent: Dictionary = {}
	var account_binding_ok: bool = true
	var job_binding_ok: bool = true
	var job_by_account: Dictionary = {
		NORTH_ACCOUNT_ID: NORTH_JOB_ID,
		SOUTH_ACCOUNT_ID: SOUTH_JOB_ID,
	}
	for delivery in accounting.get_deliveries():
		var id: int = int(delivery["id"])
		var account_id: int = int(delivery["account_id"])
		if runtime.account_for(id) != account_id:
			account_binding_ok = false
		if runtime.job_for(id) != String(job_by_account.get(account_id, "")):
			job_binding_ok = false
		var key: String = "%d|%d" % [account_id, id]
		if not intervals_by_agent.has(key):
			intervals_by_agent[key] = []
		intervals_by_agent[key].append([
			int(delivery["start"]), int(delivery["end"])
		])
	_check(
		account_binding_ok,
		"every delivery is booked into the agent's settlement account"
	)
	_check(
		job_binding_ok,
		"every delivery belongs to the job of the agent's workplace"
	)

	var overlap_free: bool = true
	var positive: bool = true
	for key in intervals_by_agent:
		var intervals: Array = intervals_by_agent[key]
		intervals.sort_custom(func(a, b): return int(a[0]) < int(b[0]))
		for i in range(intervals.size()):
			if int(intervals[i][1]) <= int(intervals[i][0]):
				positive = false
			if i > 0 and int(intervals[i][0]) < int(intervals[i - 1][1]):
				overlap_free = false
	_check(overlap_free, "no per-agent accounting interval overlaps")
	_check(positive, "every accounting interval is positive")

	var positions_ok: bool = true
	var hungers_ok: bool = true
	var energies_ok: bool = true
	for id in runtime.agent_ids():
		if not _in_bounds(store.get_position(id)):
			positions_ok = false
		if store.get_hunger(id) < 0.0:
			hungers_ok = false
		if store.get_energy(id) < 0.0:
			energies_ok = false
	_check(positions_ok, "all final positions are inside the map")
	_check(hungers_ok, "all final hunger values are non-negative")
	_check(energies_ok, "all final energy values are non-negative")


func _verify_job_metadata(runtime) -> void:
	var records: Array = runtime.workplaces()
	var by_settlement: Dictionary = {}
	for raw in records:
		var record: Dictionary = raw
		by_settlement[String(record["settlement_id"])] = record
	_check(by_settlement.has(NORTH_ID), "north workplace is present")
	_check(by_settlement.has(SOUTH_ID), "south workplace is present")
	if by_settlement.has(NORTH_ID):
		_check_eq(
			String((by_settlement[NORTH_ID] as Dictionary).get("job_id", "")),
			NORTH_JOB_ID,
			"north workplace carries the grain_farmer job id"
		)
	if by_settlement.has(SOUTH_ID):
		_check_eq(
			String((by_settlement[SOUTH_ID] as Dictionary).get("job_id", "")),
			SOUTH_JOB_ID,
			"south workplace carries the woodcutter job id"
		)

	var summary: Dictionary = runtime.summary()
	var summary_workplaces: Array = summary.get("workplaces", [])
	var summary_jobs: Dictionary = {}
	for raw in summary_workplaces:
		var record: Dictionary = raw
		summary_jobs[String(record.get("settlement_id", ""))] = String(
			record.get("job_id", "")
		)
	_check_eq(
		summary_jobs.get(NORTH_ID, ""),
		NORTH_JOB_ID,
		"summary exposes the north job id"
	)
	_check_eq(
		summary_jobs.get(SOUTH_ID, ""),
		SOUTH_JOB_ID,
		"summary exposes the south job id"
	)


func _raw_data(run: Dictionary) -> Dictionary:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		return {}
	var store = runtime.store()
	var agents: Array = []
	for id in runtime.agent_ids():
		var workplace: Dictionary = runtime.workplace_for(id)
		agents.append({
			"id": id,
			"settlement": runtime.settlement_for(id),
			"account": runtime.account_for(id),
			"job": runtime.job_for(id),
			"workplace_id": String(workplace.get("id", "")),
			"workplace_tile": workplace.get("tile", Vector2i(-1, -1)),
			"at_work": runtime.is_at_work(id),
			"work_arrivals": runtime.work_arrival_ticks(id),
			"work_entries": runtime.work_entry_ticks(id),
			"sleep_wakes": runtime.sleep_wake_ticks(id),
			"activity": store.get_activity(id),
			"deadline": store.get_next_deadline(id),
			"position": store.get_position(id),
			"hunger": store.get_hunger(id),
			"energy": store.get_energy(id),
		})
	var bookings: Dictionary = {}
	var booked_ticks: Dictionary = {}
	var ledger_states: Dictionary = {}
	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		bookings[aid] = int(state["bookings"][aid])
		booked_ticks[aid] = int(state["booked_ticks"][aid])
		ledger_states[aid] = run["ledgers"][aid].get_state()
	return {
		"summary": runtime.summary(),
		"counters": runtime.counters(),
		"accounting": runtime.accounting_runtime().get_state(),
		"store": store.get_state(),
		"agents": agents,
		"bookings": bookings,
		"booked_ticks": booked_ticks,
		"ledgers": ledger_states,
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
	var settlement_counters: Dictionary = counters["settlements"]
	var account_counters: Dictionary = counters["accounts"]
	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		total_bookings += int(state["bookings"][aid])
		total_booked_ticks += int(state["booked_ticks"][aid])

	print((
		"V2_DAILY_MULTI_PRODUCTION_RAW "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM agents=%d ticks=%d "
		+ "settlements=%d accounts=%d workplaces=%d jobs=%d "
		+ "ticks_per_day=%d night_start=%d night_end=%d work_start=%d "
		+ "work_end=%d due_events=%d due_per_agent_day=%.4f run_events=%d "
		+ "run_per_agent_day=%.4f night_sleeps=%d work_window_exits=%d "
		+ "accounting_term_ticks=%d bookings=%d booked_ticks=%d deliveries=%d "
		+ "scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
		runtime.settlements().size(),
		runtime.accounts().size(),
		runtime.workplaces().size(),
		2,
		TICKS_PER_DAY,
		NIGHT_START_TICK,
		NIGHT_END_TICK,
		WORK_START_TICK,
		WORK_END_TICK,
		int(counters["due_events"]),
		float(int(counters["due_events"])) / float(AGENT_COUNT),
		int(counters["run_events"]),
		float(int(counters["run_events"])) / float(AGENT_COUNT),
		int(counters["night_sleeps"]),
		int(counters["work_window_exits"]),
		runtime.accounting_term_ticks(),
		total_bookings,
		total_booked_ticks,
		runtime.accounting_runtime().delivery_count(),
		runtime.kernel().scheduler().size(),
	])

	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		print((
			"V2_DAILY_MULTI_PRODUCTION_SETTLEMENT_RAW sid=%s job=%s agents=%d "
			+ "due_events=%d arrival_events=%d provider_arrivals=%d "
			+ "hunger_resets=%d work_entries=%d work_exits=%d work_arrivals=%d "
			+ "work_travel_starts=%d night_sleeps=%d work_window_exits=%d "
			+ "negative_needs=%d out_of_bounds=%d"
		) % [
			sid,
			_job_id_for(sid),
			int(AGENT_COUNT / 2),
			int(c["due_events"]),
			int(c["arrival_events"]),
			int(c["provider_arrivals"]),
			int(c["hunger_resets"]),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["work_arrivals"]),
			int(c["work_travel_starts"]),
			int(c["night_sleeps"]),
			int(c["work_window_exits"]),
			int(c["negative_needs"]),
			int(c["out_of_bounds"]),
		])

	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		var c: Dictionary = account_counters[aid]
		var own_resource: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		var other_resource: int = (
			SOUTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else NORTH_ACCOUNT_RESOURCE_ID
		)
		var ledger = run["ledgers"][aid]
		print((
			"V2_DAILY_MULTI_PRODUCTION_ACCOUNT_RAW account_id=%d job=%s "
			+ "resource_id=%d agents=%d work_entries=%d work_exits=%d "
			+ "work_arrivals=%d deliveries=%d delivered_ticks=%d "
			+ "participant_count=%d active_count=%d bookings=%d "
			+ "booked_ticks=%d own_stock=%d other_stock=%d cash=%d"
		) % [
			aid,
			_job_id_for(
				NORTH_ID if aid == NORTH_ACCOUNT_ID else SOUTH_ID
			),
			own_resource,
			int(AGENT_COUNT / 2),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["work_arrivals"]),
			int(c["deliveries"]),
			int(c["delivered_ticks"]),
			int(c["participant_count"]),
			int(c["active_count"]),
			int(state["bookings"][aid]),
			int(state["booked_ticks"][aid]),
			ledger.get_stock(own_resource),
			ledger.get_stock(other_resource),
			ledger.get_cash(),
		])


func _job_id_for(sid: String) -> String:
	if sid == NORTH_ID:
		return NORTH_JOB_ID
	if sid == SOUTH_ID:
		return SOUTH_JOB_ID
	return ""


func _in_work_window(tick: int) -> bool:
	var tod: int = tick % TICKS_PER_DAY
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
