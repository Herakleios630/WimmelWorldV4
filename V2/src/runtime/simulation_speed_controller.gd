extends RefCounted

## Maps wall-clock microseconds to deterministic simulation ticks.
##
## The controller owns no clock and reads no engine time. Callers pass integer
## wall microseconds. Logical simulation time remains seconds; the speed level
## only decides how many logical seconds elapse per wall second.
##
## Rendering decisions are exposed as pure policy, never as camera state.

const SpeedProfileScript = preload("res://src/kernel/speed_profile.gd")
const MICROS_PER_SECOND: int = 1000000

var _runtime
var _level: int = 1
var _pending_micros: int = 0


func _init(runtime = null, level: int = 1) -> void:
	_runtime = runtime
	_level = clampi(level, 0, SpeedProfileScript.level_count() - 1)


func set_runtime(runtime) -> void:
	_runtime = runtime


func runtime():
	return _runtime


func set_level(level: int) -> void:
	_level = clampi(level, 0, SpeedProfileScript.level_count() - 1)


func level() -> int:
	return _level


func mode() -> String:
	return SpeedProfileScript.mode_for_level(_level)


func render_agents() -> bool:
	return SpeedProfileScript.render_agents(_level)


func render_agent_details() -> bool:
	return SpeedProfileScript.render_agent_details(_level)


func pending_micros() -> int:
	return _pending_micros


## Advances the runtime by the whole simulated ticks covered by `wall_micros`.
## Returns the number of ticks handed to the runtime. Fractional simulated time
## remains pending and is consumed by the next call.
func advance_wall_micros(wall_micros: int) -> int:
	if wall_micros <= 0 or _runtime == null:
		return 0
	var factor: int = SpeedProfileScript.seconds_per_wall_second(_level)
	if factor <= 0:
		return 0
	_pending_micros += wall_micros * factor
	var ticks: int = int(_pending_micros / MICROS_PER_SECOND)
	if ticks <= 0:
		return 0
	_pending_micros -= ticks * MICROS_PER_SECOND
	_runtime.advance_ticks(ticks)
	return ticks


func get_state() -> Dictionary:
	return {
		"level": _level,
		"pending_micros": _pending_micros,
	}


func set_state(state: Dictionary) -> bool:
	var level_value: Variant = state.get("level", 1)
	var pending_value: Variant = state.get("pending_micros", 0)
	if typeof(level_value) != TYPE_INT or typeof(pending_value) != TYPE_INT:
		return false
	if int(level_value) < 0 or int(level_value) >= SpeedProfileScript.level_count():
		return false
	if int(pending_value) < 0 or int(pending_value) >= MICROS_PER_SECOND:
		return false
	_level = int(level_value)
	_pending_micros = int(pending_value)
	return true
