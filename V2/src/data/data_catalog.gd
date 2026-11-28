extends RefCounted

## Minimal deterministic V2 data catalog (V2-205).
##
## Loads and validates an own V2 species/faction/trait schema from explicit
## JSON paths or from already parsed records. This slice owns no world, RNG,
## agent or gameplay state: it only produces validated, read-only catalog
## records. Validation never substitutes silent defaults for required fields;
## every missing field, wrong type, duplicate id or dangling reference is
## reported through `errors()`.
##
## Determinism: input path arrays and record arrays are treated as unordered.
## Validated state is always returned with ids sorted, so identical content
## yields identical data regardless of file or record order.

const DEFAULT_SPECIES_PATHS: Array[String] = ["res://data/species/human.json"]
const DEFAULT_FACTION_PATHS: Array[String] = ["res://data/factions/valley.json"]
const DEFAULT_TRAIT_PATHS: Array[String] = ["res://data/traits/core.json"]

const SPECIES_REQUIRED_FIELDS: Array[String] = [
	"id",
	"display_name",
	"child_age",
	"adult_age",
	"elder_age",
	"max_age",
	"base_speed",
	"hunger_rate_per_tick",
	"energy_rate_per_tick",
	"traits",
]
const SPECIES_INTEGER_FIELDS: Array[String] = [
	"child_age",
	"adult_age",
	"elder_age",
	"max_age",
]
const SPECIES_NUMBER_FIELDS: Array[String] = [
	"base_speed",
	"hunger_rate_per_tick",
	"energy_rate_per_tick",
]

const FACTION_REQUIRED_FIELDS: Array[String] = [
	"id",
	"display_name",
	"color",
	"species_id",
]

const TRAIT_REQUIRED_FIELDS: Array[String] = [
	"id",
	"display_name",
	"modifiers",
	"description",
]

var _errors: Array[String] = []
var _species: Dictionary = {}
var _factions: Dictionary = {}
var _traits: Dictionary = {}
var _loaded: bool = false


func load_defaults() -> bool:
	return load_from_paths(DEFAULT_SPECIES_PATHS, DEFAULT_FACTION_PATHS, DEFAULT_TRAIT_PATHS)


func load_from_paths(species_paths: Array, faction_paths: Array, trait_paths: Array) -> bool:
	_reset()

	var species_records: Array = []
	var faction_records: Array = []
	var trait_records: Array = []

	var reads_ok: bool = _read_species_files(species_paths, species_records)
	if not _read_faction_files(faction_paths, faction_records):
		reads_ok = false
	if not _read_trait_files(trait_paths, trait_records):
		reads_ok = false

	if not reads_ok:
		return false

	return load_from_records(species_records, faction_records, trait_records)


func load_from_records(species_records: Array, faction_records: Array, trait_records: Array) -> bool:
	_reset()
	_loaded = true

	_validate_traits(trait_records)
	_validate_species(species_records)
	_validate_factions(faction_records)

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


func has_species(id: String) -> bool:
	return _species.has(id)


func has_faction(id: String) -> bool:
	return _factions.has(id)


func has_trait(id: String) -> bool:
	return _traits.has(id)


func species_ids() -> Array[String]:
	return _sorted_string_keys(_species)


func faction_ids() -> Array[String]:
	return _sorted_string_keys(_factions)


func trait_ids() -> Array[String]:
	return _sorted_string_keys(_traits)


func get_species(id: String) -> Dictionary:
	if not _species.has(id):
		return {}
	return (_species[id] as Dictionary).duplicate(true)


func get_faction(id: String) -> Dictionary:
	if not _factions.has(id):
		return {}
	return (_factions[id] as Dictionary).duplicate(true)


func get_trait(id: String) -> Dictionary:
	if not _traits.has(id):
		return {}
	return (_traits[id] as Dictionary).duplicate(true)


func get_state() -> Dictionary:
	return {
		"valid": is_valid(),
		"errors": errors(),
		"species": _sorted_records(_species),
		"factions": _sorted_records(_factions),
		"traits": _sorted_records(_traits),
	}


func _reset() -> void:
	_errors = []
	_species = {}
	_factions = {}
	_traits = {}
	_loaded = false


func _error(message: String) -> void:
	_errors.append(message)


func _read_species_files(paths: Array, out_records: Array) -> bool:
	var ok: bool = true
	for path in _sorted_paths(paths):
		var read: Dictionary = _read_json(path)
		if not bool(read["ok"]):
			ok = false
			continue
		var data: Variant = read["value"]
		if typeof(data) != TYPE_DICTIONARY:
			_error("species file '%s': expected a single JSON object" % path)
			ok = false
			continue
		out_records.append(data)
	return ok


func _read_faction_files(paths: Array, out_records: Array) -> bool:
	var ok: bool = true
	for path in _sorted_paths(paths):
		var read: Dictionary = _read_json(path)
		if not bool(read["ok"]):
			ok = false
			continue
		var data: Variant = read["value"]
		if typeof(data) != TYPE_DICTIONARY:
			_error("faction file '%s': expected a single JSON object" % path)
			ok = false
			continue
		out_records.append(data)
	return ok


func _read_trait_files(paths: Array, out_records: Array) -> bool:
	var ok: bool = true
	for path in _sorted_paths(paths):
		var read: Dictionary = _read_json(path)
		if not bool(read["ok"]):
			ok = false
			continue
		var data: Variant = read["value"]
		if typeof(data) != TYPE_ARRAY:
			_error("trait file '%s': expected a JSON array of traits" % path)
			ok = false
			continue
		out_records.append_array(data)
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


func _validate_traits(records: Array) -> void:
	var seen: Dictionary = {}
	for raw in records:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("traits: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("trait: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("traits: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("trait '%s'" % id, record, TRAIT_REQUIRED_FIELDS):
			continue
		var ok: bool = true
		if not _is_non_empty_string(record["display_name"]):
			_error("trait '%s': 'display_name' must be a non-empty string" % id)
			ok = false
		if typeof(record["modifiers"]) != TYPE_DICTIONARY:
			_error("trait '%s': 'modifiers' must be a JSON object" % id)
			ok = false
		if not _is_non_empty_string(record["description"]):
			_error("trait '%s': 'description' must be a non-empty string" % id)
			ok = false
		if ok:
			_traits[id] = record.duplicate(true)


func _validate_species(records: Array) -> void:
	var seen: Dictionary = {}
	for raw in records:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("species: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("species: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("species: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("species '%s'" % id, record, SPECIES_REQUIRED_FIELDS):
			continue

		var ok: bool = true
		if not _is_non_empty_string(record["display_name"]):
			_error("species '%s': 'display_name' must be a non-empty string" % id)
			ok = false
		for field in SPECIES_INTEGER_FIELDS:
			if not _is_integral_number(record[field]):
				_error("species '%s': '%s' must be an integer" % [id, field])
				ok = false
			elif float(record[field]) < 0.0:
				_error("species '%s': '%s' must not be negative" % [id, field])
				ok = false
		for field in SPECIES_NUMBER_FIELDS:
			if not _is_number(record[field]):
				_error("species '%s': '%s' must be a number" % [id, field])
				ok = false
		if ok:
			if float(record["base_speed"]) <= 0.0:
				_error("species '%s': 'base_speed' must be positive" % id)
				ok = false
			if float(record["hunger_rate_per_tick"]) <= 0.0:
				_error("species '%s': 'hunger_rate_per_tick' must be positive" % id)
				ok = false
			if float(record["energy_rate_per_tick"]) >= 0.0:
				_error("species '%s': 'energy_rate_per_tick' must be negative" % id)
				ok = false

		if typeof(record["traits"]) != TYPE_ARRAY:
			_error("species '%s': 'traits' must be an array of trait ids" % id)
			ok = false
		else:
			for trait_id in record["traits"]:
				if not _is_non_empty_string(trait_id):
					_error("species '%s': 'traits' contains a non-string id" % id)
					ok = false
				elif not _traits.has(String(trait_id)):
					_error("species '%s': unknown trait id '%s'" % [id, String(trait_id)])
					ok = false

		if ok:
			var normalized: Dictionary = record.duplicate(true)
			for field in SPECIES_INTEGER_FIELDS:
				normalized[field] = int(round(float(record[field])))
			for field in SPECIES_NUMBER_FIELDS:
				normalized[field] = float(record[field])
			_species[id] = normalized


func _validate_factions(records: Array) -> void:
	var seen: Dictionary = {}
	for raw in records:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("factions: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("faction: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("factions: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("faction '%s'" % id, record, FACTION_REQUIRED_FIELDS):
			continue

		var ok: bool = true
		if not _is_non_empty_string(record["display_name"]):
			_error("faction '%s': 'display_name' must be a non-empty string" % id)
			ok = false

		var color: Variant = record["color"]
		if typeof(color) != TYPE_ARRAY or (color as Array).size() != 3:
			_error("faction '%s': 'color' must be an array of three integers" % id)
			ok = false
		else:
			for channel in color:
				if not _is_integral_number(channel):
					_error("faction '%s': 'color' must contain integers" % id)
					ok = false
				elif float(channel) < 0.0 or float(channel) > 255.0:
					_error("faction '%s': 'color' channels must be in 0..255" % id)
					ok = false

		if not _is_non_empty_string(record["species_id"]):
			_error("faction '%s': 'species_id' must be a non-empty string" % id)
			ok = false
		elif not _species.has(String(record["species_id"])):
			_error("faction '%s': unknown species_id '%s'" % [id, String(record["species_id"])])
			ok = false

		var trait_ids: Variant = []
		if record.has("trait_ids"):
			trait_ids = record["trait_ids"]
			if typeof(trait_ids) != TYPE_ARRAY:
				_error("faction '%s': 'trait_ids' must be an array of trait ids" % id)
				ok = false
				trait_ids = []
			else:
				for trait_id in trait_ids:
					if not _is_non_empty_string(trait_id):
						_error("faction '%s': 'trait_ids' contains a non-string id" % id)
						ok = false
					elif not _traits.has(String(trait_id)):
						_error(
							"faction '%s': unknown trait id '%s'" % [id, String(trait_id)]
						)
						ok = false

		if ok:
			var normalized: Dictionary = record.duplicate(true)
			normalized["trait_ids"] = (trait_ids as Array).duplicate(true)
			var normalized_color: Array = []
			for channel in color:
				normalized_color.append(int(round(float(channel))))
			normalized["color"] = normalized_color
			_factions[id] = normalized


func _require_fields(context: String, record: Dictionary, fields: Array[String]) -> bool:
	var ok: bool = true
	for field in fields:
		if not record.has(field):
			_error("%s: missing required field '%s'" % [context, field])
			ok = false
	return ok


func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


func _is_number(value: Variant) -> bool:
	return typeof(value) == TYPE_INT or typeof(value) == TYPE_FLOAT


func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false


func _sorted_string_keys(source: Dictionary) -> Array[String]:
	var result: Array[String] = []
	for key in source.keys():
		result.append(String(key))
	result.sort()
	return result


func _sorted_records(source: Dictionary) -> Array:
	var result: Array = []
	var keys: Array = source.keys()
	keys.sort()
	for key in keys:
		result.append((source[key] as Dictionary).duplicate(true))
	return result
