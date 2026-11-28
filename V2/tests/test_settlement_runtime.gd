extends Node

## Tests for the reusable settlement runtime (technical V2 slice, not M2/M3).
##
## `SettlementRuntime` is built with an explicit configuration, run for 600 ticks
## and checked for the core invariants: all agents alive, provider arrivals and
## hunger resets, bookings, no duplicate/overlapping bookings, no negative needs,
## no out-of-bounds positions, exactly one appointment per agent, no RNG
## consumption and deterministic second-run values.
##
## Threshold scheduling is used; no exact fixed-polling reference values are
## expected. Due appointments and travel arrivals are grouped into one
## `settlement_due_batch` / `settlement_arrival_batch` event per settlement and
## tick, so the scheduler is checked for batch events and the absence of single
## `settlement_due` / `settlement_arrival` events. No M2/M3 or performance claim
## is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")

const SETTLEMENT_PATH: String = "res://data/settlements/north.json"
const SETTLEMENT_ID: String = "north"
const RESOURCE_ID: String = "grain"

const WORLD_SIZE: int = 64
const AGENT_COUNT: int = 100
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

const ACCOUNT_ID: int = 1
const ACCOUNT_RESOURCE_ID: int = 1
const ACCOUNT_CAPACITY: int = 1000000
const ACCOUNT_CASH: int = 1000000
const UNITS_PER_TICK: int = 1

const REQUIRED_PROVIDER_ARRIVALS: int = 10
const REQUIRED_BOOKINGS: int = 10
const MAX_REASONABLE_EVENTS: int = 200000

const DUE_KIND: String = SettlementRuntimeScript.DUE_KIND
const DUE_BATCH_KIND: String = SettlementRuntimeScript.DUE_BATCH_KIND
const ARRIVAL_KIND: String = SettlementRuntimeScript.ARRIVAL_KIND
const ARRIVAL_BATCH_KIND: String = SettlementRuntimeScript.ARRIVAL_BATCH_KIND

var _failures: Array[String] = []
var _provider_records: Array = []
var _settlement_center: Vector2i = Vector2i(-1, -1)


func _ready() -> void:
	_load_settlement()
	_test_invalid_configs()
	var first: Dictionary = _run_runtime()
	_verify_run(first)
	var second: Dictionary = _run_runtime()
	_verify_determinism(first, second)
	_check_threshold_scheduling(first)
	_report(first)

	if _failures.is_empty():
		print("V2_SETTLEMENT_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SETTLEMENT_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_SETTLEMENT_RUNTIME_TESTS_FAILED")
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
	_check(catalog.load_from_paths([SETTLEMENT_PATH]), "north settlement data loads")
	_check(catalog.is_valid(), "north settlement data is valid")
	var north: Dictionary = catalog.get_settlement(SETTLEMENT_ID)
	_check(not north.is_empty(), "north settlement exists in V2 data")
	_settlement_center = _tile_from_value(north.get("center", []))
	_check_eq(
		_settlement_center, Vector2i(12, 12), "north center comes from V2 data"
	)
	_provider_records = catalog.providers()
	_check_eq(_provider_records.size(), 1, "north declares exactly one provider")
	if _provider_records.size() == 1:
		_check_eq(
			String(_provider_records[0].get("id", "")),
			"north_granary",
			"provider id comes from V2 data"
		)
		_check_eq(
			_tile_from_value(_provider_records[0].get("tile", [])),
			Vector2i(15, 12),
			"provider tile comes from V2 data"
		)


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


func _make_run() -> Dictionary:
	var ledger = BusinessLedgerScript.new([
		{"id": ACCOUNT_RESOURCE_ID, "capacity": ACCOUNT_CAPACITY, "initial": 0},
	], ACCOUNT_CASH)
	var state: Dictionary = {
		"bookings": 0,
		"booked_ticks": 0,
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


func _test_invalid_configs() -> void:
	var baseline: Dictionary = _base_config()
	baseline["delivery_callback"] = func(_id, _start, _end, _account_id): pass
	var baselined = SettlementRuntimeScript.new(baseline)
	_check(baselined.is_configured(), "baseline configuration is valid")

	var missing: Dictionary = baseline.duplicate(true)
	missing.erase("hunger_rate")
	var missing_runtime = SettlementRuntimeScript.new(missing)
	_check(not missing_runtime.is_configured(), "missing field rejects the config")
	_check(
		not missing_runtime.config_error().is_empty(),
		"missing field reports a config error"
	)
	_check(
		missing_runtime.runtime() == null
		and missing_runtime.store() == null
		and missing_runtime.kernel() == null,
		"missing field creates no half runtime"
	)

	var wrong_type: Dictionary = baseline.duplicate(true)
	wrong_type["hunger_rate"] = "fast"
	var wrong_runtime = SettlementRuntimeScript.new(wrong_type)
	_check(not wrong_runtime.is_configured(), "wrong field type is rejected")

	var bad_callback: Dictionary = baseline.duplicate(true)
	bad_callback["delivery_callback"] = Callable()
	var callback_runtime = SettlementRuntimeScript.new(bad_callback)
	_check(not callback_runtime.is_configured(), "invalid callback is rejected")

	var out_of_bounds: Dictionary = baseline.duplicate(true)
	out_of_bounds["settlement_center"] = Vector2i(WORLD_SIZE, 0)
	var bounds_runtime = SettlementRuntimeScript.new(out_of_bounds)
	_check(not bounds_runtime.is_configured(), "center outside world is rejected")

	var empty_id: Dictionary = baseline.duplicate(true)
	empty_id["provider_resource_id"] = ""
	var id_runtime = SettlementRuntimeScript.new(empty_id)
	_check(not id_runtime.is_configured(), "empty provider resource id is rejected")


func _run_runtime() -> Dictionary:
	var run: Dictionary = _make_run()
	var runtime = SettlementRuntimeScript.new()
	var setup_started: int = Time.get_ticks_usec()
	var configured: bool = runtime.configure(run["config"])
	var setup_us: int = Time.get_ticks_usec() - setup_started
	_check(configured, "runtime configuration succeeds")
	_check(runtime.is_configured(), "runtime reports configured")
	if not configured:
		return {
			"runtime": runtime,
			"state": run["state"],
			"ledger": run["ledger"],
			"events": -1,
			"setup_us": setup_us,
			"run_us": 0,
			"rng_before": "",
		}
	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var run_started: int = Time.get_ticks_usec()
	var events: int = runtime.run()
	var run_us: int = Time.get_ticks_usec() - run_started
	return {
		"runtime": runtime,
		"state": run["state"],
		"ledger": run["ledger"],
		"events": events,
		"setup_us": setup_us,
		"run_us": run_us,
		"rng_before": rng_before,
	}


func _verify_run(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		_failures.append("runtime is configured before verification")
		return
	var kernel = runtime.kernel()
	var store = runtime.store()
	var counters: Dictionary = runtime.counters()
	var ledger = run["ledger"]

	_check_eq(kernel.tick_index(), TOTAL_TICKS, "clock reaches the run horizon")
	_check_eq(store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check_eq(
		store.get_alive_ids().size(), AGENT_COUNT, "all agent ids stay in the store"
	)

	var known_agents: Dictionary = {}
	for id in runtime.agent_ids():
		_check(store.has_agent(id), "agent %d remains in the store" % id)
		known_agents[id] = true
	_check_eq(known_agents.size(), AGENT_COUNT, "agent id set is complete")

	_check(
		int(counters["provider_arrivals"]) >= REQUIRED_PROVIDER_ARRIVALS,
		"several agents reach the provider"
	)
	_check(
		int(counters["hunger_resets"]) >= REQUIRED_PROVIDER_ARRIVALS,
		"several arrivals reset hunger"
	)
	_check(
		int(state["bookings"]) >= REQUIRED_BOOKINGS,
		"several contributions are booked"
	)
	_check(int(state["bookings"]) > 0, "at least one contribution is booked")
	_check_eq(
		ledger.get_stock(ACCOUNT_RESOURCE_ID),
		int(state["booked_ticks"]),
		"ledger stock equals booked ticks"
	)
	_check_eq(
		ledger.get_cash(),
		ACCOUNT_CASH - int(state["booked_ticks"]),
		"ledger cash equals initial cash minus booked ticks"
	)
	_check_eq(
		runtime.accounting_runtime().delivery_count(),
		int(state["bookings"]),
		"delivery count equals callback count"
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
		int(run["events"]) < MAX_REASONABLE_EVENTS,
		"event count stays bounded (no runaway event loop)"
	)
	_check(int(counters["due_events"]) > 0, "settlement appointments are processed")
	_check(int(counters["arrival_events"]) > 0, "travel arrivals are processed")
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

	var pending_ok: bool = true
	var deadline_ok: bool = true
	for id in runtime.agent_ids():
		if runtime.pending_time(id) <= TOTAL_TICKS:
			pending_ok = false
		var deadline: int = store.get_next_deadline(id)
		if runtime.is_traveling(id):
			var motion_end: int = runtime.runtime().motion_end(id)
			if deadline != motion_end or motion_end <= TOTAL_TICKS:
				deadline_ok = false
		elif deadline != AgentStoreScript.NO_DEADLINE:
			deadline_ok = false
	_check(pending_ok, "all remaining settlement appointments are in the future")
	_check(deadline_ok, "agent deadlines match travel state")
	_check_eq(
		runtime.pending_count(),
		AGENT_COUNT,
		"exactly one pending settlement appointment or arrival per agent"
	)

	var pending_due_events: int = 0
	var pending_batch_events: int = 0
	var pending_arrival_events: int = 0
	var pending_arrival_batch_events: int = 0
	var batch_keys: Dictionary = {}
	var arrival_batch_keys: Dictionary = {}
	for scheduled in kernel.scheduler().get_state()["events"]:
		var kind: String = String(scheduled["kind"])
		if kind == DUE_KIND:
			pending_due_events += 1
		elif kind == DUE_BATCH_KIND:
			pending_batch_events += 1
			var data: Variant = scheduled.get("data", {})
			var key: String = ""
			if data is Dictionary:
				key = String((data as Dictionary).get("key", ""))
			batch_keys[key] = int(batch_keys.get(key, 0)) + 1
		elif kind == ARRIVAL_KIND:
			pending_arrival_events += 1
		elif kind == ARRIVAL_BATCH_KIND:
			pending_arrival_batch_events += 1
			var data: Variant = scheduled.get("data", {})
			var key: String = ""
			if data is Dictionary:
				key = String((data as Dictionary).get("key", ""))
			arrival_batch_keys[key] = int(arrival_batch_keys.get(key, 0)) + 1
	_check_eq(
		pending_due_events,
		0,
		"no single settlement_due events are scheduled"
	)
	_check_eq(
		pending_arrival_events,
		0,
		"no single settlement_arrival events are scheduled"
	)
	_check(pending_batch_events > 0, "settlement_due_batch events are scheduled")
	_check(
		pending_batch_events + pending_arrival_batch_events <= AGENT_COUNT,
		"batch events group agents instead of one event per agent"
	)
	var duplicate_batch_event: bool = false
	for key in batch_keys:
		if int(batch_keys[key]) > 1:
			duplicate_batch_event = true
	_check(
		not duplicate_batch_event,
		"at most one batch event per settlement/tick key is scheduled"
	)
	var duplicate_arrival_batch_event: bool = false
	for key in arrival_batch_keys:
		if int(arrival_batch_keys[key]) > 1:
			duplicate_arrival_batch_event = true
	_check(
		not duplicate_arrival_batch_event,
		"at most one arrival batch event per settlement/tick key is scheduled"
	)
	_check(
		int(counters["due_batches"]) > 0,
		"batch due events are processed"
	)

	var intervals_by_id: Dictionary = {}
	for delivery in runtime.accounting_runtime().get_deliveries():
		var id: int = int(delivery["id"])
		if not intervals_by_id.has(id):
			intervals_by_id[id] = []
		intervals_by_id[id].append([int(delivery["start"]), int(delivery["end"])])
	var overlap_free: bool = true
	var positive: bool = true
	for id in intervals_by_id:
		var intervals: Array = intervals_by_id[id]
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
			"activity": store.get_activity(id),
			"deadline": store.get_next_deadline(id),
			"position": store.get_position(id),
			"hunger": store.get_hunger(id),
			"energy": store.get_energy(id),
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


func _check_threshold_scheduling(run: Dictionary) -> void:
	var counters: Dictionary = run["runtime"].counters()
	var fixed_polling_upper_bound: int = (
		AGENT_COUNT * TOTAL_TICKS / DECISION_INTERVAL
	)
	_check(
		int(counters["due_events"]) < fixed_polling_upper_bound,
		"threshold scheduling produces fewer due events than fixed polling"
	)


func _report(run: Dictionary) -> void:
	var runtime = run["runtime"]
	var state: Dictionary = run["state"]
	if not runtime.is_configured():
		return
	var counters: Dictionary = runtime.counters()
	print((
		"V2_SETTLEMENT_RUNTIME_RAW note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d ticks=%d setup_us=%d run_us=%d events=%d "
		+ "due_events=%d arrival_events=%d provider_arrivals=%d "
		+ "hunger_resets=%d work_entries=%d work_exits=%d "
		+ "sleep_decisions=%d seek_decisions=%d work_decisions=%d "
		+ "bookings=%d booked_ticks=%d deliveries=%d stock=%d cash=%d "
		+ "scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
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
		int(state["bookings"]),
		int(state["booked_ticks"]),
		runtime.accounting_runtime().delivery_count(),
		run["ledger"].get_stock(ACCOUNT_RESOURCE_ID),
		run["ledger"].get_cash(),
		runtime.kernel().scheduler().size(),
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
