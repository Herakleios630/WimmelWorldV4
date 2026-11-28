class_name WWWoodWorkAccount
extends RefCounted

const VERSION := 1
const TERM_TICKS := 30

var building_id := -1
var order: Array = []
var cursor_id := -1
var active: Dictionary = {}
var open_start: Dictionary = {}
var pending: Dictionary = {}
var last_term := 0


func _init(p_building_id: int = -1) -> void:
	building_id = p_building_id


func enter(participant_id: int, time: int) -> void:
	if not order.has(participant_id):
		order.append(participant_id)
	active[participant_id] = true
	open_start[participant_id] = time
	if cursor_id < 0:
		cursor_id = participant_id


func exit(participant_id: int, time: int) -> void:
	if active.get(participant_id, false):
		_close(participant_id, time)
	if cursor_id == participant_id:
		cursor_id = _successor(participant_id)


func remove(participant_id: int, time: int) -> void:
	exit(participant_id, time)


func is_active(participant_id: int) -> bool:
	return active.get(participant_id, false)


func take_pending(participant_id: int) -> Array:
	if not pending.has(participant_id):
		return []
	var intervals: Array = pending[participant_id]
	pending.erase(participant_id)
	return intervals


func materialize(term_time: int) -> Array:
	var due := []
	var start_index := _index_of(cursor_id)
	if start_index < 0:
		start_index = 0
	var first_due_id := -1
	for offset in order.size():
		var participant_id: int = order[(start_index + offset) % order.size()]
		var intervals := []
		if active.get(participant_id, false):
			intervals.append([int(open_start[participant_id]), term_time])
			open_start[participant_id] = term_time
		if pending.has(participant_id):
			intervals.append_array(pending[participant_id])
			pending.erase(participant_id)
		if not intervals.is_empty():
			due.append({"id": participant_id, "intervals": intervals})
			if first_due_id < 0:
				first_due_id = participant_id
	if first_due_id >= 0:
		cursor_id = _successor(first_due_id)
	_remove_inactive_without_pending()
	last_term = term_time
	return due


func _close(participant_id: int, time: int) -> void:
	var start := int(open_start.get(participant_id, time))
	if time > start:
		if not pending.has(participant_id):
			pending[participant_id] = []
		pending[participant_id].append([start, time])
	active.erase(participant_id)
	open_start.erase(participant_id)


func _successor(participant_id: int) -> int:
	var index := _index_of(participant_id)
	if index < 0 or order.is_empty():
		return -1
	for offset in range(1, order.size() + 1):
		var candidate: int = order[(index + offset) % order.size()]
		if active.get(candidate, false) or pending.has(candidate):
			return candidate
	return -1


func _index_of(participant_id: int) -> int:
	for i in order.size():
		if int(order[i]) == participant_id:
			return i
	return -1


func _remove_inactive_without_pending() -> void:
	var kept := []
	for participant_id in order:
		if active.get(participant_id, false) or pending.has(participant_id):
			kept.append(participant_id)
	order = kept
	if not order.is_empty() and _index_of(cursor_id) < 0:
		cursor_id = int(order[0])
	elif order.is_empty():
		cursor_id = -1


func get_state() -> Dictionary:
	var participants := []
	for participant_id in order:
		participants.append({
			"id": participant_id,
			"active": bool(active.get(participant_id, false)),
			"open_start": int(open_start.get(participant_id, 0)),
			"pending": pending.get(participant_id, []).duplicate(true),
		})
	return {
		"version": VERSION,
		"building_id": building_id,
		"term_ticks": TERM_TICKS,
		"order": participants,
		"cursor_id": cursor_id,
		"last_term": last_term,
	}


func set_state(state: Dictionary) -> void:
	if int(state.get("version", -1)) != VERSION:
		return
	building_id = int(state.get("building_id", -1))
	last_term = int(state.get("last_term", 0))
	order.clear()
	active.clear()
	open_start.clear()
	pending.clear()
	for entry in state.get("order", []):
		var participant_id := int(entry.get("id", -1))
		if participant_id < 0:
			continue
		order.append(participant_id)
		if bool(entry.get("active", false)):
			active[participant_id] = true
			open_start[participant_id] = int(entry.get("open_start", last_term))
		var saved_pending: Array = entry.get("pending", [])
		if not saved_pending.is_empty():
			pending[participant_id] = saved_pending.duplicate(true)
	cursor_id = int(state.get("cursor_id", -1))
	if not order.is_empty() and _index_of(cursor_id) < 0:
		cursor_id = int(order[0])