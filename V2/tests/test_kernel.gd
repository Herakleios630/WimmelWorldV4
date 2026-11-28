extends Node


const ClockScript = preload("res://src/kernel/sim_clock.gd")
const SchedulerScript = preload("res://src/kernel/event_scheduler.gd")
const RngStreamsScript = preload("res://src/kernel/rng_streams.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_clock()
	_test_scheduler()
	_test_rng()
	_test_kernel_determinism()
	_test_snapshot_restore()
	_test_unknown_events()

	if _failures.is_empty():
		print("V2_KERNEL_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_KERNEL_TESTS_FAILED: " + failure)
		print("V2_KERNEL_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _stringify(value: Variant) -> String:
	return str(value)


func _test_clock() -> void:
	var clock = ClockScript.new()
	_check_eq(clock.tick_index(), 0, "clock starts at 0")
	clock.advance_ticks(1)
	_check_eq(clock.tick_index(), 1, "clock advances by 1")
	clock.advance_ticks(10)
	_check_eq(clock.tick_index(), 11, "clock advances by 10")
	clock.advance_ticks(100)
	_check_eq(clock.tick_index(), 111, "clock advances by 100")

	var batch_single = ClockScript.new()
	batch_single.advance_ticks(111)
	var batch_each = ClockScript.new()
	for i in range(111):
		batch_each.advance_ticks(1)
	var batch_split = ClockScript.new()
	batch_split.advance_ticks(50)
	batch_split.advance_ticks(61)
	_check_eq(batch_single.tick_index(), 111, "single batch clock")
	_check_eq(batch_each.tick_index(), 111, "per-tick batch clock")
	_check_eq(batch_split.tick_index(), 111, "split batch clock")

	var restored = ClockScript.new()
	restored.set_state(clock.get_state())
	_check_eq(restored.tick_index(), 111, "clock state restore")


func _test_scheduler() -> void:
	var sched = SchedulerScript.new()
	var seq_first = sched.schedule(5, "same_a")
	var seq_second = sched.schedule(5, "same_b")
	var seq_third = sched.schedule(5, "same_c")
	var seq_later = sched.schedule(9, "later")
	_check(seq_first < seq_second, "seq increases for first pair")
	_check(seq_second < seq_third, "seq increases for second pair")
	_check(seq_third < seq_later, "seq increases for later event")
	_check_eq(sched.size(), 4, "scheduler size after schedule")
	_check_eq(sched.peek()["kind"], "same_a", "peek returns lowest (time, seq)")

	var first = sched.pop()
	_check(first != null, "first pop returns an event")
	if first != null:
		_check_eq(first["kind"], "same_a", "same time pops by seq first")
		_check_eq(first["seq"], seq_first, "first event keeps seq")
	var second = sched.pop()
	_check(second != null, "second pop returns an event")
	if second != null:
		_check_eq(second["kind"], "same_b", "same time pops by seq second")
	var third = sched.pop()
	_check(third != null, "third pop returns an event")
	if third != null:
		_check_eq(third["kind"], "same_c", "same time pops by seq third")
	var fourth = sched.pop()
	_check(fourth != null, "fourth pop returns an event")
	if fourth != null:
		_check_eq(fourth["kind"], "later", "later time pops last")
	_check_eq(sched.size(), 0, "scheduler empty after all pops")
	_check(sched.pop() == null, "pop on empty returns null")
	_check(sched.peek() == null, "peek on empty returns null")

	var original = SchedulerScript.new()
	original.schedule(3, "x", {"value": 7})
	original.schedule(3, "y", {"value": 8})
	original.schedule(6, "z")
	var state = original.get_state()
	var restored = SchedulerScript.new()
	restored.set_state(state)
	_check_eq(restored.size(), 3, "restored scheduler size")
	var restored_first = restored.pop()
	var restored_second = restored.pop()
	var restored_third = restored.pop()
	_check(restored_first != null, "restored first event present")
	if restored_first != null:
		_check_eq(restored_first["kind"], "x", "restored first kind")
		_check_eq(restored_first["data"]["value"], 7, "restored first data")
	_check(restored_second != null, "restored second event present")
	if restored_second != null:
		_check_eq(restored_second["kind"], "y", "restored second kind")
	_check(restored_third != null, "restored third event present")
	if restored_third != null:
		_check_eq(restored_third["kind"], "z", "restored third kind")
	_check_eq(restored.schedule(7, "w"), 3, "next_seq survives restore")

	var cleared = SchedulerScript.new()
	cleared.schedule(1, "a")
	cleared.clear()
	_check_eq(cleared.size(), 0, "clear removes events")
	_check_eq(cleared.schedule(1, "b"), 0, "clear resets next_seq")


func _test_rng() -> void:
	var rng_a = RngStreamsScript.new()
	var rng_b = RngStreamsScript.new()
	rng_a.set_seed(123456)
	rng_b.set_seed(123456)
	var same_sequences = true
	for stream_name in ["world", "agents", "economy"]:
		for i in range(8):
			if rng_a.get_stream(stream_name).randi() != rng_b.get_stream(stream_name).randi():
				same_sequences = false
	_check(same_sequences, "same seed yields identical stream sequences")

	var rng_reference = RngStreamsScript.new()
	rng_reference.set_seed(77)
	var agents_expected: Array = []
	for i in range(8):
		agents_expected.append(rng_reference.get_stream("agents").randi())

	var rng_mixed = RngStreamsScript.new()
	rng_mixed.set_seed(77)
	for i in range(25):
		rng_mixed.get_stream("world").randi()
	for i in range(13):
		rng_mixed.get_stream("economy").randi()
	var agents_actual: Array = []
	for i in range(8):
		agents_actual.append(rng_mixed.get_stream("agents").randi())
	_check_eq(agents_actual, agents_expected, "consuming world/economy leaves agents stream unchanged")

	var rng_state = RngStreamsScript.new()
	rng_state.set_seed(99)
	rng_state.get_stream("world").randi()
	var state = rng_state.get_state()
	var expected_next: Array = []
	for i in range(5):
		expected_next.append(rng_state.get_stream("economy").randi())
	rng_state.set_state(state)
	var actual_next: Array = []
	for i in range(5):
		actual_next.append(rng_state.get_stream("economy").randi())
	_check_eq(actual_next, expected_next, "rng state restore reproduces sequence")


func _test_kernel_determinism() -> void:
	var log_single: Array = []
	var kernel_single = KernelScript.new(4242)
	_add_recording_handlers(kernel_single, log_single)
	_schedule_determinism_events(kernel_single)
	var processed_single: int = kernel_single.advance_ticks(10)
	_check_eq(processed_single, 4, "single advance processes four events")
	_check_eq(kernel_single.tick_index(), 10, "single advance clock")
	_check_eq(kernel_single.scheduler().size(), 1, "single advance keeps future event")

	var log_batched: Array = []
	var kernel_batched = KernelScript.new(4242)
	_add_recording_handlers(kernel_batched, log_batched)
	_schedule_determinism_events(kernel_batched)
	var processed_batched: int = 0
	processed_batched += kernel_batched.advance_to(3)
	processed_batched += kernel_batched.advance_to(7)
	processed_batched += kernel_batched.advance_to(10)
	_check_eq(processed_batched, 4, "batched advances process four events")
	_check_eq(kernel_batched.tick_index(), 10, "batched advance clock")
	_check_eq(kernel_batched.scheduler().size(), 1, "batched advance keeps future event")

	var log_per_tick: Array = []
	var kernel_per_tick = KernelScript.new(4242)
	_add_recording_handlers(kernel_per_tick, log_per_tick)
	_schedule_determinism_events(kernel_per_tick)
	var processed_per_tick: int = 0
	for i in range(10):
		processed_per_tick += kernel_per_tick.advance_ticks(1)
	_check_eq(processed_per_tick, 4, "per-tick advances process four events")
	_check_eq(kernel_per_tick.tick_index(), 10, "per-tick advance clock")

	_check_eq(_stringify(log_batched), _stringify(log_single), "batched history equals single history")
	_check_eq(_stringify(log_per_tick), _stringify(log_single), "per-tick history equals single history")

	var log_future: Array = []
	var kernel_future = KernelScript.new(4242)
	_add_recording_handlers(kernel_future, log_future)
	_schedule_determinism_events(kernel_future)
	kernel_future.advance_to(6)
	_check_eq(log_future.size(), 3, "events up to target 6 processed")
	_check_eq(kernel_future.scheduler().size(), 2, "events after target 6 remain")
	_check_eq(kernel_future.tick_index(), 6, "advance_to target clock")
	kernel_future.advance_to(10)
	_check_eq(log_future.size(), 4, "advance to target 10 processes next event")
	_check_eq(kernel_future.scheduler().size(), 1, "event after target 10 remains")
	_check_eq(log_future[3][2], "b", "processed event kind at target 10")


func _test_snapshot_restore() -> void:
	var log_original: Array = []
	var kernel = KernelScript.new(2026)
	_add_recording_handlers(kernel, log_original)
	_schedule_determinism_events(kernel)
	kernel.advance_to(4)
	var log_prefix_count: int = log_original.size()
	var snapshot = kernel.get_snapshot()
	kernel.advance_to(10)
	var expected_suffix: Array = log_original.slice(log_prefix_count)
	_check_eq(log_prefix_count, 2, "prefix processed before snapshot")

	var log_restored: Array = []
	var restored = KernelScript.new(1)
	_add_recording_handlers(restored, log_restored)
	var accepted: bool = restored.restore_snapshot(snapshot)
	_check(accepted, "snapshot restore accepted")
	_check_eq(restored.tick_index(), 4, "restored clock")
	_check_eq(restored.scheduler().size(), 3, "restored scheduler size")
	restored.advance_to(10)
	_check_eq(restored.tick_index(), 10, "restored clock continues")
	_check_eq(restored.scheduler().size(), 1, "restored future event remains")
	_check_eq(_stringify(log_restored), _stringify(expected_suffix), "same processing after restore")
	_check_eq(
		restored.rng_streams().get_stream("agents").randi(),
		kernel.rng_streams().get_stream("agents").randi(),
		"rng continues identically after restore"
	)


func _test_unknown_events() -> void:
	var called: Array = []
	var kernel = KernelScript.new(5)
	var handler = func(event):
		called.append(event["seq"])
	kernel.add_handler("known", handler)
	kernel.schedule_event(1, "unknown", {"value": 1})
	kernel.schedule_event(1, "known", {"value": 2})
	var processed: int = kernel.advance_to(1)
	_check_eq(processed, 2, "unknown event is consumed")
	_check_eq(called.size(), 1, "only known handler is called")
	_check_eq(kernel.tick_index(), 1, "unknown event leaves clock at target")


func _add_recording_handlers(kernel, log: Array) -> void:
	var clock = kernel.clock()
	var rng = kernel.rng_streams()
	var handler_a = func(event):
		log.append(_record_event(clock, rng, event))
	var handler_b = func(event):
		log.append(_record_event(clock, rng, event))
	kernel.add_handler("a", handler_a)
	kernel.add_handler("b", handler_b)


func _record_event(clock, rng, event: Dictionary) -> Array:
	return [
		int(event["time"]),
		int(event["seq"]),
		String(event["kind"]),
		clock.tick_index(),
		rng.get_stream("agents").randi(),
	]


func _schedule_determinism_events(kernel) -> void:
	kernel.schedule_event(2, "a", {"id": 1})
	kernel.schedule_event(2, "b", {"id": 2})
	kernel.schedule_event(5, "a", {"id": 3})
	kernel.schedule_event(8, "b", {"id": 4})
	kernel.schedule_event(12, "a", {"id": 5})
