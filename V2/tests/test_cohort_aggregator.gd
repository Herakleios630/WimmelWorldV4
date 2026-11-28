extends Node

const CohortAggregatorScript = preload("res://src/runtime/cohort_aggregator.gd")

var _failures: Array[String] = []


class FakeRuntime extends RefCounted:
	var ids: Array[int] = [1, 2, 3, 4, 5]
	var settlements: Dictionary = {1: "north", 2: "north", 3: "south", 4: "south", 5: "north"}
	var jobs: Dictionary = {1: "farmer", 2: "farmer", 3: "woodcutter", 4: "", 5: "farmer"}

	func agent_ids() -> Array[int]:
		return ids.duplicate()

	func settlement_for(id: int) -> String:
		return String(settlements.get(id, ""))

	func job_for(id: int) -> String:
		return String(jobs.get(id, ""))


func _ready() -> void:
	_test_aggregation()
	_test_totals_and_grouping()
	if _failures.is_empty():
		print("V2_COHORT_AGGREGATOR_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_COHORT_AGGREGATOR_TESTS_FAILED: " + failure)
		print("V2_COHORT_AGGREGATOR_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _test_aggregation() -> void:
	var records: Array = CohortAggregatorScript.from_runtime(FakeRuntime.new())
	_check_eq(records.size(), 3, "three settlement/job cohorts")
	_check_eq(records[0]["settlement_id"], "north", "first cohort settlement")
	_check_eq(records[0]["job_id"], "farmer", "first cohort job")
	_check_eq(records[0]["population"], 3, "farmer cohort population")
	_check_eq(records[1]["settlement_id"], "south", "second cohort settlement")
	_check_eq(records[1]["job_id"], "unassigned", "empty job becomes unassigned")
	_check_eq(records[1]["population"], 1, "unassigned cohort population")
	_check_eq(records[2]["job_id"], "woodcutter", "woodcutter cohort exists")
	_check_eq(records[2]["population"], 1, "woodcutter cohort population")
	_check_eq(records[2]["settlement_id"], "south", "last cohort settlement")


func _test_totals_and_grouping() -> void:
	var records: Array = CohortAggregatorScript.from_runtime(FakeRuntime.new())
	_check_eq(CohortAggregatorScript.population(records), 5, "aggregate population")
	var grouped: Dictionary = CohortAggregatorScript.by_settlement(records)
	_check_eq(grouped.keys().size(), 2, "two settlements grouped")
	_check_eq((grouped["north"] as Array).size(), 1, "north has one cohort")
	_check_eq((grouped["south"] as Array).size(), 2, "south has two cohorts")
	_check_eq(grouped["north"][0]["job_id"], "farmer", "groups are job-sorted")
