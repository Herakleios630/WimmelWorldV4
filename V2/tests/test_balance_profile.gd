extends Node

## Tests für das explizite, provisorische Grain-Balance-Profil.

const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_constants()
	_test_10k_year()
	_test_field_target()
	if _failures.is_empty():
		print("V2_BALANCE_PROFILE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_BALANCE_PROFILE_TESTS_FAILED: " + failure)
		print("V2_BALANCE_PROFILE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _test_constants() -> void:
	_check(BalanceProfileScript.FOOD_UNIT_PERSON_DAYS == 1, "one food unit is one person-day")
	_check(BalanceProfileScript.FIELD_YIELD_GRAIN >= 2000, "field yield is in the planning range")
	_check(BalanceProfileScript.SEED_RESERVE_RATIO == 0.15, "seed reserve is 15 percent")
	_check(BalanceProfileScript.STORAGE_TARGET_DAYS == 365, "storage target is one year")
	var summary: Dictionary = BalanceProfileScript.summary()
	_check(int(summary["field_yield_grain"]) == BalanceProfileScript.FIELD_YIELD_GRAIN, "summary exposes yield")


func _test_10k_year() -> void:
	var demand: int = BalanceProfileScript.annual_household_demand(10000)
	var field_target: int = BalanceProfileScript.annual_field_target(10000)
	var supply: int = BalanceProfileScript.annual_field_supply(1835)
	_check(demand == 3650000, "10k demand is 3.65M person-days")
	_check(field_target < demand, "fields only cover their calibrated share")
	_check(supply >= field_target, "current field count covers the field share")
	_check(
		BalanceProfileScript.storage_target(10000) > demand,
		"storage target includes a buffer"
	)
	var sources: Dictionary = BalanceProfileScript.annual_source_targets(10000)
	var source_total: int = 0
	for value in sources.values():
		source_total += int(value)
	_check(source_total >= demand, "source targets cover the annual demand")
	var shares: float = (
		BalanceProfileScript.FIELD_FOOD_SHARE
		+ BalanceProfileScript.GATHERING_FOOD_SHARE
		+ BalanceProfileScript.LIVESTOCK_FOOD_SHARE
		+ BalanceProfileScript.FISHING_FOOD_SHARE
	)
	_check(is_equal_approx(shares, 1.0), "food source shares sum to one")


func _test_field_target() -> void:
	var target: int = BalanceProfileScript.field_count_for_population(10000)
	_check(target > 0, "field target is positive")
	_check(target <= 1835, "field target fits the current field count")
	var second: int = BalanceProfileScript.field_count_for_population(10000)
	_check(target == second, "field target is deterministic")
