extends Node

## Tests for the multi-settlement `SettlementRuntime` (technical V2 slice).
##
## North and South from the V2 settlement data are configured explicitly with two
## settlements, two accounts and 1,000 agents for 600 ticks. Every rate, interval
## and amount is test-local and mirrors `test_settlement_runtime`; no production
## or balance default is introduced in `src`.
##
## Verified invariants: both settlements reach their provider, both accounts book
## contributions, no duplicate or overlapping contribution interval is delivered,
## all positions stay in bounds, no RNG is consumed and a second run with the same
## configuration yields identical domain raw data (time measurements excluded).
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
const TOTAL_TICKS: int = 600

const DECISION_INTERVAL: int = 20
const FIRST_DUE_SPAN: int = 20
const TICKS_PER_TILE: int = 2
const HUNGER_RATE: float = 1.0
const ENERGY_RATE: float = 0.5
const SLEEP_RECOVERY: float = 50.0
const MAX_ENERGY: float = 100.0
const START_HUNGER_BASE: float = 60.0
const START_HUNGER_SPAN: int = 40
const START_ENERGY_BASE: float = 60.0
const START_ENERGY_SPAN: int = 40

const NORTH_ACCOUNT_ID: int = 1
const SOUTH_ACCOUNT_ID: int = 2
const NORTH_ACCOUNT_RESOURCE_ID: int = 1
const SOUTH_ACCOUNT_RESOURCE_ID: int = 2
const ACCOUNT_CAPACITY: int = 1000000
const ACCOUNT_CASH: int = 1000000
const UNITS_PER_TICK: int = 1

const MAX_REASONABLE_EVENTS: int = 2000000

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _centers: Dictionary = {}


func _ready() -> void:
	_load_settlements()
	_test_invalid_multi_configs()
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_report(first)

	if _failures.is_empty():
		print("V2_MULTI_SETTLEMENT_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_MULTI_SETTLEMENT_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_MULTI_SETTLEMENT_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _load_settlements() -> void:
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
	var by_id: Dictionary = {}
	for provider in _providers:
		by_id[String(provider["id"])] = provider
	_check(by_id.has("north_granary"), "north provider comes from V2 data")
	_check(by_id.has("south_timber_yard"), "south provider comes from V2 data")
	if by_id.has("north_granary"):
		_check_eq(
			String(by_id["north_granary"].get("settlement_id", "")),
			NORTH_ID,
			"north provider carries its settlement id"
		)
		_check_eq(
			_tile_from_value(by_id["north_granary"].get("tile", [])),
			Vector2i(15, 12),
			"north provider tile comes from V2 data"
		)
	if by_id.has("south_timber_yard"):
		_check_eq(
			String(by_id["south_timber_yard"].get("settlement_id", "")),
			SOUTH_ID,
			"south provider carries its settlement id"
		)
		_check_eq(
			_tile_from_value(by_id["south_timber_yard"].get("tile", [])),
			Vector2i(22, 20),
			"south provider tile comes from V2 data"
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
		"delivery_callback": Callable(),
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
	}


func _test_invalid_multi_configs() -> void:
	var baseline: Dictionary = _base_config()
	baseline["delivery_callback"] = func(_id, _start, _end, _account_id): pass

	var duplicate_settlement: Dictionary = baseline.duplicate(true)
	duplicate_settlement["settlements"] = [
		{
			"id": NORTH_ID,
			"center": _centers[NORTH_ID],
			"account_id": NORTH_ACCOUNT_ID,
		},
		{
			"id": NORTH_ID,
			"center": _centers[SOUTH_ID],
			"account_id": SOUTH_ACCOUNT_ID,
		},
	]
	_expect_invalid("duplicate settlement id", duplicate_settlement)

	var duplicate_account: Dictionary = baseline.duplicate(true)
	duplicate_account["accounts"] = [
		{
			"id": NORTH_ACCOUNT_ID,
			"resource_id": NORTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
		{
			"id": NORTH_ACCOUNT_ID,
			"resource_id": SOUTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
	]
	_expect_invalid("duplicate account id", duplicate_account)

	var unknown_account: Dictionary = baseline.duplicate(true)
	var settlements: Array = unknown_account["settlements"].duplicate(true)
	settlements[1]["account_id"] = 99
	unknown_account["settlements"] = settlements
	_expect_invalid("settlement references unknown account", unknown_account)

	var duplicate_provider: Dictionary = baseline.duplicate(true)
	var providers: Array = duplicate_provider["providers"].duplicate(true)
	providers[1]["id"] = String(providers[0]["id"])
	duplicate_provider["providers"] = providers
	_expect_invalid("duplicate provider id", duplicate_provider)

	var unknown_provider_settlement: Dictionary = baseline.duplicate(true)
	providers = unknown_provider_settlement["providers"].duplicate(true)
	providers[0]["settlement_id"] = "east"
	unknown_provider_settlement["providers"] = providers
	_expect_invalid(
		"provider references unknown settlement", unknown_provider_settlement
	)

	var settlement_without_provider: Dictionary = baseline.duplicate(true)
	providers = settlement_without_provider["providers"].duplicate(true)
	providers.remove_at(1)
	settlement_without_provider["providers"] = providers
	_expect_invalid(
		"settlement without provider", settlement_without_provider
	)

	var provider_out_of_bounds: Dictionary = baseline.duplicate(true)
	providers = provider_out_of_bounds["providers"].duplicate(true)
	providers[0]["tile"] = [WORLD_SIZE, 0]
	provider_out_of_bounds["providers"] = providers
	_expect_invalid("provider tile outside world", provider_out_of_bounds)

	var center_out_of_bounds: Dictionary = baseline.duplicate(true)
	settlements = center_out_of_bounds["settlements"].duplicate(true)
	settlements[0]["center"] = Vector2i(WORLD_SIZE, 0)
	center_out_of_bounds["settlements"] = settlements
	_expect_invalid("settlement center outside world", center_out_of_bounds)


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
		], ACCOUNT_CASH),
		SOUTH_ACCOUNT_ID: BusinessLedgerScript.new([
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
		var key: String = "%d|%d|%d|%d" % [account_id, id, start, end]
		var count: int = int(state["keys"].get(key, 0)) + 1
		state["keys"][key] = count
		if count > 1:
			state["duplicate_bookings"] = int(state["duplicate_bookings"]) + 1
		var duration: int = end - start
		if duration <= 0:
			state["failures"].append(
				"non-positive accounting contribution interval"
			)
			return
		if not ledgers.has(account_id):
			state["failures"].append("delivery for unknown account")
			return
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
	var setup_started: int = Time.get_ticks_usec()
	var configured: bool = runtime.configure(run["config"])
	var setup_us: int = Time.get_ticks_usec() - setup_started
	_check(configured, "multi runtime configuration succeeds")
	_check(runtime.is_configured(), "multi runtime reports configured")
	if not configured:
		return {
			"runtime": runtime,
			"state": run["state"],
			"ledgers": run["ledgers"],
			"events": -1,
			"setup_us": setup_us,
			"run_us": 0,
			"rng_before": "",
		}
	_check_start_positions(runtime)
	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var run_started: int = Time.get_ticks_usec()
	var events: int = runtime.run()
	var run_us: int = Time.get_ticks_usec() - run_started
	return {
		"runtime": runtime,
		"state": run["state"],
		"ledgers": run["ledgers"],
		"events": events,
		"setup_us": setup_us,
		"run_us": run_us,
		"rng_before": rng_before,
	}


func _check_start_positions(runtime) -> void:
	var store = runtime.store()
	var start_positions_ok: bool = true
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var sid: String = runtime.settlement_for(id)
		var center: Vector2i = _centers.get(sid, Vector2i(-1, -1))
		if store.get_position(id) != Vector2(center.x, center.y):
			start_positions_ok = false
	_check(start_positions_ok, "agents start at their settlement center")


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("multi runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var settlement_counters: Dictionary = counters["settlements"]
	var account_counters: Dictionary = counters["accounts"]

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches the run horizon")
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check_eq(
		store.get_alive_ids().size(),
		AGENT_COUNT,
		"all agent ids stay in the store"
	)
	_check_eq(runtime.settlements().size(), 2, "two settlements are configured")
	_check_eq(runtime.accounts().size(), 2, "two accounts are configured")

	var expected_settlements: Array[String] = [NORTH_ID, SOUTH_ID]
	var expected_accounts: Array[int] = [
		NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID
	]
	var per_settlement_agents: Dictionary = {NORTH_ID: 0, SOUTH_ID: 0}
	var per_account_agents: Dictionary = {
		NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0
	}
	var assignment_ok: bool = true
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var slot: int = index % expected_settlements.size()
		var expected_sid: String = expected_settlements[slot]
		var expected_aid: int = expected_accounts[slot]
		if runtime.settlement_for(id) != expected_sid:
			assignment_ok = false
		if runtime.account_for(id) != expected_aid:
			assignment_ok = false
		per_settlement_agents[expected_sid] = int(
			per_settlement_agents[expected_sid]
		) + 1
		per_account_agents[expected_aid] = int(
			per_account_agents[expected_aid]
		) + 1
	_check(
		assignment_ok,
		"agents are assigned deterministically via index % settlement count"
	)
	_check_eq(
		per_settlement_agents[NORTH_ID],
		AGENT_COUNT / 2,
		"north receives half of the agents"
	)
	_check_eq(
		per_settlement_agents[SOUTH_ID],
		AGENT_COUNT / 2,
		"south receives half of the agents"
	)
	_check_eq(
		per_account_agents[NORTH_ACCOUNT_ID],
		AGENT_COUNT / 2,
		"north account owns half of the agents"
	)
	_check_eq(
		per_account_agents[SOUTH_ACCOUNT_ID],
		AGENT_COUNT / 2,
		"south account owns half of the agents"
	)

	for sid in expected_settlements:
		_check(
			int(settlement_counters[sid]["provider_arrivals"]) > 0,
			"settlement %s reaches its provider" % sid
		)
		_check(
			int(settlement_counters[sid]["hunger_resets"]) > 0,
			"settlement %s resets hunger at the provider" % sid
		)
		_check(
			int(settlement_counters[sid]["work_entries"]) > 0,
			"settlement %s enters work" % sid
		)

	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in expected_accounts:
		var bookings: int = int(state["bookings"][aid])
		var booked_ticks: int = int(state["booked_ticks"][aid])
		total_bookings += bookings
		total_booked_ticks += booked_ticks
		_check(bookings > 0, "account %d books contributions" % aid)
		_check(
			int(account_counters[aid]["deliveries"]) == bookings,
			"account %d delivery count equals callback count" % aid
		)
		_check(
			int(account_counters[aid]["delivered_ticks"]) == booked_ticks,
			"account %d delivered ticks equal booked ticks" % aid
		)
		var ledger = run["ledgers"][aid]
		var resource_id: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		_check_eq(
			ledger.get_stock(resource_id),
			booked_ticks,
			"account %d ledger stock equals booked ticks" % aid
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
		runtime.accounting_runtime().delivery_count(),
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
	_check(int(counters["provider_arrivals"]) > 0, "providers are reached")
	_check(int(counters["hunger_resets"]) > 0, "hunger is reset")
	_check(int(counters["work_entries"]) > 0, "work accounts are entered")
	_check(int(counters["work_exits"]) > 0, "work accounts are exited")
	_check(int(run["events"]) >= 0, "run returns a non-negative event count")
	_check(
		int(run["events"]) < MAX_REASONABLE_EVENTS,
		"event count stays bounded (no runaway event loop)"
	)
	_check(
		state["failures"].is_empty(),
		"the delivery mapping reports no invalid interval"
	)

	var hungers_ok: bool = true
	var energies_ok: bool = true
	var positions_ok: bool = true
	for id in runtime.agent_ids():
		if store.get_hunger(id) < 0.0:
			hungers_ok = false
		if store.get_energy(id) < 0.0:
			energies_ok = false
		if not _in_bounds(store.get_position(id)):
			positions_ok = false
	_check(hungers_ok, "all final hunger values are non-negative")
	_check(energies_ok, "all final energy values are non-negative")
	_check(positions_ok, "all final positions are inside the map")

	_check_eq(
		str(kernel.rng_streams().get_state()),
		run["rng_before"],
		"the runtime consumes no RNG"
	)

	var intervals_by_agent: Dictionary = {}
	var account_binding_ok: bool = true
	for delivery in runtime.accounting_runtime().get_deliveries():
		var id: int = int(delivery["id"])
		var account_id: int = int(delivery["account_id"])
		if runtime.account_for(id) != account_id:
			account_binding_ok = false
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
			"activity": store.get_activity(id),
			"deadline": store.get_next_deadline(id),
			"position": store.get_position(id),
			"hunger": store.get_hunger(id),
			"energy": store.get_energy(id),
		})
	var bookings: Dictionary = {}
	var booked_ticks: Dictionary = {}
	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		bookings[aid] = int(state["bookings"][aid])
		booked_ticks[aid] = int(state["booked_ticks"][aid])
	return {
		"summary": runtime.summary(),
		"counters": runtime.counters(),
		"accounting": runtime.accounting_runtime().get_state(),
		"store": store.get_state(),
		"agents": agents,
		"bookings": bookings,
		"booked_ticks": booked_ticks,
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
		"V2_MULTI_SETTLEMENT_RUNTIME_RAW note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d ticks=%d settlements=%d accounts=%d setup_us=%d run_us=%d "
		+ "events=%d due_events=%d arrival_events=%d provider_arrivals=%d "
		+ "hunger_resets=%d work_entries=%d work_exits=%d sleep_decisions=%d "
		+ "seek_decisions=%d work_decisions=%d bookings=%d booked_ticks=%d "
		+ "deliveries=%d scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
		runtime.settlements().size(),
		runtime.accounts().size(),
		int(run["setup_us"]),
		int(run["run_us"]),
		int(counters["run_events"]),
		int(counters["due_events"]),
		int(counters["arrival_events"]),
		int(counters["provider_arrivals"]),
		int(counters["hunger_resets"]),
		int(counters["work_entries"]),
		int(counters["work_exits"]),
		int(counters["sleep_decisions"]),
		int(counters["seek_decisions"]),
		int(counters["work_decisions"]),
		total_bookings,
		total_booked_ticks,
		runtime.accounting_runtime().delivery_count(),
		runtime.kernel().scheduler().size(),
	])

	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		print((
			"V2_MULTI_SETTLEMENT_SETTLEMENT_RAW sid=%s agents=%d due_events=%d "
			+ "arrival_events=%d provider_arrivals=%d hunger_resets=%d "
			+ "work_entries=%d work_exits=%d sleep_decisions=%d "
			+ "seek_decisions=%d work_decisions=%d negative_needs=%d "
			+ "out_of_bounds=%d"
		) % [
			sid,
			int(AGENT_COUNT / 2),
			int(c["due_events"]),
			int(c["arrival_events"]),
			int(c["provider_arrivals"]),
			int(c["hunger_resets"]),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["sleep_decisions"]),
			int(c["seek_decisions"]),
			int(c["work_decisions"]),
			int(c["negative_needs"]),
			int(c["out_of_bounds"]),
		])

	for aid in [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]:
		var c: Dictionary = account_counters[aid]
		var resource_id: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		var ledger = run["ledgers"][aid]
		print((
			"V2_MULTI_SETTLEMENT_ACCOUNT_RAW account_id=%d resource_id=%d "
			+ "agents=%d work_entries=%d work_exits=%d deliveries=%d "
			+ "delivered_ticks=%d participant_count=%d active_count=%d "
			+ "bookings=%d booked_ticks=%d stock=%d cash=%d"
		) % [
			aid,
			resource_id,
			int(AGENT_COUNT / 2),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["deliveries"]),
			int(c["delivered_ticks"]),
			int(c["participant_count"]),
			int(c["active_count"]),
			int(state["bookings"][aid]),
			int(state["booked_ticks"][aid]),
			ledger.get_stock(resource_id),
			ledger.get_cash(),
		])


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
