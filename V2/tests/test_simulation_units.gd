extends Node

## Tests fuer den verbindlichen Einheitenvertrag.

const UnitsScript = preload("res://src/kernel/simulation_units.gd")
const ClockScript = preload("res://src/kernel/sim_clock.gd")
const CalendarScript = preload("res://src/kernel/sim_calendar.gd")
const WorldScaleScript = preload("res://src/world/world_scale.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_constants()
	_test_conversions()
	_test_clock_calendar_alignment()
	if _failures.is_empty():
		print("V2_SIMULATION_UNITS_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SIMULATION_UNITS_TESTS_FAILED: " + failure)
		print("V2_SIMULATION_UNITS_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_constants() -> void:
	_check_eq(UnitsScript.TICKS_PER_SECOND, 1, "one tick per sim second")
	_check_eq(UnitsScript.TICKS_PER_DAY, 86400, "86400 ticks per day")
	_check_eq(UnitsScript.DAYS_PER_YEAR, 365, "365 days per year")
	_check_eq(UnitsScript.TICKS_PER_YEAR, 31536000, "ticks per year")
	_check_eq(UnitsScript.METERS_PER_TILE, 3.0, "3m per tile")
	_check_eq(UnitsScript.WALK_METERS_PER_SECOND, 1.2, "walk speed")
	_check_eq(UnitsScript.WALK_TILES_PER_SECOND, 0.4, "0.4 tiles per second")
	_check_eq(UnitsScript.SECONDS_PER_TILE_AT_WALK, 2.5, "2.5 seconds per tile")
	_check_eq(WorldScaleScript.TILE_METERS, UnitsScript.METERS_PER_TILE, "world scale agrees")
	_check_eq(CalendarScript.DAYS_PER_YEAR, UnitsScript.DAYS_PER_YEAR, "calendar agrees")
	_check_eq(ClockScript.TICKS_PER_DAY, UnitsScript.TICKS_PER_DAY, "clock agrees")


func _test_conversions() -> void:
	_check_eq(UnitsScript.seconds_to_ticks(2.5), 3, "2.5 s rounds to 3 ticks")
	_check_eq(UnitsScript.seconds_to_ticks(1.0), 1, "1 s is 1 tick")
	_check_eq(UnitsScript.days_to_ticks(1.0), 86400, "one day in ticks")
	_check_eq(UnitsScript.days_to_ticks(0.5), 43200, "half day in ticks")
	_check_eq(UnitsScript.tiles_to_meters(10.0), 30.0, "10 tiles are 30m")
	_check_eq(UnitsScript.meters_to_tiles(30.0), 10.0, "30m are 10 tiles")
	_check_eq(UnitsScript.walk_seconds_for_tiles(10.0), 25.0, "10 tiles take 25s at walk speed")
	_check_eq(UnitsScript.ticks_to_seconds(86400), 86400.0, "tick/second identity")


func _test_clock_calendar_alignment() -> void:
	var clock = ClockScript.new()
	clock.advance_ticks(UnitsScript.TICKS_PER_DAY * 365)
	_check_eq(clock.day(), 365, "clock reaches day 365")
	_check_eq(CalendarScript.year_for_day(clock.day() + 1), 1, "absolute day 365+1 is year 1")
	_check_eq(CalendarScript.day_of_year(clock.day() + 1), 1, "absolute day 365+1 is first day")
