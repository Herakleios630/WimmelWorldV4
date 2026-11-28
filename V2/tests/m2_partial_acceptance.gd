extends Node

## V2 M2 partial technical acceptance: three identical 10k-agent daily runs.
##
## PARTIAL: no V1-equivalent scenario and no visual M3.
##
## This is a technical V2 partial slice, NOT an M2 or M3 acceptance and NOT a
## performance claim. It loads North+South from the V2 settlement data and runs
## exactly one standard day (86,400 ticks) three times with an identical explicit
## configuration:
## - 10,000 agents, two settlements, two accounts (resource 1 = grain,
##   resource 2 = wood), two workplaces with distinct test-local job ids
## - daily plan as in the DailyMulti tests: 8h work, 8h night,
##   accounting_term_ticks = 3600
## - SettlementEconomy is the external delivery callback; production and the
##   daily consumption are test-local (1 grain per living agent per day, wood is
##   never consumed)
##
## Every tick is measured separately via `runtime.advance_to(tick)` (the first
## WARMUP_TICKS are not sampled, matching the DailyMulti benchmark). Per run the
## slice reports p50/p95/p99/max, the measured total, events, due/run events per
## agent and day, deliveries, stocks, cash, alive, scheduler and static memory.
## Percentiles use nearest-rank on the sorted measured per-tick samples.
##
## The domain signature of the three runs must be identical; only the timing
## percentiles (p50/p95/p99/max) and memory/time values may vary. Every rate,
## interval, amount, tile, job id and resource id is test-local. No RNG, UI,
## camera, file I/O or clock mutation is introduced.
##
## There is no matching V1 reference scenario; no V1 numbers are reproduced or
## fabricated, and no visual M3 proof exists. Because the V1 reference and the
## complete WW-11 acceptance criteria are missing, the run reports PARTIAL,
## never an M2 pass.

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
const AGENT_COUNT: int = 10000
const TOTAL_TICKS: int = 86400
const WARMUP_TICKS: int = 3600
const RUN_COUNT: int = 3
const SEED: int = 20261108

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

const ACCOUNT_IDS: Array[int] = [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]
const MAX_EVENTS_PER_AGENT_DAY: float = 40.0
const MAX_REASONABLE_EVENTS: int = 50000000
const SCHEDULER_MARGIN: int = 8

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _workplaces: Array = []
var _centers: Dictionary = {}


func _ready() -> void:
	print((
		"V2_M2_PARTIAL_BEGIN "
		+ "note=PARTIAL_no_V1_equivalent_scenario_no_visual_M3 "
		+ "runs=%d agents=%d total_ticks=%d warmup_ticks=%d seed=%d "
		+ "percentile=nearest-rank"
	) % [
		RUN_COUNT, AGENT_COUNT, TOTAL_TICKS, WARMUP_TICKS, SEED
	])
	_load_data()

	var results: Array = []
	for run_index in range(RUN_COUNT):
		var result: Dictionary = _run_candidate(run_index + 1)
		results.append(result)
		_verify_run(run_index + 1, result)
		_report_run(run_index + 1, result)

	_verify_signatures(results)

	if _failures.is_empty():
		print("V2_M2_PARTIAL_OK")
		print((
			"V2_M2_PARTIAL_NOTE no_m2_claim=true no_m3_claim=true "
			+ "partial_no_v1_equivalent=true no_visual_m3=true "
			+ "run_signatures_equal=%s timing_percentiles_may_vary=true"
			% str(_signatures_equal(results))
		))
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_M2_PARTIAL_FAILURE: " + failure)
		print("V2_M2_PARTIAL_FAILED")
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
		"seed": SEED,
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
	_check(economy.is_configured(), "partial settlement economy configures")
	_check(
		economy.config_errors().is_empty(),
		"partial settlement economy config has no errors"
	)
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
		if not state["bookings"].has(account_id):
			state["failures"].append("delivery for unknown account")
			return
		var key: String = "%d|%d|%d|%d" % [
			int(account_id), int(id), int(start), int(end)
		]
		var count: int = int(state["keys"].get(key, 0)) + 1
		state["keys"][key] = count
		if count > 1:
			state["duplicate_bookings"] = int(
				state["duplicate_bookings"]
			) + 1
		state["bookings"][account_id] = int(
			state["bookings"][account_id]
		) + 1
		state["booked_ticks"][account_id] = int(
			state["booked_ticks"][account_id]
		) + duration
		economy.delivery_callback(
			int(id), int(start), int(end), int(account_id)
		)
	var config: Dictionary = _base_config()
	config["delivery_callback"] = callback
	return {"config": config, "economy": economy, "state": state}


## Books exactly one grain unit per living agent after the day. This is the only
## consumption in the slice; wood is never consumed. Test-local, deterministic
## and RNG-free.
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


func _run_candidate(run_index: int) -> Dictionary:
	var run: Dictionary = _make_run()
	var economy = run["economy"]
	var state: Dictionary = run["state"]
	var runtime = SettlementRuntimeScript.new()

	var memory_before: int = int(OS.get_static_memory_usage())
	var total_started: int = Time.get_ticks_usec()
	var setup_started: int = Time.get_ticks_usec()
	var configured: bool = runtime.configure(run["config"])
	var setup_us: int = Time.get_ticks_usec() - setup_started
	_check(configured, "run %d runtime configuration succeeds" % run_index)
	if not configured:
		_check(
			false,
			"run %d config error: %s" % [run_index, runtime.config_error()]
		)
		return {
			"configured": false,
			"run": run_index,
			"seed": SEED,
			"setup_us": setup_us,
			"total_us": Time.get_ticks_usec() - total_started,
			"wall_us": -1,
			"measured_ticks": 0,
			"p50_us": -1,
			"p95_us": -1,
			"p99_us": -1,
			"max_us": -1,
			"memory_before": memory_before,
			"memory_after": int(OS.get_static_memory_usage()),
			"events": -1,
			"run_events": -1,
			"tick": -1,
			"alive": -1,
			"counters": {},
			"due_events": -1,
			"due_per_agent_day": -1.0,
			"run_per_agent_day": -1.0,
			"deliveries": -1,
			"scheduler_remaining": -1,
			"bookings": {},
			"booked_ticks": {},
			"duplicate_bookings": -1,
			"callback_failures": [],
			"rng_before": "",
			"rng_after": "",
			"grain_produced": -1,
			"grain_consumed": -1,
			"grain_stock": -1,
			"wood_produced": -1,
			"wood_stock": -1,
			"cash_north": -1,
			"cash_south": -1,
			"consumption": {},
			"positions_in_bounds": false,
			"needs_non_negative": false,
			"work_entries_seen": 0,
			"work_entries_in_window": false,
			"agent_checksum": -1,
			"bindings": {},
			"settlements": -1,
			"accounts": -1,
			"workplaces": -1,
		}

	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var samples: Array = []
	var loop_started: int = Time.get_ticks_usec()
	var advanced_events: int = 0
	for tick in range(1, TOTAL_TICKS + 1):
		var started: int = Time.get_ticks_usec()
		var processed: int = runtime.advance_to(tick)
		var elapsed: int = Time.get_ticks_usec() - started
		advanced_events += processed
		if tick > WARMUP_TICKS:
			samples.append(elapsed)
	var wall_us: int = Time.get_ticks_usec() - loop_started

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

	var grain_produced: int = economy.stock(NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID)
	var wood_produced: int = economy.stock(SOUTH_ACCOUNT_ID, WOOD_RESOURCE_ID)
	var consumption: Dictionary = _consume_daily(runtime, economy)
	var rng_after: String = str(runtime.kernel().rng_streams().get_state())

	var counters: Dictionary = runtime.counters()
	var due_events: int = int(counters["due_events"])
	var run_events: int = int(counters["run_events"])
	var bookings: Dictionary = {}
	var booked_ticks: Dictionary = {}
	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in ACCOUNT_IDS:
		bookings[aid] = int(state["bookings"][aid])
		booked_ticks[aid] = int(state["booked_ticks"][aid])
		total_bookings += int(bookings[aid])
		total_booked_ticks += int(booked_ticks[aid])

	var checks: Dictionary = _agent_checks(runtime)
	var bindings: Dictionary = _binding_checks(runtime)

	return {
		"configured": true,
		"run": run_index,
		"seed": SEED,
		"setup_us": setup_us,
		"total_us": total_us,
		"wall_us": wall_us,
		"measured_ticks": samples.size(),
		"p50_us": _percentile(sorted_samples, 50),
		"p95_us": _percentile(sorted_samples, 95),
		"p99_us": _percentile(sorted_samples, 99),
		"max_us": max_us,
		"memory_before": memory_before,
		"memory_after": int(OS.get_static_memory_usage()),
		"events": advanced_events,
		"run_events": run_events,
		"tick": runtime.kernel().tick_index(),
		"alive": runtime.store().count_alive(),
		"counters": counters,
		"due_events": due_events,
		"due_per_agent_day": float(due_events) / float(AGENT_COUNT),
		"run_per_agent_day": float(run_events) / float(AGENT_COUNT),
		"deliveries": runtime.accounting_runtime().delivery_count(),
		"scheduler_remaining": runtime.kernel().scheduler().size(),
		"bookings": bookings,
		"booked_ticks": booked_ticks,
		"total_bookings": total_bookings,
		"total_booked_ticks": total_booked_ticks,
		"duplicate_bookings": int(state["duplicate_bookings"]),
		"callback_failures": (state["failures"] as Array).duplicate(),
		"rng_before": rng_before,
		"rng_after": rng_after,
		"grain_produced": grain_produced,
		"grain_consumed": int(consumption["consumed"]),
		"grain_stock": economy.stock(NORTH_ACCOUNT_ID, GRAIN_RESOURCE_ID),
		"wood_produced": wood_produced,
		"wood_stock": economy.stock(SOUTH_ACCOUNT_ID, WOOD_RESOURCE_ID),
		"cash_north": economy.cash(NORTH_ACCOUNT_ID),
		"cash_south": economy.cash(SOUTH_ACCOUNT_ID),
		"consumption": {
			"requested": int(consumption["requested"]),
			"consumed": int(consumption["consumed"]),
			"unmet": int(consumption["unmet"]),
			"alive": int(consumption["alive"]),
			"duplicate": int(consumption["duplicate"]),
			"distinct_agents": (consumption["per_agent"] as Dictionary).size(),
		},
		"positions_in_bounds": bool(checks["positions_in_bounds"]),
		"needs_non_negative": bool(checks["needs_non_negative"]),
		"work_entries_seen": int(checks["work_entries_seen"]),
		"work_entries_in_window": bool(checks["work_entries_in_window"]),
		"agent_checksum": int(checks["checksum"]),
		"bindings": bindings,
		"settlements": runtime.settlements().size(),
		"accounts": runtime.accounts().size(),
		"workplaces": runtime.workplaces().size(),
	}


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


func _agent_checks(runtime) -> Dictionary:
	var store = runtime.store()
	var positions_in_bounds: bool = true
	var needs_non_negative: bool = true
	var work_entries_in_window: bool = true
	var work_entries_seen: int = 0
	var checksum: int = 17
	for id in runtime.agent_ids():
		var position: Vector2 = store.get_position(id)
		if not _in_bounds(position):
			positions_in_bounds = false
		var hunger: float = store.get_hunger(id)
		var energy: float = store.get_energy(id)
		if hunger < 0.0 or energy < 0.0:
			needs_non_negative = false
		for tick in runtime.work_entry_ticks(id):
			work_entries_seen += 1
			if not _in_work_window(int(tick)):
				work_entries_in_window = false
		checksum = (checksum * 31 + int(id)) & 0x7FFFFFFF
		checksum = (checksum * 31 + int(round(position.x))) & 0x7FFFFFFF
		checksum = (checksum * 31 + int(round(position.y))) & 0x7FFFFFFF
		checksum = (checksum * 31 + int(round(hunger * 1000000.0))) & 0x7FFFFFFF
		checksum = (checksum * 31 + int(round(energy * 1000000.0))) & 0x7FFFFFFF
		checksum = (checksum * 31 + store.get_activity(id)) & 0x7FFFFFFF
		checksum = (checksum * 31 + store.get_next_deadline(id)) & 0x7FFFFFFF
		checksum = (checksum * 31 + runtime.account_for(id)) & 0x7FFFFFFF
		checksum = (checksum * 31 + runtime.job_for(id).hash()) & 0x7FFFFFFF
	return {
		"positions_in_bounds": positions_in_bounds,
		"needs_non_negative": needs_non_negative,
		"work_entries_seen": work_entries_seen,
		"work_entries_in_window": work_entries_in_window,
		"checksum": checksum,
	}


## Deterministic assignment check: even creation index -> north/grain_farmer/
## account 1, odd index -> south/woodcutter/account 2. Counts both settlements,
## both jobs and both accounts.
func _binding_checks(runtime) -> Dictionary:
	var north_agents: int = 0
	var south_agents: int = 0
	var grain_agents: int = 0
	var wood_agents: int = 0
	var north_account_agents: int = 0
	var south_account_agents: int = 0
	var assignment_ok: bool = true
	var agent_ids: Array[int] = runtime.agent_ids()
	for index in range(agent_ids.size()):
		var id: int = agent_ids[index]
		var expected_slot: int = index % 2
		var expected_settlement: String = (
			NORTH_ID if expected_slot == 0 else SOUTH_ID
		)
		var expected_job: String = (
			NORTH_JOB_ID if expected_slot == 0 else SOUTH_JOB_ID
		)
		var expected_account: int = (
			NORTH_ACCOUNT_ID if expected_slot == 0 else SOUTH_ACCOUNT_ID
		)
		if runtime.settlement_for(id) != expected_settlement:
			assignment_ok = false
		if runtime.job_for(id) != expected_job:
			assignment_ok = false
		if runtime.account_for(id) != expected_account:
			assignment_ok = false
		match runtime.settlement_for(id):
			NORTH_ID:
				north_agents += 1
			SOUTH_ID:
				south_agents += 1
		match runtime.job_for(id):
			NORTH_JOB_ID:
				grain_agents += 1
			SOUTH_JOB_ID:
				wood_agents += 1
		match runtime.account_for(id):
			NORTH_ACCOUNT_ID:
				north_account_agents += 1
			SOUTH_ACCOUNT_ID:
				south_account_agents += 1
	return {
		"north_agents": north_agents,
		"south_agents": south_agents,
		"grain_farmer_agents": grain_agents,
		"woodcutter_agents": wood_agents,
		"north_account_agents": north_account_agents,
		"south_account_agents": south_account_agents,
		"assignment_ok": assignment_ok,
	}


func _verify_run(run_index: int, result: Dictionary) -> void:
	var label: String = "run %d" % run_index
	_check(bool(result["configured"]), "%s is configured" % label)
	if not bool(result["configured"]):
		return
	var counters: Dictionary = result["counters"]
	var consumption: Dictionary = result["consumption"]
	var bindings: Dictionary = result["bindings"]

	_check_eq(int(result["tick"]), TOTAL_TICKS, "%s clock reaches one day" % label)
	_check_eq(int(result["alive"]), AGENT_COUNT, "%s all agents stay alive" % label)
	_check_eq(int(result["settlements"]), 2, "%s two settlements" % label)
	_check_eq(int(result["accounts"]), 2, "%s two accounts" % label)
	_check_eq(int(result["workplaces"]), 2, "%s two workplaces" % label)
	_check_eq(
		int(result["measured_ticks"]),
		TOTAL_TICKS - WARMUP_TICKS,
		"%s measured tick count" % label
	)

	_check_eq(
		int(bindings["north_agents"]),
		AGENT_COUNT / 2,
		"%s north settlement holds half of the agents" % label
	)
	_check_eq(
		int(bindings["south_agents"]),
		AGENT_COUNT / 2,
		"%s south settlement holds half of the agents" % label
	)
	_check_eq(
		int(bindings["grain_farmer_agents"]),
		AGENT_COUNT / 2,
		"%s grain_farmer job holds half of the agents" % label
	)
	_check_eq(
		int(bindings["woodcutter_agents"]),
		AGENT_COUNT / 2,
		"%s woodcutter job holds half of the agents" % label
	)
	_check_eq(
		int(bindings["north_account_agents"]),
		AGENT_COUNT / 2,
		"%s north account holds half of the agents" % label
	)
	_check_eq(
		int(bindings["south_account_agents"]),
		AGENT_COUNT / 2,
		"%s south account holds half of the agents" % label
	)
	_check(
		bool(bindings["assignment_ok"]),
		"%s settlement, job and account assignments are deterministic" % label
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
		int(result["events"]) >= 0
		and int(result["events"]) < MAX_REASONABLE_EVENTS,
		"%s event count stays bounded" % label
	)
	_check_eq(
		int(result["events"]),
		int(result["run_events"]),
		"%s advanced events equal processed events" % label
	)

	_check_eq(
		int(counters["negative_needs"]),
		0,
		"%s no negative need is produced" % label
	)
	_check_eq(
		int(counters["out_of_bounds"]),
		0,
		"%s no out-of-bounds position is produced" % label
	)
	var settlement_counters: Dictionary = counters["settlements"]
	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		_check_eq(
			int(c["negative_needs"]), 0, "%s %s negative_needs" % [label, sid]
		)
		_check_eq(
			int(c["out_of_bounds"]), 0, "%s %s out_of_bounds" % [label, sid]
		)
		_check(
			int(c["work_entries"]) > 0 and int(c["work_arrivals"]) > 0,
			"%s settlement %s is active" % [label, sid]
		)
	_check(
		int(counters["night_sleeps"]) > 0,
		"%s agents sleep at night" % label
	)
	_check(
		int(counters["work_window_exits"]) > 0,
		"%s work closes at the work-window edge" % label
	)

	for aid in ACCOUNT_IDS:
		var bookings: int = int(result["bookings"][aid])
		var booked_ticks: int = int(result["booked_ticks"][aid])
		_check(bookings > 0, "%s account %d books contributions" % [label, aid])
		_check(booked_ticks > 0, "%s account %d books worked ticks" % [label, aid])

	_check_eq(
		int(result["deliveries"]),
		int(result["total_bookings"]),
		"%s total deliveries equal callback count" % label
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
		str(result["rng_after"]),
		str(result["rng_before"]),
		"%s runtime consumes no RNG" % label
	)
	_check(
		int(result["scheduler_remaining"]) >= 0
		and int(result["scheduler_remaining"])
		<= 4 * AGENT_COUNT + SCHEDULER_MARGIN,
		"%s scheduler has no unbounded pending backlog" % label
	)

	var grain_produced: int = int(result["grain_produced"])
	var wood_produced: int = int(result["wood_produced"])
	var grain_stock: int = int(result["grain_stock"])
	var wood_stock: int = int(result["wood_stock"])
	var grain_consumed: int = int(result["grain_consumed"])
	_check(
		grain_produced
		== int(result["booked_ticks"][NORTH_ACCOUNT_ID]) * PRODUCTION_PER_TICK,
		"%s grain produced equals booked north ticks times units" % label
	)
	_check(
		wood_produced
		== int(result["booked_ticks"][SOUTH_ACCOUNT_ID]) * PRODUCTION_PER_TICK,
		"%s wood produced equals booked south ticks times units" % label
	)
	_check(grain_stock >= 0, "%s grain stock never becomes negative" % label)
	_check(wood_stock >= 0, "%s wood stock never becomes negative" % label)
	_check_eq(
		grain_stock,
		grain_produced - grain_consumed,
		"%s grain stock equals production minus consumption" % label
	)
	_check_eq(
		wood_stock,
		wood_produced,
		"%s wood stock equals production and is never consumed" % label
	)
	_check(
		grain_consumed <= grain_produced,
		"%s grain consumption never exceeds production" % label
	)
	_check_eq(
		int(result["cash_north"]),
		ACCOUNT_CASH
		- int(result["booked_ticks"][NORTH_ACCOUNT_ID]) * WAGE_PER_TICK,
		"%s north cash equals initial cash minus booked wage" % label
	)
	_check_eq(
		int(result["cash_south"]),
		ACCOUNT_CASH
		- int(result["booked_ticks"][SOUTH_ACCOUNT_ID]) * WAGE_PER_TICK,
		"%s south cash equals initial cash minus booked wage" % label
	)

	_check_eq(
		int(consumption["alive"]),
		AGENT_COUNT,
		"%s every living agent counts for daily consumption" % label
	)
	_check_eq(
		int(consumption["requested"]),
		AGENT_COUNT * FOOD_PER_AGENT_DAY,
		"%s daily consumption requests one unit per living agent" % label
	)
	_check_eq(
		int(consumption["consumed"]),
		AGENT_COUNT * FOOD_PER_AGENT_DAY,
		"%s daily consumption is met for every living agent" % label
	)
	_check_eq(int(consumption["unmet"]), 0, "%s no unmet consumption" % label)
	_check_eq(
		int(consumption["duplicate"]),
		0,
		"%s no agent consumes twice in the same day" % label
	)
	_check_eq(
		int(consumption["distinct_agents"]),
		AGENT_COUNT,
		"%s each living agent consumes exactly once" % label
	)

	_check(
		bool(result["positions_in_bounds"]),
		"%s all final positions are inside the map" % label
	)
	_check(
		bool(result["needs_non_negative"]),
		"%s all final needs are non-negative" % label
	)
	_check(
		int(result["work_entries_seen"]) > 0,
		"%s agents enter work inside the work window" % label
	)
	_check(
		bool(result["work_entries_in_window"]),
		"%s every work entry lies inside the work window" % label
	)

	var p50: int = int(result["p50_us"])
	var p95: int = int(result["p95_us"])
	var p99: int = int(result["p99_us"])
	var max_us: int = int(result["max_us"])
	_check(p50 >= 0, "%s p50 present" % label)
	_check(p95 >= 0, "%s p95 present" % label)
	_check(p99 >= 0, "%s p99 present" % label)
	_check(p50 <= p95 and p95 <= p99 and p99 <= max_us, "%s percentiles ordered" % label)


func _domain_signature(result: Dictionary) -> Dictionary:
	return {
		"seed": int(result["seed"]),
		"tick": int(result["tick"]),
		"alive": int(result["alive"]),
		"events": int(result["events"]),
		"run_events": int(result["run_events"]),
		"counters": result["counters"],
		"bookings": result["bookings"],
		"booked_ticks": result["booked_ticks"],
		"total_bookings": int(result["total_bookings"]),
		"total_booked_ticks": int(result["total_booked_ticks"]),
		"deliveries": int(result["deliveries"]),
		"duplicate_bookings": int(result["duplicate_bookings"]),
		"grain_produced": int(result["grain_produced"]),
		"grain_consumed": int(result["grain_consumed"]),
		"grain_stock": int(result["grain_stock"]),
		"wood_produced": int(result["wood_produced"]),
		"wood_stock": int(result["wood_stock"]),
		"cash_north": int(result["cash_north"]),
		"cash_south": int(result["cash_south"]),
		"consumption": result["consumption"],
		"scheduler_remaining": int(result["scheduler_remaining"]),
		"rng_before": result["rng_before"],
		"rng_after": result["rng_after"],
		"positions_in_bounds": bool(result["positions_in_bounds"]),
		"needs_non_negative": bool(result["needs_non_negative"]),
		"work_entries_seen": int(result["work_entries_seen"]),
		"agent_checksum": int(result["agent_checksum"]),
		"bindings": result["bindings"],
		"settlements": int(result["settlements"]),
		"accounts": int(result["accounts"]),
		"workplaces": int(result["workplaces"]),
	}


func _signatures_equal(results: Array) -> bool:
	if results.size() < RUN_COUNT:
		return false
	var first: Dictionary = _domain_signature(results[0])
	for index in range(1, results.size()):
		if str(_domain_signature(results[index])) != str(first):
			return false
	return true


func _verify_signatures(results: Array) -> void:
	_check(
		results.size() == RUN_COUNT,
		"all %d partial runs produced a result" % RUN_COUNT
	)
	if results.size() != RUN_COUNT:
		return
	var first: Dictionary = results[0]
	for index in range(1, results.size()):
		var other: Dictionary = results[index]
		_check_eq(
			_domain_signature(other),
			_domain_signature(first),
			"run %d yields the identical domain signature as run 1"
			% (index + 1)
		)
		_check_eq(
			int(other["agent_checksum"]),
			int(first["agent_checksum"]),
			"run %d agent checksum equals run 1" % (index + 1)
		)


func _report_run(run_index: int, result: Dictionary) -> void:
	if not bool(result["configured"]):
		print((
			"V2_M2_PARTIAL_RAW run=%d status=CONFIGURE_FAILED seed=%d "
			+ "note=PARTIAL_no_V1_equivalent_scenario_no_visual_M3"
		) % [run_index, int(result["seed"])])
		return
	print((
		"V2_M2_PARTIAL_RAW run=%d "
		+ "note=PARTIAL_no_V1_equivalent_scenario_no_visual_M3 "
		+ "agents=%d seed=%d ticks=%d warmup_ticks=%d measured_ticks=%d "
		+ "setup_us=%d total_us=%d wall_us=%d p50_us=%d p95_us=%d p99_us=%d "
		+ "max_us=%d events=%d due_events=%d due_per_agent_day=%.4f "
		+ "run_per_agent_day=%.4f deliveries=%d bookings_north=%d "
		+ "bookings_south=%d booked_ticks_north=%d booked_ticks_south=%d "
		+ "grain_produced=%d grain_consumed=%d grain_stock=%d "
		+ "wood_produced=%d wood_stock=%d cash_north=%d cash_south=%d "
		+ "duplicate_bookings=%d scheduler_remaining=%d alive=%d "
		+ "static_memory_bytes=%d static_memory_delta_bytes=%d "
		+ "agent_checksum=%d"
	) % [
		run_index,
		AGENT_COUNT,
		int(result["seed"]),
		TOTAL_TICKS,
		WARMUP_TICKS,
		int(result["measured_ticks"]),
		int(result["setup_us"]),
		int(result["total_us"]),
		int(result["wall_us"]),
		int(result["p50_us"]),
		int(result["p95_us"]),
		int(result["p99_us"]),
		int(result["max_us"]),
		int(result["events"]),
		int(result["due_events"]),
		float(result["due_per_agent_day"]),
		float(result["run_per_agent_day"]),
		int(result["deliveries"]),
		int(result["bookings"][NORTH_ACCOUNT_ID]),
		int(result["bookings"][SOUTH_ACCOUNT_ID]),
		int(result["booked_ticks"][NORTH_ACCOUNT_ID]),
		int(result["booked_ticks"][SOUTH_ACCOUNT_ID]),
		int(result["grain_produced"]),
		int(result["grain_consumed"]),
		int(result["grain_stock"]),
		int(result["wood_produced"]),
		int(result["wood_stock"]),
		int(result["cash_north"]),
		int(result["cash_south"]),
		int(result["duplicate_bookings"]),
		int(result["scheduler_remaining"]),
		int(result["alive"]),
		int(result["memory_after"]),
		int(result["memory_after"]) - int(result["memory_before"]),
		int(result["agent_checksum"]),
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
