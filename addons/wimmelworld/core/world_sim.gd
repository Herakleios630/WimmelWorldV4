class_name WWWorldSim
extends RefCounted

## Engine-agnostic simulation facade.
##
## Owns clock, RNG, event bus and registry, and advances a list of systems in
## a fixed order. No Node, Scene or rendering dependency: it also runs under
## `godot --headless`, which is how the tests drive it.

const SNAPSHOT_VERSION := 1

var clock := WWClock.new()
var rng := WWRng.new()
var events := WWEventBus.new()
var registry := WWRegistry.new()
var scheduler := WWEventScheduler.new()
var event_driven := false
var fast_forward := false

var _systems: Array = []
var _event_handler_cache: Dictionary = {}
var _event_started := false
var last_processed := 0
var total_processed := 0
var max_processed_per_advance := 0
var last_event_kinds: Dictionary = {}
var profile_events := true
var debug_event_usec := 0
var debug_event_usec_by_kind: Dictionary = {}
var debug_on_advance_usec := 0
var debug_on_advance_by_system: Dictionary = {}
var debug_system_usec: Dictionary = {}


func _init(seed_value: int = 0) -> void:
	rng.set_seed(seed_value)


func add_system(system) -> void:
	_systems.append(system)
	_event_handler_cache.clear()


func _handlers_for(kind: StringName) -> Array:
	if _event_handler_cache.has(kind):
		return _event_handler_cache[kind]
	var handlers: Array = []
	for system in _systems:
		if not system.has_method("handle_event"):
			continue
		if system.has_method("handled_event_kinds"):
			if not kind in system.handled_event_kinds():
				continue
		handlers.append(system)
	_event_handler_cache[kind] = handlers
	return handlers


func get_systems() -> Array:
	return _systems


## Advances by real seconds. In tick mode this runs all due fixed ticks; in
## event mode it advances the event queue to the equivalent simulated time.
func step(real_delta: float) -> int:
	if event_driven:
		ensure_started()
		var ticks := clock.advance(real_delta)
		var target_time := clock.sim_seconds
		advance_to(clock.tick_index)
		clock.sim_seconds = maxf(target_time, float(clock.tick_index))
		return ticks

	var ticks := clock.advance(real_delta)
	for _i in ticks:
		_run_tick()
	return ticks


func step_ticks(count: int) -> void:
	if event_driven:
		advance_to(clock.tick_index + count)
		return
	for _i in count:
		clock.advance_ticks(1)
		_run_tick()


func reset_debug_stats() -> void:
	debug_event_usec = 0
	debug_event_usec_by_kind.clear()
	debug_on_advance_usec = 0
	debug_on_advance_by_system.clear()
	debug_system_usec.clear()


func ensure_started() -> void:
	if not event_driven or _event_started:
		return
	_event_started = true
	for system in _systems:
		if system.has_method("on_start"):
			system.on_start(self)


func get_tick() -> int:
	return clock.tick_index


func schedule_event(time: int, kind: StringName, data: Dictionary = {}) -> Dictionary:
	return scheduler.schedule(maxi(time, clock.tick_index), kind, data)


## Event-driven advance: processes all scheduled events up to target_time and
## then leaves the clock exactly at target_time. Systems that opt in implement
## handle_event(world, event); systems that need to sync state after the last
## event implement on_advance(world, target_time).
func advance_to(target_time: int) -> int:
	var target := maxi(target_time, clock.tick_index)
	var processed := 0
	ensure_started()
	last_event_kinds.clear()

	while not scheduler.is_empty() and scheduler.peek_time() <= target:
		var event := scheduler.pop()
		var event_started := Time.get_ticks_usec() if profile_events else 0
		var event_kind := StringName(event["kind"])
		last_event_kinds[event_kind] = int(last_event_kinds.get(event_kind, 0)) + 1
		var event_time := int(event["time"])
		clock.tick_index = event_time
		clock.sim_seconds = float(event_time)
		events.tick = event_time
		for system in _handlers_for(event_kind):
			var system_started := Time.get_ticks_usec() if profile_events else 0
			system.handle_event(self, event)
			if profile_events:
					var system_elapsed := Time.get_ticks_usec() - system_started
					var system_name := _system_name(system)
					debug_system_usec[system_name] = int(debug_system_usec.get(system_name, 0)) + system_elapsed
		if profile_events:
			var event_elapsed := Time.get_ticks_usec() - event_started
			debug_event_usec += event_elapsed
			debug_event_usec_by_kind[event_kind] = int(debug_event_usec_by_kind.get(event_kind, 0)) + event_elapsed
		processed += 1

	clock.tick_index = target
	clock.sim_seconds = float(target)
	events.tick = target
	var advance_started := Time.get_ticks_usec() if profile_events else 0
	for system in _systems:
		if system.has_method("on_advance"):
			var on_advance_started := Time.get_ticks_usec() if profile_events else 0
			system.on_advance(self, target)
			if profile_events:
				var on_advance_elapsed := Time.get_ticks_usec() - on_advance_started
				var system_name := _system_name(system)
				debug_on_advance_by_system[system_name] = int(debug_on_advance_by_system.get(system_name, 0)) + on_advance_elapsed
	if profile_events:
		debug_on_advance_usec += Time.get_ticks_usec() - advance_started
	last_processed = processed
	total_processed += processed
	max_processed_per_advance = maxi(max_processed_per_advance, processed)
	return processed


func _system_name(system) -> String:
	var script: Script = system.get_script() if system != null else null
	if script == null:
		return "unknown"
	return String(script.resource_path).get_file().get_basename()


func seed_world(seed_value: int) -> void:
	rng.set_seed(seed_value)


func _run_tick() -> void:
	events.tick = clock.tick_index
	for system in _systems:
		if system.has_method("tick"):
			system.tick(self)


func snapshot() -> Dictionary:
	for system in _systems:
		if system.has_method("prepare_snapshot"):
			system.prepare_snapshot(clock.sim_seconds)
	var system_states := {}
	for i in _systems.size():
		var system = _systems[i]
		if system.has_method("get_state"):
			system_states[str(i)] = system.get_state()
	return {
		"snapshot_version": SNAPSHOT_VERSION,
		"seed": str(rng.get_seed()),
		"event_driven": event_driven,
		"fast_forward": fast_forward,
		"clock": clock.get_state(),
		"rng": rng.get_state(),
		"registry": registry.get_state(),
		"scheduler": scheduler.get_state(),
		"scheduler_next_seq": scheduler.get_next_seq(),
		"systems": system_states,
	}


func restore(state: Dictionary) -> void:
	event_driven = bool(state.get("event_driven", false))
	fast_forward = bool(state.get("fast_forward", false))
	_event_started = event_driven
	clock.set_state(state.get("clock", {}))
	rng.set_state(state.get("rng", {}))
	registry.set_state(state.get("registry", {}))
	scheduler.set_state(state.get("scheduler", []))
	scheduler.set_next_seq(int(state.get("scheduler_next_seq", scheduler.get_next_seq())))
	var system_states: Dictionary = state.get("systems", {})
	for i in _systems.size():
		var system = _systems[i]
		if system.has_method("set_state"):
			system.set_state(system_states.get(str(i), {}))


func clear() -> void:
	clock.reset()
	rng.set_seed(0)
	events.clear()
	registry.clear()
	scheduler.clear()
	event_driven = false
	fast_forward = false
	_event_started = false
	_systems.clear()
	_event_handler_cache.clear()
