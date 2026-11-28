extends Node

const ControllerScript = preload("res://src/runtime/simulation_speed_controller.gd")

var _failures: Array[String] = []


class FakeRuntime extends RefCounted:
	var ticks: int = 0

	func advance_ticks(count: int) -> int:
		ticks += count
		return count


func _ready() -> void:
	_test_level_mapping()
	_test_fractional_accumulator()
	_test_pause_and_cohort()
	_test_state_roundtrip()
	if _failures.is_empty():
		print("V2_SIMULATION_SPEED_CONTROLLER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SIMULATION_SPEED_CONTROLLER_TESTS_FAILED: " + failure)
		print("V2_SIMULATION_SPEED_CONTROLLER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _test_level_mapping() -> void:
	var fake = FakeRuntime.new()
	var controller = ControllerScript.new(fake, 3)
	_check_eq(controller.advance_wall_micros(1000000), 72, "speed 3 yields 72 ticks/s")
	_check_eq(fake.ticks, 72, "runtime receives 72 ticks")
	_check_eq(controller.mode(), "detail", "speed 3 is detail mode")
	_check(controller.render_agents(), "detail renders agents")


func _test_fractional_accumulator() -> void:
	var fake = FakeRuntime.new()
	var controller = ControllerScript.new(fake, 1)
	_check_eq(controller.advance_wall_micros(500000), 0, "half second stays pending")
	_check_eq(controller.pending_micros(), 500000, "half second is retained")
	_check_eq(controller.advance_wall_micros(500000), 1, "second half completes one tick")
	_check_eq(controller.pending_micros(), 0, "remainder is cleared")


func _test_pause_and_cohort() -> void:
	var fake = FakeRuntime.new()
	var paused = ControllerScript.new(fake, 0)
	_check_eq(paused.advance_wall_micros(1000000), 0, "pause advances no ticks")
	var cohort = ControllerScript.new(fake, 7)
	_check_eq(cohort.mode(), "cohort", "speed 7 is cohort")
	_check(not cohort.render_agents(), "cohort does not render agents")
	_check(not cohort.render_agent_details(), "cohort does not render agent details")
	_check_eq(cohort.advance_wall_micros(1000000), 105120, "super speed maps one year in five minutes")


func _test_state_roundtrip() -> void:
	var fake = FakeRuntime.new()
	var controller = ControllerScript.new(fake, 2)
	controller.advance_wall_micros(250000)
	var state: Dictionary = controller.get_state()
	var restored = ControllerScript.new(fake, 1)
	_check(restored.set_state(state), "speed controller state restores")
	_check_eq(restored.get_state(), state, "speed controller state roundtrips")
	_check(not restored.set_state({"level": 99, "pending_micros": 0}), "invalid level rejected")
	_check(not restored.set_state({"level": 1, "pending_micros": 1000000}), "invalid remainder rejected")
