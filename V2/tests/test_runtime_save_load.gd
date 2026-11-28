extends Node

## Tests for versioned save/load of the agent-slice runtime (V2-601/602).

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")

const SEED: int = 12345
const ACCOUNT_ID: int = 7
const RESOURCE_ID: int = 1
const START_CASH: int = 1000
const SAVE_TICK: int = 7
const FINAL_TICK: int = 60

var _failures: Array[String] = []


func _ready() -> void:
	_test_save_load_with_optional_components()
	_test_save_load_without_optional_components()
	_test_tokens_survive_restore()
	_test_invalid_states_are_rejected_without_mutation()

	if _failures.is_empty():
		print("V2_RUNTIME_SAVE_LOAD_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_RUNTIME_SAVE_LOAD_TESTS_FAILED: " + failure)
		print("V2_RUNTIME_SAVE_LOAD_TESTS_FAILED")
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


func _make_world():
	var world = WorldMapScript.new(12, 12)
	world.set_walkable(2, 2, false)
	world.add_building({"kind": "house", "tile": Vector2i(3, 3)})
	world.add_resource({"kind": "tree", "tile": Vector2i(1, 1)})
	world.add_road({"a": Vector2i(0, 0), "b": Vector2i(1, 0)})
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


func _build_runtime(seed: int, with_world: bool, with_graph: bool) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var world = _make_world() if with_world else null
	var graph = _make_graph() if with_graph else null
	var slice = SliceRuntimeScript.new(kernel, store, world, graph)
	var agent_id: int = slice.create_agent({"role": "worker"})
	slice.create_agent({"role": "idle"})
	var travel_ok: bool = false
	if with_graph:
		travel_ok = slice.start_travel_via_graph(
			agent_id, 0, 2, 0, 1, ModelScript.ACTIVITY_WORK
		)
	else:
		travel_ok = slice.start_travel(
			agent_id,
			[Vector2(0, 0), Vector2(12, 12)],
			[12],
			0,
			ModelScript.ACTIVITY_WORK
		)
	var account = WorkAccountScript.new()
	account.enter(agent_id, 0)
	var ledger = BusinessLedgerScript.new(
		[{"id": RESOURCE_ID, "capacity": 10000, "initial": 0}], START_CASH
	)
	var log: Array = []
	var callback: Callable = _make_callback(ledger, log)
	slice.register_account(ACCOUNT_ID, account, callback)
	slice.announce_wakeup(agent_id, "danger", "danger_v1", 5)
	slice.announce_wakeup(agent_id, "job", "job_v2", 5)
	return {
		"slice": slice,
		"kernel": kernel,
		"store": store,
		"world": world,
		"graph": graph,
		"agent_id": agent_id,
		"account": account,
		"ledger": ledger,
		"log": log,
		"callback": callback,
		"travel_ok": travel_ok,
	}


func _consume_rng(run: Dictionary) -> void:
	run["kernel"].rng_streams().get_stream("agents").randi()


## Advances through events up to tick 3 and tick 7 and consumes RNG at both
## points. The second consumption is part of the saved state.
func _advance_to_save(run: Dictionary) -> void:
	run["slice"].advance_to(3)
	_consume_rng(run)
	run["slice"].advance_to(SAVE_TICK)
	_consume_rng(run)


## Real continuation with events after the save point: the travel end at tick
## 12 and the accounting terms at 30 and 60 still have to be processed.
func _continue_run(run: Dictionary) -> void:
	run["slice"].advance_to(40)
	_consume_rng(run)
	run["slice"].advance_to(FINAL_TICK)


func _check_final_run(run: Dictionary, label: String) -> void:
	var kernel = run["kernel"]
	var store = run["store"]
	var agent_id: int = run["agent_id"]
	var accounting = run["slice"].accounting_runtime()
	_check_eq(kernel.tick_index(), FINAL_TICK, label + " reaches final tick")
	_check_eq(
		store.get_position(agent_id),
		Vector2(6, 6),
		label + " travel continuation reaches the graph target"
	)
	_check_eq(
		store.get_activity(agent_id),
		ModelScript.ACTIVITY_WORK,
		label + " arrival activity is applied once"
	)
	_check_eq(
		store.get_next_deadline(agent_id),
		-1,
		label + " arrival clears the deadline"
	)
	_check_eq(
		accounting.delivery_count(),
		2,
		label + " processes exactly two accounting terms after the save"
	)
	_check_eq(
		run["log"],
		[[ACCOUNT_ID, agent_id, 0, 30], [ACCOUNT_ID, agent_id, 30, 60]],
		label + " accounting callback sees each interval exactly once"
	)
	_check_eq(
		run["ledger"].get_stock(RESOURCE_ID),
		60,
		label + " ledger stock booked once per interval"
	)
	_check_eq(
		run["ledger"].get_cash(),
		START_CASH - 60,
		label + " ledger cash booked once per interval"
	)
	_check_eq(
		kernel.scheduler().size(),
		1,
		label + " only the next accounting term remains scheduled"
	)
	var remaining: Dictionary = kernel.scheduler().peek()
	_check_eq(String(remaining["kind"]), "accounting_term", label + " remaining event kind")
	_check_eq(int(remaining["time"]), 90, label + " remaining event time")


func _test_save_load_with_optional_components() -> void:
	var run = _build_runtime(SEED, true, true)
	_check(bool(run["travel_ok"]), "graph travel starts")
	_advance_to_save(run)
	var saved: Dictionary = run["slice"].get_state()
	_check(saved.has("world"), "save contains world state")
	_check(saved.has("road_graph"), "save contains road graph state")

	var restored = _build_runtime(SEED, true, true)
	restored["world"].set_walkable(0, 0, false)
	restored["world"].add_building({"kind": "junk"})
	restored["graph"].add_node(9, Vector2i(11, 11), 1, RoadGraphScript.KIND_ENTRANCE, true)
	_check(
		restored["slice"].restore_state(saved),
		"restore with world and road graph succeeds"
	)
	_check(
		restored["slice"].accounting_runtime().add_callback(
			ACCOUNT_ID, restored["callback"]
		),
		"accounting callback can be registered again after restore"
	)

	_check_eq(
		_normalize(restored["slice"].world().get_state()),
		_normalize(saved["world"]),
		"world state is restored onto the fresh component"
	)
	_check_eq(
		_normalize(restored["slice"].road_graph().get_state()),
		_normalize(saved["road_graph"]),
		"road graph state is restored onto the fresh component"
	)
	var route: Dictionary = restored["slice"].road_router().route(0, 2)
	_check(bool(route.get("found", false)), "router is rebuilt after restore")
	_check_eq(int(route.get("cost", -1)), 12, "rebuilt router finds the saved route")
	_check(
		not restored["slice"].pathfinder().find_path(
			Vector2i(0, 0), Vector2i(5, 5)
		).is_empty(),
		"pathfinder is rebuilt after restore"
	)
	_check_eq(
		restored["slice"].accounting_runtime().scheduled_term(ACCOUNT_ID),
		30,
		"scheduled accounting term survives restore"
	)
	_check_eq(
		restored["slice"].store().get_position(int(run["agent_id"])),
		Vector2(0, 0),
		"travel start position survives restore"
	)
	_check_eq(
		restored["slice"].wakeup_runtime().accepted_count(),
		1,
		"accepted wake-up log survives restore"
	)
	_check_eq(
		restored["slice"].wakeup_runtime().ignored_count(),
		1,
		"ignored wake-up log survives restore"
	)
	_check_eq(
		String(restored["slice"].wakeup_runtime().get_accepted_log()[0]["reason"]),
		"job_v2",
		"restored accepted wake-up keeps its payload"
	)

	_continue_run(run)
	_continue_run(restored)

	_check_final_run(run, "control run")
	_check_final_run(restored, "restored run")
	_check_eq(
		_normalize(restored["slice"].get_state()),
		_normalize(run["slice"].get_state()),
		"full runtime state is identical after the real continuation"
	)
	_check_eq(
		str(restored["kernel"].rng_streams().get_state()),
		str(run["kernel"].rng_streams().get_state()),
		"RNG streams are identical after the real continuation"
	)
	_check_eq(
		_normalize(restored["ledger"].get_state()),
		_normalize(run["ledger"].get_state()),
		"ledger state is identical after the real continuation"
	)


func _test_save_load_without_optional_components() -> void:
	var run = _build_runtime(SEED + 1, false, false)
	_check(bool(run["travel_ok"]), "explicit travel starts without world")
	_advance_to_save(run)
	var saved: Dictionary = run["slice"].get_state()
	_check(not saved.has("world"), "save omits world state when no world exists")
	_check(not saved.has("road_graph"), "save omits road graph state when none exists")

	var restored = _build_runtime(SEED + 1, false, false)
	_check(
		restored["slice"].restore_state(saved),
		"restore without optional components succeeds"
	)
	_check(
		restored["slice"].accounting_runtime().add_callback(
			ACCOUNT_ID, restored["callback"]
		),
		"callback re-registers without optional components"
	)
	_check(restored["slice"].world() == null, "restored runtime has no world")
	_check(restored["slice"].road_graph() == null, "restored runtime has no road graph")

	_continue_run(run)
	_continue_run(restored)

	_check_eq(
		_normalize(restored["slice"].store().get_state()),
		_normalize(run["slice"].store().get_state()),
		"store is identical without optional components"
	)
	_check_eq(
		_normalize(restored["slice"].accounting_runtime().get_state()),
		_normalize(run["slice"].accounting_runtime().get_state()),
		"accounting is identical without optional components"
	)
	_check_eq(
		_normalize(restored["slice"].get_state()),
		_normalize(run["slice"].get_state()),
		"full runtime state is identical without optional components"
	)


func _test_tokens_survive_restore() -> void:
	var run = _build_runtime(SEED + 2, false, false)
	run["slice"].advance_to(3)
	var saved: Dictionary = run["slice"].get_state()
	var restored = _build_runtime(SEED + 2, false, false)
	_check(restored["slice"].restore_state(saved), "restore before retravel succeeds")

	var agent_id: int = run["agent_id"]
	_check(
		run["slice"].start_travel(
			agent_id, [Vector2(3, 3), Vector2(9, 9)], [5], 3,
			ModelScript.ACTIVITY_SLEEP
		),
		"control replacement travel starts after tick 3"
	)
	_check(
		restored["slice"].start_travel(
			agent_id, [Vector2(3, 3), Vector2(9, 9)], [5], 3,
			ModelScript.ACTIVITY_SLEEP
		),
		"restored replacement travel starts after tick 3"
	)

	run["slice"].advance_to(12)
	restored["slice"].advance_to(12)

	_check_eq(
		run["store"].get_position(agent_id),
		Vector2(9, 9),
		"control keeps the replacement end position"
	)
	_check_eq(
		restored["store"].get_position(agent_id),
		Vector2(9, 9),
		"restored stale travel end event does not overwrite the position"
	)
	_check_eq(
		restored["store"].get_activity(agent_id),
		ModelScript.ACTIVITY_SLEEP,
		"restored stale arrival event does not overwrite the activity"
	)
	_check_eq(
		_normalize(restored["slice"].get_state()),
		_normalize(run["slice"].get_state()),
		"tokens restore identically and invalidate stale events"
	)


func _test_invalid_states_are_rejected_without_mutation() -> void:
	var run = _build_runtime(SEED + 3, true, true)
	run["slice"].advance_to(SAVE_TICK)
	var saved: Dictionary = run["slice"].get_state()
	var before: Variant = _normalize(run["slice"].get_state())

	var bad_version: Dictionary = saved.duplicate(true)
	bad_version["version"] = 999
	_check(not run["slice"].restore_state(bad_version), "unsupported version is rejected")
	_check_eq(
		_normalize(run["slice"].get_state()),
		before,
		"unsupported version mutates nothing"
	)

	var bad_store: Dictionary = saved.duplicate(true)
	bad_store["store"]["ids"] = []
	_check(not run["slice"].restore_state(bad_store), "inconsistent store is rejected")
	_check_eq(
		_normalize(run["slice"].get_state()),
		before,
		"inconsistent store mutates nothing"
	)

	var bad_motion: Dictionary = saved.duplicate(true)
	bad_motion["motion"][0]["state"]["cumulative"] = [0]
	_check(not run["slice"].restore_state(bad_motion), "inconsistent motion is rejected")
	_check_eq(
		_normalize(run["slice"].get_state()),
		before,
		"inconsistent motion mutates nothing"
	)

	var bad_accounting: Dictionary = saved.duplicate(true)
	bad_accounting["accounting"]["account_order"] = [999]
	_check(
		not run["slice"].restore_state(bad_accounting),
		"inconsistent accounting state is rejected"
	)
	_check_eq(
		_normalize(run["slice"].get_state()),
		before,
		"inconsistent accounting mutates nothing"
	)

	var no_world = _build_runtime(SEED + 3, false, false)
	var no_world_before: Variant = _normalize(no_world["slice"].get_state())
	_check(
		not no_world["slice"].restore_state(saved),
		"world state without an injected world is rejected"
	)
	_check_eq(
		_normalize(no_world["slice"].get_state()),
		no_world_before,
		"rejected world restore mutates nothing"
	)
