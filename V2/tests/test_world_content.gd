extends Node

## Tests for the explicit V2 world content catalog and builder (V2-903).
##
## Covers default data load/build, schema and content rejection, atomic build,
## blocked walkability, stable content-id/WorldMap store-id mapping and the
## read-only SimulationView over the built records. No RNG, clock or scheduler
## state is touched.

const WorldContentCatalogScript = preload("res://src/world/world_content_catalog.gd")
const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const SimulationViewScript = preload("res://src/view/simulation_view.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_default_load_and_build()
	_test_schema_rejection()
	_test_duplicate_ids()
	_test_tiles_and_references()
	_test_amounts_sizes_and_kinds()
	_test_blocked_walkability()
	_test_id_maps_and_store_ids()
	_test_view_reads_built_records()
	_test_determinism_and_no_rng()
	_test_no_half_world()

	if _failures.is_empty():
		print("V2_WORLD_CONTENT_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WORLD_CONTENT_TESTS_FAILED: " + failure)
		print("V2_WORLD_CONTENT_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _normalize(value: Variant) -> Variant:
	if value is Dictionary:
		var keys: Array = value.keys()
		keys.sort_custom(func(left, right): return str(left) < str(right))
		var out: Array = []
		for key in keys:
			out.append([str(key), _normalize(value[key])])
		return out
	if value is Array:
		var out: Array = []
		for item in value:
			out.append(_normalize(item))
		return out
	if value is PackedByteArray:
		return value.duplicate()
	if value is Vector2i:
		return "v2i:%d,%d" % [value.x, value.y]
	if value is Vector2:
		return "v2:%s,%s" % [str(value.x), str(value.y)]
	return value


func _new_catalog():
	return WorldContentCatalogScript.new()


func _has_error(catalog, needle: String) -> bool:
	for message in catalog.errors():
		if message.contains(needle):
			return true
	return false


func _base_record() -> Dictionary:
	return {
		"schema_version": 1,
		"id": "valley",
		"width": 8,
		"height": 6,
		"settlements": [
			{"id": "north", "center": [2, 2]},
		],
		"buildings": [
			{
				"id": "house_a",
				"settlement_id": "north",
				"kind": "house",
				"tile": [1, 1],
				"size": [2, 2],
			},
		],
		"resources": [
			{"id": "tree_a", "kind": "tree", "tile": [5, 4], "amount": 3},
		],
		"roads": [
			{"id": "road_a", "kind": "road", "from": [0, 0], "to": [7, 5]},
		],
		"blocked": [[3, 3]],
	}


func _expect_invalid(record: Dictionary, label: String, needle: String) -> void:
	var catalog = _new_catalog()
	_check(not catalog.load_from_records([record]), label + " is rejected")
	_check(not catalog.is_valid(), label + " marks catalog invalid")
	_check(_has_error(catalog, needle), label + " reports '" + needle + "'")
	var built: Dictionary = catalog.build_world()
	_check(not bool(built["ok"]), label + " builds no world")
	_check(built["world"] == null, label + " yields a null world")


func _test_default_load_and_build() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default world content loads")
	_check(catalog.is_loaded(), "catalog reports loaded")
	_check(catalog.is_valid(), "catalog reports valid")
	_check_eq(catalog.errors(), [], "valid catalog has no errors")
	_check_eq(catalog.content_id(), "valley", "content id")
	_check_eq(catalog.content_version(), 1, "content version is the schema version")
	_check_eq(catalog.width(), 48, "content width")
	_check_eq(catalog.height(), 36, "content height")
	_check_eq(catalog.settlement_ids(), ["north", "south"], "settlement ids")
	_check_eq(catalog.building_ids().size(), 6, "building count")
	_check_eq(catalog.resource_ids().size(), 5, "resource count")
	_check_eq(catalog.road_ids().size(), 3, "road count")
	_check_eq(catalog.blocked().size(), 8, "blocked tile count")

	var north: Dictionary = catalog.get_settlement("north")
	_check_eq(north.get("center"), Vector2i(12, 10), "north center")
	var south: Dictionary = catalog.get_settlement("south")
	_check_eq(south.get("center"), Vector2i(34, 26), "south center")

	var granary: Dictionary = catalog.get_building("north_granary")
	_check_eq(granary.get("settlement_id"), "north", "granary settlement")
	_check_eq(granary.get("kind"), "granary", "granary kind")
	_check_eq(granary.get("tile"), Vector2i(11, 12), "granary tile")
	_check_eq(granary.get("size"), Vector2i(3, 2), "granary size")

	var oak: Dictionary = catalog.get_resource("north_oak")
	_check_eq(oak.get("kind"), "tree", "oak kind")
	_check_eq(oak.get("amount"), 12, "oak amount")
	var quarry: Dictionary = catalog.get_resource("south_quarry")
	_check_eq(quarry.get("kind"), "stone", "quarry kind")

	var road: Dictionary = catalog.get_road("north_south_road")
	_check_eq(road.get("kind"), "road", "road kind")
	_check_eq(road.get("from"), Vector2i(12, 10), "road from")
	_check_eq(road.get("to"), Vector2i(34, 26), "road to")

	var built: Dictionary = catalog.build_world()
	_check(bool(built["ok"]), "default content builds a world")
	_check_eq(built["content_id"], "valley", "build reports content id")
	_check_eq(built["content_version"], 1, "build reports content version")
	_check_eq(built["errors"], [], "successful build has no errors")
	var world = built["world"]
	_check(world != null, "build returns a world")
	_check_eq(world.width(), 48, "built world width")
	_check_eq(world.height(), 36, "built world height")
	_check_eq(world.building_count(), 6, "built building count")
	_check_eq(world.resource_count(), 5, "built resource count")
	_check_eq(world.road_count(), 3, "built road count")


func _test_schema_rejection() -> void:
	var missing_schema: Dictionary = _base_record()
	missing_schema.erase("schema_version")
	_expect_invalid(missing_schema, "missing schema", "missing required field 'schema_version'")

	var unknown_schema: Dictionary = _base_record()
	unknown_schema["schema_version"] = 2
	_expect_invalid(unknown_schema, "schema version 2", "unsupported schema_version 2")

	var non_integer_schema: Dictionary = _base_record()
	non_integer_schema["schema_version"] = "1"
	_expect_invalid(non_integer_schema, "string schema", "'schema_version' must be an integer")

	var missing_id: Dictionary = _base_record()
	missing_id.erase("id")
	_expect_invalid(missing_id, "missing content id", "missing required field 'id'")

	var empty_id: Dictionary = _base_record()
	empty_id["id"] = ""
	_expect_invalid(empty_id, "empty content id", "'id' must be a non-empty string")

	var zero_width: Dictionary = _base_record()
	zero_width["width"] = 0
	_expect_invalid(zero_width, "zero width", "'width' must be >= 1")

	var negative_height: Dictionary = _base_record()
	negative_height["height"] = -2
	_expect_invalid(negative_height, "negative height", "'height' must be >= 1")

	var missing_sections: Dictionary = _base_record()
	missing_sections.erase("settlements")
	_expect_invalid(
		missing_sections, "missing settlements", "missing required field 'settlements'"
	)

	var not_object = _new_catalog()
	_check(not not_object.load_from_records([[]]), "non-object document rejected")
	_check(_has_error(not_object, "expected a single JSON object"), "non-object document reported")

	var multiple = _new_catalog()
	_check(
		not multiple.load_from_records([_base_record(), _base_record()]),
		"multiple documents rejected"
	)
	_check(_has_error(multiple, "exactly one JSON object"), "multiple documents reported")

	var empty = _new_catalog()
	_check(not empty.load_from_records([]), "empty document list rejected")
	_check(not empty.is_valid(), "empty document list is invalid")


func _test_duplicate_ids() -> void:
	var duplicate_settlement: Dictionary = _base_record()
	duplicate_settlement["settlements"] = [
		{"id": "north", "center": [1, 1]},
		{"id": "north", "center": [2, 2]},
	]
	_expect_invalid(duplicate_settlement, "duplicate settlement id", "duplicate id 'north'")

	var duplicate_building: Dictionary = _base_record()
	var building: Dictionary = (duplicate_building["buildings"] as Array)[0]
	duplicate_building["buildings"] = [building, building.duplicate(true)]
	_expect_invalid(duplicate_building, "duplicate building id", "duplicate id 'house_a'")

	var duplicate_resource: Dictionary = _base_record()
	var resource: Dictionary = (duplicate_resource["resources"] as Array)[0]
	duplicate_resource["resources"] = [resource, resource.duplicate(true)]
	_expect_invalid(duplicate_resource, "duplicate resource id", "duplicate id 'tree_a'")

	var duplicate_road: Dictionary = _base_record()
	var road: Dictionary = (duplicate_road["roads"] as Array)[0]
	duplicate_road["roads"] = [road, road.duplicate(true)]
	_expect_invalid(duplicate_road, "duplicate road id", "duplicate id 'road_a'")

	var duplicate_blocked: Dictionary = _base_record()
	duplicate_blocked["blocked"] = [[3, 3], [3, 3]]
	_expect_invalid(duplicate_blocked, "duplicate blocked tile", "duplicate tile '3,3'")


func _test_tiles_and_references() -> void:
	var negative_center: Dictionary = _base_record()
	negative_center["settlements"] = [{"id": "north", "center": [-1, 1]}]
	_expect_invalid(negative_center, "negative center", "'center' must be a tile")

	var fractional_center: Dictionary = _base_record()
	fractional_center["settlements"] = [{"id": "north", "center": [1.5, 1]}]
	_expect_invalid(fractional_center, "fractional center", "'center' must be a tile")

	var out_of_bounds_center: Dictionary = _base_record()
	out_of_bounds_center["settlements"] = [{"id": "north", "center": [8, 1]}]
	_expect_invalid(out_of_bounds_center, "out-of-bounds center", "'center' tile is outside")

	var out_of_bounds_building: Dictionary = _base_record()
	(out_of_bounds_building["buildings"] as Array)[0]["tile"] = [8, 1]
	_expect_invalid(
		out_of_bounds_building, "out-of-bounds building", "'tile' is outside the 8x6 map"
	)

	var out_of_bounds_resource: Dictionary = _base_record()
	(out_of_bounds_resource["resources"] as Array)[0]["tile"] = [0, 6]
	_expect_invalid(
		out_of_bounds_resource, "out-of-bounds resource", "'tile' is outside the 8x6 map"
	)

	var out_of_bounds_road_from: Dictionary = _base_record()
	(out_of_bounds_road_from["roads"] as Array)[0]["from"] = [-1, 0]
	_expect_invalid(out_of_bounds_road_from, "negative road from", "'from' must be a tile")

	var out_of_bounds_road_to: Dictionary = _base_record()
	(out_of_bounds_road_to["roads"] as Array)[0]["to"] = [8, 0]
	_expect_invalid(out_of_bounds_road_to, "out-of-bounds road to", "'to' is outside the 8x6 map")

	var unknown_settlement: Dictionary = _base_record()
	(unknown_settlement["buildings"] as Array)[0]["settlement_id"] = "east"
	_expect_invalid(
		unknown_settlement, "unknown settlement reference", "unknown settlement_id 'east'"
	)

	var out_of_bounds_blocked: Dictionary = _base_record()
	out_of_bounds_blocked["blocked"] = [[8, 0]]
	_expect_invalid(out_of_bounds_blocked, "out-of-bounds blocked", "blocked: tile is outside")


func _test_amounts_sizes_and_kinds() -> void:
	var negative_amount: Dictionary = _base_record()
	(negative_amount["resources"] as Array)[0]["amount"] = -1
	_expect_invalid(negative_amount, "negative amount", "'amount' must be >= 0")

	var fractional_amount: Dictionary = _base_record()
	(fractional_amount["resources"] as Array)[0]["amount"] = 1.5
	_expect_invalid(fractional_amount, "fractional amount", "'amount' must be an integer")

	var zero_size: Dictionary = _base_record()
	(zero_size["buildings"] as Array)[0]["size"] = [0, 2]
	_expect_invalid(zero_size, "zero size", "'size' must be two positive integers")

	var negative_size: Dictionary = _base_record()
	(negative_size["buildings"] as Array)[0]["size"] = [2, -1]
	_expect_invalid(negative_size, "negative size", "'size' must be two positive integers")

	var short_size: Dictionary = _base_record()
	(short_size["buildings"] as Array)[0]["size"] = [2]
	_expect_invalid(short_size, "short size", "'size' must be two positive integers")

	var unknown_building_kind: Dictionary = _base_record()
	(unknown_building_kind["buildings"] as Array)[0]["kind"] = "castle"
	_expect_invalid(
		unknown_building_kind, "unknown building kind", "unknown kind 'castle'"
	)

	var unknown_resource_kind: Dictionary = _base_record()
	(unknown_resource_kind["resources"] as Array)[0]["kind"] = "gold"
	_expect_invalid(
		unknown_resource_kind, "unknown resource kind", "unknown kind 'gold'"
	)

	var unknown_road_kind: Dictionary = _base_record()
	(unknown_road_kind["roads"] as Array)[0]["kind"] = "rail"
	_expect_invalid(unknown_road_kind, "unknown road kind", "unknown kind 'rail'")


func _test_blocked_walkability() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default content loads for walkability")
	var built: Dictionary = catalog.build_world()
	_check(bool(built["ok"]), "default content builds for walkability")
	var world = built["world"]
	_check_eq(world.map_version(), 36, "blocked tiles and building footprints bump the map version")
	_check(not world.is_walkable(22, 10), "first blocked tile is not walkable")
	_check(not world.is_walkable(23, 11), "last blocked tile is not walkable")
	_check(not world.is_walkable(4, 21), "second blocked region is not walkable")
	_check(world.is_walkable(0, 0), "unblocked corner stays walkable")
	_check(world.is_walkable(47, 35), "unblocked far corner stays walkable")
	_check(world.is_walkable(21, 10), "neighbor of a blocked tile stays walkable")

	var view = SimulationViewScript.new(SliceRuntimeScript.new(null, null, world).get_state())
	_check(not view.world_is_walkable(Vector2i(22, 10)), "view reports the blocked tile")
	_check(view.world_is_walkable(Vector2i(0, 0)), "view reports the open tile")
	_check(not view.world_is_walkable(Vector2i(48, 0)), "view rejects out-of-bounds tiles")


func _test_id_maps_and_store_ids() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default content loads for id maps")
	var first: Dictionary = catalog.build_world()
	var second: Dictionary = catalog.build_world()
	_check(bool(first["ok"]) and bool(second["ok"]), "repeated builds succeed")
	_check_eq(first["id_maps"], second["id_maps"], "id maps are stable across builds")

	var maps: Dictionary = first["id_maps"]
	_check_eq(maps["settlements"].get("north"), 0, "north maps to settlement index 0")
	_check_eq(maps["settlements"].get("south"), 1, "south maps to settlement index 1")
	_check_eq(maps["buildings"].size(), 6, "every building has an id map entry")
	_check_eq(maps["resources"].size(), 5, "every resource has an id map entry")
	_check_eq(maps["roads"].size(), 3, "every road has an id map entry")

	var world = first["world"]
	var building_ids: Array = catalog.building_ids()
	for index in range(building_ids.size()):
		var content_id: String = building_ids[index]
		_check_eq(maps["buildings"][content_id], index + 1, "building store id is sequential")
		_check_eq(
			world.get_building(index + 1).get("content_id"),
			content_id,
			"building store record carries the content id"
		)
		_check_eq(
			second["world"].get_building(index + 1),
			world.get_building(index + 1),
			"building store record is stable across builds"
		)

	var resource_ids: Array = catalog.resource_ids()
	for index in range(resource_ids.size()):
		var content_id: String = resource_ids[index]
		_check_eq(maps["resources"][content_id], index + 1, "resource store id is sequential")
		_check_eq(
			world.get_resource(index + 1).get("content_id"),
			content_id,
			"resource store record carries the content id"
		)

	var road_ids: Array = catalog.road_ids()
	for index in range(road_ids.size()):
		var content_id: String = road_ids[index]
		_check_eq(maps["roads"][content_id], index + 1, "road store id is sequential")
		_check_eq(
			world.get_road(index + 1).get("content_id"),
			content_id,
			"road store record carries the content id"
		)


func _test_view_reads_built_records() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default content loads for the view")
	var built: Dictionary = catalog.build_world()
	var runtime = SliceRuntimeScript.new(null, null, built["world"])
	var view = SimulationViewScript.new(runtime.get_state())

	_check_eq(view.world_width(), 48, "view copies the built width")
	_check_eq(view.world_height(), 36, "view copies the built height")
	_check_eq(view.buildings().size(), 6, "view reads every building")
	_check_eq(view.resources().size(), 5, "view reads every resource")
	_check_eq(view.roads().size(), 3, "view reads every road")

	var granary: Dictionary = {}
	for record in view.buildings():
		if str(record.get("content_id", "")) == "north_granary":
			granary = record
	_check_eq(granary.get("kind"), "granary", "view building kind")
	_check_eq(granary.get("settlement_id"), "north", "view building settlement")
	_check_eq(granary.get("tile"), Vector2i(11, 12), "view building tile")
	_check_eq(granary.get("position"), Vector2(11.0, 12.0), "view building position is Vector2")
	_check_eq(typeof(granary.get("position")), TYPE_VECTOR2, "view building position type")
	_check_eq(granary.get("size"), Vector2i(3, 2), "view building size")

	var oak: Dictionary = {}
	for record in view.resources():
		if str(record.get("content_id", "")) == "north_oak":
			oak = record
	_check_eq(oak.get("kind"), "tree", "view resource kind")
	_check_eq(oak.get("tile"), Vector2i(8, 6), "view resource tile")
	_check_eq(oak.get("position"), Vector2(8.0, 6.0), "view resource position")
	_check_eq(oak.get("amount"), 12, "view resource amount")

	var road: Dictionary = {}
	for record in view.roads():
		if str(record.get("content_id", "")) == "north_south_road":
			road = record
	_check_eq(road.get("kind"), "road", "view road kind")
	_check_eq(road.get("from"), Vector2(12.0, 10.0), "view road from")
	_check_eq(road.get("to"), Vector2(34.0, 26.0), "view road to")
	_check_eq(road.get("from_tile"), Vector2i(12, 10), "view road from tile")
	_check_eq(road.get("to_tile"), Vector2i(34, 26), "view road to tile")


func _test_determinism_and_no_rng() -> void:
	var kernel = KernelScript.new(987654)
	var before: Dictionary = kernel.rng_streams().get_state()

	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default content loads for determinism")
	var state_before: Variant = _normalize(catalog.get_state())
	var first: Dictionary = catalog.build_world()
	var second: Dictionary = catalog.build_world()

	_check_eq(
		_normalize(first["id_maps"]),
		_normalize(second["id_maps"]),
		"id maps are deterministic"
	)
	_check_eq(
		_normalize((first["world"] as Variant).get_state()),
		_normalize((second["world"] as Variant).get_state()),
		"built world state is deterministic"
	)
	_check_eq(
		_normalize(catalog.get_state()),
		state_before,
		"building a world does not mutate the catalog"
	)

	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _test_no_half_world() -> void:
	var unloaded = _new_catalog()
	var built_unloaded: Dictionary = unloaded.build_world()
	_check(not bool(built_unloaded["ok"]), "unloaded catalog builds no world")
	_check(built_unloaded["world"] == null, "unloaded catalog yields a null world")
	_check_eq(built_unloaded["content_id"], "", "unloaded catalog has no content id")
	_check_eq(built_unloaded["id_maps"], {}, "unloaded catalog has no id maps")

	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "valid content loads before the invalid reload")
	_check(bool(catalog.build_world()["ok"]), "valid content builds before the invalid reload")

	var invalid: Dictionary = _base_record()
	invalid["schema_version"] = 99
	_check(not catalog.load_from_records([invalid]), "invalid reload is rejected")
	_check_eq(catalog.settlement_ids(), [], "invalid reload clears settlements")
	_check_eq(catalog.building_ids(), [], "invalid reload clears buildings")
	_check_eq(catalog.resource_ids(), [], "invalid reload clears resources")
	_check_eq(catalog.road_ids(), [], "invalid reload clears roads")
	_check_eq(catalog.blocked(), [], "invalid reload clears blocked tiles")

	var built_invalid: Dictionary = catalog.build_world()
	_check(not bool(built_invalid["ok"]), "invalid content builds no world")
	_check(built_invalid["world"] == null, "invalid content yields a null world")
	_check(not (built_invalid["errors"] as Array).is_empty(), "invalid build reports errors")
