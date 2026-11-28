extends RefCounted

## Pure per-target wake-up version registry for V2-305.
##
## Owns exactly one monotone version per target id. Each announce() call is one
## external change and produces exactly one record; callers turn every record
## into its own event. There is no coalescing, no clock, no scheduler, no RNG,
## no world access and no event scheduling in this class.

const SOURCE_DANGER: String = "danger"
const SOURCE_JOB: String = "job"
const SOURCE_BUILDING: String = "building"
const SOURCE_PATH: String = "path"

var _versions: Dictionary = {}


func announce(id: int, source: String, reason: String, time: int) -> Dictionary:
	var version: int = int(_versions.get(id, 0)) + 1
	_versions[id] = version
	return {
		"id": id,
		"version": version,
		"source": source,
		"reason": reason,
		"time": time,
	}


func is_current(id: int, version: int) -> bool:
	if not _versions.has(id):
		return false
	return int(_versions[id]) == version


func get_current_version(id: int) -> int:
	return int(_versions.get(id, 0))


func reset() -> void:
	_versions.clear()


func get_state() -> Dictionary:
	return {"versions": _versions.duplicate(true)}


func set_state(state: Dictionary) -> void:
	_versions.clear()
	var versions = state.get("versions", {})
	if versions is Dictionary:
		for id in versions:
			_versions[int(id)] = int(versions[id])
