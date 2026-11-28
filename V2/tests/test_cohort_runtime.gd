extends Node

const CohortRuntimeScript = preload("res://src/runtime/cohort_runtime.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_daily_production()
	_test_shortage()
	_test_state_roundtrip()
	if _failures.is_empty():
		print("V2_COHORT_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_COHORT_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_COHORT_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _records() -> Array:
	return [
		{"settlement_id": "north", "job_id": "farmer", "population": 100},
		{"settlement_id": "north", "job_id": "woodcutter", "population": 20},
	]


func _test_daily_production() -> void:
	var runtime = CohortRuntimeScript.new()
	_check(runtime.configure(_records(), {"north": 0}), "daily cohort config is valid")
	var result: Dictionary = runtime.advance_days(365)
	_check_eq(int(result["produced"]), 100 * 6 * 365, "one year of farmer production")
	_check_eq(int(result["consumed"]), 120 * 365, "one year of household demand")
	_check_eq(int(result["shortages"]), 0, "producing settlement has no shortages")
	_check_eq(runtime.population("north"), 121, "births and deaths change population")
	_check_eq(int(result["births"]), 4, "annual births are counted")
	_check_eq(int(result["deaths"]), 3, "annual deaths are counted")
	_check_eq(runtime.workers("north"), 117, "children and unassigned are not workers")
	_check_eq(runtime.last_day(), 365, "last day advances")


func _test_shortage() -> void:
	var runtime = CohortRuntimeScript.new()
	_check(
		runtime.configure(
			[{"settlement_id": "south", "job_id": "unassigned", "population": 10}],
			{"south": 5}
		),
		"shortage cohort config is valid"
	)
	var result: Dictionary = runtime.advance_days(2)
	_check_eq(int(result["shortages"]), 2, "two shortage days")
	_check_eq(runtime.food_stock("south"), 0, "food stock is exhausted")
	_check_eq(runtime.hunger_days("south"), 2, "hunger days are counted")


func _test_state_roundtrip() -> void:
	var runtime = CohortRuntimeScript.new()
	_check(runtime.configure(_records(), {"north": 10}), "state cohort config is valid")
	runtime.advance_days(30)
	var state: Dictionary = runtime.get_state()
	var restored = CohortRuntimeScript.new()
	_check(restored.set_state(state), "cohort state restores")
	_check_eq(restored.get_state(), state, "cohort state roundtrips")
	_check(not restored.set_state({"state_version": 99}), "wrong cohort version rejected")
