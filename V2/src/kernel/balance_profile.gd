extends RefCounted

## Provisional V2 grain/food balance profile.
##
## This is an explicit calibration input, not hidden simulation behavior.
## Change these values only with a documented balance decision and rerun the
## one-year checks. One food unit is one person-day.

const FOOD_UNIT_PERSON_DAYS: int = 1
const DAYS_PER_YEAR: int = 365

## Grain units harvested per field and year. Chosen inside the V1 planning
## range (2,000-4,000 person-days) and close to the 10k demand at the current
## field count.
const FIELD_YIELD_GRAIN: int = 2000
const SEED_RESERVE_RATIO: float = 0.15

const HOUSEHOLD_FOOD_PER_PERSON_DAY: float = 1.0
const STORAGE_TARGET_DAYS: int = 365
const STORAGE_BUFFER_RATIO: float = 0.10

const LIVESTOCK_FEED_PER_ANIMAL_DAY: int = 1
const LIVESTOCK_START_FEED_DAYS: int = 365

## Provisional source mix for a full 10k year. Only fields and domestic
## livestock exist today; gathering and fishing are explicit future slots.
const FIELD_FOOD_SHARE: float = 0.60
const GATHERING_FOOD_SHARE: float = 0.15
const LIVESTOCK_FOOD_SHARE: float = 0.10
const FISHING_FOOD_SHARE: float = 0.15

## Provisional cohort-mode rates. These are not the detail simulation rates.
const COHORT_FOOD_PER_PERSON_DAY: int = 1
const COHORT_GRAIN_PER_FARMER_DAY: int = 6
const COHORT_BIRTHS_PER_1000_YEAR: int = 30
const COHORT_DEATHS_PER_1000_YEAR: int = 20


static func annual_household_demand(population: int) -> int:
	return int(ceil(
		float(maxi(0, population)) * float(DAYS_PER_YEAR)
		* HOUSEHOLD_FOOD_PER_PERSON_DAY / float(FOOD_UNIT_PERSON_DAYS)
	))


static func annual_field_supply(field_count: int) -> int:
	return maxi(0, field_count) * FIELD_YIELD_GRAIN


static func annual_field_target(population: int) -> int:
	return int(ceil(float(annual_household_demand(population)) * FIELD_FOOD_SHARE))


static func annual_source_targets(population: int) -> Dictionary:
	var demand: int = annual_household_demand(population)
	return {
		"fields": int(ceil(float(demand) * FIELD_FOOD_SHARE)),
		"gathering": int(ceil(float(demand) * GATHERING_FOOD_SHARE)),
		"livestock": int(ceil(float(demand) * LIVESTOCK_FOOD_SHARE)),
		"fishing": int(ceil(float(demand) * FISHING_FOOD_SHARE)),
	}


static func storage_target(population: int) -> int:
	return int(ceil(
		float(annual_household_demand(population)) * (1.0 + STORAGE_BUFFER_RATIO)
	))


static func field_count_for_population(population: int) -> int:
	if FIELD_YIELD_GRAIN <= 0:
		return 0
	return int(ceil(
		float(annual_field_target(population)) / float(FIELD_YIELD_GRAIN)
	))


static func summary() -> Dictionary:
	return {
		"food_unit_person_days": FOOD_UNIT_PERSON_DAYS,
		"field_yield_grain": FIELD_YIELD_GRAIN,
		"seed_reserve_ratio": SEED_RESERVE_RATIO,
		"household_food_per_person_day": HOUSEHOLD_FOOD_PER_PERSON_DAY,
		"storage_target_days": STORAGE_TARGET_DAYS,
		"storage_buffer_ratio": STORAGE_BUFFER_RATIO,
		"livestock_feed_per_animal_day": LIVESTOCK_FEED_PER_ANIMAL_DAY,
		"livestock_start_feed_days": LIVESTOCK_START_FEED_DAYS,
		"field_food_share": FIELD_FOOD_SHARE,
		"gathering_food_share": GATHERING_FOOD_SHARE,
		"livestock_food_share": LIVESTOCK_FOOD_SHARE,
		"fishing_food_share": FISHING_FOOD_SHARE,
		"cohort_food_per_person_day": COHORT_FOOD_PER_PERSON_DAY,
		"cohort_grain_per_farmer_day": COHORT_GRAIN_PER_FARMER_DAY,
		"cohort_births_per_1000_year": COHORT_BIRTHS_PER_1000_YEAR,
		"cohort_deaths_per_1000_year": COHORT_DEATHS_PER_1000_YEAR,
	}
