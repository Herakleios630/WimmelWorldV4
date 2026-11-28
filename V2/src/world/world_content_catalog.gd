extends RefCounted

## Explicit V2 world content catalog and builder (V2-903).
##
## Loads, validates and owns one own V2 world document: schema version, map
## dimensions, settlements, buildings, resources, roads and optional blocked
## tiles. The catalog stores only validated content and exposes defensive
## copies. It owns no simulation, no Node, no camera, no UI and no RNG/clock.
##
## `load_from_paths` reads a sorted list of JSON objects. A world document is a
## single object, so exactly one document is required. `load_from_records`
## validates already parsed records.
##
## Validation is explicit: unknown schema versions, missing fields, wrong types,
## duplicate ids per category, unknown kinds, out-of-bounds tiles, non-positive
## sizes, negative amounts and dangling settlement references are reported in
## `errors()`. Invalid content is never committed, so an invalid load leaves no
## partial world behind.
##
## `build_world()` creates the authoritative `TerrainWorldMap` only when the
## loaded content is valid. The catalog never owns a second runtime map.
## Records are added in ascending content-id order, so store ids are stable for
## identical content. Each record keeps its content id as
## `content_id`; buildings and resources carry `tile` (Vector2i) and `position`
## (Vector2) for the read-only view. Roads carry `from`/`to` as Vector2 points
## plus `from_tile`/`to_tile` as Vector2i. `id_maps` maps every content id to its
## store id; settlement content ids map to their sorted index (settlements have
## no WorldMap store).

const TerrainWorldMapScript = preload("res://src/world/terrain_world_map.gd")

const DEFAULT_WORLD_CONTENT_PATHS: Array[String] = [
	"res://data/world/valley.json",
]

const SUPPORTED_SCHEMA_VERSION: int = 1
const NO_TILE: Vector2i = Vector2i(-1, -1)

const TOP_LEVEL_REQUIRED_FIELDS: Array[String] = [
	"schema_version",
	"id",
	"width",
	"height",
	"settlements",
	"buildings",
	"resources",
	"roads",
]

const SETTLEMENT_REQUIRED_FIELDS: Array[String] = ["id", "center"]
const BUILDING_REQUIRED_FIELDS: Array[String] = [
	"id",
	"settlement_id",
	"kind",
	"tile",
	"size",
]
const RESOURCE_REQUIRED_FIELDS: Array[String] = ["id", "kind", "tile", "amount"]
const ROAD_REQUIRED_FIELDS: Array[String] = ["id", "kind", "from", "to"]

## Known content kinds. Anything else is rejected instead of silently accepted.
const BUILDING_KINDS: Array[String] = ["granary", "house", "timber_yard"]
const RESOURCE_KINDS: Array[String] = ["stone", "tree"]
const ROAD_KINDS: Array[String] = ["path", "road"]

var _errors: Array[String] = []
var _loaded: bool = false

var _content_id: String = ""
var _content_version: int = 0
var _width: int = 0
var _height: int = 0

var _settlements: Dictionary = {}
var _buildings: Dictionary = {}
var _resources: Dictionary = {}
var _roads: Dictionary = {}
var _blocked: Array[Vector2i] = []


func load_defaults() -> bool:
	return load_from_paths(DEFAULT_WORLD_CONTENT_PATHS)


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
			_error("world content file '%s': expected a single JSON object" % path)
			reads_ok = false
			continue
		records.append(data)

	if not reads_ok:
		return false

	return load_from_records(records)


func load_from_records(records: Array) -> bool:
	_reset()
	_loaded = true

	if records.size() != 1:
		_error(
			"world content requires exactly one JSON object (got %d)" % records.size()
		)
		return false

	var validated: Dictionary = _validate_document(records[0])
	if not _errors.is_empty():
		return false

	_commit(validated)
	return true


func is_loaded() -> bool:
	return _loaded


func is_valid() -> bool:
	return _loaded and _errors.is_empty()


func errors() -> Array[String]:
	var result: Array[String] = []
	result.assign(_errors)
	result.sort()
	return result


func content_id() -> String:
	return _content_id


func content_version() -> int:
	return _content_version


func width() -> int:
	return _width


func height() -> int:
	return _height


func settlement_ids() -> Array[String]:
	return _sorted_keys(_settlements)


func building_ids() -> Array[String]:
	return _sorted_keys(_buildings)


func resource_ids() -> Array[String]:
	return _sorted_keys(_resources)


func road_ids() -> Array[String]:
	return _sorted_keys(_roads)


func has_settlement(id: String) -> bool:
	return _settlements.has(id)


func has_building(id: String) -> bool:
	return _buildings.has(id)


func has_resource(id: String) -> bool:
	return _resources.has(id)


func has_road(id: String) -> bool:
	return _roads.has(id)


func get_settlement(id: String) -> Dictionary:
	return _get_record(_settlements, id)


func get_building(id: String) -> Dictionary:
	return _get_record(_buildings, id)


func get_resource(id: String) -> Dictionary:
	return _get_record(_resources, id)


func get_road(id: String) -> Dictionary:
	return _get_record(_roads, id)


func settlements() -> Array:
	return _records_sorted(_settlements)


func buildings() -> Array:
	return _records_sorted(_buildings)


func resources() -> Array:
	return _records_sorted(_resources)


func roads() -> Array:
	return _records_sorted(_roads)


func blocked() -> Array[Vector2i]:
	var result: Array[Vector2i] = []
	result.assign(_blocked)
	result.sort_custom(
		func(left: Vector2i, right: Vector2i) -> bool:
			if left.y != right.y:
				return left.y < right.y
			return left.x < right.x
	)
	return result


func get_state() -> Dictionary:
	return {
		"valid": is_valid(),
		"errors": errors(),
		"content_id": _content_id,
		"content_version": _content_version,
		"width": _width,
		"height": _height,
		"settlements": settlements(),
		"buildings": buildings(),
		"resources": resources(),
		"roads": roads(),
		"blocked": blocked(),
	}


## Builds a fresh WorldMap from the validated content. Invalid content never
## yields a partial world: `ok` is false and `world` is null.
## Builds the authoritative TerrainWorldMap from validated content. The
## catalog never owns a second runtime map; it only validates and converts
## its records into the canonical world snapshot.
func build_world() -> Dictionary:
	if not is_valid():
		return {
			"ok": false,
			"world": null,
			"errors": errors(),
			"content_id": _content_id,
			"content_version": _content_version,
			"id_maps": {},
		}
	var snapshot: Dictionary = {
		"schema_version": _content_version,
		"seed": 0,
		"width": _width,
		"height": _height,
		"factions": [],
		"settlements": [],
		"buildings": [],
		"resources": [],
		"roads": [],
		"blocked": blocked(),
	}
	for id in settlement_ids():
		var settlement: Dictionary = _settlements[id].duplicate(true)
		settlement["content_id"] = id
		snapshot["settlements"].append(settlement)
	for id in building_ids():
		var building: Dictionary = _buildings[id]
		var tile: Vector2i = building["tile"]
		snapshot["buildings"].append({
			"content_id": id,
			"settlement_id": building["settlement_id"],
			"kind": building["kind"],
			"tile": tile,
			"position": Vector2(float(tile.x), float(tile.y)),
			"size": building["size"],
		})
	for id in resource_ids():
		var resource: Dictionary = _resources[id]
		var tile: Vector2i = resource["tile"]
		snapshot["resources"].append({
			"content_id": id,
			"kind": resource["kind"],
			"tile": tile,
			"position": Vector2(float(tile.x), float(tile.y)),
			"amount": resource["amount"],
		})
	for id in road_ids():
		var road: Dictionary = _roads[id]
		var from_tile: Vector2i = road["from"]
		var to_tile: Vector2i = road["to"]
		snapshot["roads"].append({
			"content_id": id,
			"kind": road["kind"],
			"from": Vector2(float(from_tile.x), float(from_tile.y)),
			"to": Vector2(float(to_tile.x), float(to_tile.y)),
			"from_tile": from_tile,
			"to_tile": to_tile,
			"points": [from_tile, to_tile],
		})
	var world = TerrainWorldMapScript.new(_width, _height, 0, 8, false, false)
	if not world.apply_content_snapshot(snapshot):
		return {
			"ok": false,
			"world": null,
			"errors": ["world snapshot could not be applied"],
			"content_id": _content_id,
			"content_version": _content_version,
			"id_maps": {},
		}
	var id_maps: Dictionary = {
		"settlements": {},
		"buildings": {},
		"resources": {},
		"roads": {},
	}
	var settlement_ids_list: Array[String] = settlement_ids()
	for index in range(settlement_ids_list.size()):
		id_maps["settlements"][settlement_ids_list[index]] = index
	for store_id in world.get_building_ids():
		var record: Dictionary = world.get_building(store_id)
		id_maps["buildings"][String(record.get("content_id", ""))] = store_id
	for store_id in world.get_resource_ids():
		var record: Dictionary = world.get_resource(store_id)
		id_maps["resources"][String(record.get("content_id", ""))] = store_id
	for store_id in world.get_road_ids():
		var record: Dictionary = world.get_road(store_id)
		id_maps["roads"][String(record.get("content_id", ""))] = store_id
	return {
		"ok": true,
		"world": world,
		"errors": [],
		"content_id": _content_id,
		"content_version": _content_version,
		"id_maps": id_maps,
	}

func _reset() -> void:
	_errors = []
	_loaded = false
	_content_id = ""
	_content_version = 0
	_width = 0
	_height = 0
	_settlements = {}
	_buildings = {}
	_resources = {}
	_roads = {}
	_blocked = []


func _commit(validated: Dictionary) -> void:
	_content_id = String(validated["content_id"])
	_content_version = int(validated["content_version"])
	_width = int(validated["width"])
	_height = int(validated["height"])
	_settlements = validated["settlements"]
	_buildings = validated["buildings"]
	_resources = validated["resources"]
	_roads = validated["roads"]
	_blocked = validated["blocked"]


func _error(message: String) -> void:
	_errors.append(message)


func _validate_document(raw: Variant) -> Dictionary:
	if typeof(raw) != TYPE_DICTIONARY:
		_error("world content: expected a single JSON object")
		return {}
	var record: Dictionary = raw
	if not _require_fields("world content", record, TOP_LEVEL_REQUIRED_FIELDS):
		return {}

	if not _is_integral_number(record["schema_version"]):
		_error("world content: 'schema_version' must be an integer")
		return {}
	var schema_version: int = int(round(float(record["schema_version"])))
	if schema_version != SUPPORTED_SCHEMA_VERSION:
		_error(
			"world content: unsupported schema_version %d (supported: %d)"
			% [schema_version, SUPPORTED_SCHEMA_VERSION]
		)
		return {}

	var header_ok: bool = true
	var content_id: String = ""
	if not _is_non_empty_string(record["id"]):
		_error("world content: 'id' must be a non-empty string")
		header_ok = false
	else:
		content_id = String(record["id"])

	var width: int = 0
	if not _is_integral_number(record["width"]):
		_error("world content: 'width' must be an integer")
		header_ok = false
	else:
		width = int(round(float(record["width"])))
		if width < 1:
			_error("world content: 'width' must be >= 1")
			header_ok = false

	var height: int = 0
	if not _is_integral_number(record["height"]):
		_error("world content: 'height' must be an integer")
		header_ok = false
	else:
		height = int(round(float(record["height"])))
		if height < 1:
			_error("world content: 'height' must be >= 1")
			header_ok = false

	if not header_ok:
		return {}

	var settlements: Dictionary = _validate_settlements(
		record["settlements"], width, height
	)
	var buildings: Dictionary = _validate_buildings(
		record["buildings"], width, height, settlements
	)
	var resources: Dictionary = _validate_resources(record["resources"], width, height)
	var roads: Dictionary = _validate_roads(record["roads"], width, height)
	var blocked: Array[Vector2i] = _validate_blocked(
		record.get("blocked", []), width, height
	)

	if not _errors.is_empty():
		return {}

	return {
		"content_id": content_id,
		"content_version": schema_version,
		"width": width,
		"height": height,
		"settlements": settlements,
		"buildings": buildings,
		"resources": resources,
		"roads": roads,
		"blocked": blocked,
	}


func _validate_settlements(value: Variant, width: int, height: int) -> Dictionary:
	var result: Dictionary = {}
	var seen: Dictionary = {}
	if typeof(value) != TYPE_ARRAY:
		_error("world content: 'settlements' must be an array")
		return result

	for raw in value:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("settlements: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("settlement: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("settlements: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("settlement '%s'" % id, record, SETTLEMENT_REQUIRED_FIELDS):
			continue

		var tile: Vector2i = _normalize_tile(record["center"])
		if tile == NO_TILE:
			_error("settlement '%s': 'center' must be a tile of two integers" % id)
			continue
		if not _in_bounds(tile, width, height):
			_error(
				"settlement '%s': 'center' tile is outside the %dx%d map"
				% [id, width, height]
			)
			continue
		result[id] = {"id": id, "center": tile}

	return result


func _validate_buildings(
	value: Variant, width: int, height: int, settlements: Dictionary
) -> Dictionary:
	var result: Dictionary = {}
	var seen: Dictionary = {}
	if typeof(value) != TYPE_ARRAY:
		_error("world content: 'buildings' must be an array")
		return result

	for raw in value:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("buildings: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("building: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("buildings: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("building '%s'" % id, record, BUILDING_REQUIRED_FIELDS):
			continue

		var ok: bool = true
		var settlement_id: String = ""
		if not _is_non_empty_string(record["settlement_id"]):
			_error("building '%s': 'settlement_id' must be a non-empty string" % id)
			ok = false
		else:
			settlement_id = String(record["settlement_id"])
			if not settlements.has(settlement_id):
				_error(
					"building '%s': unknown settlement_id '%s'"
					% [id, settlement_id]
				)
				ok = false

		var kind: String = ""
		if not _is_non_empty_string(record["kind"]):
			_error("building '%s': 'kind' must be a non-empty string" % id)
			ok = false
		else:
			kind = String(record["kind"])
			if not BUILDING_KINDS.has(kind):
				_error("building '%s': unknown kind '%s'" % [id, kind])
				ok = false

		var tile: Vector2i = _normalize_tile(record["tile"])
		if tile == NO_TILE:
			_error("building '%s': 'tile' must be a tile of two integers" % id)
			ok = false
		elif not _in_bounds(tile, width, height):
			_error(
				"building '%s': 'tile' is outside the %dx%d map"
				% [id, width, height]
			)
			ok = false

		var size: Vector2i = _normalize_size(record["size"])
		if size == NO_TILE:
			_error("building '%s': 'size' must be two positive integers" % id)
			ok = false

		if ok:
			result[id] = {
				"id": id,
				"settlement_id": settlement_id,
				"kind": kind,
				"tile": tile,
				"size": size,
			}

	return result


func _validate_resources(value: Variant, width: int, height: int) -> Dictionary:
	var result: Dictionary = {}
	var seen: Dictionary = {}
	if typeof(value) != TYPE_ARRAY:
		_error("world content: 'resources' must be an array")
		return result

	for raw in value:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("resources: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("resource: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("resources: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("resource '%s'" % id, record, RESOURCE_REQUIRED_FIELDS):
			continue

		var ok: bool = true
		var kind: String = ""
		if not _is_non_empty_string(record["kind"]):
			_error("resource '%s': 'kind' must be a non-empty string" % id)
			ok = false
		else:
			kind = String(record["kind"])
			if not RESOURCE_KINDS.has(kind):
				_error("resource '%s': unknown kind '%s'" % [id, kind])
				ok = false

		var tile: Vector2i = _normalize_tile(record["tile"])
		if tile == NO_TILE:
			_error("resource '%s': 'tile' must be a tile of two integers" % id)
			ok = false
		elif not _in_bounds(tile, width, height):
			_error(
				"resource '%s': 'tile' is outside the %dx%d map"
				% [id, width, height]
			)
			ok = false

		var amount: int = 0
		if not _is_integral_number(record["amount"]):
			_error("resource '%s': 'amount' must be an integer" % id)
			ok = false
		else:
			amount = int(round(float(record["amount"])))
			if amount < 0:
				_error("resource '%s': 'amount' must be >= 0" % id)
				ok = false

		if ok:
			result[id] = {"id": id, "kind": kind, "tile": tile, "amount": amount}

	return result


func _validate_roads(value: Variant, width: int, height: int) -> Dictionary:
	var result: Dictionary = {}
	var seen: Dictionary = {}
	if typeof(value) != TYPE_ARRAY:
		_error("world content: 'roads' must be an array")
		return result

	for raw in value:
		if typeof(raw) != TYPE_DICTIONARY:
			_error("roads: entry is not a JSON object")
			continue
		var record: Dictionary = raw
		if not record.has("id") or not _is_non_empty_string(record["id"]):
			_error("road: entry requires a non-empty string 'id'")
			continue
		var id: String = String(record["id"])
		if seen.has(id):
			_error("roads: duplicate id '%s'" % id)
			continue
		seen[id] = true
		if not _require_fields("road '%s'" % id, record, ROAD_REQUIRED_FIELDS):
			continue

		var ok: bool = true
		var kind: String = ""
		if not _is_non_empty_string(record["kind"]):
			_error("road '%s': 'kind' must be a non-empty string" % id)
			ok = false
		else:
			kind = String(record["kind"])
			if not ROAD_KINDS.has(kind):
				_error("road '%s': unknown kind '%s'" % [id, kind])
				ok = false

		var from_tile: Vector2i = _normalize_tile(record["from"])
		if from_tile == NO_TILE:
			_error("road '%s': 'from' must be a tile of two integers" % id)
			ok = false
		elif not _in_bounds(from_tile, width, height):
			_error("road '%s': 'from' is outside the %dx%d map" % [id, width, height])
			ok = false

		var to_tile: Vector2i = _normalize_tile(record["to"])
		if to_tile == NO_TILE:
			_error("road '%s': 'to' must be a tile of two integers" % id)
			ok = false
		elif not _in_bounds(to_tile, width, height):
			_error("road '%s': 'to' is outside the %dx%d map" % [id, width, height])
			ok = false

		if ok:
			result[id] = {
				"id": id,
				"kind": kind,
				"from": from_tile,
				"to": to_tile,
			}

	return result


func _validate_blocked(
	value: Variant, width: int, height: int
) -> Array[Vector2i]:
	var result: Array[Vector2i] = []
	if typeof(value) != TYPE_ARRAY:
		_error("world content: 'blocked' must be an array of tiles")
		return result
	var seen: Dictionary = {}
	for raw in value:
		var tile: Vector2i = _normalize_tile(raw)
		if tile == NO_TILE:
			_error("blocked: entry must be a tile of two integers")
			continue
		if not _in_bounds(tile, width, height):
			_error("blocked: tile is outside the %dx%d map" % [width, height])
			continue
		var key: String = "%d,%d" % [tile.x, tile.y]
		if seen.has(key):
			_error("blocked: duplicate tile '%s'" % key)
			continue
		seen[key] = true
		result.append(tile)
	return result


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


func _sorted_keys(source: Dictionary) -> Array[String]:
	var result: Array[String] = []
	for key in source.keys():
		result.append(String(key))
	result.sort()
	return result


func _records_sorted(source: Dictionary) -> Array:
	var result: Array = []
	for key in _sorted_keys(source):
		result.append((source[key] as Dictionary).duplicate(true))
	return result


func _get_record(source: Dictionary, id: String) -> Dictionary:
	if not source.has(id):
		return {}
	return (source[id] as Dictionary).duplicate(true)


func _normalize_tile(value: Variant) -> Vector2i:
	var x: int = 0
	var y: int = 0
	if value is Vector2i:
		var tile: Vector2i = value
		x = tile.x
		y = tile.y
	elif typeof(value) == TYPE_ARRAY:
		var array: Array = value
		if array.size() != 2:
			return NO_TILE
		if not _is_integral_number(array[0]) or not _is_integral_number(array[1]):
			return NO_TILE
		x = int(round(float(array[0])))
		y = int(round(float(array[1])))
	else:
		return NO_TILE
	if x < 0 or y < 0:
		return NO_TILE
	return Vector2i(x, y)


func _normalize_size(value: Variant) -> Vector2i:
	if typeof(value) != TYPE_ARRAY:
		return NO_TILE
	var array: Array = value
	if array.size() != 2:
		return NO_TILE
	if not _is_integral_number(array[0]) or not _is_integral_number(array[1]):
		return NO_TILE
	var width: int = int(round(float(array[0])))
	var height: int = int(round(float(array[1])))
	if width < 1 or height < 1:
		return NO_TILE
	return Vector2i(width, height)


func _in_bounds(tile: Vector2i, width: int, height: int) -> bool:
	return tile.x >= 0 and tile.y >= 0 and tile.x < width and tile.y < height


func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false
