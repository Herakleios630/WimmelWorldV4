extends RefCounted

## Builds deterministic settlement × job cohort records from a live runtime.
##
## This is the bridge into super-speed mode. It does not simulate cohorts yet;
## it only freezes the current population distribution into aggregate records.
## No RNG, camera, readback order or dictionary iteration affects the result.

static func from_runtime(runtime) -> Array:
	if runtime == null:
		return []
	var buckets: Dictionary = {}
	for id in runtime.agent_ids():
		var sid: String = String(runtime.settlement_for(int(id)))
		var job: String = String(runtime.job_for(int(id)))
		if job.is_empty():
			job = "unassigned"
		var key: String = "%s|%s" % [sid, job]
		buckets[key] = int(buckets.get(key, 0)) + 1
	var keys: Array = buckets.keys()
	keys.sort()
	var result: Array = []
	for key in keys:
		var parts: PackedStringArray = String(key).split("|", false, 1)
		if parts.size() != 2:
			continue
		result.append({
			"settlement_id": String(parts[0]),
			"job_id": String(parts[1]),
			"population": int(buckets[key]),
		})
	return result


static func population(records: Array) -> int:
	var total: int = 0
	for raw in records:
		if raw is Dictionary:
			total += maxi(0, int((raw as Dictionary).get("population", 0)))
	return total


static func by_settlement(records: Array) -> Dictionary:
	var result: Dictionary = {}
	for raw in records:
		if not (raw is Dictionary):
			continue
		var record: Dictionary = raw
		var sid: String = String(record.get("settlement_id", ""))
		if sid.is_empty():
			continue
		if not result.has(sid):
			result[sid] = []
		(result[sid] as Array).append(record.duplicate(true))
	for sid in result.keys():
		(result[sid] as Array).sort_custom(
			func(a, b) -> bool:
				return String(a.get("job_id", "")) < String(b.get("job_id", ""))
		)
	return result
