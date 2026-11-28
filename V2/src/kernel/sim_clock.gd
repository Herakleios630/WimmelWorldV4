extends RefCounted

## Pure calendar helpers on top of the tick counter. The existing tick API
## (`tick_index`, `advance_ticks`, `set_tick`, `reset`, state save/load) is
## unchanged. `day`, `tick_of_day` and `hour` are deterministic getters that
## optionally take an explicit tick and day length; they never mutate state and
## consume no RNG. Without an explicit tick they describe the current clock.

const SimulationUnitsScript = preload("res://src/kernel/simulation_units.gd")

const TICKS_PER_DAY: int = SimulationUnitsScript.TICKS_PER_DAY
const TICKS_PER_HOUR: int = SimulationUnitsScript.SECONDS_PER_HOUR * SimulationUnitsScript.TICKS_PER_SECOND


var _tick_index: int = 0


func tick_index() -> int:
	return _tick_index


## Day index for `at_tick` (or the current tick when `at_tick < 0`).
func day(at_tick: int = -1, ticks_per_day: int = TICKS_PER_DAY) -> int:
	return _resolve_tick(at_tick) / _resolve_day(ticks_per_day)


## Tick inside the current day for `at_tick` (0 .. ticks_per_day-1).
func tick_of_day(at_tick: int = -1, ticks_per_day: int = TICKS_PER_DAY) -> int:
	return _resolve_tick(at_tick) % _resolve_day(ticks_per_day)


## Hour inside the current day for `at_tick` (0 .. 23 for a standard day).
func hour(at_tick: int = -1, ticks_per_day: int = TICKS_PER_DAY) -> int:
	return tick_of_day(at_tick, ticks_per_day) / TICKS_PER_HOUR


func _resolve_tick(at_tick: int) -> int:
	return _tick_index if at_tick < 0 else at_tick


func _resolve_day(ticks_per_day: int) -> int:
	return ticks_per_day if ticks_per_day > 0 else TICKS_PER_DAY


func advance_ticks(ticks: int) -> void:
	if ticks < 0:
		push_error("SimClock.advance_ticks: negative tick count %d" % ticks)
		return
	_tick_index += ticks


func set_tick(tick: int) -> void:
	if tick < 0:
		push_error("SimClock.set_tick: negative tick %d" % tick)
		return
	_tick_index = tick


func reset() -> void:
	_tick_index = 0


func get_state() -> Dictionary:
	return {"tick_index": _tick_index}


func set_state(state: Dictionary) -> void:
	_tick_index = int(state.get("tick_index", 0))
