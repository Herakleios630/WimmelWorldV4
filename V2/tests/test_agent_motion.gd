extends Node


const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const MotionScript = preload("res://src/agents/agent_motion.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const LARGE_AGENT_COUNT: int = 10000
const BINARY_PROBE_BOUND: int = 12

var _failures: Array[String] = []


func _ready() -> void:
	_test_store_large_hot_path()
	_test_store_hot_fields_and_stable_slot()
	_test_position_endpoints_and_middle()
	_test_binary_search_over_many_segments()
	_test_batch_independence()
	_test_two_agents_same_time_different_paths()
	_test_no_rng_consumption()

	if _failures.is_empty():
		print("V2_AGENT_MOTION_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_AGENT_MOTION_TESTS_FAILED: " + failure)
		print("V2_AGENT_MOTION_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_vec_exact(actual: Vector2, expected: Vector2, message: String) -> void:
	if actual != expected:
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _check_vec_near(actual: Vector2, expected: Vector2, message: String) -> void:
	if not actual.is_equal_approx(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_store_large_hot_path() -> void:
	# Bare agents never allocate a per-agent metadata dictionary. This keeps the
	# 10k create/read loop free of Dictionary objects in the hot path. This is a
	# structural check, not a performance claim.
	var store = StateStoreScript.new()
	var ids: Array[int] = []
	for i in range(LARGE_AGENT_COUNT):
		ids.append(store.create_agent_bare())
	_check_eq(store.count_alive(), LARGE_AGENT_COUNT, "10k agents alive")
	_check_eq(store.cold_metadata_count(), 0, "bare 10k agents allocate no metadata dictionaries")
	_check_eq(ids.size(), LARGE_AGENT_COUNT, "10k ids recorded")

	for i in range(LARGE_AGENT_COUNT):
		var id: int = ids[i]
		var slot: int = store.get_slot(id)
		if slot != i:
			_check(false, "stable slot for agent %d (actual=%d expected=%d)" % [id, slot, i])
			break
		store.set_position(id, Vector2(float(i % 97), float(i) / 97.0))
		store.set_hunger(id, float(i % 11))
		store.set_energy(id, float(i % 13))

	for i in range(LARGE_AGENT_COUNT):
		var id: int = ids[i]
		var expected_position: Vector2 = Vector2(float(i % 97), float(i) / 97.0)
		if store.get_position(id) != expected_position:
			_check(false, "position read back for agent %d" % id)
			break
		if store.get_hunger(id) != float(i % 11):
			_check(false, "hunger read back for agent %d" % id)
			break
		if store.get_energy(id) != float(i % 13):
			_check(false, "energy read back for agent %d" % id)
			break
	_check_eq(store.get_slot(ids[0]), 0, "first slot stable")
	_check_eq(store.get_slot(ids[LARGE_AGENT_COUNT - 1]), LARGE_AGENT_COUNT - 1, "last slot stable")


func _test_store_hot_fields_and_stable_slot() -> void:
	var store = StateStoreScript.new()
	var a: int = store.create_agent({"name": "a"})
	var b: int = store.create_agent_bare()
	var c: int = store.create_agent_bare()
	_check_eq(store.get_slot(a), 0, "agent a slot")
	_check_eq(store.get_slot(b), 1, "agent b slot")
	_check_eq(store.get_slot(c), 2, "agent c slot")
	_check_eq(store.cold_metadata_count(), 1, "only named agent has cold metadata")
	_check_vec_exact(store.get_position(a), Vector2.ZERO, "initial position")
	_check_eq(store.get_hunger(a), StateStoreScript.INITIAL_HUNGER, "initial hunger")
	_check_eq(store.get_energy(a), StateStoreScript.INITIAL_ENERGY, "initial energy")

	store.set_position(b, Vector2(3.5, -2.0))
	store.set_hunger(b, 0.75)
	store.set_energy(b, 0.25)
	store.set_activity(b, 4)
	store.set_next_deadline(b, 91)
	_check_vec_exact(store.get_position(b), Vector2(3.5, -2.0), "hot position read back")
	_check_eq(store.get_hunger(b), 0.75, "hot hunger read back")
	_check_eq(store.get_energy(b), 0.25, "hot energy read back")
	_check_eq(store.get_activity(b), 4, "hot activity read back")
	_check_eq(store.get_next_deadline(b), 91, "hot deadline read back")

	store.remove_agent(b)
	_check_eq(store.get_slot(a), 0, "slot of a stable after removal")
	_check_eq(store.get_slot(c), 2, "slot of c stable after removal")
	var d: int = store.create_agent_bare()
	_check_eq(store.get_slot(d), 3, "new agent gets next stable slot")
	_check_eq(store.get_slot(c), 2, "existing slot unchanged by append")


func _test_position_endpoints_and_middle() -> void:
	var points: Array = [Vector2(0, 0), Vector2(10, 0), Vector2(10, 10)]
	var durations: Array = [10, 20]
	var motion = MotionScript.new(points, durations, 100)
	_check(motion.is_valid(), "motion path valid")
	_check_eq(motion.point_count(), 3, "point count")
	_check_eq(motion.segment_count(), 2, "segment count")
	_check_eq(motion.start_time(), 100, "start time")
	_check_eq(motion.end_time(), 130, "end time")
	_check_vec_exact(motion.position_at(50), Vector2(0, 0), "before start is exact start")
	_check_vec_exact(motion.position_at(100), Vector2(0, 0), "start is exact")
	_check_vec_near(motion.position_at(105), Vector2(5, 0), "middle of first segment")
	_check_vec_exact(motion.position_at(110), Vector2(10, 0), "segment boundary is exact point")
	_check_vec_near(motion.position_at(120), Vector2(10, 5), "middle of second segment")
	_check_vec_exact(motion.position_at(130), Vector2(10, 10), "end is exact")
	_check_vec_exact(motion.position_at(999), Vector2(10, 10), "after end is exact end")

	var single = MotionScript.new([Vector2(4, -1)], [], 5)
	_check(single.is_valid(), "single point motion valid")
	_check_vec_exact(single.position_at(0), Vector2(4, -1), "single point before start")
	_check_vec_exact(single.position_at(5), Vector2(4, -1), "single point at start")
	_check_vec_exact(single.position_at(5000), Vector2(4, -1), "single point after end")


func _test_binary_search_over_many_segments() -> void:
	var segment_count: int = 1024
	var points: Array = []
	var durations: Array = []
	for i in range(segment_count + 1):
		points.append(Vector2(float(i), 0.0))
	for i in range(segment_count):
		durations.append(1)
	var motion = MotionScript.new(points, durations, 0)
	_check(motion.is_valid(), "large motion path valid")
	_check_eq(motion.segment_count(), segment_count, "large segment count")
	_check_vec_exact(motion.position_at(512), Vector2(512, 0), "exact boundary in large path")
	_check(
		motion.last_probe_count() <= BINARY_PROBE_BOUND,
		"binary search probes are logarithmic at boundary"
	)
	_check_vec_exact(motion.position_at(513), Vector2(513, 0), "exact value after boundary")
	_check(
		motion.last_probe_count() <= BINARY_PROBE_BOUND,
		"binary search probes are logarithmic after boundary"
	)
	_check_vec_exact(motion.position_at(1023), Vector2(1023, 0), "exact value near end")
	_check(
		motion.last_probe_count() <= BINARY_PROBE_BOUND,
		"binary search probes stay logarithmic near end"
	)


func _test_batch_independence() -> void:
	var points: Array = [Vector2(0, 0), Vector2(30, 0), Vector2(30, 40)]
	var durations: Array = [10, 20]
	var single: Vector2 = _position_at_tick([20], points, durations)
	var per_tick: Vector2 = _position_at_tick(_repeat_steps(1, 20), points, durations)
	var split: Vector2 = _position_at_tick([4, 6, 10], points, durations)
	_check_vec_near(single, Vector2(30, 20), "single batch expected position")
	_check_vec_exact(per_tick, single, "per-tick batch equals single batch")
	_check_vec_exact(split, single, "split batch equals single batch")


func _test_two_agents_same_time_different_paths() -> void:
	var store = StateStoreScript.new()
	var a: int = store.create_agent_bare()
	var b: int = store.create_agent_bare()
	var path_a = MotionScript.new([Vector2(0, 0), Vector2(10, 0)], [10], 0)
	var path_b = MotionScript.new([Vector2(0, 0), Vector2(0, 10)], [10], 0)
	var kernel = KernelScript.new(77)
	kernel.advance_to(5)
	var time: int = kernel.tick_index()
	var position_a: Vector2 = path_a.position_at(time)
	var position_b: Vector2 = path_b.position_at(time)
	store.set_position(a, position_a)
	store.set_position(b, position_b)
	_check_vec_near(position_a, Vector2(5, 0), "agent a follows its own path")
	_check_vec_near(position_b, Vector2(0, 5), "agent b follows its own path")
	_check(position_a != position_b, "same time and different paths yield different positions")
	_check_vec_exact(store.get_position(a), position_a, "agent a store position materialized")
	_check_vec_exact(store.get_position(b), position_b, "agent b store position materialized")


func _test_no_rng_consumption() -> void:
	var kernel = KernelScript.new(987654)
	var before: Dictionary = kernel.rng_streams().get_state()
	var store = StateStoreScript.new()
	var id: int = store.create_agent_bare()
	var motion = MotionScript.new([Vector2(0, 0), Vector2(12, 4)], [12], 0)
	kernel.advance_to(6)
	var position: Vector2 = motion.position_at(kernel.tick_index())
	store.set_position(id, position)
	store.get_position(id)
	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _position_at_tick(steps: Array, points: Array, durations: Array) -> Vector2:
	var kernel = KernelScript.new(2026)
	var motion = MotionScript.new(points, durations, 0)
	for step in steps:
		kernel.advance_ticks(int(step))
	return motion.position_at(kernel.tick_index())


func _repeat_steps(step: int, count: int) -> Array:
	var steps: Array = []
	for i in range(count):
		steps.append(step)
	return steps
