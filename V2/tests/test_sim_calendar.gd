extends Node

## Tests für den 365-Tage-Kalender, Jahreszeiten und Agrarfenster.

const CalendarScript = preload("res://src/kernel/sim_calendar.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_years_and_days()
	_test_seasons()
	_test_agriculture_windows()
	if _failures.is_empty():
		print("V2_SIM_CALENDAR_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SIM_CALENDAR_TESTS_FAILED: " + failure)
		print("V2_SIM_CALENDAR_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_years_and_days() -> void:
	_check_eq(CalendarScript.DAYS_PER_YEAR, 365, "year has 365 days")
	_check_eq(CalendarScript.year_for_day(1), 0, "day 1 is year 0")
	_check_eq(CalendarScript.day_of_year(1), 1, "day 1 is first day")
	_check_eq(CalendarScript.day_of_year(365), 365, "day 365 is last day")
	_check_eq(CalendarScript.year_for_day(366), 1, "day 366 is year 1")
	_check_eq(CalendarScript.day_of_year(366), 1, "day 366 is first day of year 1")
	_check_eq(CalendarScript.year_start_absolute(1), 366, "year 1 absolute start")
	_check_eq(CalendarScript.harvest_start_absolute(0), 240, "year 0 harvest start")
	_check_eq(CalendarScript.harvest_end_absolute(0), 280, "year 0 harvest end")


func _test_seasons() -> void:
	_check_eq(CalendarScript.season_for_day(1), CalendarScript.SEASON_SPRING, "day 1 spring")
	_check_eq(CalendarScript.season_for_day(91), CalendarScript.SEASON_SPRING, "day 91 spring")
	_check_eq(CalendarScript.season_for_day(92), CalendarScript.SEASON_SUMMER, "day 92 summer")
	_check_eq(CalendarScript.season_for_day(182), CalendarScript.SEASON_SUMMER, "day 182 summer")
	_check_eq(CalendarScript.season_for_day(183), CalendarScript.SEASON_AUTUMN, "day 183 autumn")
	_check_eq(CalendarScript.season_for_day(273), CalendarScript.SEASON_AUTUMN, "day 273 autumn")
	_check_eq(CalendarScript.season_for_day(274), CalendarScript.SEASON_WINTER, "day 274 winter")
	_check_eq(CalendarScript.season_for_day(365), CalendarScript.SEASON_WINTER, "day 365 winter")
	_check_eq(CalendarScript.season_name(CalendarScript.SEASON_AUTUMN), "autumn", "autumn name")


func _test_agriculture_windows() -> void:
	_check(CalendarScript.is_sowing_day(1), "first spring day is sowing")
	_check(CalendarScript.is_sowing_day(45), "last sowing day")
	_check(not CalendarScript.is_sowing_day(46), "day 46 is not sowing")
	_check(not CalendarScript.is_harvest_day(239), "day 239 is not harvest")
	_check(CalendarScript.is_harvest_day(240), "day 240 is harvest")
	_check(CalendarScript.is_harvest_day(280), "day 280 is harvest")
	_check(not CalendarScript.is_harvest_day(281), "day 281 is not harvest")
	_check(CalendarScript.is_sowing_day(365 + 1), "next spring is sowing")
	_check(CalendarScript.is_harvest_day(365 + 240), "next autumn is harvest")
