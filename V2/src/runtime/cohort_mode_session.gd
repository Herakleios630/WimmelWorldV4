extends RefCounted

## Session wrapper for super-speed cohort mode.
##
## It freezes the detail runtime into settlement x job cohorts and advances the
## cohort runtime by whole simulated days. The return path to detail mode is
## deliberately blocked until reconstruction semantics are decided.

const CohortAggregatorScript = preload("res://src/runtime/cohort_aggregator.gd")
const CohortRuntimeScript = preload("res://src/runtime/cohort_runtime.gd")
const SpeedProfileScript = preload("res://src/kernel/speed_profile.gd")
const SimClockScript = preload("res://src/kernel/sim_clock.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SaveFileScript = preload("res://src/persistence/save_file.gd")

const SAVE_VERSION: int = 1
const SAVE_KIND: String = "cohort_mode_session"

const MODE_DETAIL: String = "detail"
const MODE_COHORT: String = "cohort"

var _detail
var _cohort
var _mode: String = MODE_DETAIL
var _speed_level: int = 1
var _tick: int = 0
var _pending_micros: int = 0


const MICROS_PER_SECOND: int = 1000000


func _init(detail = null, cohort = null) -> void:
	_detail = detail
	_cohort = cohort if cohort != null else CohortRuntimeScript.new()
	if detail != null and detail.has_method("kernel"):
		_tick = int(detail.kernel().tick_index())


func detail():
	return _detail


func cohort():
	return _cohort


func mode() -> String:
	return _mode


func enter_cohort_mode(speed_level: int = 6) -> bool:
	if _detail == null:
		return false
	if _mode == MODE_COHORT:
		return true
	var records: Array = CohortAggregatorScript.from_runtime(_detail)
	if records.is_empty():
		return false
	if not _cohort.configure(
		records,
		_detail.field_grain_stock(),
		CohortRuntimeScript.FOOD_PER_PERSON_DAY,
		CohortRuntimeScript.GRAIN_PER_FARMER_DAY,
		_detail.field_counts_by_settlement(),
		_detail.herd_counts_by_settlement()
	):
		return false
	_cohort.set_last_day(
		int(_detail.kernel().tick_index() / maxi(1, int(_detail.ticks_per_day())))
	)
	_speed_level = clampi(speed_level, 0, SpeedProfileScript.level_count() - 1)
	_mode = MODE_COHORT
	_tick = int(_detail.kernel().tick_index())
	return true


## Approximate return path: rebuild a fresh detail runtime at the cohort
## boundary. Population and food stock are preserved; positions, individual
## needs and exact job identities are reset and therefore approximate.
func exit_cohort_mode() -> bool:
	if _mode != MODE_COHORT or _detail == null:
		return false
	if not _detail.has_method("config") or not _detail.has_method("world"):
		return false
	var total: int = _cohort.total_population()
	if total <= 0:
		return false
	var config: Dictionary = (_detail.config() as Dictionary).duplicate(true)
	var start_tick: int = _tick
	config["agent_count"] = total
	config["start_tick"] = start_tick
	config["total_ticks"] = maxi(
		int(config.get("total_ticks", 0)), start_tick + 1
	)
	var rebuilt = SettlementRuntimeScript.new(config, _detail.world())
	if not rebuilt.is_configured():
		return false
	rebuilt.set_field_grain_stock(_cohort.get_food_stock())
	_detail = rebuilt
	_mode = MODE_DETAIL
	_tick = start_tick
	return true


## Advances the active mode to `target_tick`. Cohort mode only moves in whole
## simulation days; the tick is clamped to the last completed day boundary.
func advance_to(target_tick: int) -> int:
	if target_tick < 0:
		return 0
	if _mode == MODE_DETAIL:
		if _detail == null:
			return 0
		var processed: int = int(_detail.advance_to(target_tick))
		_tick = int(_detail.kernel().tick_index())
		return processed
	var ticks_per_day: int = maxi(1, int(_detail.ticks_per_day()))
	var target_day: int = int(target_tick / ticks_per_day)
	var days: int = target_day - _cohort.last_day()
	if days > 0:
		_cohort.advance_days(days)
	# Keep the exact target tick. Resetting to the last day boundary used to
	# discard the partial day on every rendered frame.
	_tick = target_tick
	return days


func set_speed_level(level: int) -> bool:
	var target: int = clampi(level, 0, SpeedProfileScript.level_count() - 1)
	if target >= 6 and _mode == MODE_DETAIL:
		if not enter_cohort_mode(target):
			return false
	elif target < 6 and _mode == MODE_COHORT:
		if not exit_cohort_mode():
			return false
	_speed_level = target
	return true


## Advances wall-clock microseconds through the active simulation mode. The
## remainder is kept as integer microseconds; no engine clock is read here.
func advance_wall_micros(wall_micros: int) -> int:
	if wall_micros <= 0 or _speed_level <= 0:
		return 0
	var factor: int = SpeedProfileScript.seconds_per_wall_second(_speed_level)
	if factor <= 0:
		return 0
	_pending_micros += wall_micros * factor
	var ticks: int = int(_pending_micros / MICROS_PER_SECOND)
	if ticks <= 0:
		return 0
	_pending_micros -= ticks * MICROS_PER_SECOND
	return advance_to(_tick + ticks)


func current_day() -> int:
	if _mode == MODE_COHORT:
		return _cohort.last_day() + 1
	if _detail != null and _detail.has_method("absolute_day"):
		return int(_detail.absolute_day())
	return 0


func speed_level() -> int:
	return _speed_level


func render_agents() -> bool:
	return SpeedProfileScript.render_agents(_speed_level)


func get_state() -> Dictionary:
	return {
		"session_version": SAVE_VERSION,
		"mode": _mode,
		"speed_level": _speed_level,
		"tick": _tick,
		"cohort": _cohort.get_state(),
		"detail": (
			_detail.get_state()
			if _detail != null and _detail.has_method("get_state")
			else {}
		),
		"pending_micros": _pending_micros,
	}


func save_to_file(path: String) -> bool:
	return SaveFileScript.save_to_file(path, get_state(), SAVE_KIND)


func load_from_file(path: String, detail = null) -> bool:
	var loaded: Dictionary = SaveFileScript.load_from_file(path, SAVE_KIND)
	if not bool(loaded.get("ok", false)):
		return false
	return set_state(loaded["state"], detail)


func set_state(state: Dictionary, detail = null) -> bool:
	if int(state.get("session_version", -1)) != SAVE_VERSION:
		return false
	var mode_value: Variant = state.get("mode", MODE_DETAIL)
	var speed_value: Variant = state.get("speed_level", 1)
	var cohort_value: Variant = state.get("cohort", {})
	if not (mode_value is String) or not (speed_value is int):
		return false
	if mode_value not in [MODE_DETAIL, MODE_COHORT]:
		return false
	if not (cohort_value is Dictionary):
		return false
	if detail != null:
		_detail = detail
	if _detail != null and state.get("detail", {}) is Dictionary:
		var detail_state: Dictionary = state["detail"]
		if not detail_state.is_empty() and _detail.has_method("restore_state"):
			if not _detail.restore_state(detail_state, Callable()):
				return false
	if not _cohort.set_state(cohort_value):
		return false
	_mode = String(mode_value)
	_speed_level = clampi(int(speed_value), 0, SpeedProfileScript.level_count() - 1)
	_tick = maxi(0, int(state.get("tick", 0)))
	_pending_micros = maxi(0, int(state.get("pending_micros", 0)))
	return true
