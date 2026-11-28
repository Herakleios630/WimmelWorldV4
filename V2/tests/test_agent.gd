extends Node


const StoreScript = preload("res://src/agents/agent_store.gd")
const RuntimeScript = preload("res://src/agents/agent_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_store_create_read()
	_test_single_deadline_timing()
	_test_batch_independence()
	_test_same_time_order()
	_test_no_double_processing_and_next_open()
	_test_no_rng_consumption()

	if _failures.is_empty():
		print("V2_AGENT_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_TESTS_FAILED: " + failure)
		print("V2_AGENT_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_store_create_read() -> void:
	var store = StoreScript.new()
	var a: int = store.create_agent({"name": "a"})
	var b: int = store.create_agent({"name": "b"})
	_check(a != b, "agents receive distinct ids")
	_check(store.has_agent(a), "agent a exists")
	_check(store.is_alive(a), "agent a alive")
	_check_eq(store.get_activity(a), StoreScript.INITIAL_ACTIVITY, "initial activity code")
	_check_eq(store.get_next_deadline(a), StoreScript.NO_DEADLINE, "initial deadline empty")

	store.set_activity(a, 7)
	store.set_next_deadline(a, 42)
	_check_eq(store.get_activity(a), 7, "activity read back")
	_check_eq(store.get_next_deadline(a), 42, "deadline read back")
	_check_eq(store.get_metadata(a).get("name"), "a", "cold meta read back")

	var ids_before = store.get_ids()
	store.remove_agent(a)
	_check(not store.is_alive(a), "removed agent not alive")
	_check_eq(store.get_next_deadline(a), StoreScript.NO_DEADLINE, "removed agent loses deadline")
	_check(store.is_alive(b), "other agent unaffected")
	_check_eq(store.count_alive(), 1, "one alive after removal")
	_check_eq(store.get_ids(), ids_before, "slots stay stable after removal")

	var c: int = store.create_agent({"name": "c"})
	_check(c != a and c != b, "new agent gets fresh id")
	_check_eq(store.get_ids()[0], a, "existing id slot remains at index 0")


func _test_single_deadline_timing() -> void:
	var runtime = RuntimeScript.new(KernelScript.new(11))
	var id: int = runtime.create_agent()
	runtime.set_deadline(id, 10)

	runtime.advance_to(9)
	_check_eq(runtime.kernel().tick_index(), 9, "clock stops before deadline")
	_check_eq(runtime.processed_count(), 0, "deadline not processed early")
	_check_eq(runtime.store().get_next_deadline(id), 10, "deadline still open before due")

	runtime.advance_to(10)
	_check_eq(runtime.kernel().tick_index(), 10, "clock at target time")
	_check_eq(runtime.processed_count(), 1, "deadline processed exactly once")
	_check_eq(runtime.store().get_next_deadline(id), StoreScript.NO_DEADLINE, "deadline cleared")
	_check_eq(runtime.store().get_activity(id), RuntimeScript.ACTIVITY_DUE, "activity set on due")
	var log: Array = runtime.get_processed_log()
	_check_eq(log[0]["time"], 10, "processed at deadline time")
	_check_eq(log[0]["clock"], 10, "clock equals deadline inside handler")


func _test_batch_independence() -> void:
	var steps_single: Array = [10]
	var steps_per_tick: Array = []
	for i in range(10):
		steps_per_tick.append(1)
	var steps_split: Array = [4, 6]

	var single: Dictionary = _build_scenario(steps_single)
	var per_tick: Dictionary = _build_scenario(steps_per_tick)
	var split: Dictionary = _build_scenario(steps_split)

	_check_eq(single["tick"], 10, "single batch reaches target tick")
	_check_eq(str(per_tick), str(single), "per-tick batch equals single batch")
	_check_eq(str(split), str(single), "split batch equals single batch")


func _test_same_time_order() -> void:
	var first_run: Array = _same_time_ids()
	var second_run: Array = _same_time_ids()
	_check_eq(first_run.size(), 2, "both same-time agents processed")
	_check_eq(str(first_run), str(second_run), "same-time order is stable")
	if first_run.size() == 2:
		_check(first_run[0][0] < first_run[1][0], "same-time order follows creation/seq")
		_check(first_run[0][2] < first_run[1][2], "same-time seq increases")


func _test_no_double_processing_and_next_open() -> void:
	var runtime = RuntimeScript.new(KernelScript.new(5))
	var id: int = runtime.create_agent()
	var token: int = runtime.set_deadline(id, 5)
	runtime.advance_to(5)
	_check_eq(runtime.processed_count(), 1, "first appointment processed")

	runtime.kernel().schedule_event(
		5,
		RuntimeScript.EVENT_KIND,
		{"id": id, "token": token, "activity_code": RuntimeScript.ACTIVITY_DUE}
	)
	runtime.advance_to(6)
	_check_eq(runtime.processed_count(), 1, "finished appointment not processed twice")

	runtime.set_deadline(id, 10)
	_check_eq(runtime.store().get_next_deadline(id), 10, "next appointment remains open")
	_check_eq(runtime.processed_count(), 1, "next appointment not processed early")

	runtime.advance_to(10)
	_check_eq(runtime.processed_count(), 2, "next appointment processed at its time")
	_check_eq(runtime.store().get_next_deadline(id), StoreScript.NO_DEADLINE, "next deadline cleared")


func _test_no_rng_consumption() -> void:
	var runtime = RuntimeScript.new(KernelScript.new(321))
	var before: Dictionary = runtime.kernel().rng_streams().get_state()
	var id: int = runtime.create_agent()
	runtime.set_deadline(id, 3)
	runtime.advance_to(3)
	runtime.set_deadline(id, 6)
	runtime.advance_to(6)
	var after: Dictionary = runtime.kernel().rng_streams().get_state()

	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _build_scenario(steps: Array) -> Dictionary:
	var runtime = RuntimeScript.new(KernelScript.new(4242))
	var a: int = runtime.create_agent({"name": "a"})
	var b: int = runtime.create_agent({"name": "b"})
	var c: int = runtime.create_agent({"name": "c"})
	runtime.set_deadline(a, 2)
	runtime.set_deadline(b, 5)
	runtime.set_deadline(c, 5)
	for step in steps:
		runtime.advance_ticks(int(step))
	return {
		"tick": runtime.kernel().tick_index(),
		"log": runtime.get_processed_log(),
		"state": _state_of(runtime, [a, b, c]),
	}


func _same_time_ids() -> Array:
	var runtime = RuntimeScript.new(KernelScript.new(7))
	var a: int = runtime.create_agent()
	var b: int = runtime.create_agent()
	runtime.set_deadline(a, 5)
	runtime.set_deadline(b, 5)
	runtime.advance_to(5)
	var result: Array = []
	for entry in runtime.get_processed_log():
		result.append([int(entry["id"]), int(entry["time"]), int(entry["seq"])])
	return result


func _state_of(runtime, ids: Array) -> Array:
	var state: Array = []
	for id in ids:
		state.append([
			int(id),
			runtime.store().is_alive(id),
			int(runtime.store().get_activity(id)),
			int(runtime.store().get_next_deadline(id)),
		])
	return state
