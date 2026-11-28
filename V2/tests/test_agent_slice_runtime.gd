extends Node

## Tests for the small agent-slice composition root.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const RegistryScript = preload("res://src/events/wakeup_registry.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const ACCOUNT_ID: int = 7
const RESOURCE_ID: int = 1
const WAKE_TARGET: int = 1

var _failures: Array[String] = []


func _ready() -> void:
	_test_travel_and_appointment()
	_test_provider_search_stays_separate()
	_test_retravel_invalidates_old_events()
	_test_wakeup_listener_contract()
	_test_accounting_registration_and_flush()
	_test_batch_equivalence()

	if _failures.is_empty():
		print("V2_AGENT_SLICE_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_SLICE_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_AGENT_SLICE_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _check_vec(actual: Vector2, expected: Vector2, message: String) -> void:
	if actual != expected:
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _check_vec_near(actual: Vector2, expected: Vector2, message: String) -> void:
	if not actual.is_equal_approx(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _manhattan(origin: Vector2i, tile: Vector2i) -> int:
	return abs(origin.x - tile.x) + abs(origin.y - tile.y)


func _always_available(_provider: Dictionary) -> bool:
	return true


func _new_slice(seed: int) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store)
	return {"slice": slice, "kernel": kernel, "store": store}


func _test_travel_and_appointment() -> void:
	var bundle = _new_slice(100)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent({"role": "worker"})
	_check_eq(agent_id, 1, "first agent id is 1")
	_check_eq(slice.kernel(), kernel, "kernel getter returns the injected kernel")
	_check_eq(slice.store(), store, "store getter returns the injected store")
	var rng_before: String = str(kernel.rng_streams().get_state())

	_check(
		slice.start_travel(
			agent_id,
			[Vector2(0, 0), Vector2(10, 10)],
			[10],
			0,
			ModelScript.ACTIVITY_WORK
		),
		"explicit travel starts"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		10,
		"arrival appointment is planned for tick 10"
	)
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"travel start changes no activity"
	)

	slice.advance_to(0)
	_check_vec(store.get_position(agent_id), Vector2(0, 0), "start position at 0")

	slice.advance_to(5)
	_check_vec(
		store.get_position(agent_id),
		Vector2(0, 0),
		"position changes only on the scheduled start/end events"
	)
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"no activity change before arrival"
	)

	slice.advance_to(10)
	_check_vec(
		store.get_position(agent_id),
		Vector2(10, 10),
		"end position at 10"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"arrival activity is applied at the end time"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"deadline is cleared by the appointment"
	)
	_check_eq(
		str(kernel.rng_streams().get_state()),
		rng_before,
		"travel consumes no RNG"
	)
	_check_eq(kernel.tick_index(), 10, "clock advances only through the kernel")


func _test_provider_search_stays_separate() -> void:
	var providers: Array = [
		{
			"id": "market_grain",
			"settlement_id": "north",
			"resource_id": "grain",
			"tile": Vector2i(10, 10),
		},
	]
	var selection: Dictionary = ProviderSearchScript.select_provider(
		Vector2i(0, 0),
		"north",
		"grain",
		providers,
		Callable(self, "_manhattan"),
		Callable(self, "_always_available")
	)
	_check_eq(selection["found"], true, "provider search finds the market")
	_check_eq(selection["tile"], Vector2i(10, 10), "provider tile is the target")
	_check(not providers[0].has("reserved"), "provider search reserves nothing")

	var bundle = _new_slice(150)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent()
	var tile: Vector2i = selection["tile"]
	var points: Array = [Vector2(0, 0), Vector2(tile.x, tile.y)]
	_check(
		slice.start_travel(
			agent_id, points, [10], 0, ModelScript.ACTIVITY_WORK
		),
		"caller passes the explicit route built from the search result"
	)
	_check_eq(
		slice.kernel().scheduler().size(),
		3,
		"one explicit route plans only start, end and appointment events"
	)
	slice.advance_to(10)
	_check_vec(
		store.get_position(agent_id),
		Vector2(10, 10),
		"explicit route reaches the provider tile"
	)


func _test_retravel_invalidates_old_events() -> void:
	var bundle = _new_slice(200)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var kernel = bundle["kernel"]
	var agent_id: int = slice.create_agent()

	_check(
		slice.start_travel(
			agent_id,
			[Vector2(0, 0), Vector2(10, 10)],
			[10],
			0,
			ModelScript.ACTIVITY_SLEEP
		),
		"first travel starts"
	)
	slice.advance_to(3)
	_check_vec(
		store.get_position(agent_id),
		Vector2(0, 0),
		"first travel wrote the start position at tick 0"
	)

	_check(
		slice.start_travel(
			agent_id,
			[Vector2(3, 3), Vector2(20, 20)],
			[5],
			3,
			ModelScript.ACTIVITY_WORK
		),
		"replacement travel starts"
	)
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"replacement travel changes no activity before its arrival"
	)
	slice.advance_to(3)
	_check_vec(
		store.get_position(agent_id),
		Vector2(3, 3),
		"replacement start event reads its position from AgentMotion"
	)

	slice.advance_to(8)
	_check_vec(
		store.get_position(agent_id),
		Vector2(20, 20),
		"replacement travel end position at 8"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"replacement arrival activity at 8"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"replacement appointment clears the deadline"
	)

	slice.advance_to(10)
	_check_vec(
		store.get_position(agent_id),
		Vector2(20, 20),
		"stale end position event changes no position"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"stale appointment changes no activity"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"stale appointment leaves the deadline cleared"
	)
	_check_eq(
		kernel.scheduler().size(),
		0,
		"stale travel events are consumed without follow-up"
	)


func _test_wakeup_listener_contract() -> void:
	var bundle = _new_slice(300)
	var slice = bundle["slice"]
	var wakeup = slice.wakeup_runtime()
	var received: Array = []
	var listener = func(record):
		received.append(record.duplicate(true))
		record["id"] = -999
		record["reason"] = "mutated_by_listener"

	_check(slice.add_wakeup_listener(listener), "valid listener registers")

	slice.announce_wakeup(
		WAKE_TARGET, RegistryScript.SOURCE_DANGER, "danger_v1", 5
	)
	slice.announce_wakeup(
		WAKE_TARGET, RegistryScript.SOURCE_JOB, "job_v2", 5
	)
	slice.advance_to(5)

	_check_eq(received.size(), 1, "listener sees only the accepted wake-ups")
	if received.size() == 1:
		_check_eq(int(received[0]["version"]), 2, "listener sees version 2")
		_check_eq(
			String(received[0]["source"]),
			RegistryScript.SOURCE_JOB,
			"listener sees the accepted source"
		)
		_check_eq(
			String(received[0]["reason"]),
			"job_v2",
			"listener sees the accepted reason"
		)
	_check_eq(wakeup.accepted_count(), 1, "stale wake-up is not accepted")
	_check_eq(wakeup.ignored_count(), 1, "stale wake-up stays ignored")
	_check_eq(
		String(wakeup.get_accepted_log()[0]["reason"]),
		"job_v2",
		"listener mutation cannot change the accepted log"
	)

	_check(
		wakeup.remove_accepted_listener(listener),
		"registered listener can be removed"
	)
	slice.announce_wakeup(
		WAKE_TARGET, RegistryScript.SOURCE_BUILDING, "building_v3", 6
	)
	slice.advance_to(6)
	_check_eq(
		received.size(), 1, "removed listener is not called again"
	)
	_check_eq(wakeup.accepted_count(), 2, "newer wake-up is still accepted")


func _test_accounting_registration_and_flush() -> void:
	var bundle = _new_slice(400)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var account = WorkAccountScript.new()
	var ledger = BusinessLedgerScript.new(
		[{"id": RESOURCE_ID, "capacity": 1000, "initial": 0}], 1000
	)
	_check(account.enter(10, 0), "participant enters at 0")
	var log: Array = []
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
		var duration: int = end - start
		ledger.settle_claims([
			{
				"produce": [{"resource_id": RESOURCE_ID, "amount": duration}],
				"consume": [],
				"wage": duration,
			},
		])

	_check(slice.register_account(ACCOUNT_ID, account, callback), "account registers")
	_check_eq(
		slice.accounting_runtime().scheduled_term(ACCOUNT_ID),
		30,
		"first accounting term is planned at 30"
	)
	_check_eq(kernel.scheduler().size(), 1, "registration plans only the term event")

	var flushed: Array = slice.flush_account(ACCOUNT_ID, 30)
	_check_eq(flushed.size(), 1, "flush materializes exactly one interval")
	_check_eq(
		log,
		[[ACCOUNT_ID, 10, 0, 30]],
		"flush invokes the test-local contribution mapping once"
	)
	_check_eq(ledger.get_stock(RESOURCE_ID), 30, "flush books stock once")
	_check_eq(ledger.get_cash(), 970, "flush pays wage once")

	slice.advance_to(30)
	_check_eq(
		log.size(), 1, "the term event does not book the flushed interval again"
	)
	_check_eq(
		slice.accounting_runtime().scheduled_term(ACCOUNT_ID),
		60,
		"the term event schedules the next term"
	)
	_check_eq(
		slice.accounting_runtime().delivery_count(),
		1,
		"exactly one contribution was delivered"
	)


func _build_batch_slice(seed: int) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store)
	var agent_id: int = slice.create_agent({"role": "worker"})
	_check(
		slice.start_travel(
			agent_id,
			[Vector2(0, 0), Vector2(10, 10)],
			[10],
			0,
			ModelScript.ACTIVITY_WORK
		),
		"batch travel starts"
	)
	slice.announce_wakeup(
		WAKE_TARGET, RegistryScript.SOURCE_DANGER, "danger_v1", 6
	)
	slice.announce_wakeup(
		WAKE_TARGET, RegistryScript.SOURCE_JOB, "job_v2", 6
	)
	var account = WorkAccountScript.new()
	_check(account.enter(agent_id, 0), "batch participant enters at 0")
	var log: Array = []
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	slice.register_account(ACCOUNT_ID, account, callback)
	return {
		"slice": slice,
		"kernel": kernel,
		"store": store,
		"agent_id": agent_id,
		"account": account,
		"log": log,
	}


func _summary(run: Dictionary) -> Dictionary:
	var slice = run["slice"]
	var kernel = run["kernel"]
	var store = run["store"]
	var agent_id: int = run["agent_id"]
	var wakeup = slice.wakeup_runtime()
	var accounting = slice.accounting_runtime()
	return {
		"tick": kernel.tick_index(),
		"agent": {
			"activity": store.get_activity(agent_id),
			"deadline": store.get_next_deadline(agent_id),
			"position": store.get_position(agent_id),
			"hunger": store.get_hunger(agent_id),
			"energy": store.get_energy(agent_id),
		},
		"wakeup": {
			"accepted": wakeup.get_accepted_log(),
			"ignored": wakeup.get_ignored_log(),
			"state": wakeup.registry().get_state(),
		},
		"accounting": {
			"log": run["log"],
			"deliveries": accounting.get_deliveries(),
			"scheduled_term": accounting.scheduled_term(ACCOUNT_ID),
			"account_state": run["account"].get_state(),
		},
		"scheduler": kernel.scheduler().get_state(),
		"rng": kernel.rng_streams().get_state(),
	}


func _test_batch_equivalence() -> void:
	var single = _build_batch_slice(4242)
	single["slice"].advance_to(40)

	var per_tick = _build_batch_slice(4242)
	for i in range(40):
		per_tick["slice"].advance_ticks(1)

	_check_eq(
		_summary(per_tick),
		_summary(single),
		"tick-wise run equals single run for store, wake-up, accounting and scheduler"
	)
	_check_eq(
		single["kernel"].tick_index(),
		40,
		"single run reaches tick 40"
	)
	_check_eq(
		per_tick["kernel"].tick_index(),
		40,
		"tick-wise run reaches tick 40"
	)
	_check_eq(
		str(single["kernel"].rng_streams().get_state()),
		str(per_tick["kernel"].rng_streams().get_state()),
		"neither run consumes RNG"
	)
	_check_eq(
		single["slice"].accounting_runtime().scheduled_term(ACCOUNT_ID),
		60,
		"only the accounting term remains planned"
	)
