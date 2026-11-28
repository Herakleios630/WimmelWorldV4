extends "res://src/agents/agent_store.gd"

## V2-203 extension of the hybrid agent store.
##
## Adds hot arrays for position, hunger and energy on top of the base store's
## hot fields (ids, alive, activity, next deadline). The base file stays
## unchanged; ids and stable slots are inherited.
##
## `create_agent_bare` never allocates a per-agent metadata dictionary and is
## the allocation-free hot path used by the 10k test. Every field has exactly
## one authoritative owner; no field is mirrored. The initial hunger/energy
## values are neutral initial values; this slice defines no need
## semantics.

const INITIAL_HUNGER: float = 0.0
const INITIAL_ENERGY: float = 0.0
const SAVE_VERSION: int = 1

var _position: Array[Vector2] = []
var _hunger: Array[float] = []
var _energy: Array[float] = []


func create_agent(meta: Dictionary = {}) -> int:
	var id: int = create_agent_bare()
	if not meta.is_empty():
		_meta[id] = meta.duplicate(true)
	return id


func create_agent_bare() -> int:
	var id: int = _next_id
	_next_id += 1
	var slot: int = _ids.size()
	_ids.append(id)
	_alive.append(true)
	_activity_code.append(INITIAL_ACTIVITY)
	_next_deadline.append(NO_DEADLINE)
	_slot_by_id[id] = slot
	_position.append(Vector2.ZERO)
	_hunger.append(INITIAL_HUNGER)
	_energy.append(INITIAL_ENERGY)
	return id


func remove_agent(id: int) -> void:
	var slot: int = _slot_of(id)
	super.remove_agent(id)
	if slot >= 0:
		_position[slot] = Vector2.ZERO
		_hunger[slot] = INITIAL_HUNGER
		_energy[slot] = INITIAL_ENERGY


func get_slot(id: int) -> int:
	return _slot_of(id)


func cold_metadata_count() -> int:
	return _meta.size()


func get_position(id: int) -> Vector2:
	var slot: int = _slot_of(id)
	if slot < 0:
		return Vector2.ZERO
	return _position[slot]


func set_position(id: int, position: Vector2) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStateStore.set_position: unknown agent %d" % id)
		return
	_position[slot] = position


func get_hunger(id: int) -> float:
	var slot: int = _slot_of(id)
	if slot < 0:
		return INITIAL_HUNGER
	return _hunger[slot]


func set_hunger(id: int, value: float) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStateStore.set_hunger: unknown agent %d" % id)
		return
	_hunger[slot] = value


func get_energy(id: int) -> float:
	var slot: int = _slot_of(id)
	if slot < 0:
		return INITIAL_ENERGY
	return _energy[slot]


func set_energy(id: int, value: float) -> void:
	var slot: int = _slot_of(id)
	if slot < 0:
		push_error("AgentStateStore.set_energy: unknown agent %d" % id)
		return
	_energy[slot] = value


func get_state() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"ids": _ids.duplicate(),
		"alive": _alive.duplicate(),
		"activity": _activity_code.duplicate(),
		"next_deadline": _next_deadline.duplicate(),
		"meta": _meta.duplicate(true),
		"slots": _slot_by_id.duplicate(),
		"next_id": _next_id,
		"position": _position.duplicate(),
		"hunger": _hunger.duplicate(),
		"energy": _energy.duplicate(),
	}


## Replaces the whole store on success. Unknown versions and inconsistent
## records are rejected without touching the current store.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("AgentStateStore.set_state: unsupported state version")
		return false
	var ids_data = state.get("ids", null)
	var alive_data = state.get("alive", null)
	var activity_data = state.get("activity", null)
	var deadline_data = state.get("next_deadline", null)
	var meta_data = state.get("meta", null)
	var slots_data = state.get("slots", null)
	var position_data = state.get("position", null)
	var hunger_data = state.get("hunger", null)
	var energy_data = state.get("energy", null)
	if not (ids_data is Array) or not (alive_data is Array):
		push_error("AgentStateStore.set_state: ids and alive must be arrays")
		return false
	if not (activity_data is Array) or not (deadline_data is Array):
		push_error("AgentStateStore.set_state: activity and deadline must be arrays")
		return false
	if not (position_data is Array) or not (hunger_data is Array):
		push_error("AgentStateStore.set_state: position and hunger must be arrays")
		return false
	if not (energy_data is Array):
		push_error("AgentStateStore.set_state: energy must be an array")
		return false
	if not (meta_data is Dictionary) or not (slots_data is Dictionary):
		push_error("AgentStateStore.set_state: meta and slots must be dictionaries")
		return false
	var count: int = ids_data.size()
	if (
		alive_data.size() != count
		or activity_data.size() != count
		or deadline_data.size() != count
		or position_data.size() != count
		or hunger_data.size() != count
		or energy_data.size() != count
	):
		push_error("AgentStateStore.set_state: hot field arrays differ in length")
		return false
	var next_id_value = state.get("next_id", null)
	if typeof(next_id_value) != TYPE_INT:
		push_error("AgentStateStore.set_state: next_id must be an int")
		return false
	var next_id: int = int(next_id_value)
	if next_id < 1:
		push_error("AgentStateStore.set_state: next_id must be >= 1")
		return false

	var ids: Array[int] = []
	var alive: Array[bool] = []
	var activity: Array[int] = []
	var deadline: Array[int] = []
	var position: Array[Vector2] = []
	var hunger: Array[float] = []
	var energy: Array[float] = []
	var index_by_id: Dictionary = {}
	var max_id: int = 0
	for index in range(count):
		var id_value = ids_data[index]
		if typeof(id_value) != TYPE_INT:
			push_error("AgentStateStore.set_state: id %d is not an int" % index)
			return false
		var id: int = int(id_value)
		if id < 1:
			push_error("AgentStateStore.set_state: id %d is not positive" % index)
			return false
		if index_by_id.has(id):
			push_error("AgentStateStore.set_state: duplicate id %d" % id)
			return false
		if typeof(alive_data[index]) != TYPE_BOOL:
			push_error("AgentStateStore.set_state: alive entry %d is not a bool" % index)
			return false
		if typeof(activity_data[index]) != TYPE_INT:
			push_error("AgentStateStore.set_state: activity entry %d is not an int" % index)
			return false
		if typeof(deadline_data[index]) != TYPE_INT:
			push_error("AgentStateStore.set_state: deadline entry %d is not an int" % index)
			return false
		var point = position_data[index]
		if not (point is Vector2):
			push_error("AgentStateStore.set_state: position entry %d is not a Vector2" % index)
			return false
		if typeof(hunger_data[index]) != TYPE_FLOAT:
			push_error("AgentStateStore.set_state: hunger entry %d is not a float" % index)
			return false
		if typeof(energy_data[index]) != TYPE_FLOAT:
			push_error("AgentStateStore.set_state: energy entry %d is not a float" % index)
			return false
		index_by_id[id] = index
		ids.append(id)
		alive.append(bool(alive_data[index]))
		activity.append(int(activity_data[index]))
		deadline.append(int(deadline_data[index]))
		position.append(point)
		hunger.append(float(hunger_data[index]))
		energy.append(float(energy_data[index]))
		if id > max_id:
			max_id = id

	if count > 0 and next_id <= max_id:
		push_error("AgentStateStore.set_state: next_id is not greater than max id")
		return false

	var meta: Dictionary = {}
	for key in meta_data:
		var meta_id: int = int(key)
		if not index_by_id.has(meta_id):
			push_error("AgentStateStore.set_state: meta references unknown id %d" % meta_id)
			return false
		if meta.has(meta_id):
			push_error("AgentStateStore.set_state: duplicate meta id %d" % meta_id)
			return false
		var value = meta_data[key]
		if not (value is Dictionary):
			push_error("AgentStateStore.set_state: meta value %d is not a dictionary" % meta_id)
			return false
		meta[meta_id] = value.duplicate(true)

	var slots: Dictionary = {}
	for key in slots_data:
		var slot_id: int = int(key)
		if not index_by_id.has(slot_id):
			push_error("AgentStateStore.set_state: slot map references unknown id %d" % slot_id)
			return false
		if slots.has(slot_id):
			push_error("AgentStateStore.set_state: duplicate slot entry %d" % slot_id)
			return false
		if int(slots_data[key]) != int(index_by_id[slot_id]):
			push_error("AgentStateStore.set_state: slot for id %d is inconsistent" % slot_id)
			return false
		slots[slot_id] = int(index_by_id[slot_id])
	if slots.size() != count:
		push_error("AgentStateStore.set_state: slot map is incomplete")
		return false

	_ids = ids
	_alive = alive
	_activity_code = activity
	_next_deadline = deadline
	_meta = meta
	_slot_by_id = slots
	_next_id = next_id
	_position = position
	_hunger = hunger
	_energy = energy
	return true
