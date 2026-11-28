extends RefCounted

## Binds the wake-up registry to the existing V2 simulation kernel (V2-305).
##
## Every announce() is one external change: the registry allocates the target's
## next version and the runtime schedules exactly one `external_wakeup` event on
## the kernel. The handler accepts only the target's current version; stale or
## invalid wake-ups are logged and change no state and schedule no follow-up
## event. Accepted listeners are explicit hooks: each valid listener receives a
## copy of the accepted record after the log entry is written. No world, path,
## economy, UI, RNG or clock logic lives here.

const RegistryScript = preload("res://src/events/wakeup_registry.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const EVENT_KIND: String = "external_wakeup"
const SAVE_VERSION: int = 1

var _registry
var _kernel
var _accepted: Array = []
var _ignored: Array = []
var _accepted_listeners: Array = []


func _init(kernel = null) -> void:
	_registry = RegistryScript.new()
	_kernel = kernel if kernel != null else KernelScript.new()
	_kernel.add_handler(EVENT_KIND, _on_external_wakeup)


func registry():
	return _registry


func kernel():
	return _kernel


func announce(id: int, source: String, reason: String, time: int) -> Variant:
	if time < _kernel.tick_index():
		push_error(
			"WakeupRuntime.announce: time %d is before current tick %d"
			% [time, _kernel.tick_index()]
		)
		return null
	var record: Dictionary = _registry.announce(id, source, reason, time)
	_kernel.schedule_event(time, EVENT_KIND, record.duplicate(true))
	return record


func is_current(id: int, version: int) -> bool:
	return _registry.is_current(id, version)


func get_current_version(id: int) -> int:
	return _registry.get_current_version(id)


func get_accepted_log() -> Array:
	return _accepted.duplicate(true)


func get_ignored_log() -> Array:
	return _ignored.duplicate(true)


func accepted_count() -> int:
	return _accepted.size()


func ignored_count() -> int:
	return _ignored.size()


func add_accepted_listener(callback: Callable) -> bool:
	if not callback.is_valid():
		push_error("WakeupRuntime.add_accepted_listener: invalid callable")
		return false
	_accepted_listeners.append(callback)
	return true


func remove_accepted_listener(callback: Callable) -> bool:
	var position: int = _accepted_listeners.find(callback)
	if position == -1:
		return false
	_accepted_listeners.remove_at(position)
	return true


func clear_logs() -> void:
	_accepted.clear()
	_ignored.clear()


func advance_to(target_tick: int) -> int:
	return _kernel.advance_to(target_tick)


func advance_ticks(ticks: int) -> int:
	return _kernel.advance_ticks(ticks)


## Serializes registry versions plus the accepted and ignored logs. Accepted
## listeners are deliberately not part of the state; the caller must register
## them again after a restore.
func get_state() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"registry": _registry.get_state(),
		"accepted": _accepted.duplicate(true),
		"ignored": _ignored.duplicate(true),
	}


## Replaces registry and logs on success. Listeners are left untouched. An
## unsupported version or malformed record rejects the call without mutation.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("WakeupRuntime.set_state: unsupported state version")
		return false
	var registry_data = state.get("registry", null)
	var accepted_data = state.get("accepted", null)
	var ignored_data = state.get("ignored", null)
	if not (registry_data is Dictionary):
		push_error("WakeupRuntime.set_state: registry must be a dictionary")
		return false
	if not (accepted_data is Array) or not (ignored_data is Array):
		push_error("WakeupRuntime.set_state: logs must be arrays")
		return false
	var versions_data = registry_data.get("versions", null)
	if not (versions_data is Dictionary):
		push_error("WakeupRuntime.set_state: registry versions must be a dictionary")
		return false
	var versions: Dictionary = {}
	for key in versions_data:
		var version_value = versions_data[key]
		if typeof(version_value) != TYPE_INT:
			push_error("WakeupRuntime.set_state: version is not an int")
			return false
		var id: int = int(key)
		var version: int = int(version_value)
		if version < 1:
			push_error("WakeupRuntime.set_state: version for id %d is not positive" % id)
			return false
		if versions.has(id):
			push_error("WakeupRuntime.set_state: duplicate registry id %d" % id)
			return false
		versions[id] = version
	for entry in accepted_data:
		if not (entry is Dictionary):
			push_error("WakeupRuntime.set_state: accepted entry is not a dictionary")
			return false
	for entry in ignored_data:
		if not (entry is Dictionary):
			push_error("WakeupRuntime.set_state: ignored entry is not a dictionary")
			return false

	var registry = RegistryScript.new()
	registry.set_state({"versions": versions})
	_registry = registry
	_accepted = accepted_data.duplicate(true)
	_ignored = ignored_data.duplicate(true)
	return true


func _on_external_wakeup(event: Dictionary) -> void:
	var data = event.get("data", null)
	var event_time: int = int(event["time"])
	var seq: int = int(event["seq"])
	if not (data is Dictionary) or not data.has("id") or not data.has("version"):
		_ignored.append({
			"id": -1,
			"version": 0,
			"time": event_time,
			"seq": seq,
			"clock": _kernel.tick_index(),
			"reason": "invalid",
		})
		return
	var id: int = int(data.get("id", -1))
	var version: int = int(data.get("version", 0))
	if not _registry.is_current(id, version):
		_ignored.append({
			"id": id,
			"version": version,
			"time": event_time,
			"seq": seq,
			"clock": _kernel.tick_index(),
			"reason": "stale",
		})
		return
	var record: Dictionary = {
		"id": id,
		"version": version,
		"source": String(data.get("source", "")),
		"reason": String(data.get("reason", "")),
		"time": event_time,
		"seq": seq,
		"clock": _kernel.tick_index(),
	}
	_accepted.append(record)
	for listener in _accepted_listeners:
		if listener.is_valid():
			listener.call(record.duplicate(true))
