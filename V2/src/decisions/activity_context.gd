extends RefCounted

## Deterministic work-resume context (V2-303).
##
## The context only remembers a pending WORK commitment (activity, target,
## building, job) plus a validity status. It never reads the world and never
## consumes RNG. Validation happens through explicit boolean or ID inputs.
## `decide_with_context` is pure: inputs and the passed context are not mutated,
## and an updated context is returned in the result.

const ModelScript = preload("res://src/decisions/activity_model.gd")

const CONTEXT_VERSION: int = 1
const NO_RESUME_ACTIVITY: int = -1

const VALIDITY_NONE: int = 0
const VALIDITY_VALID: int = 1
const VALIDITY_INVALID_TARGET: int = 2
const VALIDITY_INVALID_BUILDING: int = 3
const VALIDITY_INVALID_JOB: int = 4
const VALIDITY_INVALID_VERSION: int = 5


static func make_context(
	resume_activity: int = NO_RESUME_ACTIVITY,
	target_id: int = -1,
	building_id: int = -1,
	job_id: int = -1
) -> Dictionary:
	return {
		"version": CONTEXT_VERSION,
		"resume_activity": resume_activity,
		"resume_target_id": target_id,
		"resume_building_id": building_id,
		"resume_job_id": job_id,
		"validity": VALIDITY_NONE,
	}


static func decide_with_context(inputs: Dictionary, context: Dictionary = {}) -> Dictionary:
	var model = ModelScript.new()
	var activity: int = model.decide(inputs)
	var state: Dictionary = _normalize_context(context)
	var result: Dictionary = {
		"activity": activity,
		"resumed": false,
		"validity": VALIDITY_NONE,
		"context": state,
	}

	if int(state["version"]) != CONTEXT_VERSION:
		state["validity"] = VALIDITY_INVALID_VERSION
		result["validity"] = VALIDITY_INVALID_VERSION
		return result

	if _is_interruption(activity):
		if int(inputs.get("current_activity", ModelScript.ACTIVITY_IDLE)) == ModelScript.ACTIVITY_WORK:
			_record_interruption(inputs, state)
		result["validity"] = int(state.get("validity", VALIDITY_NONE))
		return result

	if activity == ModelScript.ACTIVITY_WORK or activity == ModelScript.ACTIVITY_IDLE:
		if int(state.get("resume_activity", NO_RESUME_ACTIVITY)) == ModelScript.ACTIVITY_WORK:
			var validity: int = _validity_of(inputs, state)
			state["validity"] = validity
			result["validity"] = validity
			if validity == VALIDITY_VALID:
				result["activity"] = ModelScript.ACTIVITY_WORK
				result["resumed"] = true
		else:
			state["validity"] = VALIDITY_NONE
			result["validity"] = VALIDITY_NONE
	else:
		result["validity"] = int(state.get("validity", VALIDITY_NONE))

	result["context"] = state
	return result


static func _is_interruption(activity: int) -> bool:
	return (
		activity == ModelScript.ACTIVITY_DANGER
		or activity == ModelScript.ACTIVITY_SEEK_FOOD
		or activity == ModelScript.ACTIVITY_SLEEP
	)


static func _normalize_context(context: Dictionary) -> Dictionary:
	if context.is_empty():
		return make_context()
	var state: Dictionary = context.duplicate(true)
	if not state.has("version"):
		state["version"] = -1
	if not state.has("resume_activity"):
		state["resume_activity"] = NO_RESUME_ACTIVITY
	if not state.has("resume_target_id"):
		state["resume_target_id"] = -1
	if not state.has("resume_building_id"):
		state["resume_building_id"] = -1
	if not state.has("resume_job_id"):
		state["resume_job_id"] = -1
	if not state.has("validity"):
		state["validity"] = VALIDITY_NONE
	return state


static func _record_interruption(inputs: Dictionary, state: Dictionary) -> void:
	if int(state.get("resume_activity", NO_RESUME_ACTIVITY)) == ModelScript.ACTIVITY_WORK:
		return
	state["resume_activity"] = ModelScript.ACTIVITY_WORK
	state["resume_target_id"] = int(inputs.get("target_id", -1))
	state["resume_building_id"] = int(inputs.get("building_id", -1))
	state["resume_job_id"] = int(inputs.get("job_id", -1))
	state["validity"] = VALIDITY_NONE


static func _validity_of(inputs: Dictionary, state: Dictionary) -> int:
	if int(state.get("version", -1)) != CONTEXT_VERSION:
		return VALIDITY_INVALID_VERSION
	if int(state.get("resume_activity", NO_RESUME_ACTIVITY)) != ModelScript.ACTIVITY_WORK:
		return VALIDITY_NONE
	if not _component_valid(
		inputs, "target_id", "target_valid", int(state.get("resume_target_id", -1))
	):
		return VALIDITY_INVALID_TARGET
	if not _component_valid(
		inputs, "building_id", "building_valid", int(state.get("resume_building_id", -1))
	):
		return VALIDITY_INVALID_BUILDING
	if not _component_valid(
		inputs, "job_id", "job_valid", int(state.get("resume_job_id", -1))
	):
		return VALIDITY_INVALID_JOB
	return VALIDITY_VALID


static func _component_valid(
	inputs: Dictionary, id_key: String, bool_key: String, resume_id: int
) -> bool:
	if inputs.has(bool_key):
		return bool(inputs[bool_key])
	if resume_id >= 0 and inputs.has(id_key):
		return int(inputs[id_key]) == resume_id
	return false
