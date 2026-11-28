extends Node


const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentRuntimeScript = preload("res://src/agents/agent_runtime.gd")
const MotionScript = preload("res://src/agents/agent_motion.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ContextScript = preload("res://src/decisions/activity_context.gd")
const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const WakeupScript = preload("res://src/events/wakeup_runtime.gd")
const RegistryScript = preload("res://src/events/wakeup_registry.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const AccountingRuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")

const ACCOUNT_ID: int = 7
const RESOURCE_ID: int = 1
const WAKE_TARGET: int = 1

const SYNC_KIND: String = "slice_position_sync"
const ENTER_KIND: String = "slice_work_enter"
const EXIT_KIND: String = "slice_work_exit"

var _failures: Array[String] = []


func _ready() -> void:
	_test_model_provider_and_motion()
	_test_integrated_sequential()
	_test_batch_equivalence()

	if _failures.is_empty():
		print("V2_MINIMAL_AGENT_SLICE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_MINIMAL_AGENT_SLICE_TESTS_FAILED: " + failure)
		print("V2_MINIMAL_AGENT_SLICE_TESTS_FAILED")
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


func _event_kinds(kernel) -> Array:
	var kinds: Array = []
	for event in kernel.scheduler().get_state()["events"]:
		kinds.append(String(event["kind"]))
	return kinds


func _event_times(kernel) -> Array:
	var times: Array = []
	for event in kernel.scheduler().get_state()["events"]:
		times.append(int(event["time"]))
	return times


## Builds one complete, deterministic slice. The only test-local behaviour is
## the position sync, work enter/exit and the one-unit-per-tick booking mapping.
## It never changes production semantics.
func _build_slice(seed: int) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var runtime = AgentRuntimeScript.new(kernel, store)
	var agent_id: int = runtime.create_agent({"role": "worker"})
	store.set_hunger(agent_id, 80.0)
	store.set_energy(agent_id, 80.0)
	var start_hunger: float = store.get_hunger(agent_id)
	var start_energy: float = store.get_energy(agent_id)

	var model = ModelScript.new()
	var seek_activity: int = model.decide({
		"danger": false,
		"hunger": int(store.get_hunger(agent_id)),
		"energy": int(store.get_energy(agent_id)),
		"work_available": false,
		"night": false,
		"current_activity": ModelScript.ACTIVITY_IDLE,
	})
	store.set_hunger(agent_id, 0.0)
	var work_activity: int = model.decide({
		"danger": false,
		"hunger": int(store.get_hunger(agent_id)),
		"energy": int(store.get_energy(agent_id)),
		"work_available": true,
		"night": false,
		"current_activity": ModelScript.ACTIVITY_IDLE,
	})

	var world = WorldMapScript.new(32, 32, true)
	var building_id: int = world.add_building({
		"tile": Vector2i(10, 10),
		"kind": "market",
	})
	var market_tile: Vector2i = world.get_building(building_id)["tile"]
	var providers: Array = [
		{
			"id": "market_grain",
			"settlement_id": "north",
			"resource_id": "grain",
			"tile": market_tile,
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

	var motion = MotionScript.new(
		[Vector2(0, 0), Vector2(10, 10)],
		[10],
		0
	)

	var account = WorkAccountScript.new()
	var ledger = BusinessLedgerScript.new([
		{"id": RESOURCE_ID, "capacity": 1000, "initial": 0},
	], 1000)
	var accounting = AccountingRuntimeScript.new(kernel)
	var contribution_log: Array = []
	var callback = func(id, start, end, account_id):
		contribution_log.append([account_id, id, start, end])
		var duration: int = end - start
		ledger.settle_claims([
			{
				"produce": [{"resource_id": RESOURCE_ID, "amount": duration}],
				"consume": [],
				"wage": duration,
			},
		])
	accounting.register_account(ACCOUNT_ID, account, callback)

	var wakeup = WakeupScript.new(kernel)
	var wake_v1 = wakeup.announce(
		WAKE_TARGET,
		RegistryScript.SOURCE_DANGER,
		"danger_v1",
		20
	)
	var wake_v2 = wakeup.announce(
		WAKE_TARGET,
		RegistryScript.SOURCE_DANGER,
		"danger_v2",
		20
	)

	runtime.set_deadline(agent_id, 10, ModelScript.ACTIVITY_WORK)

	var sync_handler = func(event: Dictionary):
		store.set_position(agent_id, motion.position_at(int(event["time"])))
	var enter_handler = func(event: Dictionary):
		account.enter(agent_id, int(event["time"]))
	var exit_handler = func(event: Dictionary):
		account.exit(agent_id, int(event["time"]))
	kernel.add_handler(SYNC_KIND, sync_handler)
	kernel.add_handler(ENTER_KIND, enter_handler)
	kernel.add_handler(EXIT_KIND, exit_handler)
	kernel.schedule_event(0, SYNC_KIND, {"id": agent_id})
	kernel.schedule_event(10, SYNC_KIND, {"id": agent_id})
	kernel.schedule_event(10, ENTER_KIND, {"id": agent_id})
	kernel.schedule_event(40, EXIT_KIND, {"id": agent_id})

	return {
		"kernel": kernel,
		"store": store,
		"runtime": runtime,
		"agent_id": agent_id,
		"model": model,
		"world": world,
		"building_id": building_id,
		"providers": providers,
		"selection": selection,
		"motion": motion,
		"account": account,
		"ledger": ledger,
		"accounting": accounting,
		"contribution_log": contribution_log,
		"wakeup": wakeup,
		"wake_v1": wake_v1,
		"wake_v2": wake_v2,
		"start_hunger": start_hunger,
		"start_energy": start_energy,
		"seek_activity": seek_activity,
		"work_activity": work_activity,
	}


func _test_model_provider_and_motion() -> void:
	var slice = _build_slice(100)
	var store = slice["store"]
	var agent_id: int = slice["agent_id"]
	var world = slice["world"]
	var providers: Array = slice["providers"]
	var selection: Dictionary = slice["selection"]
	var motion = slice["motion"]

	_check(
		is_equal_approx(float(slice["start_hunger"]), 80.0),
		"agent starts with hunger 80"
	)
	_check(
		is_equal_approx(float(slice["start_energy"]), 80.0),
		"agent starts with energy 80"
	)
	_check_eq(
		int(slice["seek_activity"]),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"hunger 80 decides SEEK_FOOD"
	)
	_check_eq(
		int(slice["work_activity"]),
		ModelScript.ACTIVITY_WORK,
		"hunger 0 with work decides WORK"
	)
	_check(
		is_equal_approx(store.get_hunger(agent_id), 0.0),
		"local test left hunger at 0"
	)
	_check(
		is_equal_approx(store.get_energy(agent_id), 80.0),
		"energy stays at 80"
	)

	_check_eq(world.width(), 32, "world width")
	_check_eq(world.height(), 32, "world height")
	_check_eq(world.building_count(), 1, "one market building")
	_check_eq(
		world.get_building(slice["building_id"])["tile"],
		Vector2i(10, 10),
		"market stands on tile (10,10)"
	)

	_check_eq(selection["found"], true, "provider found")
	_check_eq(selection["provider_id"], "market_grain", "provider id")
	_check_eq(selection["settlement_id"], "north", "provider settlement")
	_check_eq(selection["resource_id"], "grain", "provider resource")
	_check_eq(selection["tile"], Vector2i(10, 10), "provider tile")
	_check_eq(int(selection["cost"]), 20, "local manhattan cost")
	_check_eq(selection["available"], true, "provider available")
	_check_eq(selection["reason"], "selected", "selection reason")
	_check(not providers[0].has("reserved"), "provider carries no reservation")
	_check_eq(providers.size(), 1, "provider list unchanged")
	_check_eq(world.building_count(), 1, "world buildings unchanged")

	_check(motion.is_valid(), "motion path valid")
	_check_eq(motion.start_time(), 0, "motion start time")
	_check_eq(motion.end_time(), 10, "motion end time")
	_check_vec(motion.position_at(0), Vector2(0, 0), "exact position at 0")
	_check_vec_near(motion.position_at(5), Vector2(5, 5), "expected position at 5")
	_check_vec(motion.position_at(10), Vector2(10, 10), "exact position at 10")
	_check_vec(motion.position_at(99), Vector2(10, 10), "position clamps after arrival")


func _test_integrated_sequential() -> void:
	var slice = _build_slice(2024)
	var kernel = slice["kernel"]
	var store = slice["store"]
	var runtime = slice["runtime"]
	var account = slice["account"]
	var ledger = slice["ledger"]
	var accounting = slice["accounting"]
	var wakeup = slice["wakeup"]
	var agent_id: int = slice["agent_id"]
	var model = slice["model"]
	var motion = slice["motion"]
	var rng_before: String = str(kernel.rng_streams().get_state())

	_check_eq(kernel.tick_index(), 0, "clock starts at 0")
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"agent starts idle"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		10,
		"appointment is planned for tick 10"
	)

	runtime.advance_to(0)
	_check_eq(kernel.tick_index(), 0, "clock still at 0")
	_check_vec(store.get_position(agent_id), Vector2(0, 0), "start position synced")

	runtime.advance_to(9)
	_check_eq(runtime.processed_count(), 0, "appointment not processed early")
	_check_eq(
		store.get_activity(agent_id),
		AgentStoreScript.INITIAL_ACTIVITY,
		"activity unchanged before appointment"
	)
	_check_vec(store.get_position(agent_id), Vector2(0, 0), "agent waits at start")
	_check(not account.is_active(agent_id), "work starts only at tick 10")

	runtime.advance_to(10)
	_check_eq(runtime.processed_count(), 1, "appointment processed at tick 10")
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"store activity becomes WORK"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"deadline cleared after appointment"
	)
	_check_vec(store.get_position(agent_id), Vector2(10, 10), "arrival position synced")
	_check(account.is_active(agent_id), "agent is active after tick 10")
	_check_eq(account.open_start(agent_id), 10, "work interval opens at 10")
	var processed: Array = runtime.get_processed_log()
	_check_eq(processed.size(), 1, "one processed appointment")
	_check_eq(int(processed[0]["time"]), 10, "appointment time")
	_check_eq(int(processed[0]["clock"]), 10, "appointment clock")

	runtime.advance_to(20)
	_check_eq(wakeup.accepted_count(), 1, "only the current wakeup is accepted")
	_check_eq(wakeup.ignored_count(), 1, "the stale wakeup is ignored")
	var accepted: Array = wakeup.get_accepted_log()
	var ignored: Array = wakeup.get_ignored_log()
	_check_eq(int(accepted[0]["version"]), 2, "accepted wakeup version is 2")
	_check_eq(accepted[0]["source"], RegistryScript.SOURCE_DANGER, "accepted source")
	_check_eq(accepted[0]["reason"], "danger_v2", "accepted reason")
	_check_eq(int(ignored[0]["version"]), 1, "ignored wakeup version is 1")
	_check_eq(ignored[0]["reason"], "stale", "ignored wakeup is stale")
	_check_eq(
		model.decide({"danger": true, "hunger": 0, "energy": 80}),
		ModelScript.ACTIVITY_DANGER,
		"danger decides DANGER"
	)
	var context: Dictionary = ContextScript.make_context(
		ModelScript.ACTIVITY_WORK,
		agent_id,
		int(slice["building_id"]),
		0
	)
	var resumed: Dictionary = ContextScript.decide_with_context(
		{
			"danger": false,
			"hunger": 0,
			"energy": 80,
			"work_available": true,
			"night": false,
			"current_activity": ModelScript.ACTIVITY_WORK,
			"target_id": agent_id,
			"target_valid": true,
			"building_id": int(slice["building_id"]),
			"building_valid": true,
			"job_id": 0,
			"job_valid": true,
		},
		context
	)
	_check_eq(
		int(resumed["activity"]),
		ModelScript.ACTIVITY_WORK,
		"valid context resumes WORK"
	)
	_check_eq(resumed["resumed"], true, "context reports resume")
	_check_eq(
		int(resumed["validity"]),
		ContextScript.VALIDITY_VALID,
		"context is valid"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"store activity stays WORK"
	)

	runtime.advance_to(30)
	var log: Array = slice["contribution_log"]
	_check_eq(
		log,
		[[ACCOUNT_ID, agent_id, 10, 30]],
		"term 30 books the open interval [10,30]"
	)
	_check_eq(ledger.get_stock(RESOURCE_ID), 20, "term 30 ledger stock")
	_check_eq(ledger.get_cash(), 980, "term 30 ledger cash")
	_check_eq(accounting.delivery_count(), 1, "term 30 single delivery")
	_check_eq(account.get_last_term(), 30, "account last term is 30")
	_check_eq(
		account.get_pending_contributions(),
		[],
		"no pending contribution at term 30"
	)
	_check_eq(accounting.scheduled_term(ACCOUNT_ID), 60, "term 60 is planned")

	runtime.advance_to(40)
	var pending: Array = account.get_pending_contributions()
	_check_eq(pending.size(), 1, "exit at 40 secures one pending interval")
	if pending.size() == 1:
		_check_eq(int(pending[0]["id"]), agent_id, "pending id")
		_check_eq(int(pending[0]["start"]), 30, "pending start 30")
		_check_eq(int(pending[0]["end"]), 40, "pending end 40")
	_check(not account.is_active(agent_id), "agent is no longer active")
	_check_eq(log.size(), 1, "pending is not booked before term 60")
	_check_eq(ledger.get_stock(RESOURCE_ID), 20, "stock stays at term 30 value")
	_check_eq(ledger.get_cash(), 980, "cash stays at term 30 value")
	_check_eq(accounting.delivery_count(), 1, "no delivery between terms")

	runtime.advance_to(60)
	_check_eq(
		log,
		[[ACCOUNT_ID, agent_id, 10, 30], [ACCOUNT_ID, agent_id, 30, 40]],
		"term 60 books the pending interval [30,40]"
	)
	_check_eq(ledger.get_stock(RESOURCE_ID), 30, "final ledger stock")
	_check_eq(ledger.get_cash(), 970, "final ledger cash")
	_check_eq(accounting.delivery_count(), 2, "exactly two deliveries")
	_check_eq(account.get_last_term(), 60, "account last term is 60")
	_check_eq(
		account.get_pending_contributions(),
		[],
		"no pending contribution after term 60"
	)
	_check_eq(accounting.scheduled_term(ACCOUNT_ID), 90, "term 90 stays planned")
	_check_eq(kernel.scheduler().size(), 1, "one planned event remains")
	_check_eq(_event_kinds(kernel), ["accounting_term"], "remaining event kind")
	_check_eq(_event_times(kernel), [90], "remaining event time")
	_check_eq(
		store.get_position(agent_id),
		Vector2(10, 10),
		"agent stays at arrival tile"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		AgentStoreScript.NO_DEADLINE,
		"no agent appointment remains"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		"agent activity remains WORK"
	)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "slice consumes no RNG")
	_check_eq(kernel.tick_index(), 60, "clock advances only through the kernel")
	_check(
		motion.end_time() == kernel.tick_index() - 50,
		"motion is a pure function of time"
	)


func _run_summary(run: Dictionary) -> Dictionary:
	var kernel = run["kernel"]
	var store = run["store"]
	var runtime = run["runtime"]
	var account = run["account"]
	var ledger = run["ledger"]
	var accounting = run["accounting"]
	var wakeup = run["wakeup"]
	var agent_id: int = run["agent_id"]
	return {
		"tick": kernel.tick_index(),
		"agent": {
			"activity": store.get_activity(agent_id),
			"deadline": store.get_next_deadline(agent_id),
			"position": store.get_position(agent_id),
			"hunger": store.get_hunger(agent_id),
			"energy": store.get_energy(agent_id),
		},
		"processed": runtime.get_processed_log(),
		"wakeup": {
			"accepted": wakeup.get_accepted_log(),
			"ignored": wakeup.get_ignored_log(),
			"state": wakeup.registry().get_state(),
		},
		"accounting": {
			"log": run["contribution_log"],
			"deliveries": accounting.get_deliveries(),
			"scheduled_term": accounting.scheduled_term(ACCOUNT_ID),
			"account_state": account.get_state(),
		},
		"ledger": ledger.get_state(),
		"scheduler": kernel.scheduler().get_state(),
		"rng": kernel.rng_streams().get_state(),
	}


func _test_batch_equivalence() -> void:
	var single = _build_slice(4242)
	single["runtime"].advance_to(60)

	var per_tick = _build_slice(4242)
	for i in range(60):
		per_tick["runtime"].advance_ticks(1)

	_check_eq(
		_run_summary(per_tick),
		_run_summary(single),
		"tick-wise run equals single run to 60"
	)
	_check_eq(single["runtime"].kernel().tick_index(), 60, "single run reaches 60")
	_check_eq(per_tick["runtime"].kernel().tick_index(), 60, "tick-wise run reaches 60")
