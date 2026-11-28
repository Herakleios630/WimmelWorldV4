extends RefCounted

const DEFAULT_SETTLEMENT_PATHS: Array[String] = [
	"res://data/settlements/north.json",
	"res://data/settlements/south.json",
]

const SETTLEMENT_REQUIRED_FIELDS: Array[String] = [
	"id",
	"display_name",
	"faction_id",
	"center",
	"providers",
]

const PROVIDER_REQUIRED_FIELDS: Array[String] = [
	"id",
	"resource_id",
	"tile",
]

const NO_TILE: Vector2i = Vector2i(-1, -1)

var _errors: Array[String] = []
var _settlements: Dictionary = {}
var _loaded: bool = false


func load_defaults() -> bool:
	return load_from_paths(DEFAULT_SETTLEMENT_PATHS)


func load_from_paths(paths: Array) -> bool:
	_reset()

	var records: Array = []
	var reads_ok: bool = true

	for path in _sorted_paths(paths):
		var read: Dictionary = _read_json(path)
		if not bool(read["ok"]):
			reads_ok = false
			continue
		var data: Variant = read["value"]
		if typeof(data) != TYPE_DICTIONARY:
			_error("settlement file '%s': expected a single JSON object" % path)
			reads_ok = false
			continue
		records.append(data)

	if not reads_ok:
		return false

	return load_from_records(records)


func load_from_records(records: Array) -> bool:
	_reset()
	_loaded = true

	var seen_settlements: Dictionary = {}
	var seen_providers: Dictionary = {}

	for raw in records:
		_validate_settlement(raw, seen_settlements, seen_providers)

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


func has_settlement(id: String) -> bool:
	return _settlements.has(id)


func settlement_ids() -> Array[String]:
	var result: Array[String] = []
	for key in _settlements.keys():
		result.append(String(key))
	result.sort()
	return result


func resource_ids() -> Array[String]:
	var seen: Dictionary = {}
	for settlement_id in settlement_ids():
		var settlement: Dictionary = _settlements[settlement_id]
		for provider in settlement["providers"]:
			seen[String(provider["resource_id"])] = true
	var result: Array[String] = []
	for key in seen.keys():
		result.append(String(key))
	result.sort()
	return result


func get_settlement(id: String) -> Dictionary:
	if not _settlements.has(id):
		return {}
	return (_settlements[id] as Dictionary).duplicate(true)


func providers() -> Array:
	var result: Array = []
	for settlement_id in settlement_ids():
		var settlement: Dictionary = _settlements[settlement_id]
		for provider in settlement["providers"]:
			var entry: Dictionary = (provider as Dictionary).duplicate(true)
			entry["settlement_id"] = settlement_id
			result.append(entry)
	result.sort_custom(func(a, b): return String(a["id"]) < String(b["id"]))
	return result


func providers_for_settlement(id: String) -> Array:
	var result: Array = []
	for provider in providers():
		if String(provider.get("settlement_id", "")) == id:
			result.append(provider)
	return result


func providers_for_resource(resource_id: String) -> Array:
	var result: Array = []
	for provider in providers():
		if String(provider.get("resource_id", "")) == resource_id:
			result.append(provider)
	return result


func get_state() -> Dictionary:
	var records: Array = []
	for settlement_id in settlement_ids():
		records.append((_settlements[settlement_id] as Dictionary).duplicate(true))
	return {
		"valid": is_valid(),
		"errors": errors(),
		"settlements": records,
	}


func _reset() -> void:
	_errors = []
	_settlements = {}
	_loaded = false


func _error(message: String) -> void:
	_errors.append(message)


func _validate_settlement(
	raw: Variant,
	seen_settlements: Dictionary,
	seen_providers: Dictionary
) -> void:
	if typeof(raw) != TYPE_DICTIONARY:
		_error("settlements: entry is not a JSON object")
		return
	var record: Dictionary = raw
	if not record.has("id") or not _is_non_empty_string(record["id"]):
		_error("settlement: entry requires a non-empty string 'id'")
		return
	var id: String = String(record["id"])
	if seen_settlements.has(id):
		_error("settlements: duplicate id '%s'" % id)
		return
	seen_settlements[id] = true
	if not _require_fields("settlement '%s'" % id, record, SETTLEMENT_REQUIRED_FIELDS):
		return

	var ok: bool = true
	if not _is_non_empty_string(record["display_name"]):
		_error("settlement '%s': 'display_name' must be a non-empty string" % id)
		ok = false
	if not _is_non_empty_string(record["faction_id"]):
		_error("settlement '%s': 'faction_id' must be a non-empty string" % id)
		ok = false

	var center: Vector2i = _normalize_tile(record["center"])
	if center == NO_TILE:
		_error("settlement '%s': 'center' must be a tile of two non-negative integers" % id)
		ok = false

	var normalized_providers: Array = []
	var providers_value: Variant = record["providers"]
	if typeof(providers_value) != TYPE_ARRAY:
		_error("settlement '%s': 'providers' must be an array" % id)
		ok = false
	elif (providers_value as Array).is_empty():
		_error("settlement '%s': 'providers' must not be empty" % id)
		ok = false
	else:
		for raw_provider in providers_value:
			var provider: Dictionary = _validate_provider(id, raw_provider, seen_providers)
			if provider.is_empty():
				ok = false
			else:
				normalized_providers.append(provider)

	if not ok:
		return

	normalized_providers.sort_custom(
		func(a, b): return String(a["id"]) < String(b["id"])
	)
	var normalized: Dictionary = record.duplicate(true)
	normalized["center"] = [center.x, center.y]
	normalized["providers"] = normalized_providers
	_settlements[id] = normalized


func _validate_provider(
	settlement_id: String,
	raw: Variant,
	seen_providers: Dictionary
) -> Dictionary:
	if typeof(raw) != TYPE_DICTIONARY:
		_error("settlement '%s': provider entry is not a JSON object" % settlement_id)
		return {}
	var provider: Dictionary = raw
	if not provider.has("id") or not _is_non_empty_string(provider["id"]):
		_error("settlement '%s': provider requires a non-empty string 'id'" % settlement_id)
		return {}
	var id: String = String(provider["id"])
	if seen_providers.has(id):
		_error("providers: duplicate provider id '%s'" % id)
		return {}
	seen_providers[id] = true
	if not _require_fields("provider '%s'" % id, provider, PROVIDER_REQUIRED_FIELDS):
		return {}

	var ok: bool = true
	if not _is_non_empty_string(provider["resource_id"]):
		_error("provider '%s': 'resource_id' must be a non-empty string" % id)
		ok = false
	var tile: Vector2i = _normalize_tile(provider["tile"])
	if tile == NO_TILE:
		_error("provider '%s': 'tile' must be a tile of two non-negative integers" % id)
		ok = false
	if not ok:
		return {}

	var normalized: Dictionary = provider.duplicate(true)
	normalized["tile"] = [tile.x, tile.y]
	return normalized


func _require_fields(context: String, record: Dictionary, fields: Array[String]) -> bool:
	var ok: bool = true
	for field in fields:
		if not record.has(field):
			_error("%s: missing required field '%s'" % [context, field])
			ok = false
	return ok


func _read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		_error("file not found: '%s'" % path)
		return {"ok": false, "value": null}
	var text: String = FileAccess.get_file_as_string(path)
	if text.is_empty():
		_error("file is empty or unreadable: '%s'" % path)
		return {"ok": false, "value": null}
	var parser: JSON = JSON.new()
	var parse_result: int = parser.parse(text)
	if parse_result != OK:
		_error(
			"%s: JSON parse error at line %d: %s"
			% [path, parser.get_error_line(), parser.get_error_message()]
		)
		return {"ok": false, "value": null}
	return {"ok": true, "value": parser.data}


func _sorted_paths(paths: Array) -> Array[String]:
	var result: Array[String] = []
	for path in paths:
		result.append(String(path))
	result.sort()
	return result


func _normalize_tile(value: Variant) -> Vector2i:
	if value is Vector2i:
		var tile: Vector2i = value
		if tile.x < 0 or tile.y < 0:
			return NO_TILE
		return tile
	if typeof(value) != TYPE_ARRAY:
		return NO_TILE
	var array: Array = value
	if array.size() != 2:
		return NO_TILE
	if not _is_integral_number(array[0]) or not _is_integral_number(array[1]):
		return NO_TILE
	var x: int = int(round(float(array[0])))
	var y: int = int(round(float(array[1])))
	if x < 0 or y < 0:
		return NO_TILE
	return Vector2i(x, y)


func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false
