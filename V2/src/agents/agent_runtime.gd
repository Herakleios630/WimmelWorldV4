extends RefCounted

## Minimal agent/runtime binding for V2-106.
##
## The store owns the authoritative deadline. The kernel holds at most the
## earliest scheduled agent event. A monotonically increasing token per agent
## invalidates stale events (reschedule or duplicate) without a second
## authoritative copy of the deadline. No RNG, no world, no path logic.

const StoreScript = preload("res://src/agents/agent_store.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const EVENT_KIND: String = "agent_due"
const ACTIVITY_DUE: int = 1
const SAVE_VERSION: int = 1

var _store
var _kernel
var _scheduled_token: Dictionary = {}
var _next_token: int = 1
var _processed: Array = []


func _init(kernel = null, store = null) -> void:
	_store = store if store != null else StoreScript.new()
	_kernel = kernel if kernel != null else KernelScript.new()
	_kernel.add_handler(EVENT_KIND, _on_agent_due)


func store():
	return _store


func kernel():
	return _kernel


func create_agent(meta: Dictionary = {}) -> int:
	return _store.create_agent(meta)


func set_deadline(id: int, time: int, activity_code: int = ACTIVITY_DUE) -> int:
	if not _store.is_alive(id):
		push_error("AgentRuntime.set_deadline: agent %d is not alive" % id)
		return -1
	if time < _kernel.tick_index():
		push_error(
			"AgentRuntime.set_deadline: time %d is before current tick %d"
			% [time, _kernel.tick_index()]
		)
		return -1
	var token: int = _next_token
	_next_token += 1
	_scheduled_token[id] = token
	_store.set_next_deadline(id, time)
	_kernel.schedule_event(
		time,
		EVENT_KIND,
		{"id": id, "token": token, "activity_code": activity_code}
	)
	return token


func get_scheduled_token(id: int) -> int:
	return int(_scheduled_token.get(id, -1))


func advance_to(target_tick: int) -> int:
	return _kernel.advance_to(target_tick)


func advance_ticks(ticks: int) -> int:
	return _kernel.advance_ticks(ticks)


func get_processed_log() -> Array:
	return _processed.duplicate(true)


func processed_count() -> int:
	return _processed.size()


func clear_processed_log() -> void:
	_processed.clear()


func get_state() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"scheduled_token": _scheduled_token.duplicate(),
		"next_token": _next_token,
		"processed": _processed.duplicate(true),
	}


## Replaces the whole runtime scheduling state on success. Unsupported versions
## and malformed records are rejected without touching the current state.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("AgentRuntime.set_state: unsupported state version")
		return false
	var token_data = state.get("scheduled_token", null)
	var processed_data = state.get("processed", null)
	var next_token_value = state.get("next_token", null)
	if not (token_data is Dictionary):
		push_error("AgentRuntime.set_state: scheduled_token must be a dictionary")
		return false
	if not (processed_data is Array):
		push_error("AgentRuntime.set_state: processed must be an array")
		return false
	if typeof(next_token_value) != TYPE_INT:
		push_error("AgentRuntime.set_state: next_token must be an int")
		return false
	var next_token: int = int(next_token_value)
	if next_token < 1:
		push_error("AgentRuntime.set_state: next_token must be >= 1")
		return false

	var scheduled_token: Dictionary = {}
	var max_token: int = 0
	for key in token_data:
		var id: int = int(key)
		var token_value = token_data[key]
		if typeof(token_value) != TYPE_INT:
			push_error("AgentRuntime.set_state: token for id %d is not an int" % id)
			return false
		var token: int = int(token_value)
		if token < 1:
			push_error("AgentRuntime.set_state: token for id %d is not positive" % id)
			return false
		if scheduled_token.has(id):
			push_error("AgentRuntime.set_state: duplicate token id %d" % id)
			return false
		scheduled_token[id] = token
		if token > max_token:
			max_token = token
	if max_token >= next_token:
		push_error("AgentRuntime.set_state: next_token is not greater than max token")
		return false

	var processed: Array = []
	for entry in processed_data:
		if not (entry is Dictionary):
			push_error("AgentRuntime.set_state: processed entry is not a dictionary")
			return false
		for field in ["id", "time", "seq", "clock"]:
			if not entry.has(field):
				push_error("AgentRuntime.set_state: processed entry lacks '%s'" % field)
				return false
			if typeof(entry[field]) != TYPE_INT:
				push_error("AgentRuntime.set_state: processed '%s' is not an int" % field)
				return false
		processed.append({
			"id": int(entry["id"]),
			"time": int(entry["time"]),
			"seq": int(entry["seq"]),
			"clock": int(entry["clock"]),
		})

	_scheduled_token = scheduled_token
	_next_token = next_token
	_processed = processed
	return true


func _on_agent_due(event: Dictionary) -> void:
	var data = event.get("data", {})
	if not (data is Dictionary):
		return
	var id: int = int(data.get("id", -1))
	var token: int = int(data.get("token", -1))
	var event_time: int = int(event["time"])
	if not _store.is_alive(id):
		return
	if int(_scheduled_token.get(id, -1)) != token:
		return
	if _store.get_next_deadline(id) != event_time:
		return
	_scheduled_token.erase(id)
	_store.clear_deadline(id)
	_store.set_activity(id, int(data.get("activity_code", ACTIVITY_DUE)))
	_processed.append({
		"id": id,
		"time": event_time,
		"seq": int(event["seq"]),
		"clock": _kernel.tick_index(),
	})
