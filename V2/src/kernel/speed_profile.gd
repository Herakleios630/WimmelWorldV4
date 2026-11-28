extends RefCounted

## Deterministic speed/render policy for V2.
##
## Simulated time stays in logical seconds. A speed profile only describes how
## many logical seconds elapse per wall-clock second and which render fidelity
## is allowed. The renderer may hide agents at high speed; simulation behavior
## must never depend on camera, zoom or whether agents are rendered.
##
## The numbers are provisional calibration values, not a balance contract.

const MODE_PAUSED: String = "paused"
const MODE_DETAIL: String = "detail"
const MODE_ACCELERATED: String = "accelerated"
const MODE_COHORT: String = "cohort"

const SPEED_PROFILES: Array = [
	{"level": 0, "label": "Pause", "seconds_per_wall_second": 0, "mode": MODE_PAUSED},
	{"level": 1, "label": "1x", "seconds_per_wall_second": 1, "mode": MODE_DETAIL},
	{"level": 2, "label": "10x", "seconds_per_wall_second": 10, "mode": MODE_DETAIL},
	{"level": 3, "label": "72x (20 min/day)", "seconds_per_wall_second": 72, "mode": MODE_DETAIL},
	{"level": 4, "label": "720x (2 min/day)", "seconds_per_wall_second": 720, "mode": MODE_ACCELERATED},
	{"level": 5, "label": "4320x (20 s/day)", "seconds_per_wall_second": 4320, "mode": MODE_ACCELERATED},
	{"level": 6, "label": "10000x", "seconds_per_wall_second": 10000, "mode": MODE_COHORT},
	{"level": 7, "label": "105120x (1 year/5 min)", "seconds_per_wall_second": 105120, "mode": MODE_COHORT},
	{"level": 8, "label": "500000x", "seconds_per_wall_second": 500000, "mode": MODE_COHORT},
	{"level": 9, "label": "1000000x", "seconds_per_wall_second": 1000000, "mode": MODE_COHORT},
]


static func level_count() -> int:
	return SPEED_PROFILES.size()


static func profile(level: int) -> Dictionary:
	var index: int = clampi(level, 0, SPEED_PROFILES.size() - 1)
	return (SPEED_PROFILES[index] as Dictionary).duplicate(true)


static func at_level(level: int) -> Dictionary:
	return profile(level)


static func mode_for_level(level: int) -> String:
	return String(profile(level).get("mode", MODE_PAUSED))


static func seconds_per_wall_second(level: int) -> int:
	return int(profile(level).get("seconds_per_wall_second", 0))


static func is_cohort(level: int) -> bool:
	return mode_for_level(level) == MODE_COHORT


static func render_agents(level: int) -> bool:
	return not is_cohort(level) and level > 0


static func render_animal_details(level: int) -> bool:
	return not is_cohort(level) and level > 0


static func render_agent_details(level: int) -> bool:
	return mode_for_level(level) == MODE_DETAIL
