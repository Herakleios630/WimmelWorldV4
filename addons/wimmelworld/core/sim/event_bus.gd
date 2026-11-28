class_name WWEventBus
extends RefCounted

## Lightweight decoupled event bus. Systems emit facts about the world and
## other systems react without hard references. A small ring history is kept
## for debugging and for the event log overlay.

signal any_event(event: Dictionary)

const MAX_HISTORY := 256

var tick: int = 0
var _listeners: Dictionary = {}
var _history: Array = []


func subscribe(event_type: StringName, callback: Callable) -> void:
	if not callback.is_valid():
		return
	if not _listeners.has(event_type):
		_listeners[event_type] = []
	var callbacks: Array = _listeners[event_type]
	if not callbacks.has(callback):
		callbacks.append(callback)


func unsubscribe(event_type: StringName, callback: Callable) -> void:
	if not _listeners.has(event_type):
		return
	var callbacks: Array = _listeners[event_type]
	callbacks.erase(callback)
	if callbacks.is_empty():
		_listeners.erase(event_type)


func emit_event(event_type: StringName, data: Dictionary = {}) -> void:
	var event := {
		"type": event_type,
		"tick": tick,
		"data": data,
	}
	_history.append(event)
	if _history.size() > MAX_HISTORY:
		_history.pop_front()
	if _listeners.has(event_type):
		for callback in _listeners[event_type].duplicate():
			if callback.is_valid():
				callback.call(event)
	any_event.emit(event)


func get_history() -> Array:
	return _history


func clear() -> void:
	_listeners.clear()
	_history.clear()
	tick = 0
