extends Node

## Tests for the pure `position_at` query of the agent-slice composition root.
##
## Every test uses caller-supplied routes. No pathfinding, no provider policy,
## no RNG and no extra clock state is involved. `position_at` must not mutate
## clock, store, scheduler or RNG.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentStoreScript = preload("res://src/agents/agent_store.gd")
const AgentRuntimeScript = preload("res://src/agents/agent_runtime.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_single_agent_position_query()
	_test_two_agents_independent_queries()
	_test_new_travel_does_not_touch_other_agent()
	_test_retravel_uses_new_motion()
	_test_two_travels_same_tick_stable_order()
	_test_no_extra_clock_or_rng_state()

	if _failures.is_empty():
		print("V2_AGENT_SLICE_MULTI_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_SLICE_MULTI_TESTS_FAILED: " + failure)
		print("V2_AGENT_SLICE_MULTI_TESTS_FAILED")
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


func _new_slice(seed: int) -> Dictionary:
	var kernel = KernelScript.new(seed)
	var store = StateStoreScript.new()
	var slice = SliceRuntimeScript.new(kernel, store)
	return {"slice": slice, "kernel": kernel, "store": store}


func _rng_state(kernel) -> String:
	return str(kernel.rng_streams().get_state())


func _scheduler_state(kernel) -> String:
	return str(kernel.scheduler().get_state())


func _sorted_events(kernel) -> Array:
	var events: Array = kernel.scheduler().get_state()["events"].duplicate(true)
	events.sort_custom(func(a, b): return int(a["seq"]) < int(b["seq"]))
	return events


func _test_single_agent_position_query() -> void:
	var bundle = _new_slice(1000)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var agent_id: int = slice.create_agent({"role": "worker"})

	_check(
		slice.start_travel(
			agent_id,
			[Vector2(0, 0), Vector2(10, 10)],
			[10],
			0,
			ModelScript.ACTIVITY_WORK
		),
		"travel starts"
	)
	var tick_before: int = kernel.tick_index()
	var rng_before: String = _rng_state(kernel)
	var scheduler_before: String = _scheduler_state(kernel)
	var store_before: Vector2 = store.get_position(agent_id)

	_check_vec(slice.position_at(agent_id, 0), Vector2(0, 0), "position at start tick 0")
	_check_vec(slice.position_at(agent_id, 5), Vector2(5, 5), "position mid travel tick 5")
	_check_vec(slice.position_at(agent_id, 10), Vector2(10, 10), "position at end tick 10")
	_check_vec(slice.position_at(agent_id, 20), Vector2(10, 10), "position after end clamps")
	_check_vec(slice.position_at(agent_id, 99), Vector2(10, 10), "position far after end clamps")
	_check_vec(slice.position_at(agent_id, -5), Vector2(0, 0), "position before start is store position")

	_check(slice.has_motion(agent_id), "agent has a registered motion")
	_check_eq(slice.motion_start(agent_id), 0, "motion start reported")
	_check_eq(slice.motion_end(agent_id), 10, "motion end reported")

	_check_eq(kernel.tick_index(), tick_before, "position queries do not advance the clock")
	_check_eq(_rng_state(kernel), rng_before, "position queries consume no RNG")
	_check_eq(
		_scheduler_state(kernel), scheduler_before, "position queries do not touch the scheduler"
	)
	_check_vec(store.get_position(agent_id), store_before, "position queries do not write the store")


func _test_two_agents_independent_queries() -> void:
	var bundle = _new_slice(2000)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(10, 0)], [10], 0, ModelScript.ACTIVITY_WORK),
		"agent A travel starts"
	)
	_check(
		slice.start_travel(b, [Vector2(0, 0), Vector2(0, 10)], [10], 5, ModelScript.ACTIVITY_SLEEP),
		"agent B travel starts later"
	)
	var scheduler_before: String = _scheduler_state(kernel)
	var rng_before: String = _rng_state(kernel)

	_check_vec(slice.position_at(a, 0), Vector2(0, 0), "A at 0")
	_check_vec(slice.position_at(a, 5), Vector2(5, 0), "A at 5")
	_check_vec(slice.position_at(a, 10), Vector2(10, 0), "A at 10")
	_check_vec(slice.position_at(a, 20), Vector2(10, 0), "A at 20")
	_check_vec(slice.position_at(a, 99), Vector2(10, 0), "A at 99")

	_check_vec(slice.position_at(b, 0), Vector2(0, 0), "B before start is store position")
	_check_vec(slice.position_at(b, 5), Vector2(0, 0), "B at start tick 5")
	_check_vec(slice.position_at(b, 10), Vector2(0, 5), "B at 10")
	_check_vec(slice.position_at(b, 20), Vector2(0, 10), "B at 20")
	_check_vec(slice.position_at(b, 99), Vector2(0, 10), "B at 99")

	_check_vec(store.get_position(a), Vector2(0, 0), "A store position unchanged until its events")
	_check_vec(store.get_position(b), Vector2(0, 0), "B store position unchanged until its events")
	_check_eq(kernel.tick_index(), 0, "queries keep the clock at 0")
	_check_eq(_rng_state(kernel), rng_before, "two-agent queries consume no RNG")
	_check_eq(_scheduler_state(kernel), scheduler_before, "two-agent queries leave the scheduler unchanged")


func _test_new_travel_does_not_touch_other_agent() -> void:
	var bundle = _new_slice(3000)
	var slice = bundle["slice"]
	var store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(10, 0)], [10], 0, ModelScript.ACTIVITY_WORK),
		"agent A first travel starts"
	)
	_check(
		slice.start_travel(b, [Vector2(0, 0), Vector2(0, 10)], [10], 5, ModelScript.ACTIVITY_SLEEP),
		"agent B travel starts"
	)

	var b_deadline_before: int = store.get_next_deadline(b)
	var b_store_before: Vector2 = store.get_position(b)
	var b_motion_start: int = slice.motion_start(b)
	var b_motion_end: int = slice.motion_end(b)
	var b_position_at_10: Vector2 = slice.position_at(b, 10)

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(30, 0)], [10], 3, ModelScript.ACTIVITY_WORK),
		"agent A replacement travel starts"
	)

	_check_eq(store.get_next_deadline(b), b_deadline_before, "B deadline unaffected by A re-travel")
	_check_vec(store.get_position(b), b_store_before, "B store position unaffected by A re-travel")
	_check_eq(slice.motion_start(b), b_motion_start, "B motion start unaffected by A re-travel")
	_check_eq(slice.motion_end(b), b_motion_end, "B motion end unaffected by A re-travel")
	_check_vec(slice.position_at(b, 10), b_position_at_10, "B motion queries unaffected by A re-travel")

	_check_eq(slice.motion_start(a), 3, "A reads its new motion start")
	_check_eq(slice.motion_end(a), 13, "A reads its new motion end")
	_check_vec(slice.position_at(a, 5), Vector2(6, 0), "A follows the new motion")
	_check_eq(store.get_next_deadline(a), 13, "A deadline follows the new arrival")


func _test_retravel_uses_new_motion() -> void:
	var bundle = _new_slice(4000)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var a: int = slice.create_agent()

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(10, 10)], [10], 0, ModelScript.ACTIVITY_SLEEP),
		"first travel starts"
	)
	_check(
		slice.start_travel(a, [Vector2(3, 3), Vector2(13, 13)], [10], 3, ModelScript.ACTIVITY_WORK),
		"re-travel starts"
	)

	_check_vec(slice.position_at(a, 0), Vector2(0, 0), "before re-travel start uses store position")
	_check_vec(slice.position_at(a, 3), Vector2(3, 3), "re-travel start position")
	_check_vec(slice.position_at(a, 5), Vector2(5, 5), "re-travel midpoint")
	_check_vec(slice.position_at(a, 8), Vector2(8, 8), "re-travel later midpoint")
	_check_vec(slice.position_at(a, 10), Vector2(10, 10), "re-travel at old end tick")
	_check_vec(slice.position_at(a, 13), Vector2(13, 13), "re-travel end")
	_check_vec(slice.position_at(a, 40), Vector2(13, 13), "re-travel after end clamps")

	slice.advance_to(10)
	_check_vec(
		store.get_position(a),
		Vector2(3, 3),
		"store position at tick 10 comes only from the new start event"
	)
	_check_vec(slice.position_at(a, 10), Vector2(10, 10), "pure query uses the new motion at tick 10")

	slice.advance_to(13)
	_check_vec(store.get_position(a), Vector2(13, 13), "new end event writes the new end position")
	_check_eq(store.get_activity(a), ModelScript.ACTIVITY_WORK, "new arrival activity applied")
	_check_eq(
		store.get_next_deadline(a), AgentStoreScript.NO_DEADLINE, "new appointment clears the deadline"
	)

	slice.advance_to(40)
	_check_vec(store.get_position(a), Vector2(13, 13), "stale old events change no position")
	_check_eq(
		store.get_activity(a), ModelScript.ACTIVITY_WORK, "stale old appointment changes no activity"
	)
	_check_eq(kernel.scheduler().size(), 0, "stale events are consumed without follow-up")


func _test_two_travels_same_tick_stable_order() -> void:
	var bundle = _new_slice(5000)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(10, 0)], [10], 0, ModelScript.ACTIVITY_WORK),
		"agent A travel starts at tick 0"
	)
	_check(
		slice.start_travel(b, [Vector2(0, 0), Vector2(0, 20)], [10], 0, ModelScript.ACTIVITY_SLEEP),
		"agent B travel starts at tick 0"
	)

	var events: Array = _sorted_events(kernel)
	_check_eq(events.size(), 6, "two travels plan six events")
	if events.size() == 6:
		_check_eq(int(events[0]["data"]["id"]), a, "A start event first")
		_check_eq(String(events[0]["data"]["phase"]), "start", "event 0 is A start")
		_check_eq(int(events[1]["data"]["id"]), a, "A end event second")
		_check_eq(String(events[1]["data"]["phase"]), "end", "event 1 is A end")
		_check_eq(String(events[2]["kind"]), AgentRuntimeScript.EVENT_KIND, "event 2 is A appointment")
		_check_eq(int(events[2]["data"]["id"]), a, "event 2 belongs to A")
		_check_eq(int(events[3]["data"]["id"]), b, "B start event after A block")
		_check_eq(String(events[3]["data"]["phase"]), "start", "event 3 is B start")
		_check_eq(int(events[4]["data"]["id"]), b, "B end event")
		_check_eq(String(events[4]["data"]["phase"]), "end", "event 4 is B end")
		_check_eq(String(events[5]["kind"]), AgentRuntimeScript.EVENT_KIND, "event 5 is B appointment")
		_check_eq(int(events[5]["data"]["id"]), b, "event 5 belongs to B")

	_check_eq(store.get_next_deadline(a), 10, "A deadline planned")
	_check_eq(store.get_next_deadline(b), 10, "B deadline planned")
	_check_vec(slice.position_at(a, 5), Vector2(5, 0), "A independent pure query at 5")
	_check_vec(slice.position_at(b, 5), Vector2(0, 10), "B independent pure query at 5")

	slice.advance_to(5)
	_check_vec(store.get_position(a), Vector2(0, 0), "A store position after both start events")
	_check_vec(store.get_position(b), Vector2(0, 0), "B store position after both start events")

	slice.advance_to(10)
	_check_vec(store.get_position(a), Vector2(10, 0), "A end position")
	_check_vec(store.get_position(b), Vector2(0, 20), "B end position")
	_check_eq(store.get_activity(a), ModelScript.ACTIVITY_WORK, "A arrival activity")
	_check_eq(store.get_activity(b), ModelScript.ACTIVITY_SLEEP, "B arrival activity")
	_check_eq(store.get_next_deadline(a), AgentStoreScript.NO_DEADLINE, "A deadline cleared")
	_check_eq(store.get_next_deadline(b), AgentStoreScript.NO_DEADLINE, "B deadline cleared")
	_check_eq(kernel.scheduler().size(), 0, "same-tick travels leave no follow-up events")


func _test_no_extra_clock_or_rng_state() -> void:
	var bundle = _new_slice(6000)
	var slice = bundle["slice"]
	var kernel = bundle["kernel"]
	var store = bundle["store"]
	var a: int = slice.create_agent()
	var b: int = slice.create_agent()

	_check(
		slice.start_travel(a, [Vector2(0, 0), Vector2(7, 3)], [7], 0, ModelScript.ACTIVITY_WORK),
		"agent A travel starts"
	)
	_check(
		slice.start_travel(b, [Vector2(1, 1), Vector2(9, 4)], [6], 2, ModelScript.ACTIVITY_SLEEP),
		"agent B travel starts"
	)
	var tick_before: int = kernel.tick_index()
	var rng_before: String = _rng_state(kernel)
	var scheduler_before: String = _scheduler_state(kernel)
	var store_a_before: Vector2 = store.get_position(a)
	var store_b_before: Vector2 = store.get_position(b)

	for t in range(0, 30):
		slice.position_at(a, t)
		slice.position_at(b, t)
		slice.position_at(a, t * 2)
		slice.position_at(b, t + 50)

	_check_eq(kernel.tick_index(), tick_before, "queries add no clock state")
	_check_eq(_rng_state(kernel), rng_before, "queries add no RNG state")
	_check_eq(_scheduler_state(kernel), scheduler_before, "queries add no scheduler state")
	_check_vec(store.get_position(a), store_a_before, "queries add no store state for A")
	_check_vec(store.get_position(b), store_b_before, "queries add no store state for B")
