extends Node

## Headless settlement smoke slice (technical V2 slice, not M2/M3).
##
## This is a technical, deterministic smoke slice only. It is not an M2 or M3
## acceptance run and makes no performance, M2 or M3 claim. Every rate, interval
## and amount below is test-local and is not used by `src`.
##
## The slice wires the existing `AgentSliceRuntime` (kernel, agent store, agent
## runtime, wake-up and accounting runtime), `WorldMap`, `ProviderSearch`,
## `WorkAccount`, `AccountingRuntime` and `BusinessLedger`. It adds only two
## test-local event kinds (`settlement_due`, `settlement_arrival`) and one
## test-local booking callback (one unit per worked tick). No `src` file is
## changed, no RNG is consumed and no provider need/wage policy is introduced.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

const SETTLEMENT_PATH: String = "res://data/settlements/north.json"
const SETTLEMENT_ID: String = "north"
const RESOURCE_ID: String = "grain"

const WORLD_SIZE: int = 64
const AGENT_COUNT: int = 100
const TOTAL_TICKS: int = 600

## Test-local cadence, speed, need rates and recovery. Not production values.
const DECISION_INTERVAL: int = 20
const FIRST_DUE_SPAN: int = 20
const TICKS_PER_TILE: int = 2
const HUNGER_RATE_PER_TICK: float = 1.0
const ENERGY_RATE_PER_TICK: float = 0.5
const SLEEP_RECOVERY: float = 50.0
const MAX_ENERGY: float = 100.0
const START_HUNGER_BASE: int = 60
const START_HUNGER_SPAN: int = 40
const START_ENERGY_BASE: int = 60
const START_ENERGY_SPAN: int = 40

## Test-local accounting mapping: one produced and paid unit per worked tick.
const ACCOUNT_ID: int = 1
const ACCOUNT_RESOURCE_ID: int = 1
const ACCOUNT_CAPACITY: int = 1000000
const ACCOUNT_CASH: int = 1000000
const UNITS_PER_TICK: int = 1

const DUE_KIND: String = "settlement_due"
const ARRIVAL_KIND: String = "settlement_arrival"

const REQUIRED_PROVIDER_ARRIVALS: int = 10
const REQUIRED_BOOKINGS: int = 10
const MAX_REASONABLE_EVENTS: int = 200000

var _failures: Array[String] = []

var _kernel
var _store
var _slice
var _model
var _account
var _ledger
var _providers: Array = []
var _provider_goal: Vector2i = Vector2i(-1, -1)
var _agent_ids: Array[int] = []

var _last_update: Dictionary = {}
var _due_token: Dictionary = {}
var _traveling: Dictionary = {}
var _pending_time: Dictionary = {}
var _next_token: int = 1

var _provider_arrivals: int = 0
var _hunger_resets: int = 0
var _work_entries: int = 0
var _work_exits: int = 0
var _sleep_decisions: int = 0
var _seek_decisions: int = 0
var _work_decisions: int = 0
var _bookings: int = 0
var _booked_ticks: int = 0
var _duplicate_bookings: int = 0
var _booking_keys: Dictionary = {}
var _negative_needs_events: int = 0
var _out_of_bounds_events: int = 0
var _due_events_processed: int = 0
var _arrival_events_processed: int = 0
var _setup_us: int = 0
var _run_us: int = 0
var _run_events: int = 0


func _ready() -> void:
	_run()
	if _failures.is_empty():
		print("V2_SETTLEMENT_SMOKE_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SETTLEMENT_SMOKE_FAILED: " + failure)
		print("V2_SETTLEMENT_SMOKE_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _run() -> void:
	var setup_started: int = Time.get_ticks_usec()
	_setup()
	_setup_us = Time.get_ticks_usec() - setup_started
	var rng_before: String = _rng_state()
	var run_started: int = Time.get_ticks_usec()
	_run_events = _slice.advance_to(TOTAL_TICKS)
	_run_us = Time.get_ticks_usec() - run_started
	_verify(rng_before)
	_report()


func _setup() -> void:
	var catalog = SettlementCatalogScript.new()
	_check(catalog.load_from_paths([SETTLEMENT_PATH]), "north settlement data loads")
	_check(catalog.is_valid(), "north settlement data is valid")
	var north: Dictionary = catalog.get_settlement(SETTLEMENT_ID)
	_check(not north.is_empty(), "north settlement exists in V2 data")
	var center: Vector2i = _tile_from_value(north.get("center", []))
	var raw_providers: Array = north.get("providers", [])
	_check_eq(raw_providers.size(), 1, "north declares exactly one provider")
	_check_eq(center, Vector2i(12, 12), "north center comes from V2 data")
	if raw_providers.size() == 1:
		_check_eq(
			String(raw_providers[0].get("id", "")),
			"north_granary",
			"provider id comes from V2 data"
		)
		_check_eq(
			_tile_from_value(raw_providers[0].get("tile", [])),
			Vector2i(15, 12),
			"provider tile comes from V2 data"
		)
		_provider_goal = _tile_from_value(raw_providers[0].get("tile", []))
	_providers = catalog.providers()

	var world = WorldMapScript.new(WORLD_SIZE, WORLD_SIZE, true)
	_kernel = KernelScript.new(0)
	_store = StateStoreScript.new()
	_slice = SliceRuntimeScript.new(_kernel, _store, world)
	_model = ModelScript.new()

	_ledger = BusinessLedgerScript.new([
		{"id": ACCOUNT_RESOURCE_ID, "capacity": ACCOUNT_CAPACITY, "initial": 0},
	], ACCOUNT_CASH)
	_account = WorkAccountScript.new()
	if not _slice.register_account(
		ACCOUNT_ID, _account, Callable(self, "_on_accounting_delivery")
	):
		_failures.append("accounting account registers")

	_kernel.add_handler(DUE_KIND, Callable(self, "_on_settlement_due"))
	_kernel.add_handler(ARRIVAL_KIND, Callable(self, "_on_settlement_arrival"))

	var center_position: Vector2 = Vector2(center.x, center.y)
	for index in range(AGENT_COUNT):
		var id: int = _slice.create_agent({"role": "settler"})
		_agent_ids.append(id)
		_store.set_position(id, center_position)
		_store.set_hunger(
			id, float(START_HUNGER_BASE + (index % START_HUNGER_SPAN))
		)
		_store.set_energy(
			id, float(START_ENERGY_BASE + (index % START_ENERGY_SPAN))
		)
		_last_update[id] = 0
		_traveling[id] = false
		_schedule_due(id, 1 + (index % FIRST_DUE_SPAN))


func _schedule_due(id: int, time: int) -> void:
	var token: int = _next_token
	_next_token += 1
	_due_token[id] = token
	_pending_time[id] = time
	_kernel.schedule_event(time, DUE_KIND, {"id": id, "token": token})


func _schedule_arrival(id: int, time: int) -> void:
	var token: int = _next_token
	_next_token += 1
	_due_token[id] = token
	_pending_time[id] = time
	_kernel.schedule_event(time, ARRIVAL_KIND, {"id": id, "token": token})


func _on_settlement_due(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var id: int = int(data.get("id", -1))
	var token: int = int(data.get("token", -1))
	if int(_due_token.get(id, -1)) != token:
		return
	if not _store.is_alive(id):
		return
	var now: int = int(event["time"])
	_due_token.erase(id)
	_pending_time.erase(id)
	_due_events_processed += 1
	_note_position(id)
	_apply_needs(id, now)

	if bool(_traveling.get(id, false)):
		_schedule_due(id, now + DECISION_INTERVAL)
		return

	var hunger: float = _store.get_hunger(id)
	var energy: float = _store.get_energy(id)
	var decision: int = _model.decide({
		"danger": false,
		"hunger": int(hunger),
		"energy": int(energy),
		"work_available": true,
		"night": false,
		"current_activity": _store.get_activity(id),
	})
	if decision == ModelScript.ACTIVITY_SEEK_FOOD:
		_seek_food(id, now)
	elif decision == ModelScript.ACTIVITY_SLEEP:
		_sleep(id, now)
	else:
		_work(id, now)


func _on_settlement_arrival(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var id: int = int(data.get("id", -1))
	var token: int = int(data.get("token", -1))
	if int(_due_token.get(id, -1)) != token:
		return
	if not _store.is_alive(id):
		return
	var now: int = int(event["time"])
	_due_token.erase(id)
	_pending_time.erase(id)
	_arrival_events_processed += 1
	_apply_needs(id, now)
	_note_position(id)

	_store.set_hunger(id, 0.0)
	var energy: float = _store.get_energy(id)
	if energy < 0.0:
		_negative_needs_events += 1
		energy = 0.0
	_store.set_energy(id, energy)
	_store.set_activity(id, ModelScript.ACTIVITY_EAT)
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	_traveling[id] = false
	_hunger_resets += 1
	if _store.get_position(id) == Vector2(_provider_goal.x, _provider_goal.y):
		_provider_arrivals += 1
	if not _account.is_active(id):
		if _account.enter(id, now):
			_work_entries += 1
	_schedule_due(id, now + DECISION_INTERVAL)


func _seek_food(id: int, now: int) -> void:
	_seek_decisions += 1
	_exit_work_if_active(id, now)
	var origin: Vector2i = _tile_of(_store.get_position(id))
	var selection: Dictionary = ProviderSearchScript.select_provider(
		origin,
		SETTLEMENT_ID,
		RESOURCE_ID,
		_providers,
		Callable(self, "_manhattan_tiles"),
		Callable(self, "_always_available")
	)
	if not bool(selection.get("found", false)):
		_schedule_due(id, now + DECISION_INTERVAL)
		return
	var goal: Vector2i = selection["tile"]
	if not _slice.start_travel_to(
		id, origin, goal, now, TICKS_PER_TILE, ModelScript.ACTIVITY_EAT
	):
		_schedule_due(id, now + DECISION_INTERVAL)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_SEEK_FOOD)
	_traveling[id] = true
	_schedule_arrival(id, _slice.motion_end(id))


func _sleep(id: int, now: int) -> void:
	_sleep_decisions += 1
	_exit_work_if_active(id, now)
	_store.set_activity(id, ModelScript.ACTIVITY_SLEEP)
	var energy: float = _store.get_energy(id) + SLEEP_RECOVERY
	if energy > MAX_ENERGY:
		energy = MAX_ENERGY
	if energy < 0.0:
		energy = 0.0
	_store.set_energy(id, energy)
	_schedule_due(id, now + DECISION_INTERVAL)


func _work(id: int, now: int) -> void:
	_work_decisions += 1
	if not _account.is_active(id):
		if _account.enter(id, now):
			_work_entries += 1
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	_schedule_due(id, now + DECISION_INTERVAL)


func _exit_work_if_active(id: int, now: int) -> void:
	if _account.is_active(id):
		if _account.exit(id, now):
			_work_exits += 1


func _apply_needs(id: int, now: int) -> void:
	var last: int = int(_last_update.get(id, now))
	var elapsed: int = now - last
	if elapsed <= 0:
		_last_update[id] = now
		return
	var hunger: float = (
		_store.get_hunger(id) + HUNGER_RATE_PER_TICK * float(elapsed)
	)
	var energy: float = (
		_store.get_energy(id) - ENERGY_RATE_PER_TICK * float(elapsed)
	)
	if hunger < 0.0 or energy < 0.0:
		_negative_needs_events += 1
	hunger = max(0.0, hunger)
	energy = max(0.0, energy)
	_store.set_hunger(id, hunger)
	_store.set_energy(id, energy)
	_last_update[id] = now


func _note_position(id: int) -> void:
	if not _in_bounds(_store.get_position(id)):
		_out_of_bounds_events += 1


func _on_accounting_delivery(
	id: int, start: int, end: int, account_id: int
) -> void:
	var key: String = "%d|%d|%d|%d" % [account_id, id, start, end]
	var count: int = int(_booking_keys.get(key, 0)) + 1
	_booking_keys[key] = count
	if count > 1:
		_duplicate_bookings += 1
	var duration: int = end - start
	if duration <= 0:
		_failures.append("non-positive accounting contribution interval")
		return
	_ledger.settle_claims([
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
	_bookings += 1
	_booked_ticks += duration


func _verify(rng_before: String) -> void:
	_check_eq(_kernel.tick_index(), TOTAL_TICKS, "clock reaches the run horizon")
	_check_eq(_store.count_alive(), AGENT_COUNT, "all agents stay alive")
	_check_eq(
		_store.get_alive_ids().size(), AGENT_COUNT, "all agent ids stay in the store"
	)

	var known_agents: Dictionary = {}
	for id in _agent_ids:
		_check(_store.has_agent(id), "agent %d remains in the store" % id)
		known_agents[id] = true
	_check_eq(known_agents.size(), AGENT_COUNT, "agent id set is complete")

	_check(
		_provider_arrivals >= REQUIRED_PROVIDER_ARRIVALS,
		"several agents reach the provider"
	)
	_check(
		_hunger_resets >= REQUIRED_PROVIDER_ARRIVALS,
		"several arrivals reset hunger"
	)
	_check(_bookings >= REQUIRED_BOOKINGS, "several contributions are booked")
	_check(_bookings > 0, "at least one contribution is booked")
	_check_eq(
		_ledger.get_stock(ACCOUNT_RESOURCE_ID),
		_booked_ticks,
		"ledger stock equals booked ticks"
	)
	_check_eq(
		_ledger.get_cash(),
		ACCOUNT_CASH - _booked_ticks,
		"ledger cash equals initial cash minus booked ticks"
	)
	_check_eq(
		_slice.accounting_runtime().delivery_count(),
		_bookings,
		"delivery count equals callback count"
	)
	_check_eq(_duplicate_bookings, 0, "no contribution interval is booked twice")
	_check_eq(_negative_needs_events, 0, "no negative need is produced")
	_check_eq(_out_of_bounds_events, 0, "no out-of-bounds position is produced")
	_check(_run_events >= 0, "advance returns a non-negative event count")
	_check(
		_run_events < MAX_REASONABLE_EVENTS,
		"event count stays bounded (no runaway event loop)"
	)
	_check(_due_events_processed > 0, "settlement appointments are processed")
	_check(_arrival_events_processed > 0, "travel arrivals are processed")

	var hungers_ok: bool = true
	var energies_ok: bool = true
	var positions_ok: bool = true
	for id in _agent_ids:
		if _store.get_hunger(id) < 0.0:
			hungers_ok = false
		if _store.get_energy(id) < 0.0:
			energies_ok = false
		if not _in_bounds(_store.get_position(id)):
			positions_ok = false
	_check(hungers_ok, "all final hunger values are non-negative")
	_check(energies_ok, "all final energy values are non-negative")
	_check(positions_ok, "all final positions are inside the map")

	_check_eq(_rng_state(), rng_before, "the slice consumes no RNG")

	var pending_ok: bool = true
	var deadline_ok: bool = true
	for id in _agent_ids:
		if int(_pending_time.get(id, -1)) <= TOTAL_TICKS:
			pending_ok = false
		var traveling: bool = bool(_traveling.get(id, false))
		var deadline: int = _store.get_next_deadline(id)
		if traveling:
			var motion_end: int = _slice.motion_end(id)
			if deadline != motion_end or motion_end <= TOTAL_TICKS:
				deadline_ok = false
		elif deadline != AgentStoreScript.NO_DEADLINE:
			deadline_ok = false
	_check(pending_ok, "all remaining settlement appointments are in the future")
	_check(deadline_ok, "agent deadlines match travel state")
	_check_eq(
		_pending_time.size(),
		AGENT_COUNT,
		"exactly one pending settlement appointment or arrival per agent"
	)

	var pending_agent_events: int = 0
	for scheduled in _kernel.scheduler().get_state()["events"]:
		var kind: String = String(scheduled["kind"])
		if kind == DUE_KIND or kind == ARRIVAL_KIND:
			pending_agent_events += 1
	_check_eq(
		pending_agent_events,
		AGENT_COUNT,
		"exactly one settlement event per agent remains scheduled"
	)

	var intervals_by_id: Dictionary = {}
	for delivery in _slice.accounting_runtime().get_deliveries():
		var id: int = int(delivery["id"])
		if not intervals_by_id.has(id):
			intervals_by_id[id] = []
		intervals_by_id[id].append([int(delivery["start"]), int(delivery["end"])])
	var overlap_free: bool = true
	var positive: bool = true
	for id in intervals_by_id:
		var intervals: Array = intervals_by_id[id]
		intervals.sort_custom(
			func(a, b): return int(a[0]) < int(b[0])
		)
		for i in range(intervals.size()):
			if int(intervals[i][1]) <= int(intervals[i][0]):
				positive = false
			if i > 0 and int(intervals[i][0]) < int(intervals[i - 1][1]):
				overlap_free = false
	_check(overlap_free, "no per-agent accounting interval overlaps")
	_check(positive, "every accounting interval is positive")


func _report() -> void:
	print((
		"V2_SETTLEMENT_SMOKE_RAW note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM "
		+ "agents=%d ticks=%d setup_us=%d run_us=%d events=%d "
		+ "due_events=%d arrival_events=%d provider_arrivals=%d "
		+ "hunger_resets=%d work_entries=%d work_exits=%d "
		+ "sleep_decisions=%d seek_decisions=%d work_decisions=%d "
		+ "bookings=%d booked_ticks=%d deliveries=%d stock=%d cash=%d "
		+ "scheduler_remaining=%d"
	) % [
		AGENT_COUNT,
		TOTAL_TICKS,
		_setup_us,
		_run_us,
		_run_events,
		_due_events_processed,
		_arrival_events_processed,
		_provider_arrivals,
		_hunger_resets,
		_work_entries,
		_work_exits,
		_sleep_decisions,
		_seek_decisions,
		_work_decisions,
		_bookings,
		_booked_ticks,
		_slice.accounting_runtime().delivery_count(),
		_ledger.get_stock(ACCOUNT_RESOURCE_ID),
		_ledger.get_cash(),
		_kernel.scheduler().size(),
	])


func _tile_from_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		return value
	if value is Array and value.size() == 2:
		return Vector2i(int(value[0]), int(value[1]))
	return Vector2i(-1, -1)


func _tile_of(position: Vector2) -> Vector2i:
	return Vector2i(int(round(position.x)), int(round(position.y)))


func _in_bounds(position: Vector2) -> bool:
	return (
		position.x >= 0.0
		and position.y >= 0.0
		and position.x < float(WORLD_SIZE)
		and position.y < float(WORLD_SIZE)
	)


func _manhattan_tiles(origin: Vector2i, tile: Vector2i) -> int:
	return abs(origin.x - tile.x) + abs(origin.y - tile.y)


func _always_available(_provider: Dictionary) -> bool:
	return true


func _rng_state() -> String:
	return str(_kernel.rng_streams().get_state())
