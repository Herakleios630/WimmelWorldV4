extends RefCounted

## Minimal hybrid agent store (V2-106).
##
## Hot fields live in compact arrays indexed by a stable slot. Cold, rarely
## mutated state lives in per-agent metadata dictionaries keyed by agent id.
## Every field has exactly one authoritative owner; no field is mirrored.

const INITIAL_ACTIVITY: int = 0
const NO_DEADLINE: int = -1

var _ids: Array[int] = []
var _alive: Array[bool] = []
var _activity_code: Array[int] = []
var _next_deadline: Array[int] = []
var _meta: Dictionary = {}
var _slot_by_id: Dictionary = {}
var _next_id: int = 1


func create_agent(meta: Dictionary = {}) -> int:
	var id: int = _next_id
	_next_id += 1
	var slot: int = _ids.size()
	_ids.append(id)
	_alive.append(true)
	_activity_code.append(INITIAL_ACTIVITY)
	_next_deadline.append(NO_DEADLINE)
	_slot_by_id[id] = slot
	if not meta.is_empty():
		_meta[id] = meta.duplicate(true)
	return id


func remove_agent(id: int) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStore.remove_agent: unknown agent %d" % id)
		return
	_alive[slot] = false
	_next_deadline[slot] = NO_DEADLINE


func has_agent(id: int) -> bool:
	return _slot_by_id.has(id)


func is_alive(id: int) -> bool:
	var slot: int = _slot_of(id)
	return slot >= 0 and _alive[slot]


func count_alive() -> int:
	var count: int = 0
	for alive in _alive:
		if alive:
			count += 1
	return count


func get_ids() -> Array[int]:
	return _ids.duplicate()


func get_alive_ids() -> Array[int]:
	var result: Array[int] = []
	for slot in range(_ids.size()):
		if _alive[slot]:
			result.append(_ids[slot])
	return result


func get_activity(id: int) -> int:
	var slot: int = _slot_of(id)
	if slot < 0:
		return INITIAL_ACTIVITY
	return _activity_code[slot]


func set_activity(id: int, code: int) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStore.set_activity: unknown agent %d" % id)
		return
	_activity_code[slot] = code


func get_next_deadline(id: int) -> int:
	var slot: int = _slot_of(id)
	if slot < 0:
		return NO_DEADLINE
	return _next_deadline[slot]


func set_next_deadline(id: int, time: int) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStore.set_next_deadline: unknown agent %d" % id)
		return
	_next_deadline[slot] = time


func clear_deadline(id: int) -> void:
	set_next_deadline(id, NO_DEADLINE)


func get_metadata(id: int) -> Dictionary:
	if not _meta.has(id):
		return {}
	return _meta[id].duplicate(true)


func set_metadata(id: int, key: String, value: Variant) -> void:
	if not _meta.has(id):
		_meta[id] = {}
	_meta[id][key] = value


func _slot_of(id: int) -> int:
	return int(_slot_by_id.get(id, -1))
