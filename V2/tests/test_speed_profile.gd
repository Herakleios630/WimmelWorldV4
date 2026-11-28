extends Node

const SpeedProfileScript = preload("res://src/kernel/speed_profile.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_levels()
	_test_modes_and_rendering()
	_test_determinism()
	if _failures.is_empty():
		print("V2_SPEED_PROFILE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SPEED_PROFILE_TESTS_FAILED: " + failure)
		print("V2_SPEED_PROFILE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _test_levels() -> void:
	_check_eq(SpeedProfileScript.level_count(), 10, "ten speed levels")
	_check_eq(SpeedProfileScript.seconds_per_wall_second(0), 0, "pause has zero speed")
	_check_eq(SpeedProfileScript.seconds_per_wall_second(3), 72, "V1 speed 3 is 20 min/day")
	_check_eq(
		SpeedProfileScript.seconds_per_wall_second(7),
		105120,
		"super speed reaches one year in five minutes"
	)


func _test_modes_and_rendering() -> void:
	_check_eq(SpeedProfileScript.mode_for_level(3), "detail", "speed 3 is detail mode")
	_check_eq(SpeedProfileScript.mode_for_level(4), "accelerated", "speed 4 is accelerated")
	_check_eq(SpeedProfileScript.mode_for_level(7), "cohort", "super speed uses cohorts")
	_check(SpeedProfileScript.render_agents(3), "detail renders agents")
	_check(not SpeedProfileScript.render_agents(7), "cohort hides agents")
	_check(SpeedProfileScript.render_agent_details(3), "detail renders agent details")
	_check(not SpeedProfileScript.render_agent_details(4), "accelerated drops agent details")
	_check(SpeedProfileScript.render_animal_details(3), "detail renders animal details")
	_check(not SpeedProfileScript.render_animal_details(7), "cohort hides animal details")


func _test_determinism() -> void:
	var first: Dictionary = SpeedProfileScript.profile(7)
	var second: Dictionary = SpeedProfileScript.profile(7)
	_check_eq(first, second, "speed profile is deterministic")
	_check_eq(SpeedProfileScript.profile(-1).get("level"), 0, "low level clamps to pause")
	_check_eq(SpeedProfileScript.profile(99).get("level"), 9, "high level clamps to max")
