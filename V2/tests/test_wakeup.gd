extends Node


const RegistryScript = preload("res://src/events/wakeup_registry.gd")
const RuntimeScript = preload("res://src/events/wakeup_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_all_sources()
	_test_same_tick_order()
	_test_same_target_current_only()
	_test_stale_events_are_inert()
	_test_new_change_after_processing()
	_test_batch_equivalence()
	_test_no_hidden_side_state()
	_test_registry_serialization()

	if _failures.is_empty():
		print("V2_WAKEUP_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WAKEUP_TESTS_FAILED: " + failure)
		print("V2_WAKEUP_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _summary(log: Array) -> Array:
	var out: Array = []
	for entry in log:
		out.append([
			int(entry["id"]),
			int(entry["version"]),
			int(entry["time"]),
			int(entry["seq"]),
			String(entry.get("source", "")),
		])
	return out


func _test_all_sources() -> void:
	var runtime = RuntimeScript.new()
	var sources: Array = [
		RegistryScript.SOURCE_DANGER,
		RegistryScript.SOURCE_JOB,
		RegistryScript.SOURCE_BUILDING,
		RegistryScript.SOURCE_PATH,
	]
	var ids: Array = [1, 2, 3, 4]
	for i in range(sources.size()):
		runtime.announce(ids[i], sources[i], "source_%s" % sources[i], 1)
	_check_eq(runtime.kernel().scheduler().size(), 4, "four wake-up events scheduled")
	runtime.advance_to(1)
	var accepted = runtime.get_accepted_log()
	_check_eq(accepted.size(), 4, "four wake-ups accepted")
	var seen: Array = []
	for entry in accepted:
		seen.append(String(entry["source"]))
	_check_eq(seen, sources, "all four sources delivered in announce order")
	_check_eq(runtime.ignored_count(), 0, "no wake-up ignored")
	for i in range(ids.size()):
		_check_eq(runtime.get_current_version(ids[i]), 1, "source target %d at version 1" % ids[i])


func _test_same_tick_order() -> void:
	var runtime = RuntimeScript.new()
	var tick: int = 5
	runtime.announce(10, RegistryScript.SOURCE_DANGER, "a", tick)
	runtime.announce(11, RegistryScript.SOURCE_JOB, "b", tick)
	runtime.announce(12, RegistryScript.SOURCE_BUILDING, "c", tick)
	runtime.announce(13, RegistryScript.SOURCE_PATH, "d", tick)
	_check_eq(runtime.kernel().scheduler().size(), 4, "same tick keeps four separate events")
	runtime.advance_to(tick)
	var accepted = runtime.get_accepted_log()
	_check_eq(accepted.size(), 4, "same tick accepts four events")
	var ids: Array = []
	var seqs: Array = []
	for entry in accepted:
		ids.append(int(entry["id"]))
		seqs.append(int(entry["seq"]))
		_check_eq(int(entry["time"]), tick, "same tick event keeps its time")
	_check_eq(ids, [10, 11, 12, 13], "same tick accepted in announce order")
	var strictly_increasing: bool = true
	for i in range(1, seqs.size()):
		if seqs[i] <= seqs[i - 1]:
			strictly_increasing = false
	_check(strictly_increasing, "same tick seq is strictly increasing")


func _test_same_target_current_only() -> void:
	var runtime = RuntimeScript.new()
	var first = runtime.announce(5, RegistryScript.SOURCE_DANGER, "first", 3)
	var second = runtime.announce(5, RegistryScript.SOURCE_JOB, "second", 3)
	_check_eq(runtime.get_current_version(5), 2, "same target version bumps to 2")
	_check(not runtime.is_current(5, int(first["version"])), "older version is not current")
	_check(runtime.is_current(5, int(second["version"])), "newer version is current")
	runtime.advance_to(3)
	var accepted = runtime.get_accepted_log()
	_check_eq(accepted.size(), 1, "only current version accepted")
	if accepted.size() == 1:
		_check_eq(accepted[0]["version"], 2, "accepted version is the current one")
		_check_eq(accepted[0]["source"], RegistryScript.SOURCE_JOB, "accepted source is the newer one")
	var ignored = runtime.get_ignored_log()
	_check_eq(ignored.size(), 1, "older version ignored")
	if ignored.size() == 1:
		_check_eq(ignored[0]["version"], 1, "ignored version is the older one")
		_check_eq(ignored[0]["reason"], "stale", "older version ignored as stale")


func _test_stale_events_are_inert() -> void:
	var runtime = RuntimeScript.new()
	var first = runtime.announce(7, RegistryScript.SOURCE_DANGER, "initial", 2)
	_check_eq(int(first["version"]), 1, "first announced version is 1")
	runtime.advance_to(1)
	runtime.announce(7, RegistryScript.SOURCE_JOB, "newer", 5)
	_check_eq(runtime.get_current_version(7), 2, "newer announcement advances version")
	var state_before: String = str(runtime.registry().get_state())
	var accepted_before: int = runtime.accepted_count()
	runtime.kernel().schedule_event(2, RuntimeScript.EVENT_KIND, {"id": 7})
	runtime.advance_to(2)
	_check_eq(runtime.accepted_count(), accepted_before, "stale/invalid events accept nothing")
	_check_eq(runtime.ignored_count(), 2, "stale and invalid events are logged")
	_check_eq(str(runtime.registry().get_state()), state_before, "ignored events change no registry state")
	_check_eq(runtime.kernel().scheduler().size(), 1, "ignored events schedule no follow-up; newer stays pending")
	runtime.advance_to(5)
	_check_eq(runtime.accepted_count(), 1, "newer version is accepted later")
	var accepted = runtime.get_accepted_log()
	if accepted.size() == 1:
		_check_eq(accepted[0]["version"], 2, "only the newer version was accepted")


func _test_new_change_after_processing() -> void:
	var runtime = RuntimeScript.new()
	runtime.announce(9, RegistryScript.SOURCE_DANGER, "first", 2)
	runtime.advance_to(2)
	_check_eq(runtime.accepted_count(), 1, "first change accepted")
	_check_eq(runtime.get_current_version(9), 1, "target at version 1 after first delivery")
	runtime.announce(9, RegistryScript.SOURCE_JOB, "second", 5)
	_check(runtime.is_current(9, 2), "second change is current immediately")
	runtime.advance_to(5)
	_check_eq(runtime.accepted_count(), 2, "second change delivered after processing")
	var accepted = runtime.get_accepted_log()
	_check_eq(accepted[1]["version"], 2, "second accepted version is 2")
	_check_eq(accepted[1]["time"], 5, "second accepted at its time")
	_check_eq(accepted[1]["source"], RegistryScript.SOURCE_JOB, "second accepted source")


func _build_batch_runtime():
	var runtime = RuntimeScript.new(KernelScript.new(424242))
	runtime.announce(1, RegistryScript.SOURCE_DANGER, "d", 1)
	runtime.announce(2, RegistryScript.SOURCE_JOB, "j1", 2)
	runtime.announce(3, RegistryScript.SOURCE_BUILDING, "b", 2)
	runtime.announce(4, RegistryScript.SOURCE_PATH, "p", 4)
	runtime.announce(5, RegistryScript.SOURCE_JOB, "j2", 6)
	runtime.announce(6, RegistryScript.SOURCE_DANGER, "j3", 6)
	return runtime


func _test_batch_equivalence() -> void:
	var single = _build_batch_runtime()
	single.advance_to(6)

	var per_tick = _build_batch_runtime()
	for i in range(6):
		per_tick.advance_ticks(1)

	var split = _build_batch_runtime()
	split.advance_to(2)
	split.advance_to(3)
	split.advance_to(6)

	_check_eq(single.accepted_count(), 6, "batch single accepts six wake-ups")
	_check_eq(_summary(single.get_accepted_log()), _summary(per_tick.get_accepted_log()), "per-tick batch keeps accepted order")
	_check_eq(_summary(single.get_accepted_log()), _summary(split.get_accepted_log()), "split batch keeps accepted order")
	_check_eq(_summary(single.get_ignored_log()), _summary(per_tick.get_ignored_log()), "per-tick batch keeps ignored order")
	_check_eq(_summary(single.get_ignored_log()), _summary(split.get_ignored_log()), "split batch keeps ignored order")
	_check_eq(str(single.registry().get_state()), str(per_tick.registry().get_state()), "per-tick batch keeps registry state")
	_check_eq(str(single.registry().get_state()), str(split.registry().get_state()), "split batch keeps registry state")


func _test_no_hidden_side_state() -> void:
	var kernel = KernelScript.new(777)
	var runtime = RuntimeScript.new(kernel)
	var rng_before: String = str(kernel.rng_streams().get_state())
	_check_eq(kernel.tick_index(), 0, "clock at zero before announce")
	runtime.announce(1, RegistryScript.SOURCE_DANGER, "d", 3)
	runtime.announce(2, RegistryScript.SOURCE_JOB, "j", 4)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "announce consumes no RNG")
	_check_eq(kernel.tick_index(), 0, "announce does not move the clock")
	_check_eq(kernel.scheduler().size(), 2, "only planned events are scheduled")
	runtime.advance_to(4)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "processing wake-ups consumes no RNG")
	_check_eq(runtime.accepted_count(), 2, "both planned wake-ups accepted")
	_check_eq(kernel.scheduler().size(), 0, "no extra events remain after processing")

	var registry = RegistryScript.new()
	var pure_kernel = KernelScript.new(5)
	var snapshot_before: String = str(pure_kernel.get_snapshot())
	registry.announce(1, RegistryScript.SOURCE_DANGER, "d", 9)
	_check_eq(str(pure_kernel.get_snapshot()), snapshot_before, "registry announce leaves kernel untouched")


func _test_registry_serialization() -> void:
	var registry = RegistryScript.new()
	registry.announce(1, RegistryScript.SOURCE_DANGER, "a", 2)
	registry.announce(1, RegistryScript.SOURCE_JOB, "b", 3)
	registry.announce(2, RegistryScript.SOURCE_PATH, "c", 3)
	var state = registry.get_state()

	var restored = RegistryScript.new()
	restored.set_state(state)
	_check_eq(str(restored.get_state()), str(state), "registry state round-trips deterministically")
	for id in [1, 2]:
		_check_eq(restored.get_current_version(id), registry.get_current_version(id), "restored version for target %d" % id)
		_check(restored.is_current(id, registry.get_current_version(id)), "restored current flag for target %d" % id)
	_check_eq(restored.get_current_version(3), 0, "unknown target stays unversioned")
	_check(not restored.is_current(3, 0), "unknown target has no current version")

	var continued_original = registry.announce(1, RegistryScript.SOURCE_BUILDING, "d", 4)
	var continued_restored = restored.announce(1, RegistryScript.SOURCE_BUILDING, "d", 4)
	_check_eq(str(continued_restored), str(continued_original), "restored registry continues with same next version")

	restored.reset()
	_check_eq(restored.get_current_version(1), 0, "reset clears versions")
	_check(not restored.is_current(1, int(continued_original["version"])), "reset invalidates old versions")
