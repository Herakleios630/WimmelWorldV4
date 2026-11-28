extends Node

## Tests for explicit workplaces / job binding in the multi-settlement
## `SettlementRuntime` (technical V2 slice).
##
## North and South from the V2 settlement data are configured explicitly with two
## settlements, two accounts, one workplace per settlement and 1,000 agents for
## 600 ticks. Every rate, interval, amount and tile is test-local and mirrors
## `test_multi_settlement_runtime`; no production or balance default is
## introduced in `src`.
##
## Verified invariants: work commutes start and arrive; a work account is entered
## only on a work arrival, never during the commute; a food arrival is followed
## by a work commute; both settlements and accounts reach work; no duplicate or
## overlapping contribution interval is delivered; every accounting interval
## starts at a work entry or a term boundary; the `at_work` state matches the
## account state and the workplace tile; all positions stay in bounds; no RNG is
## consumed and a second run with the same configuration yields identical domain
## raw data (time measurements excluded). A config without `workplaces` still
## configures and falls back to the settlement center as workplace.
##
## No M2/M3 or performance claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")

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

const NORTH_WORKPLACE_ID: String = "north_workplace"
const SOUTH_WORKPLACE_ID: String = "south_workplace"

const TERM_TICKS: int = WorkAccountScript.TERM_TICKS

const MAX_REASONABLE_EVENTS: int = 2000000

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _workplaces: Array = []
var _centers: Dictionary = {}
var _workplaces_by_settlement: Dictionary = {}


func _ready() -> void:
	_load_settlements()
	_test_invalid_workplace_configs()
	_test_fallback_config()
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_report(first)

	if _failures.is_empty():
		print("V2_WORKPLACE_SETTLEMENT_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr(
				"V2_WORKPLACE_SETTLEMENT_RUNTIME_TESTS_FAILED: " + failure
			)
		print("V2_WORKPLACE_SETTLEMENT_RUNTIME_TESTS_FAILED")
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
		},
		{
			"id": SOUTH_WORKPLACE_ID,
			"settlement_id": SOUTH_ID,
			"tile": Vector2i(19, 19),
		},
	]
	for raw in _workplaces:
		var record: Dictionary = raw
		var sid: String = String(record["settlement_id"])
		if not _workplaces_by_settlement.has(sid):
			_workplaces_by_settlement[sid] = []
		var bucket: Array = _workplaces_by_settlement[sid]
		bucket.append(record)
		_workplaces_by_settlement[sid] = bucket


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


func _test_invalid_workplace_configs() -> void:
	var baseline: Dictionary = _base_config()
	baseline["delivery_callback"] = func(_id, _start, _end, _account_id): pass

	var duplicate_id: Dictionary = baseline.duplicate(true)
	var workplaces: Array = duplicate_id["workplaces"].duplicate(true)
	workplaces[1]["id"] = NORTH_WORKPLACE_ID
	duplicate_id["workplaces"] = workplaces
	_expect_invalid("duplicate workplace id", duplicate_id)

	var unknown_settlement: Dictionary = baseline.duplicate(true)
	workplaces = unknown_settlement["workplaces"].duplicate(true)
	workplaces[1]["settlement_id"] = "east"
	unknown_settlement["workplaces"] = workplaces
	_expect_invalid(
		"workplace references unknown settlement", unknown_settlement
	)

	var out_of_bounds: Dictionary = baseline.duplicate(true)
	workplaces = out_of_bounds["workplaces"].duplicate(true)
	workplaces[0]["tile"] = [WORLD_SIZE, 0]
	out_of_bounds["workplaces"] = workplaces
	_expect_invalid("workplace tile outside world", out_of_bounds)

	var missing_settlement_workplace: Dictionary = baseline.duplicate(true)
	workplaces = missing_settlement_workplace["workplaces"].duplicate(true)
	workplaces.remove_at(1)
	missing_settlement_workplace["workplaces"] = workplaces
	_expect_invalid(
		"settlement without workplace", missing_settlement_workplace
	)

	var empty_workplaces: Dictionary = baseline.duplicate(true)
	empty_workplaces["workplaces"] = []
	_expect_invalid("empty workplaces array", empty_workplaces)

	var missing_id: Dictionary = baseline.duplicate(true)
	workplaces = missing_id["workplaces"].duplicate(true)
	workplaces[0].erase("id")
	missing_id["workplaces"] = workplaces
	_expect_invalid("workplace without id", missing_id)

	var missing_tile: Dictionary = baseline.duplicate(true)
	workplaces = missing_tile["workplaces"].duplicate(true)
	workplaces[0].erase("tile")
	missing_tile["workplaces"] = workplaces
	_expect_invalid("workplace without tile", missing_tile)

	var wrong_type: Dictionary = baseline.duplicate(true)
	wrong_type["workplaces"] = NORTH_WORKPLACE_ID
	_expect_invalid("non-array workplaces", wrong_type)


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


func _test_fallback_config() -> void:
	var config: Dictionary = _base_config()
	config.erase("workplaces")
	config["delivery_callback"] = func(_id, _start, _end, _account_id): pass
	var runtime = SettlementRuntimeScript.new(config)
	_check(
		runtime.is_configured(),
		"a config without workplaces still configures (center fallback)"
	)
	if not runtime.is_configured():
		return
	var workplaces: Array = runtime.workplaces()
	_check_eq(workplaces.size(), 2, "fallback declares one workplace per settlement")
	var tiles_ok: bool = true
	var ids_by_settlement: Dictionary = {}
	for raw in workplaces:
		var record: Dictionary = raw
		var sid: String = String(record["settlement_id"])
		ids_by_settlement[sid] = String(record["id"])
		if record["tile"] != _centers.get(sid, Vector2i(-1, -1)):
			tiles_ok = false
	_check(tiles_ok, "fallback workplace tile is the settlement center")
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var sid: String = runtime.settlement_for(id)
		var workplace: Dictionary = runtime.workplace_for(id)
		if String(workplace.get("id", "")) != String(ids_by_settlement.get(sid, "")):
			_check(false, "fallback workplace binding is stable for agent %d" % id)
			break
		if workplace.get("tile", Vector2i(-1, -1)) != _centers[sid]:
			_check(false, "fallback workplace tile binds to the center")
			break
		if runtime.is_at_work(id):
			_check(false, "agents do not start at work")
			break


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
	_check(configured, "workplace runtime configuration succeeds")
	_check(runtime.is_configured(), "workplace runtime reports configured")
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
	_check_setup(runtime)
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


func _check_setup(runtime) -> void:
	var store = runtime.store()
	var start_positions_ok: bool = true
	var workplace_ok: bool = true
	var not_at_work: bool = true
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var sid: String = runtime.settlement_for(id)
		var center: Vector2i = _centers.get(sid, Vector2i(-1, -1))
		if store.get_position(id) != Vector2(center.x, center.y):
			start_positions_ok = false
		var candidates: Array = _workplaces_by_settlement.get(sid, [])
		var expected: Dictionary = {}
		if not candidates.is_empty():
			var candidate: Variant = candidates[index % candidates.size()]
			if candidate is Dictionary:
				expected = candidate
		var workplace: Dictionary = runtime.workplace_for(id)
		if String(workplace.get("id", "")) != String(expected.get("id", "")):
			workplace_ok = false
		if runtime.is_at_work(id):
			not_at_work = false
	_check(start_positions_ok, "agents start at their settlement center")
	_check(
		workplace_ok,
		"agents bind deterministically to a workplace of their settlement"
	)
	_check(not_at_work, "agents do not start at work")


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("workplace runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var settlement_counters: Dictionary = counters["settlements"]
	var account_counters: Dictionary = counters["accounts"]
	var accounting = runtime.accounting_runtime()

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches the run horizon")
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check_eq(runtime.settlements().size(), 2, "two settlements are configured")
	_check_eq(runtime.accounts().size(), 2, "two accounts are configured")
	_check_eq(runtime.workplaces().size(), 2, "two workplaces are configured")

	var expected_settlements: Array[String] = [NORTH_ID, SOUTH_ID]
	var expected_accounts: Array[int] = [
		NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID
	]
	var assignment_ok: bool = true
	for index in range(AGENT_COUNT):
		var id: int = index + 1
		var slot: int = index % expected_settlements.size()
		if runtime.settlement_for(id) != expected_settlements[slot]:
			assignment_ok = false
		if runtime.account_for(id) != expected_accounts[slot]:
			assignment_ok = false
		var candidates: Array = _workplaces_by_settlement.get(
			expected_settlements[slot], []
		)
		var expected_workplace: Dictionary = candidates[index % candidates.size()]
		if String(runtime.workplace_for(id).get("id", "")) != String(
			expected_workplace["id"]
		):
			assignment_ok = false
	_check(
		assignment_ok,
		"settlement, account and workplace assignments are deterministic"
	)

	for sid in expected_settlements:
		var c: Dictionary = settlement_counters[sid]
		_check(
			int(c["work_travel_starts"]) > 0,
			"settlement %s starts work commutes" % sid
		)
		_check(
			int(c["work_arrivals"]) > 0,
			"settlement %s reaches its workplaces" % sid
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
		int(counters["work_travel_starts"]) >= int(counters["provider_arrivals"]),
		"every food arrival is followed by a work commute"
	)
	_check(
		int(counters["work_arrivals"]) >= int(counters["work_entries"]),
		"work entries never exceed work arrivals"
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
			int(account_counters[aid]["work_travel_starts"]) > 0,
			"account %d records work commute starts" % aid
		)
		_check(
			int(account_counters[aid]["work_arrivals"]) > 0,
			"account %d records work arrivals" % aid
		)
		_check(
			int(account_counters[aid]["deliveries"]) == bookings,
			"account %d delivery count equals callback count" % aid
		)
		_check(
			int(account_counters[aid]["delivered_ticks"]) == booked_ticks,
			"account %d delivered ticks equal booked ticks" % aid
		)
		_check_eq(
			int(account_counters[aid]["work_entries"])
			- int(account_counters[aid]["work_exits"]),
			int(account_counters[aid]["active_count"]),
			"account %d entries minus exits equal active participants" % aid
		)
		var resource_id: int = (
			NORTH_ACCOUNT_RESOURCE_ID
			if aid == NORTH_ACCOUNT_ID
			else SOUTH_ACCOUNT_RESOURCE_ID
		)
		var ledger = run["ledgers"][aid]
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

	_check_eq(
		int(counters["work_entries"]) - int(counters["work_exits"]),
		int(account_counters[NORTH_ACCOUNT_ID]["active_count"])
		+ int(account_counters[SOUTH_ACCOUNT_ID]["active_count"]),
		"global entries minus exits equal active participants"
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
		int(counters["out_of_bounds"]), 0, "no out-of-bounds position is produced"
	)
	_check(int(run["events"]) >= 0, "run returns a non-negative event count")
	_check(
		int(run["events"]) < MAX_REASONABLE_EVENTS,
		"event count stays bounded (no runaway event loop)"
	)
	_check(
		state["failures"].is_empty(),
		"the delivery mapping reports no invalid interval"
	)

	var entry_is_arrival: bool = true
	var at_work_consistent: bool = true
	var at_work_on_tile: bool = true
	var positions_ok: bool = true
	var hungers_ok: bool = true
	var energies_ok: bool = true
	var entry_sets: Dictionary = {}
	for id in runtime.agent_ids():
		var arrival_set: Dictionary = {}
		for tick in runtime.work_arrival_ticks(id):
			arrival_set[int(tick)] = true
		var entry_set: Dictionary = {}
		for tick in runtime.work_entry_ticks(id):
			entry_set[int(tick)] = true
			if not arrival_set.has(int(tick)):
				entry_is_arrival = false
		entry_sets[id] = entry_set

		var aid: int = runtime.account_for(id)
		var instance = accounting.get_account(aid)
		var active: bool = instance != null and instance.is_active(id)
		var at_work: bool = runtime.is_at_work(id)
		if active != at_work:
			at_work_consistent = false
		if at_work:
			var workplace: Dictionary = runtime.workplace_for(id)
			var tile: Vector2i = workplace.get("tile", Vector2i(-1, -1))
			if store.get_position(id) != Vector2(tile.x, tile.y):
				at_work_on_tile = false
		if store.get_hunger(id) < 0.0:
			hungers_ok = false
		if store.get_energy(id) < 0.0:
			energies_ok = false
		if not _in_bounds(store.get_position(id)):
			positions_ok = false
	_check(entry_is_arrival, "work accounts are entered only on a work arrival")
	_check(
		at_work_consistent,
		"the at_work state matches the work account state"
	)
	_check(
		at_work_on_tile,
		"every agent at work stands on its workplace tile"
	)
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
	var booking_starts_ok: bool = true
	for delivery in accounting.get_deliveries():
		var id: int = int(delivery["id"])
		var account_id: int = int(delivery["account_id"])
		var start: int = int(delivery["start"])
		var end: int = int(delivery["end"])
		if runtime.account_for(id) != account_id:
			account_binding_ok = false
		var entry_set: Dictionary = entry_sets.get(id, {})
		if not entry_set.has(start) and (start % TERM_TICKS) != 0:
			booking_starts_ok = false
		var key: String = "%d|%d" % [account_id, id]
		if not intervals_by_agent.has(key):
			intervals_by_agent[key] = []
		intervals_by_agent[key].append([start, end])
	_check(
		account_binding_ok,
		"every delivery is booked into the agent's settlement account"
	)
	_check(
		booking_starts_ok,
		"every accounting interval starts at a work entry or term boundary"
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
		var workplace: Dictionary = runtime.workplace_for(id)
		agents.append({
			"id": id,
			"settlement": runtime.settlement_for(id),
			"account": runtime.account_for(id),
			"workplace_id": String(workplace.get("id", "")),
			"workplace_tile": workplace.get("tile", Vector2i(-1, -1)),
			"at_work": runtime.is_at_work(id),
			"work_arrivals": runtime.work_arrival_ticks(id),
			"work_entries": runtime.work_entry_ticks(id),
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
		"V2_WORKPLACE_SETTLEMENT_RUNTIME_RAW "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d ticks=%d settlements=%d accounts=%d workplaces=%d "
		+ "setup_us=%d run_us=%d events=%d due_events=%d arrival_events=%d "
		+ "provider_arrivals=%d hunger_resets=%d work_entries=%d work_exits=%d "
		+ "work_arrivals=%d work_travel_starts=%d sleep_decisions=%d "
		+ "seek_decisions=%d work_decisions=%d bookings=%d booked_ticks=%d "
		+ "deliveries=%d scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
		runtime.settlements().size(),
		runtime.accounts().size(),
		runtime.workplaces().size(),
		int(run["setup_us"]),
		int(run["run_us"]),
		int(counters["run_events"]),
		int(counters["due_events"]),
		int(counters["arrival_events"]),
		int(counters["provider_arrivals"]),
		int(counters["hunger_resets"]),
		int(counters["work_entries"]),
		int(counters["work_exits"]),
		int(counters["work_arrivals"]),
		int(counters["work_travel_starts"]),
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
			"V2_WORKPLACE_SETTLEMENT_SETTLEMENT_RAW sid=%s agents=%d "
			+ "workplace=%s due_events=%d arrival_events=%d "
			+ "provider_arrivals=%d hunger_resets=%d work_entries=%d "
			+ "work_exits=%d work_arrivals=%d work_travel_starts=%d "
			+ "sleep_decisions=%d seek_decisions=%d work_decisions=%d "
			+ "negative_needs=%d out_of_bounds=%d"
		) % [
			sid,
			int(AGENT_COUNT / 2),
			_workplace_id_for(sid),
			int(c["due_events"]),
			int(c["arrival_events"]),
			int(c["provider_arrivals"]),
			int(c["hunger_resets"]),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["work_arrivals"]),
			int(c["work_travel_starts"]),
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
			"V2_WORKPLACE_SETTLEMENT_ACCOUNT_RAW account_id=%d "
			+ "resource_id=%d agents=%d work_entries=%d work_exits=%d "
			+ "work_arrivals=%d work_travel_starts=%d deliveries=%d "
			+ "delivered_ticks=%d participant_count=%d active_count=%d "
			+ "bookings=%d booked_ticks=%d stock=%d cash=%d"
		) % [
			aid,
			resource_id,
			int(AGENT_COUNT / 2),
			int(c["work_entries"]),
			int(c["work_exits"]),
			int(c["work_arrivals"]),
			int(c["work_travel_starts"]),
			int(c["deliveries"]),
			int(c["delivered_ticks"]),
			int(c["participant_count"]),
			int(c["active_count"]),
			int(state["bookings"][aid]),
			int(state["booked_ticks"][aid]),
			ledger.get_stock(resource_id),
			ledger.get_cash(),
		])


func _workplace_id_for(sid: String) -> String:
	var candidates: Array = _workplaces_by_settlement.get(sid, [])
	if candidates.is_empty():
		return ""
	return String((candidates[0] as Dictionary).get("id", ""))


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
