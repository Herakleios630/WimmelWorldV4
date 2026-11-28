extends RefCounted

## Own V2 job catalog (P1-04 foundation).
##
## Validates a small JSON job list. It reads no simulation state, uses no RNG,
## clock or events, and never assigns agents. Job IDs are stable strings and may
## be referenced by SettlementRuntime workplace metadata.

const DEFAULT_JOB_PATHS: Array[String] = ["res://data/jobs/core.json"]
const SUPPORTED_SCHEMA_VERSION: int = 1
const REQUIRED_FIELDS: Array[String] = [
	"id", "display_name", "workplace_kind", "primary_resource", "seasonal",
]
const KNOWN_WORKPLACE_KINDS: Array[String] = [
	"field", "woodcutter", "quarry", "gatherer", "hunter_lodge", "butcher",
	"market", "storage", "construction", "keep", "none",
]

var _errors: Array[String] = []
var _loaded: bool = false
var _jobs: Dictionary = {}


func load_defaults() -> bool:
	return load_from_paths(DEFAULT_JOB_PATHS)


func load_from_paths(paths: Array) -> bool:
	_reset()
	var records: Array = []
	for path in _sorted_paths(paths):
		var read: Dictionary = _read_json(path)
		if not bool(read["ok"]):
			continue
		var value = read["value"]
		if not (value is Dictionary):
			_error("job file '%s': expected a single JSON object" % path)
			continue
		records.append(value)
	return load_from_records(records)


func load_from_records(records: Array) -> bool:
	_reset()
	_loaded = true
	if records.size() != 1:
		_error("job catalog requires exactly one document")
		return false
	var raw = records[0]
	if not (raw is Dictionary):
		_error("job catalog document must be a dictionary")
		return false
	var doc: Dictionary = raw
	if int(doc.get("schema_version", -1)) != SUPPORTED_SCHEMA_VERSION:
		_error("unsupported job schema version")
		return false
	var jobs_value = doc.get("jobs", null)
	if not (jobs_value is Array):
		_error("jobs must be an array")
		return false
	var next: Dictionary = {}
	for raw_job in jobs_value:
		if not (raw_job is Dictionary):
			_error("job entry must be a dictionary")
			continue
		var job: Dictionary = raw_job
		var id: String = String(job.get("id", ""))
		if id.is_empty() or next.has(id):
			_error("job id must be unique and non-empty")
			continue
		for field in REQUIRED_FIELDS:
			if not job.has(field):
				_error("job '%s' is missing '%s'" % [id, field])
		var kind: String = String(job.get("workplace_kind", ""))
		if kind not in KNOWN_WORKPLACE_KINDS:
			_error("job '%s' has unknown workplace_kind '%s'" % [id, kind])
		if typeof(job.get("seasonal")) != TYPE_BOOL:
			_error("job '%s' seasonal must be bool" % id)
		next[id] = {
			"id": id,
			"display_name": String(job.get("display_name", id)),
			"workplace_kind": kind,
			"primary_resource": String(job.get("primary_resource", "")),
			"seasonal": bool(job.get("seasonal", false)),
		}
	_jobs = next
	return _errors.is_empty()


func is_loaded() -> bool:
	return _loaded


func is_valid() -> bool:
	return _loaded and _errors.is_empty()


func errors() -> Array[String]:
	var result: Array[String] = []
	result.assign(_errors)
	result.sort()
	return result


func ids() -> Array[String]:
	var result: Array[String] = []
	for key in _jobs.keys():
		result.append(String(key))
	result.sort()
	return result


func has_job(id: String) -> bool:
	return _jobs.has(id)


func get_job(id: String) -> Dictionary:
	if not _jobs.has(id):
		return {}
	return (_jobs[id] as Dictionary).duplicate(true)


func job_count() -> int:
	return _jobs.size()


func get_state() -> Dictionary:
	return {
		"schema_version": SUPPORTED_SCHEMA_VERSION,
		"jobs": _jobs.duplicate(true),
	}


func _reset() -> void:
	_errors.clear()
	_jobs.clear()
	_loaded = false


func _error(message: String) -> void:
	_errors.append(message)


func _sorted_paths(paths: Array) -> Array[String]:
	var result: Array[String] = []
	for path in paths:
		result.append(String(path))
	result.sort()
	return result


func _read_json(path: String) -> Dictionary:
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		_error("cannot read '%s'" % path)
		return {"ok": false, "value": null}
	var parsed = JSON.parse_string(file.get_as_text())
	file.close()
	if parsed == null:
		_error("invalid JSON in '%s'" % path)
		return {"ok": false, "value": null}
	return {"ok": true, "value": parsed}
