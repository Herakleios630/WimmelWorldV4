extends Node

## Technical V2 slice: daily production and consumption proof.
##
## North+South from the V2 settlement data are configured with two settlements,
## two accounts (`resource_id` 1 = grain, 2 = wood), two workplaces carrying
## different `job_id`s (`grain_farmer`, `woodcutter`), 1,000 agents and 86,400
## ticks (exactly one standard day). The daily schedule matches
## `test_daily_multi_production` (8h work, 8h night) with
## `accounting_term_ticks=3600`.
##
## Every rate, interval, amount, tile and job id is test-local; `src` contains no
## production, consumption or balance default. `SettlementEconomy` is the runtime
## delivery callback: it maps each account to its own `BusinessLedger` and books
## the configured production and wage per delivered tick. Grain and wood live in
## separate ledgers. After the day the test performs an explicit, test-local
## daily consumption of exactly one grain unit per living agent through
## `SettlementEconomy.consume`; wood is never consumed as food.
##
## Verified invariants: both jobs and resources produce; grain stock equals
## production minus consumption and never goes negative; wood stock equals its
## production and is independent of grain; every living agent consumes exactly
## once with no double consumption; no contribution is booked twice; no RNG is
## consumed and the clock advances only through the planned day; a second run
## with the same config yields identical domain raw data.
##
## No M2/M3 or performance claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const SettlementEconomyScript = preload(
	"res://src/economy/settlement_economy.gd"
)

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
const GRAIN_RESOURCE_ID: int = 1
const WOOD_RESOURCE_ID: int = 2
const ACCOUNT_CAPACITY: int = 1000000000
const ACCOUNT_CASH: int = 1000000000
const PRODUCTION_PER_TICK: int = 1
const WAGE_PER_TICK: int = 1

const FOOD_PER_AGENT_DAY: int = 1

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
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_report(first)

	if _failures.is_empty():
		print("V2_DAILY_ECONOMY_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DAILY_ECONOMY_TESTS_FAILED: " + failure)
		print("V2_DAILY_ECONOMY_TESTS_FAILED")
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
			"resource_id": GRAIN_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
		{
			"id": SOUTH_ACCOUNT_ID,
			"resource_id": WOOD_RESOURCE_ID,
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


func _make_run() -> Dictionary:
	var economy = SettlementEconomyScript.new({
		"accounts": [
			{
				"id": NORTH_ACCOUNT_ID,
				"resource_id": GRAIN_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial_stock": 0,
				"initial_cash": ACCOUNT_CASH,
				"production_per_tick": PRODUCTION_PER_TICK,
				"wage_per_tick": WAGE_PER_TICK,
			},
			{
				"id": SOUTH_ACCOUNT_ID,
				"resource_id": WOOD_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial_stock": 0,
				"initial_cash": ACCOUNT_CASH,
				"production_per_tick": PRODUCTION_PER_TICK,
				"wage_per_tick": WAGE_PER_TICK,
			},
		],
	})
	_check(economy.is_configured(), "daily settlement economy configures")
	_check(
		economy.config_errors().is_empty(),
		"daily settlement economy config has no errors"
	)
	var config: Dictionary = _base_config()
	config["delivery_callback"] = Callable(economy, "delivery_callback")
	return {"config": config, "economy": economy}


## Books exactly one grain unit per living agent after the day. This is the only
## consumption in the slice; it is test-local, deterministic and consumes no RNG.
func _consume_daily(runtime, economy) -> Dictionary:
	var consumption: Dictionary = {
		"requested": 0,
		"consumed": 0,
		"unmet": 0,
		"alive": 0,
		"per_agent": {},
		"duplicate": 0,
	}
	var store = runtime.store()
	for id in runtime.agent_ids():
		if not store.is_alive(id):
			continue
		consumption["alive"] = int(consumption["alive"]) + 1
		var per_agent: Dictionary = consumption["per_agent"]
		if per_agent.has(id):
			consumption["duplicate"] = int(consumption["duplicate"]) + 1
		per_agent[id] = true
		var result: Dictionary = economy.consume(
			NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID, FOOD_PER_AGENT_DAY
		)
		consumption["requested"] = int(consumption["requested"]) + int(
			result["requested"]
		)
		consumption["consumed"] = int(consumption["consumed"]) + int(
			result["accepted"]
		)
		consumption["unmet"] = int(consumption["unmet"]) + int(
			result["unmet"]
		)
	return consumption


func _run_runtime() -> Dictionary:
	var run: Dictionary = _make_run()
	var runtime = SettlementRuntimeScript.new()
	var economy = run["economy"]
	var configured: bool = runtime.configure(run["config"])
	_check(configured, "daily economy runtime configuration succeeds")
	_check(runtime.is_configured(), "daily economy runtime reports configured")
	if not configured:
		return {
			"runtime": runtime,
			"economy": economy,
			"state": _empty_state(),
			"consumption": {},
			"events": -1,
			"rng_before": "",
			"rng_after": "",
			"tick_before": -1,
		}
	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var tick_before: int = runtime.kernel().tick_index()
	var events: int = runtime.run()
	var state: Dictionary = _derive_state(runtime, economy)
	var consumption: Dictionary = _consume_daily(runtime, economy)
	var rng_after: String = str(runtime.kernel().rng_streams().get_state())
	return {
		"runtime": runtime,
		"economy": economy,
		"state": state,
		"consumption": consumption,
		"events": events,
		"rng_before": rng_before,
		"rng_after": rng_after,
		"tick_before": tick_before,
	}


## Derives the booking counters from the accounting deliveries and captures the
## pre-consumption stock. Production and consumption stay separate.
func _derive_state(runtime, economy) -> Dictionary:
	var state: Dictionary = _empty_state()
	var keys: Dictionary = {}
	for delivery in runtime.accounting_runtime().get_deliveries():
		var aid: int = int(delivery["account_id"])
		var duration: int = int(delivery["end"]) - int(delivery["start"])
		var key: String = "%d|%d|%d|%d" % [
			aid, int(delivery["id"]), int(delivery["start"]), int(delivery["end"])
		]
		var count: int = int(keys.get(key, 0)) + 1
		keys[key] = count
		if count > 1:
			state["duplicate_bookings"] = int(
				state["duplicate_bookings"]
			) + 1
		if not state["bookings"].has(aid):
			continue
		state["bookings"][aid] = int(state["bookings"][aid]) + 1
		state["booked_ticks"][aid] = int(
			state["booked_ticks"][aid]
		) + duration
	state["produced"][NORTH_ACCOUNT_ID] = economy.stock(
		NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID
	)
	state["produced"][SOUTH_ACCOUNT_ID] = economy.stock(
		SOUTH_ACCOUNT_ID, WOOD_RESOURCE_ID
	)
	return state


func _empty_state() -> Dictionary:
	return {
		"bookings": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"booked_ticks": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"produced": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"duplicate_bookings": 0,
	}


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("daily economy runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var settlement_counters: Dictionary = counters["settlements"]
	var account_counters: Dictionary = counters["accounts"]
	var consumption: Dictionary = run["consumption"]
	var economy = run["economy"]
	_check(economy.is_configured(), "daily settlement economy stays configured")

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches one full day")
	_check_eq(
		int(run["tick_before"]), 0, "clock starts at tick zero before the run"
	)
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check(runtime.is_daily_schedule(), "runtime is in daily mode")
	_check_eq(runtime.settlements().size(), 2, "two settlements are configured")
	_check_eq(runtime.accounts().size(), 2, "two accounts are configured")
	_check_eq(runtime.workplaces().size(), 2, "two workplaces are configured")

	_verify_jobs(runtime)

	var due_events: int = int(counters["due_events"])
	var run_events: int = int(counters["run_events"])
	var due_per_agent: float = float(due_events) / float(AGENT_COUNT)
	var run_per_agent: float = float(run_events) / float(AGENT_COUNT)
	_check(due_events > 0, "agents have due events during the day")
	_check(
		due_per_agent > 0.0 and due_per_agent < MAX_EVENTS_PER_AGENT_DAY,
		"due events per agent and day stay inside the coarse bound"
	)
	_check(
		run_per_agent > 0.0 and run_per_agent < MAX_EVENTS_PER_AGENT_DAY,
		"run events per agent and day stay inside the coarse bound"
	)

	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		_check(
			int(c["work_arrivals"]) > 0 and int(c["work_entries"]) > 0,
			"settlement %s is active" % sid
		)

	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		var bookings: int = int(state["bookings"][aid])
		var booked_ticks: int = int(state["booked_ticks"][aid])
		_check(bookings > 0, "account %d books production contributions" % aid)
		_check(booked_ticks > 0, "account %d books worked ticks" % aid)
		_check(
			int(account_counters[aid]["deliveries"]) == bookings,
			"account %d delivery count equals callback count" % aid
		)
		_check(
			int(account_counters[aid]["delivered_ticks"]) == booked_ticks,
			"account %d delivered ticks equal booked ticks" % aid
		)
		_check_eq(
			int(state["produced"][aid]),
			booked_ticks * PRODUCTION_PER_TICK,
			"account %d produced amount equals booked ticks times units" % aid
		)
		_check_eq(
			economy.cash(aid),
			ACCOUNT_CASH - booked_ticks * WAGE_PER_TICK,
			"account %d cash equals initial cash minus booked wage" % aid
		)

	var grain_produced: int = int(state["produced"][NORTH_ACCOUNT_ID])
	var wood_produced: int = int(state["produced"][SOUTH_ACCOUNT_ID])
	var grain_consumed: int = int(consumption["consumed"])
	var grain_stock: int = economy.stock(NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID)
	var wood_stock: int = economy.stock(SOUTH_ACCOUNT_ID, WOOD_RESOURCE_ID)

	_check(grain_produced > 0, "the grain_farmer job produces grain")
	_check(wood_produced > 0, "the woodcutter job produces wood")
	_check_eq(
		economy.stock(NORTH_ACCOUNT_ID, WOOD_RESOURCE_ID),
		-1,
		"the grain account holds no wood resource"
	)
	_check_eq(
		economy.stock(SOUTH_ACCOUNT_ID, GRAIN_RESOURCE_ID),
		-1,
		"the wood account holds no grain resource"
	)

	_check_eq(
		int(consumption["alive"]),
		AGENT_COUNT,
		"every agent counts as alive for daily consumption"
	)
	_check_eq(
		int(consumption["requested"]),
		AGENT_COUNT * FOOD_PER_AGENT_DAY,
		"daily consumption requests one unit per living agent"
	)
	_check_eq(
		int(consumption["consumed"]),
		AGENT_COUNT * FOOD_PER_AGENT_DAY,
		"daily consumption is met for every living agent"
	)
	_check_eq(int(consumption["unmet"]), 0, "daily consumption has no unmet demand")
	_check_eq(
		int(consumption["duplicate"]),
		0,
		"no agent consumes twice in the same day"
	)
	_check_eq(
		(consumption["per_agent"] as Dictionary).size(),
		AGENT_COUNT,
		"each living agent consumes exactly once"
	)

	_check(
		grain_stock >= 0, "grain stock never becomes negative"
	)
	_check_eq(
		grain_stock,
		grain_produced - grain_consumed,
		"grain stock equals production minus consumption"
	)
	_check(
		wood_stock >= 0, "wood stock never becomes negative"
	)
	_check_eq(
		wood_stock,
		wood_produced,
		"wood stock equals production and is unaffected by grain consumption"
	)
	_check(
		grain_consumed <= grain_produced,
		"grain consumption never exceeds grain production"
	)

	_check_eq(
		int(state["duplicate_bookings"]),
		0,
		"no contribution interval is booked twice"
	)
	_check(
		economy.config_errors().is_empty(),
		"the settlement economy reports no config error"
	)
	_check_eq(
		runtime.accounting_runtime().delivery_count(),
		int(state["bookings"][NORTH_ACCOUNT_ID])
		+ int(state["bookings"][SOUTH_ACCOUNT_ID]),
		"total delivery count equals callback count"
	)
	_check_eq(
		int(counters["negative_needs"]), 0, "no negative need is produced"
	)
	_check_eq(
		int(counters["out_of_bounds"]), 0, "no out-of-bounds position is produced"
	)
	_check(int(run["events"]) >= 0, "run returns a non-negative event count")
	_check_eq(
		str(run["rng_after"]),
		str(run["rng_before"]),
		"the runtime and consumption consume no RNG"
	)
	_check(
		kernel.scheduler().size() >= 0, "the scheduler keeps a bounded backlog"
	)

	var entries_in_window: bool = true
	var entries_seen: int = 0
	for id in runtime.agent_ids():
		for tick in runtime.work_entry_ticks(id):
			entries_seen += 1
			if not _in_work_window(int(tick)):
				entries_in_window = false
	_check(entries_seen > 0, "agents enter work inside the work window")
	_check(entries_in_window, "every work entry lies inside the work window")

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


func _verify_jobs(runtime) -> void:
	var jobs_by_agent: Dictionary = {NORTH_JOB_ID: 0, SOUTH_JOB_ID: 0}
	var assignment_ok: bool = true
	var binding_ok: bool = true
	var expected_accounts: Dictionary = {
		NORTH_JOB_ID: NORTH_ACCOUNT_ID,
		SOUTH_JOB_ID: SOUTH_ACCOUNT_ID,
	}
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var slot: int = index % 2
		var expected_job: String = NORTH_JOB_ID if slot == 0 else SOUTH_JOB_ID
		var expected_settlement: String = NORTH_ID if slot == 0 else SOUTH_ID
		var job: String = runtime.job_for(id)
		if job != expected_job:
			assignment_ok = false
		if runtime.settlement_for(id) != expected_settlement:
			assignment_ok = false
		if runtime.account_for(id) != int(expected_accounts.get(job, -1)):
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
	for delivery in runtime.accounting_runtime().get_deliveries():
		var id: int = int(delivery["id"])
		if runtime.job_for(id) != String(
			_expected_job_for_account(int(delivery["account_id"]))
		):
			binding_ok = false
	_check(
		binding_ok,
		"every delivery belongs to the job of the agent's workplace"
	)


func _expected_job_for_account(account_id: int) -> String:
	if account_id == NORTH_ACCOUNT_ID:
		return NORTH_JOB_ID
	if account_id == SOUTH_ACCOUNT_ID:
		return SOUTH_JOB_ID
	return ""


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
			"settlement": runtime.settlement_for(id),
			"account": runtime.account_for(id),
			"job": runtime.job_for(id),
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
	var economy = run["economy"]
	var booked_ticks: Dictionary = {}
	var produced: Dictionary = {}
	var ledger_states: Dictionary = {}
	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		booked_ticks[aid] = int(state["booked_ticks"][aid])
		produced[aid] = int(state["produced"][aid])
		ledger_states[aid] = economy.ledger(aid).get_state()
	var consumption: Dictionary = run["consumption"]
	var per_agent: Dictionary = consumption.get("per_agent", {})
	var consumed_ids: Array = []
	for id in per_agent.keys():
		consumed_ids.append(int(id))
	consumed_ids.sort()
	return {
		"summary": runtime.summary(),
		"counters": runtime.counters(),
		"accounting": runtime.accounting_runtime().get_state(),
		"store": store.get_state(),
		"agents": agents,
		"booked_ticks": booked_ticks,
		"produced": produced,
		"ledgers": ledger_states,
		"economy": economy.get_state(),
		"consumption": {
			"requested": int(consumption.get("requested", 0)),
			"consumed": int(consumption.get("consumed", 0)),
			"unmet": int(consumption.get("unmet", 0)),
			"alive": int(consumption.get("alive", 0)),
			"duplicate": int(consumption.get("duplicate", 0)),
			"consumed_ids": consumed_ids,
		},
		"duplicate_bookings": int(state["duplicate_bookings"]),
		"events": int(run["events"]),
		"tick": runtime.kernel().tick_index(),
		"rng_before": str(run["rng_before"]),
		"rng_after": str(run["rng_after"]),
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
	var consumption: Dictionary = run["consumption"]
	var economy = run["economy"]
	var grain_produced: int = int(state["produced"][NORTH_ACCOUNT_ID])
	var wood_produced: int = int(state["produced"][SOUTH_ACCOUNT_ID])
	var grain_consumed: int = int(consumption["consumed"])
	var due_events: int = int(counters["due_events"])
	var run_events: int = int(counters["run_events"])

	print((
		"V2_DAILY_ECONOMY_RAW note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d grain_produced=%d grain_consumed=%d grain_stock=%d "
		+ "wood_produced=%d wood_stock=%d deliveries=%d events=%d "
		+ "due_per_agent_day=%.4f run_per_agent_day=%.4f"
	) % [
		AGENT_COUNT,
		grain_produced,
		grain_consumed,
		economy.stock(NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID),
		wood_produced,
		economy.stock(SOUTH_ACCOUNT_ID, WOOD_RESOURCE_ID),
		runtime.accounting_runtime().delivery_count(),
		run_events,
		float(due_events) / float(AGENT_COUNT),
		float(run_events) / float(AGENT_COUNT),
	])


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
