extends RefCounted


const ClockScript = preload("res://src/kernel/sim_clock.gd")
const SchedulerScript = preload("res://src/kernel/event_scheduler.gd")
const RngStreamsScript = preload("res://src/kernel/rng_streams.gd")

const SNAPSHOT_VERSION: int = 1

var _clock
var _scheduler
var _rng
var _handlers: Dictionary = {}
var _profile_enabled: bool = false
var _profile_kind_count: Dictionary = {}
var _profile_kind_us: Dictionary = {}
var _profile_last_tick_kinds: Dictionary = {}


func _init(base_seed: int = 0) -> void:
	_clock = ClockScript.new()
	_scheduler = SchedulerScript.new()
	_rng = RngStreamsScript.new()
	_rng.set_seed(base_seed)


func clock():
	return _clock


func scheduler():
	return _scheduler


func rng_streams():
	return _rng


func tick_index() -> int:
	return _clock.tick_index()


func add_handler(kind: String, handler: Callable) -> void:
	_handlers[kind] = handler


func remove_handler(kind: String) -> void:
	_handlers.erase(kind)


func has_handler(kind: String) -> bool:
	return _handlers.has(kind)


func schedule_event(time: int, kind: String, data: Variant = null) -> int:
	if time < _clock.tick_index():
		push_error(
			"SimKernel.schedule_event: time %d is before current tick %d"
			% [time, _clock.tick_index()]
		)
		return -1
	return _scheduler.schedule(time, kind, data)


func schedule_event_in(delay: int, kind: String, data: Variant = null) -> int:
	return schedule_event(_clock.tick_index() + delay, kind, data)


func advance_ticks(ticks: int) -> int:
	if ticks < 0:
		push_error("SimKernel.advance_ticks: negative tick count %d" % ticks)
		return 0
	return advance_to(_clock.tick_index() + ticks)


func set_profile_enabled(enabled: bool) -> void:
	_profile_enabled = enabled


func reset_profile() -> void:
	_profile_kind_count.clear()
	_profile_kind_us.clear()
	_profile_last_tick_kinds.clear()


func profile_snapshot() -> Dictionary:
	return {
		"counts": _profile_kind_count.duplicate(true),
		"us": _profile_kind_us.duplicate(true),
		"last_tick": _profile_last_tick_kinds.duplicate(true),
	}


func advance_to(target_tick: int) -> int:
	var current: int = _clock.tick_index()
	if target_tick < current:
		push_error(
			"SimKernel.advance_to: target %d is before current tick %d"
			% [target_tick, current]
		)
		return 0
	var processed: int = 0
	var tick_kinds: Dictionary = {}
	while true:
		var next_event = _scheduler.peek()
		if next_event == null:
			break
		if int(next_event["time"]) > target_tick:
			break
		var event: Dictionary = _scheduler.pop()
		var event_time: int = int(event["time"])
		if event_time > _clock.tick_index():
			_clock.set_tick(event_time)
		var started: int = Time.get_ticks_usec() if _profile_enabled else 0
		_dispatch(event)
		if _profile_enabled:
			var kind: String = String(event["kind"])
			var elapsed: int = Time.get_ticks_usec() - started
			_profile_kind_count[kind] = int(_profile_kind_count.get(kind, 0)) + 1
			_profile_kind_us[kind] = int(_profile_kind_us.get(kind, 0)) + elapsed
			tick_kinds[kind] = int(tick_kinds.get(kind, 0)) + 1
		processed += 1
	_clock.set_tick(target_tick)
	if _profile_enabled:
		_profile_last_tick_kinds = tick_kinds
	return processed


func get_snapshot() -> Dictionary:
	return {
		"version": SNAPSHOT_VERSION,
		"clock": _clock.get_state(),
		"scheduler": _scheduler.get_state(),
		"rng": _rng.get_state(),
	}


func restore_snapshot(snapshot: Dictionary) -> bool:
	if int(snapshot.get("version", -1)) != SNAPSHOT_VERSION:
		push_error("SimKernel.restore_snapshot: unsupported snapshot version")
		return false
	var clock_state: Dictionary = snapshot.get("clock", {})
	var scheduler_state: Dictionary = snapshot.get("scheduler", {})
	var rng_state: Dictionary = snapshot.get("rng", {})
	_clock.set_state(clock_state)
	_scheduler.set_state(scheduler_state)
	_rng.set_state(rng_state)
	return true


func _dispatch(event: Dictionary) -> void:
	var kind: String = event["kind"]
	if not _handlers.has(kind):
		return
	var handler: Callable = _handlers[kind]
	handler.call(event)
