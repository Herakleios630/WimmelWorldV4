extends Node

## Tests for the in-memory replay contract (V2-603).
##
## The tests cover the contract only. They do not make any M2/M3 or performance
## statement. Replay is compared against a control run that uses the exact same
## `advance_to(tick)` / apply order as the replay executor.

const ReplayLogScript = preload("res://src/persistence/replay_log.gd")
const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")

const SEED: int = 20260603
const ACCOUNT_ID: int = 7
const RESOURCE_ID: int = 1
const START_CASH: int = 1000
const FINAL_TICK: int = 90
const LOCAL_AGENT: int = 1
const GRAPH_AGENT: int = 2
const EXPLICIT_AGENT: int = 3

var _failures: Array[String] = []


func _ready() -> void:
	_test_replay_matches_control()
	_test_supported_inputs_apply()
	_test_callbacks_reregistered()
	_test_invalid_logs_reject_without_mutation()
	_test_state_round_trip_and_copies()
	_test_repeated_replay_identical()
	_test_no_extra_rng_clock_scheduler_state()

	if _failures.is_empty():
		print("V2_REPLAY_LOG_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_REPLAY_LOG_TESTS_FAILED: " + failure)
		print("V2_REPLAY_LOG_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _normalize(value: Variant) -> Variant:
	if value is Dictionary:
		var keys: Array = value.keys()
		keys.sort_custom(func(left, right): return str(left) < str(right))
		var out: Array = []
		for key in keys:
			out.append([str(key), _normalize(value[key])])
		return out
	if value is Array:
		var out: Array = []
		for item in value:
			out.append(_normalize(item))
		return out
	if value is Vector2i:
		return "v2i:%d,%d" % [value.x, value.y]
	if value is Vector2:
		return "v2:%s,%s" % [str(value.x), str(value.y)]
	return value


func _contains_callable(value: Variant) -> bool:
	if value is Callable:
		return true
	if value is Array:
		for item in value:
			if _contains_callable(item):
				return true
		return false
	if value is Dictionary:
		for key in value:
			if _contains_callable(key):
				return true
			if _contains_callable(value[key]):
				return true
		return false
	return false


func _make_world():
	var world = WorldMapScript.new(12, 12)
	world.set_walkable(2, 2, false)
	return world


func _make_graph():
	var graph = RoadGraphScript.new()
	graph.add_node(0, Vector2i(0, 0), 0, RoadGraphScript.KIND_SETTLEMENT, false)
	graph.add_node(1, Vector2i(6, 0), 0, RoadGraphScript.KIND_INTERSECTION, false)
	graph.add_node(2, Vector2i(6, 6), 0, RoadGraphScript.KIND_SETTLEMENT, false)
	graph.add_edge(0, 1, 6)
	graph.add_edge(1, 2, 6)
	return graph


func _make_callback(ledger, log: Array) -> Callable:
	return func(id, start, end, account_id):
		log.append([account_id, id, start, end])
		var duration: int = end - start
		ledger.settle_claims([
			{
				"produce": [{"resource_id": RESOURCE_ID, "amount": duration}],
				"consume": [],
				"wage": duration,
			},
		])


func _new_runtime(with_world: bool, with_graph: bool) -> Dictionary:
	var kernel = KernelScript.new(SEED)
	var store = StateStoreScript.new()
	var world = _make_world() if with_world else null
	var graph = _make_graph() if with_graph else null
	var slice = SliceRuntimeScript.new(kernel, store, world, graph)
	return {
		"slice": slice,
		"kernel": kernel,
		"store": store,
		"world": world,
		"graph": graph,
	}


## Builds the control runtime with agents and a registered (still empty)
## account. The account is part of the captured initial state; callbacks are not
## part of any state and are passed again during replay.
func _build_control() -> Dictionary:
	var bundle = _new_runtime(true, true)
	var slice = bundle["slice"]
	var local_agent: int = slice.create_agent({"role": "local"})
	var graph_agent: int = slice.create_agent({"role": "graph"})
	var explicit_agent: int = slice.create_agent({"role": "explicit"})
	var account = WorkAccountScript.new()
	var ledger = BusinessLedgerScript.new(
		[{"id": RESOURCE_ID, "capacity": 10000, "initial": 0}], START_CASH
	)
	var callback_log: Array = []
	var callback: Callable = _make_callback(ledger, callback_log)
	_check(
		slice.register_account(ACCOUNT_ID, account, callback),
		"control account registers"
	)
	bundle["account"] = account
	bundle["ledger"] = ledger
	bundle["callback_log"] = callback_log
	bundle["callback"] = callback
	bundle["local_agent"] = local_agent
	bundle["graph_agent"] = graph_agent
	bundle["explicit_agent"] = explicit_agent
	return bundle


func _operations() -> Array:
	return [
		{
			"tick": 0,
			"kind": "start_travel_to",
			"id": LOCAL_AGENT,
			"start_tile": Vector2i(0, 0),
			"goal_tile": Vector2i(3, 3),
			"start_time": 0,
			"ticks_per_tile": 1,
			"arrival_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"tick": 0,
			"kind": "start_travel_via_graph",
			"id": GRAPH_AGENT,
			"from_node": 0,
			"to_node": 2,
			"start_time": 0,
			"ticks_per_tile": 1,
			"arrival_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"tick": 0,
			"kind": "account_enter",
			"account_id": ACCOUNT_ID,
			"id": LOCAL_AGENT,
			"time": 0,
		},
		{
			"tick": 3,
			"kind": "start_travel",
			"id": EXPLICIT_AGENT,
			"points": [Vector2(0, 0), Vector2(9, 0)],
			"durations": [6],
			"start_time": 3,
			"arrival_activity": ModelScript.ACTIVITY_SLEEP,
		},
		{
			"tick": 10,
			"kind": "announce_wakeup",
			"id": LOCAL_AGENT,
			"source": "danger",
			"reason": "danger_v1",
			"time": 10,
		},
		{
			"tick": 15,
			"kind": "set_deadline",
			"id": EXPLICIT_AGENT,
			"time": 25,
			"activity_code": ModelScript.ACTIVITY_WORK,
		},
		{
			"tick": 45,
			"kind": "account_exit",
			"account_id": ACCOUNT_ID,
			"id": LOCAL_AGENT,
			"time": 45,
		},
		{
			"tick": 50,
			"kind": "account_enter",
			"account_id": ACCOUNT_ID,
			"id": LOCAL_AGENT,
			"time": 50,
		},
		{
			"tick": 70,
			"kind": "account_remove",
			"account_id": ACCOUNT_ID,
			"id": LOCAL_AGENT,
			"time": 70,
		},
	]


func _apply_operation(slice, op: Dictionary) -> bool:
	var kind: String = String(op["kind"])
	match kind:
		"set_deadline":
			return int(slice.set_deadline(
				int(op["id"]), int(op["time"]), int(op["activity_code"])
			)) >= 1
		"start_travel":
			return bool(slice.start_travel(
				int(op["id"]),
				op["points"].duplicate(),
				op["durations"].duplicate(),
				int(op["start_time"]),
				int(op["arrival_activity"])
			))
		"start_travel_to":
			return bool(slice.start_travel_to(
				int(op["id"]),
				op["start_tile"],
				op["goal_tile"],
				int(op["start_time"]),
				int(op["ticks_per_tile"]),
				int(op["arrival_activity"])
			))
		"start_travel_via_graph":
			return bool(slice.start_travel_via_graph(
				int(op["id"]),
				int(op["from_node"]),
				int(op["to_node"]),
				int(op["start_time"]),
				int(op["ticks_per_tile"]),
				int(op["arrival_activity"])
			))
		"announce_wakeup":
			return slice.announce_wakeup(
				int(op["id"]),
				String(op["source"]),
				String(op["reason"]),
				int(op["time"])
			) != null
		"account_enter", "account_exit", "account_remove":
			var account = slice.accounting_runtime().get_account(
				int(op["account_id"])
			)
			if account == null:
				return false
			if kind == "account_enter":
				return bool(account.enter(int(op["id"]), int(op["time"])))
			if kind == "account_exit":
				return bool(account.exit(int(op["id"]), int(op["time"])))
			return bool(account.remove(int(op["id"]), int(op["time"])))
	return false


func _record_operation(replay_log, op: Dictionary) -> bool:
	var tick: int = int(op["tick"])
	var kind: String = String(op["kind"])
	match kind:
		"set_deadline":
			return replay_log.record_set_deadline(
				tick, int(op["id"]), int(op["time"]), int(op["activity_code"])
			)
		"start_travel":
			return replay_log.record_start_travel(
				tick,
				int(op["id"]),
				op["points"],
				op["durations"],
				int(op["start_time"]),
				int(op["arrival_activity"])
			)
		"start_travel_to":
			return replay_log.record_start_travel_to(
				tick,
				int(op["id"]),
				op["start_tile"],
				op["goal_tile"],
				int(op["start_time"]),
				int(op["ticks_per_tile"]),
				int(op["arrival_activity"])
			)
		"start_travel_via_graph":
			return replay_log.record_start_travel_via_graph(
				tick,
				int(op["id"]),
				int(op["from_node"]),
				int(op["to_node"]),
				int(op["start_time"]),
				int(op["ticks_per_tile"]),
				int(op["arrival_activity"])
			)
		"announce_wakeup":
			return replay_log.record_announce_wakeup(
				tick,
				int(op["id"]),
				String(op["source"]),
				String(op["reason"]),
				int(op["time"])
			)
		"account_enter":
			return replay_log.record_account_enter(
				tick, int(op["account_id"]), int(op["id"]), int(op["time"])
			)
		"account_exit":
			return replay_log.record_account_exit(
				tick, int(op["account_id"]), int(op["id"]), int(op["time"])
			)
		"account_remove":
			return replay_log.record_account_remove(
				tick, int(op["account_id"]), int(op["id"]), int(op["time"])
			)
	return false


## Runs the control with the exact replay execution order: advance to the entry
## tick first, then apply the external input. Optionally records every accepted
## input into a `ReplayLog` that was captured before the first input.
func _run_control(control: Dictionary, capture: bool):
	var slice = control["slice"]
	var replay_log = null
	if capture:
		replay_log = ReplayLogScript.new(slice, FINAL_TICK)
		_check(replay_log.has_initial_state(), "control captures the initial state")
	for op in _operations():
		slice.advance_to(int(op["tick"]))
		_check(
			_apply_operation(slice, op),
			"control applies %s at tick %d" % [String(op["kind"]), int(op["tick"])]
		)
		if replay_log != null:
			_check(
				_record_operation(replay_log, op),
				"control records %s at tick %d" % [String(op["kind"]), int(op["tick"])]
			)
	slice.advance_to(FINAL_TICK)
	return replay_log


func _make_replay_bundle() -> Dictionary:
	var bundle = _new_runtime(true, true)
	var ledger = BusinessLedgerScript.new(
		[{"id": RESOURCE_ID, "capacity": 10000, "initial": 0}], START_CASH
	)
	var callback_log: Array = []
	bundle["ledger"] = ledger
	bundle["callback_log"] = callback_log
	bundle["callback"] = _make_callback(ledger, callback_log)
	return bundle


func _replay_fixture() -> Dictionary:
	var control = _build_control()
	var replay_log = _run_control(control, true)
	var replay_bundle = _make_replay_bundle()
	_check(
		replay_log.replay(
			replay_bundle["slice"], {ACCOUNT_ID: replay_bundle["callback"]}
		),
		"replay of the control log succeeds"
	)
	return {
		"control": control,
		"log": replay_log,
		"replay": replay_bundle,
	}


func _test_replay_matches_control() -> void:
	var fixture = _replay_fixture()
	var control = fixture["control"]
	var replay_bundle = fixture["replay"]
	_check_eq(
		_normalize(replay_bundle["slice"].get_state()),
		_normalize(control["slice"].get_state()),
		"replay runtime state is identical to the control run"
	)
	_check_eq(
		replay_bundle["kernel"].tick_index(),
		FINAL_TICK,
		"replay reaches final_tick"
	)
	_check_eq(
		str(replay_bundle["kernel"].rng_streams().get_state()),
		str(control["kernel"].rng_streams().get_state()),
		"replay and control have identical RNG state"
	)
	_check_eq(
		_normalize(replay_bundle["slice"].kernel().scheduler().get_state()),
		_normalize(control["slice"].kernel().scheduler().get_state()),
		"replay and control have identical scheduler state"
	)


func _test_supported_inputs_apply() -> void:
	var fixture = _replay_fixture()
	var replay_bundle = fixture["replay"]
	var slice = replay_bundle["slice"]
	var store = replay_bundle["store"]
	var accounting = slice.accounting_runtime()
	var account = accounting.get_account(ACCOUNT_ID)
	var wakeup = slice.wakeup_runtime()

	_check_eq(
		store.get_position(LOCAL_AGENT),
		Vector2(3, 3),
		"local start_travel_to reaches its goal"
	)
	_check_eq(
		store.get_activity(LOCAL_AGENT),
		ModelScript.ACTIVITY_WORK,
		"local travel applies its arrival activity"
	)
	_check_eq(
		store.get_position(GRAPH_AGENT),
		Vector2(6, 6),
		"graph start_travel_via_graph reaches its goal"
	)
	_check_eq(
		store.get_activity(GRAPH_AGENT),
		ModelScript.ACTIVITY_WORK,
		"graph travel applies its arrival activity"
	)
	_check_eq(
		store.get_position(EXPLICIT_AGENT),
		Vector2(9, 0),
		"explicit start_travel reaches its end point"
	)
	_check_eq(
		store.get_activity(EXPLICIT_AGENT),
		ModelScript.ACTIVITY_WORK,
		"set_deadline wins after the explicit arrival"
	)
	_check_eq(
		store.get_next_deadline(EXPLICIT_AGENT),
		AgentStoreScript.NO_DEADLINE,
		"the replayed deadline fires and clears itself"
	)
	_check_eq(wakeup.accepted_count(), 1, "replayed wake-up is accepted once")
	_check_eq(wakeup.ignored_count(), 0, "replayed wake-up is not ignored")
	_check_eq(
		String(wakeup.get_accepted_log()[0]["reason"]),
		"danger_v1",
		"replayed wake-up keeps its payload"
	)

	_check_eq(accounting.delivery_count(), 4, "replay produces four deliveries")
	_check_eq(
		accounting.get_deliveries(),
		[
			{"account_id": ACCOUNT_ID, "id": LOCAL_AGENT, "start": 0, "end": 30},
			{"account_id": ACCOUNT_ID, "id": LOCAL_AGENT, "start": 30, "end": 45},
			{"account_id": ACCOUNT_ID, "id": LOCAL_AGENT, "start": 50, "end": 60},
			{"account_id": ACCOUNT_ID, "id": LOCAL_AGENT, "start": 60, "end": 70},
		],
		"replayed enter/exit/enter/remove intervals match the control semantics"
	)
	_check_eq(
		replay_bundle["callback_log"],
		[
			[ACCOUNT_ID, LOCAL_AGENT, 0, 30],
			[ACCOUNT_ID, LOCAL_AGENT, 30, 45],
			[ACCOUNT_ID, LOCAL_AGENT, 50, 60],
			[ACCOUNT_ID, LOCAL_AGENT, 60, 70],
		],
		"replayed callback sees every interval exactly once"
	)
	_check_eq(
		replay_bundle["ledger"].get_stock(RESOURCE_ID),
		65,
		"replayed callback books the same stock"
	)
	_check_eq(
		replay_bundle["ledger"].get_cash(),
		START_CASH - 65,
		"replayed callback pays the same wages"
	)
	_check_eq(account.participant_count(), 0, "account_remove leaves no participant")
	_check_eq(account.is_active(LOCAL_AGENT), false, "removed participant is inactive")
	_check_eq(accounting.scheduled_term(ACCOUNT_ID), 120, "next term is planned")


func _test_callbacks_reregistered() -> void:
	var fixture = _replay_fixture()
	var control = fixture["control"]
	var replay_bundle = fixture["replay"]
	_check_eq(
		replay_bundle["callback_log"],
		control["callback_log"],
		"re-registered callback receives the same ledger intervals"
	)
	_check_eq(
		_normalize(replay_bundle["ledger"].get_state()),
		_normalize(control["ledger"].get_state()),
		"re-registered callback yields the same ledger state"
	)
	_check_eq(
		_normalize(replay_bundle["slice"].accounting_runtime().get_deliveries()),
		_normalize(control["slice"].accounting_runtime().get_deliveries()),
		"re-registered callback yields the same delivery values"
	)


func _test_invalid_logs_reject_without_mutation() -> void:
	var valid = _run_control(_build_control(), true).get_state()
	var victim_bundle = _new_runtime(true, true)
	var victim = victim_bundle["slice"]
	var before: Variant = _normalize(victim.get_state())

	var bad_version: Dictionary = valid.duplicate(true)
	bad_version["version"] = 999
	var version_log = ReplayLogScript.new()
	_check(not version_log.set_state(bad_version), "wrong version is rejected by set_state")
	_check(not version_log.replay(victim), "wrong version is rejected by replay")
	_check_eq(
		_normalize(victim.get_state()),
		before,
		"wrong version leaves the runtime unchanged"
	)

	var unsorted: Dictionary = valid.duplicate(true)
	unsorted["entries"][0]["tick"] = 5
	unsorted["entries"][1]["tick"] = 0
	_check(_check_rejected(unsorted, victim_bundle), "unsorted ticks are rejected")

	var unknown_kind: Dictionary = valid.duplicate(true)
	unknown_kind["entries"][0]["kind"] = "bogus"
	_check(_check_rejected(unknown_kind, victim_bundle), "unknown kind is rejected")

	var bad_payload: Dictionary = valid.duplicate(true)
	bad_payload["entries"][0]["payload"] = {"id": "not_an_int"}
	_check(_check_rejected(bad_payload, victim_bundle), "invalid payload is rejected")

	var duplicate: Dictionary = valid.duplicate(true)
	duplicate["entries"].insert(1, duplicate["entries"][0].duplicate(true))
	_check(_check_rejected(duplicate, victim_bundle), "duplicate entries are rejected")

	var short_final: Dictionary = valid.duplicate(true)
	short_final["final_tick"] = 10
	_check(_check_rejected(short_final, victim_bundle), "final tick before last entry is rejected")

	var callable_state: Dictionary = valid.duplicate(true)
	callable_state["entries"][0]["payload"]["points"] = [Vector2.ZERO]
	callable_state["entries"][0]["payload"]["points"].append(func(): return null)
	var callable_log = ReplayLogScript.new()
	_check(
		not callable_log.set_state(callable_state),
		"state with a callable is rejected"
	)


func _check_rejected(state: Dictionary, victim_bundle: Dictionary) -> bool:
	var victim = victim_bundle["slice"]
	var before: Variant = _normalize(victim.get_state())
	var replay_log = ReplayLogScript.new()
	if not replay_log.set_state(state):
		return false
	if replay_log.replay(victim):
		return false
	if _normalize(victim.get_state()) != before:
		return false
	return true


func _test_state_round_trip_and_copies() -> void:
	var fixture = _replay_fixture()
	var replay_log = fixture["log"]
	var state: Dictionary = replay_log.get_state()
	_check(not _contains_callable(state), "replay state contains no callables")

	var restored = ReplayLogScript.new()
	_check(restored.set_state(state), "replay state round-trips through set_state")
	_check_eq(restored.entry_count(), replay_log.entry_count(), "entry count round-trips")
	_check_eq(
		_normalize(restored.get_state()),
		_normalize(state),
		"get_state/set_state round-trip is identical"
	)
	_check_eq(restored.final_tick(), FINAL_TICK, "final tick round-trips")
	_check_eq(restored.initial_tick(), 0, "initial tick round-trips")

	state["entries"][0]["payload"]["goal_tile"] = Vector2i(11, 11)
	_check_eq(
		_normalize(restored.get_entries()[0]["payload"]["goal_tile"]),
		_normalize(Vector2i(3, 3)),
		"set_state deep-copies entries away from the source state"
	)

	var copy_bundle = _new_runtime(true, true)
	var copy_log = ReplayLogScript.new(copy_bundle["slice"], FINAL_TICK)
	var points: Array = [Vector2(0, 0), Vector2(4, 0)]
	var durations: Array = [4]
	_check(
		copy_log.record_start_travel(
			0, LOCAL_AGENT, points, durations, 0, ModelScript.ACTIVITY_WORK
		),
		"travel record accepts an external array"
	)
	points[0] = Vector2(99, 99)
	durations[0] = 99
	_check_eq(
		copy_log.get_entries()[0]["payload"]["points"][0],
		Vector2(0, 0),
		"record deep-copies the external points array"
	)
	_check_eq(
		copy_log.get_entries()[0]["payload"]["durations"][0],
		4,
		"record deep-copies the external durations array"
	)

	var exported: Array = copy_log.get_entries()
	exported[0]["payload"]["points"][0] = Vector2(7, 7)
	_check_eq(
		copy_log.get_entries()[0]["payload"]["points"][0],
		Vector2(0, 0),
		"get_entries returns copies"
	)


func _test_repeated_replay_identical() -> void:
	var valid_log = _run_control(_build_control(), true)
	var noop = func(_id, _start, _end, _account_id): pass

	var first_bundle = _new_runtime(true, true)
	_check(
		valid_log.replay(first_bundle["slice"], {ACCOUNT_ID: noop}),
		"first replay succeeds"
	)
	var first_state: Variant = _normalize(first_bundle["slice"].get_state())
	var first_tick: int = first_bundle["kernel"].tick_index()
	var first_rng: String = str(first_bundle["kernel"].rng_streams().get_state())

	_check(
		valid_log.replay(first_bundle["slice"], {ACCOUNT_ID: noop}),
		"repeated replay on the same runtime succeeds"
	)
	_check_eq(
		_normalize(first_bundle["slice"].get_state()),
		first_state,
		"repeated replay on the same runtime is identical"
	)
	_check_eq(
		first_bundle["kernel"].tick_index(),
		first_tick,
		"repeated replay ends at the same tick"
	)
	_check_eq(
		str(first_bundle["kernel"].rng_streams().get_state()),
		first_rng,
		"repeated replay consumes no additional RNG"
	)

	var second_bundle = _new_runtime(true, true)
	_check(
		valid_log.replay(second_bundle["slice"], {ACCOUNT_ID: noop}),
		"replay on a second fresh runtime succeeds"
	)
	_check_eq(
		_normalize(second_bundle["slice"].get_state()),
		first_state,
		"replay on a second fresh runtime is identical"
	)


func _test_no_extra_rng_clock_scheduler_state() -> void:
	var fixture = _replay_fixture()
	var replay_log = fixture["log"]
	var initial_state: Dictionary = replay_log.initial_state()
	var initial_rng: String = str(initial_state["kernel"]["rng"])

	var victim_bundle = _new_runtime(true, true)
	var victim = victim_bundle["slice"]
	var before: Variant = _normalize(victim.get_state())
	_check(replay_log.validate(), "valid log validates")
	_check_eq(replay_log.entry_count(), _operations().size(), "entry count matches inputs")
	_check(
		not _contains_callable(replay_log.get_state()),
		"building a replay state adds no callables"
	)
	_check_eq(
		_normalize(victim.get_state()),
		before,
		"validate/get_state/entry_count do not touch a runtime"
	)

	_check(
		replay_log.replay(victim, {ACCOUNT_ID: fixture["replay"]["callback"]}),
		"purity replay succeeds"
	)
	_check_eq(
		str(victim.kernel().rng_streams().get_state()),
		initial_rng,
		"replay consumes no RNG beyond the restored initial state"
	)
	_check_eq(victim.kernel().tick_index(), FINAL_TICK, "replay clock is only final_tick")
	_check_eq(
		_normalize(victim.kernel().scheduler().get_state()),
		_normalize(fixture["control"]["slice"].kernel().scheduler().get_state()),
		"scheduler state comes only from replay execution"
	)
	_check_eq(
		_normalize(fixture["control"]["slice"].get_state()),
		_normalize(fixture["replay"]["slice"].get_state()),
		"control and fixture replay state remain identical"
	)
