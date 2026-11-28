extends Node


const WorkAccountScript = preload("res://src/economy/work_account.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_intervals()
	_test_pending_once()
	_test_rotation()
	_test_flush_until()
	_test_no_double_booking()
	_test_save_load()
	_test_remove_and_cursor()
	_test_order_is_not_dictionary_order()
	_test_custom_term_ticks()

	if _failures.is_empty():
		print("V2_WORK_ACCOUNT_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WORK_ACCOUNT_TESTS_FAILED: " + failure)
		print("V2_WORK_ACCOUNT_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _summary(contributions: Array) -> Array:
	var out: Array = []
	for contribution in contributions:
		out.append([
			int(contribution["id"]),
			int(contribution["start"]),
			int(contribution["end"]),
		])
	return out


func _ids(contributions: Array) -> Array:
	var out: Array = []
	for contribution in contributions:
		out.append(int(contribution["id"]))
	return out


func _test_intervals() -> void:
	var account = WorkAccountScript.new()
	_check(account.enter(10, 0), "participant 10 enters")
	_check(account.enter(20, 5), "participant 20 enters")
	_check(account.enter(30, 10), "participant 30 enters")
	_check(account.exit(20, 25), "participant 20 exits")
	_check_eq(account.get_order(), [10, 20, 30], "order keeps entry sequence")

	var term_30: Array = account.materialize(30)
	_check_eq(
		_summary(term_30),
		[[20, 5, 25], [10, 0, 30], [30, 10, 30]],
		"term 30 pays pending 20 first, then active intervals"
	)
	_check_eq(account.get_cursor_id(), 20, "cursor follows first active participant")
	_check_eq(account.get_last_term(), 30, "last term advances")

	var term_60: Array = account.materialize(60)
	_check_eq(
		_summary(term_60),
		[[30, 30, 60], [10, 30, 60]],
		"term 60 continues individual open intervals in rotation"
	)


func _test_pending_once() -> void:
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	account.enter(2, 0)
	account.exit(1, 10)

	var term_30: Array = account.materialize(30)
	_check_eq(
		_summary(term_30),
		[[1, 0, 10], [2, 0, 30]],
		"exit secures open interval as pending for next term"
	)
	_check_eq(account.get_pending_contributions().size(), 0, "pending is drained")

	var term_60: Array = account.materialize(60)
	_check_eq(
		_summary(term_60),
		[[2, 30, 60]],
		"pending is materialized exactly once"
	)

	var reentered = WorkAccountScript.new()
	reentered.enter(1, 0)
	reentered.enter(2, 0)
	reentered.exit(1, 10)
	reentered.enter(1, 15)
	var reentered_term: Array = reentered.materialize(30)
	_check_eq(
		_summary(reentered_term),
		[[1, 0, 10], [1, 15, 30], [2, 0, 30]],
		"re-entry opens a separate interval without merging pending"
	)


func _test_rotation() -> void:
	var account = WorkAccountScript.new()
	account.enter(7, 0)
	account.enter(3, 0)
	account.enter(9, 0)

	var term_30: Array = account.materialize(30)
	_check_eq(_ids(term_30), [7, 3, 9], "first term follows ground order")
	_check_eq(account.get_cursor_id(), 3, "cursor is the next rotation start")
	_check(_ids(term_30) != [3, 7, 9], "result is not sorted by id")

	var term_60: Array = account.materialize(60)
	_check_eq(_ids(term_60), [3, 9, 7], "second term rotates first position")
	_check_eq(account.get_cursor_id(), 9, "cursor advances by id")

	var term_90: Array = account.materialize(90)
	_check_eq(_ids(term_90), [9, 7, 3], "third term rotates again")
	_check_eq(account.get_cursor_id(), 7, "cursor wraps in stable order")

	var term_120: Array = account.materialize(120)
	_check_eq(_ids(term_120), [7, 3, 9], "rotation wraps without permanent advantage")

	var firsts: Array = []
	for term in [term_30, term_60, term_90]:
		firsts.append(int((term as Array)[0]["id"]))
	_check_eq(firsts, [7, 3, 9], "every participant becomes first across terms")


func _test_flush_until() -> void:
	var account = WorkAccountScript.new()
	account.enter(1, 0)

	_check_eq(account.flush_until(29), [], "no term due before 30")
	_check(not account.due_check(29), "due_check false before 30")
	_check(account.due_check(30), "due_check true at 30")
	_check_eq(
		_summary(account.flush_until(30)),
		[[1, 0, 30]],
		"flush materializes the due term"
	)
	_check(not account.due_check(30), "due_check false after flushing 30")
	_check_eq(account.flush_until(59), [], "no future contribution at 59")
	_check_eq(
		_summary(account.flush_until(75)),
		[[1, 30, 60]],
		"flush at 75 materializes only term 60"
	)
	_check_eq(account.flush_until(89), [], "no term due at 89")
	_check_eq(
		_summary(account.flush_until(90)),
		[[1, 60, 90]],
		"flush at 90 materializes term 90"
	)
	_check_eq(account.get_last_term(), 90, "last term tracks flushed term")


func _test_no_double_booking() -> void:
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	_check_eq(
		_summary(account.materialize(30)),
		[[1, 0, 30]],
		"first materialization books the interval"
	)
	_check_eq(account.materialize(30), [], "second materialization at same term is empty")
	_check_eq(account.flush_until(30), [], "flush after materialize books nothing")
	_check_eq(
		_summary(account.materialize(60)),
		[[1, 30, 60]],
		"open interval continues without overlap"
	)


func _test_save_load() -> void:
	var account = WorkAccountScript.new()
	account.enter(5, 0)
	account.enter(2, 0)
	account.enter(8, 0)
	account.exit(2, 10)
	account.materialize(30)
	account.enter(2, 40)
	account.exit(8, 45)

	var state: Dictionary = account.get_state()
	_check_eq(state["version"], WorkAccountScript.VERSION, "state carries version")
	_check_eq(state["order"], [5, 2, 8], "state keeps stable order")
	_check_eq(state["cursor_id"], 2, "state keeps cursor id")
	_check_eq(state["last_term"], 30, "state keeps last term")
	_check_eq(
		state["active"],
		[[5, 30], [2, 40]],
		"state serializes open intervals in order"
	)
	_check_eq(
		_summary(state["pending"]),
		[[8, 30, 45]],
		"state keeps pending interval"
	)

	var restored = WorkAccountScript.new()
	_check(restored.set_state(state), "state restore accepted")
	_check_eq(str(restored.get_state()), str(state), "restored state round-trips")

	var expected_original: Array = account.materialize(60)
	var expected_restored: Array = restored.materialize(60)
	_check_eq(
		_summary(expected_original),
		[[8, 30, 45], [2, 40, 60], [5, 30, 60]],
		"original continues with pending and rotation"
	)
	_check_eq(
		_summary(expected_restored),
		_summary(expected_original),
		"restored account continues identically"
	)
	_check_eq(
		restored.get_cursor_id(),
		account.get_cursor_id(),
		"restored cursor continues identically"
	)


func _test_remove_and_cursor() -> void:
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	account.enter(2, 0)
	account.enter(3, 0)
	account.materialize(30)
	_check_eq(account.get_cursor_id(), 2, "cursor points at second participant")
	_check(account.remove(2, 45), "remove participant 2")
	_check_eq(account.get_order(), [1, 3], "remove drops participant from order")
	_check_eq(account.get_cursor_id(), 3, "removed cursor moves to successor")
	_check_eq(
		_summary(account.get_pending_contributions()),
		[[2, 30, 45]],
		"remove secures the open interval as pending"
	)
	_check_eq(
		_summary(account.materialize(60)),
		[[2, 30, 45], [3, 30, 60], [1, 30, 60]],
		"removed participant is still paid once at the next term"
	)


func _test_order_is_not_dictionary_order() -> void:
	var account = WorkAccountScript.new()
	account.enter(30, 0)
	account.enter(10, 0)
	account.enter(20, 0)
	_check_eq(account.get_order(), [30, 10, 20], "ground order is entry order")
	var term: Array = account.materialize(30)
	_check_eq(_ids(term), [30, 10, 20], "result follows order array, not id order")
	_check_eq(
		account.get_state()["order"],
		[30, 10, 20],
		"serialized order is entry order"
	)

	var restored = WorkAccountScript.new()
	restored.set_state(account.get_state())
	var restored_term: Array = restored.materialize(60)
	_check_eq(
		_ids(restored_term),
		[10, 20, 30],
		"restored rotation continues from cursor, not dictionary order"
	)

	var reentered = WorkAccountScript.new()
	reentered.enter(1, 0)
	reentered.enter(2, 0)
	reentered.enter(3, 0)
	reentered.exit(2, 10)
	reentered.enter(2, 15)
	_check_eq(
		reentered.get_order(),
		[1, 2, 3],
		"re-entry keeps the stable ground order"
	)
	_check_eq(
		_summary(reentered.materialize(30)),
		[[2, 0, 10], [1, 0, 30], [2, 15, 30], [3, 0, 30]],
		"rotation follows order array even when active insertion order differs"
	)


func _test_custom_term_ticks() -> void:
	var account = WorkAccountScript.new(3600)
	_check_eq(account.get_term_ticks(), 3600, "custom term length is exposed")
	account.enter(10, 0)
	account.enter(20, 0)
	account.enter(30, 1000)
	account.exit(20, 1800)

	_check_eq(account.flush_until(3599), [], "no custom term is due before 3600")
	_check(account.due_check(3600), "custom term is due at 3600")
	_check_eq(
		_summary(account.materialize(3600)),
		[[20, 0, 1800], [10, 0, 3600], [30, 1000, 3600]],
		"custom term materializes pending first, then active rotation"
	)
	_check_eq(account.get_cursor_id(), 20, "custom term rotation cursor")
	_check_eq(account.get_last_term(), 3600, "custom term advances last term")

	_check_eq(
		_summary(account.materialize(7200)),
		[[30, 3600, 7200], [10, 3600, 7200]],
		"custom term continues the rotation over the stable order"
	)
	_check_eq(account.get_cursor_id(), 10, "custom term cursor advances")

	var state: Dictionary = account.get_state()
	_check_eq(state["term_ticks"], 3600, "state carries the custom term length")
	var restored = WorkAccountScript.new()
	_check(restored.set_state(state), "custom term state restore accepted")
	_check_eq(
		restored.get_term_ticks(),
		3600,
		"restore applies the saved custom term length"
	)
	_check_eq(
		_summary(restored.materialize(10800)),
		_summary(account.materialize(10800)),
		"restored custom term continues identically"
	)
	_check_eq(
		restored.get_cursor_id(),
		account.get_cursor_id(),
		"restored custom term keeps the cursor"
	)

	var legacy_source = WorkAccountScript.new(3600)
	legacy_source.enter(1, 0)
	var legacy_state: Dictionary = legacy_source.get_state()
	legacy_state["version"] = 1
	legacy_state.erase("term_ticks")
	var legacy = WorkAccountScript.new()
	_check(legacy.set_state(legacy_state), "legacy state without term_ticks restores")
	_check_eq(legacy.get_term_ticks(), 30, "legacy state falls back to default 30")
	_check_eq(legacy.next_term_time(), 30, "legacy state schedules at 30")
	_check_eq(
		_summary(legacy.materialize(30)),
		[[1, 0, 30]],
		"legacy state materializes at the default term length"
	)
