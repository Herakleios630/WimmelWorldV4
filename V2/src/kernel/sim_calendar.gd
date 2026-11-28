extends RefCounted

const SimulationUnitsScript = preload("res://src/kernel/simulation_units.gd")

## Deterministic 365-day calendar for V2.
##
## Absolute days start at 1. Year 0 contains days 1..365. Season boundaries are
## fixed:
##   spring 1..91, summer 92..182, autumn 183..273, winter 274..365.
##
## Agricultural windows are deliberately explicit:
##   sowing 1..45, growth through day 239, harvest 240..280.
##
## No clock, RNG, Node or state mutation. This is a pure calendar helper.

const DAYS_PER_YEAR: int = SimulationUnitsScript.DAYS_PER_YEAR
const SEASON_SPRING: int = 0
const SEASON_SUMMER: int = 1
const SEASON_AUTUMN: int = 2
const SEASON_WINTER: int = 3
const SEASON_NAMES: Array = ["spring", "summer", "autumn", "winter"]
const SEASON_STARTS: Array = [1, 92, 183, 274]
const SEASON_ENDS: Array = [91, 182, 273, 365]

const SOWING_START: int = 1
const SOWING_END: int = 45
const HARVEST_START: int = 240
const HARVEST_END: int = 280
const GROW_DAYS: int = 180


static func year_for_day(absolute_day: int) -> int:
	if absolute_day <= 0:
		return 0
	return int((absolute_day - 1) / DAYS_PER_YEAR)


static func day_of_year(absolute_day: int) -> int:
	if absolute_day <= 0:
		return 1
	return ((absolute_day - 1) % DAYS_PER_YEAR) + 1


static func season_for_day(absolute_day: int) -> int:
	var day: int = day_of_year(absolute_day)
	for index in range(SEASON_STARTS.size()):
		if day >= int(SEASON_STARTS[index]) and day <= int(SEASON_ENDS[index]):
			return index
	return SEASON_WINTER


static func season_name(season: int) -> String:
	return String(SEASON_NAMES[clampi(season, 0, SEASON_NAMES.size() - 1)])


static func is_sowing_day(absolute_day: int) -> bool:
	var day: int = day_of_year(absolute_day)
	return day >= SOWING_START and day <= SOWING_END


static func is_harvest_day(absolute_day: int) -> bool:
	var day: int = day_of_year(absolute_day)
	return day >= HARVEST_START and day <= HARVEST_END


static func sowing_start_absolute(year: int) -> int:
	return maxi(0, year) * DAYS_PER_YEAR + SOWING_START


static func harvest_start_absolute(year: int) -> int:
	return maxi(0, year) * DAYS_PER_YEAR + HARVEST_START


static func harvest_end_absolute(year: int) -> int:
	return maxi(0, year) * DAYS_PER_YEAR + HARVEST_END


static func year_start_absolute(year: int) -> int:
	return maxi(0, year) * DAYS_PER_YEAR + 1
