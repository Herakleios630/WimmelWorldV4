extends Node

const SessionScript = preload("res://src/runtime/cohort_mode_session.gd")

const SAVE_PATH: String = "user://v2_cohort_mode_session_test.save"
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


class FakeDetail extends RefCounted:
	var ids: Array[int] = [1, 2, 3]
	var kernel_instance

	func _init() -> void:
		kernel_instance = KernelScript.new()

	func agent_ids() -> Array[int]:
		return ids

	func settlement_for(_id: int) -> String:
		return "north"

	func job_for(id: int) -> String:
		return "farmer" if id <= 2 else "woodcutter"

	func field_grain_stock() -> Dictionary:
		return {"north": 100}

	func field_counts_by_settlement() -> Dictionary:
		return {"north": 1}

	func herd_counts_by_settlement() -> Dictionary:
		return {"north": 0}

	func ticks_per_day() -> int:
		return 10

	func kernel():
		return kernel_instance


func _ready() -> void:
	_test_enter_and_advance()
	_test_high_speed_frame_accumulation()
	_test_state_roundtrip()
	if _failures.is_empty():
		print("V2_COHORT_MODE_SESSION_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_COHORT_MODE_SESSION_TESTS_FAILED: " + failure)
		print("V2_COHORT_MODE_SESSION_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _test_enter_and_advance() -> void:
	var detail = FakeDetail.new()
	var session = SessionScript.new(detail)
	_check(session.enter_cohort_mode(6), "cohort mode starts")
	_check_eq(session.mode(), "cohort", "session reports cohort mode")
	_check(not session.render_agents(), "cohort session hides agents")
	_check_eq(session.cohort().population("north"), 3, "cohort population is aggregated")
	_check_eq(session.cohort().food_stock("north"), 100, "cohort food stock is seeded")
	_check_eq(session.advance_to(20), 2, "cohort mode advances two days")
	_check_eq(session.cohort().last_day(), 2, "cohort day is tracked")
	_check_eq(session.get_state()["tick"], 20, "session tick is the completed day boundary")
	_check(not session.exit_cohort_mode(), "detail reconstruction is explicitly blocked")


func _test_high_speed_frame_accumulation() -> void:
	var detail = FakeDetail.new()
	var session = SessionScript.new(detail)
	_check(session.enter_cohort_mode(7), "high-speed cohort starts")
	for _frame in range(60):
		session.advance_wall_micros(16666)
	_check(
		session.current_day() >= 2,
		"sub-day wall frames accumulate into a cohort day"
	)


func _test_state_roundtrip() -> void:
	var detail = FakeDetail.new()
	var session = SessionScript.new(detail)
	_check(session.enter_cohort_mode(7), "state cohort mode starts")
	session.advance_to(30)
	var state: Dictionary = session.get_state()
	var restored = SessionScript.new(detail)
	_check(restored.set_state(state, detail), "session state restores")
	_check_eq(restored.get_state(), state, "session state roundtrips")
	_check_eq(restored.mode(), "cohort", "restored mode is cohort")
	_check_eq(restored.cohort().last_day(), 3, "restored cohort day")
	_check(not restored.set_state({"mode": "invalid", "cohort": {}}, detail), "invalid mode rejected")
	_check(session.save_to_file(SAVE_PATH), "session saves to file")
	var loaded = SessionScript.new(detail)
	_check(loaded.load_from_file(SAVE_PATH, detail), "session loads from file")
	_check_eq(loaded.get_state()["mode"], "cohort", "saved session keeps cohort mode")
