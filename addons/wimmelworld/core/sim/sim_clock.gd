class_name WWClock
extends RefCounted

## Deterministic simulation clock.
##
## One base tick equals one simulated second. At 1x speed one simulated day
## (86400 sim seconds) takes 30 real minutes, so the base rate is 48 ticks per
## real second. Rendering interpolates between ticks; the clock itself only
## deals in whole ticks.

const SECONDS_PER_MINUTE := 60
const MINUTES_PER_HOUR := 60
const HOURS_PER_DAY := 24
const SECONDS_PER_HOUR := SECONDS_PER_MINUTE * MINUTES_PER_HOUR
const SECONDS_PER_DAY := SECONDS_PER_HOUR * HOURS_PER_DAY

const REAL_SECONDS_PER_DAY_AT_1X := 1800.0
const BASE_TICKS_PER_REAL_SECOND := 48.0
## Key 0 = pause. The scale is defined by real minutes per simulated day at 1x
## (48 sim seconds per real second):
##   1 = 4h/day, 2 = 2h/day, 3 = 20min/day, 4 = 15min/day, 5 = 12min/day
##   6 = 5min/day, 7 = 2min/day, 8 = 1min/day, 9 = 30s/day
const SPEED_PRESETS := [0.0, 0.125, 0.25, 1.5, 2.0, 2.5, 6.0, 15.0, 30.0, 60.0]
const DEFAULT_SPEED_INDEX := 3

var tick_index: int = 0
var sim_seconds: float = 0.0
var speed_index: int = DEFAULT_SPEED_INDEX
var time_scale: float = 1.0


func _init() -> void:
	time_scale = SPEED_PRESETS[DEFAULT_SPEED_INDEX]


func set_speed_index(index: int) -> void:
	speed_index = clampi(index, 0, SPEED_PRESETS.size() - 1)
	time_scale = SPEED_PRESETS[speed_index]


func get_speed_index() -> int:
	return speed_index


func set_time_scale(scale: float) -> void:
	time_scale = maxf(0.0, scale)
	var best_index := 0
	var best_distance := absf(time_scale - SPEED_PRESETS[0])
	for i in range(1, SPEED_PRESETS.size()):
		var distance := absf(time_scale - SPEED_PRESETS[i])
		if distance < best_distance:
			best_distance = distance
			best_index = i
	speed_index = best_index


func get_time_scale() -> float:
	return time_scale


func is_paused() -> bool:
	return time_scale <= 0.0


func toggle_pause() -> void:
	if is_paused():
		time_scale = (
			SPEED_PRESETS[speed_index]
			if speed_index > 0
			else SPEED_PRESETS[DEFAULT_SPEED_INDEX]
		)
	else:
		time_scale = 0.0


## Advances the clock by real seconds and returns how many whole sim ticks
## should be executed this frame. The fraction is carried over, so long runs
## do not drift. Callers that need catch-up protection should clamp
## `real_delta` (the demo loop clamps it to 0.25 s).
func advance(real_delta: float) -> int:
	if real_delta <= 0.0 or time_scale <= 0.0:
		return 0
	sim_seconds += real_delta * BASE_TICKS_PER_REAL_SECOND * time_scale
	var target := int(floor(sim_seconds))
	var ticks := target - tick_index
	if ticks <= 0:
		return 0
	tick_index = target
	return ticks


func advance_ticks(count: int) -> void:
	if count <= 0:
		return
	tick_index += count
	sim_seconds = float(tick_index)


## Jumps to a time of day on the current day (e.g. 6:00 on the first day).
func set_time_of_day(hour: int, minute: int = 0) -> void:
	var day := get_day()
	var second := (
		clampi(hour, 0, 23) * SECONDS_PER_HOUR
		+ clampi(minute, 0, 59) * SECONDS_PER_MINUTE
	)
	tick_index = day * SECONDS_PER_DAY + second
	sim_seconds = float(tick_index)


func get_tick_index() -> int:
	return tick_index


func get_sim_seconds() -> int:
	return tick_index


func get_day() -> int:
	return floori(float(tick_index) / float(SECONDS_PER_DAY))


func get_seconds_of_day() -> int:
	return tick_index % SECONDS_PER_DAY


func get_hour() -> int:
	return floori(float(get_seconds_of_day()) / float(SECONDS_PER_HOUR))


func get_minute() -> int:
	return floori(float(get_seconds_of_day() % SECONDS_PER_HOUR) / float(SECONDS_PER_MINUTE))


func get_second() -> int:
	return get_seconds_of_day() % SECONDS_PER_MINUTE


func get_day_fraction() -> float:
	return float(get_seconds_of_day()) / float(SECONDS_PER_DAY)


func is_night() -> bool:
	var hour := get_hour()
	return hour < 6 or hour >= 21


func get_time_string() -> String:
	return "Tag %d  %02d:%02d" % [get_day() + 1, get_hour(), get_minute()]


func get_state() -> Dictionary:
	return {
		"tick_index": tick_index,
		"sim_seconds": sim_seconds,
		"speed_index": speed_index,
		"time_scale": time_scale,
	}


func set_state(state: Dictionary) -> void:
	tick_index = int(state.get("tick_index", 0))
	sim_seconds = float(state.get("sim_seconds", float(tick_index)))
	speed_index = clampi(int(state.get("speed_index", DEFAULT_SPEED_INDEX)), 0, SPEED_PRESETS.size() - 1)
	time_scale = float(state.get("time_scale", SPEED_PRESETS[speed_index]))


func reset() -> void:
	tick_index = 0
	sim_seconds = 0.0
	set_speed_index(DEFAULT_SPEED_INDEX)
