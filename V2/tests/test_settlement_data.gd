extends Node

const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")

const DEFAULT_PATHS: Array[String] = [
	"res://data/settlements/north.json",
	"res://data/settlements/south.json",
]

var _failures: Array[String] = []


func _ready() -> void:
	_test_load_ok()
	_test_provider_views()
	_test_records_are_copies()
	_test_order_independence()
	_test_duplicates()
	_test_required_fields_and_tiles()
	_test_no_v1_data()

	if _failures.is_empty():
		print("V2_SETTLEMENT_DATA_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SETTLEMENT_DATA_TESTS_FAILED: " + failure)
		print("V2_SETTLEMENT_DATA_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_catalog():
	return SettlementCatalogScript.new()


func _has_error(catalog, needle: String) -> bool:
	for message in catalog.errors():
		if message.contains(needle):
			return true
	return false


func _test_load_ok() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "default settlement data loads")
	_check(catalog.is_loaded(), "settlement catalog reports loaded")
	_check(catalog.is_valid(), "settlement catalog reports valid")
	_check_eq(catalog.errors(), [], "valid settlement catalog has no errors")
	_check_eq(catalog.settlement_ids(), ["north", "south"], "settlement ids collected")
	_check_eq(catalog.resource_ids(), ["grain", "wood"], "one own resource per settlement")

	var north: Dictionary = catalog.get_settlement("north")
	_check_eq(north.get("id"), "north", "north id field")
	_check_eq(north.get("display_name"), "North", "north display name")
	_check_eq(north.get("faction_id"), "valley", "north faction")
	_check_eq(north.get("center"), [12, 12], "north center")
	var north_providers: Array = north.get("providers", [])
	_check_eq(north_providers.size(), 1, "north has one provider")
	_check_eq(north_providers[0].get("id"), "north_granary", "north provider id")
	_check_eq(north_providers[0].get("resource_id"), "grain", "north resource")
	_check_eq(north_providers[0].get("tile"), [15, 12], "north provider tile")

	var south: Dictionary = catalog.get_settlement("south")
	_check_eq(south.get("id"), "south", "south id field")
	_check_eq(south.get("display_name"), "South", "south display name")
	_check_eq(south.get("faction_id"), "valley", "south faction")
	_check_eq(south.get("center"), [20, 20], "south center")
	var south_providers: Array = south.get("providers", [])
	_check_eq(south_providers.size(), 1, "south has one provider")
	_check_eq(south_providers[0].get("id"), "south_timber_yard", "south provider id")
	_check_eq(south_providers[0].get("resource_id"), "wood", "south resource")
	_check_eq(south_providers[0].get("tile"), [22, 20], "south provider tile")

	var flattened: Array = catalog.providers()
	_check_eq(flattened.size(), 2, "flattened providers include both settlements")
	var seen_ids: Dictionary = {}
	for provider in flattened:
		var provider_id: String = String(provider.get("id", ""))
		_check(not seen_ids.has(provider_id), "provider id is unique: " + provider_id)
		seen_ids[provider_id] = true
		_check(
			catalog.has_settlement(String(provider.get("settlement_id", ""))),
			"flattened provider carries a known settlement id"
		)


func _test_provider_views() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "settlement data loads for provider views")

	var grain: Array = catalog.providers_for_resource("grain")
	_check_eq(grain.size(), 1, "grain has exactly one provider")
	_check_eq(grain[0].get("id"), "north_granary", "grain provider id")
	_check_eq(grain[0].get("settlement_id"), "north", "grain provider settlement")

	var wood: Array = catalog.providers_for_resource("wood")
	_check_eq(wood.size(), 1, "wood has exactly one provider")
	_check_eq(wood[0].get("id"), "south_timber_yard", "wood provider id")
	_check_eq(wood[0].get("settlement_id"), "south", "wood provider settlement")

	_check_eq(catalog.providers_for_resource("stone"), [], "unknown resource has no provider")
	_check_eq(catalog.providers_for_settlement("north").size(), 1, "north view has one provider")
	_check_eq(catalog.providers_for_settlement("missing"), [], "missing settlement has no provider")


func _test_records_are_copies() -> void:
	var catalog = _new_catalog()
	_check(catalog.load_defaults(), "settlement data loads for copy checks")

	var north: Dictionary = catalog.get_settlement("north")
	north["display_name"] = "mutated"
	(north["providers"] as Array)[0]["resource_id"] = "mutated"
	_check_eq(catalog.get_settlement("north")["display_name"], "North", "settlement record is a copy")
	_check_eq(
		catalog.get_settlement("north")["providers"][0]["resource_id"],
		"grain",
		"provider record is a copy"
	)

	var flattened: Array = catalog.providers()
	(flattened[0] as Dictionary)["resource_id"] = "mutated"
	_check_eq(
		catalog.providers()[0]["resource_id"],
		"grain",
		"flattened provider is a copy"
	)


func _test_order_independence() -> void:
	var forward = _new_catalog()
	_check(forward.load_from_paths(DEFAULT_PATHS), "forward path order valid")

	var reversed_paths: Array[String] = DEFAULT_PATHS.duplicate()
	reversed_paths.reverse()
	var backward = _new_catalog()
	_check(backward.load_from_paths(reversed_paths), "reverse path order valid")
	_check(forward.get_state() == backward.get_state(), "path order does not change settled data")

	var first_record: Dictionary = forward.get_settlement("north")
	var second_record: Dictionary = forward.get_settlement("south")
	var forward_catalog = _new_catalog()
	_check(
		forward_catalog.load_from_records([first_record, second_record]),
		"forward record order valid"
	)
	var reverse_catalog = _new_catalog()
	_check(
		reverse_catalog.load_from_records([second_record, first_record]),
		"reverse record order valid"
	)
	_check(
		forward_catalog.get_state() == reverse_catalog.get_state(),
		"record order does not change settled data"
	)


func _test_duplicates() -> void:
	var duplicate_settlement = _new_catalog()
	_check(
		not duplicate_settlement.load_from_records([
			_record("north"),
			_record("north"),
		]),
		"duplicate settlement id rejected"
	)
	_check(
		_has_error(duplicate_settlement, "duplicate id 'north'"),
		"duplicate settlement id reported"
	)

	var shared_provider_north: Dictionary = _record("north")
	shared_provider_north["providers"] = [_provider("shared", "grain", [1, 1])]
	var shared_provider_south: Dictionary = _record("south")
	shared_provider_south["providers"] = [_provider("shared", "wood", [2, 2])]
	var duplicate_provider = _new_catalog()
	_check(
		not duplicate_provider.load_from_records([shared_provider_north, shared_provider_south]),
		"duplicate provider id across settlements rejected"
	)
	_check(
		_has_error(duplicate_provider, "duplicate provider id 'shared'"),
		"duplicate provider id reported"
	)

	var same_settlement: Dictionary = _record("north")
	same_settlement["providers"] = [
		_provider("same", "grain", [1, 1]),
		_provider("same", "wood", [2, 2]),
	]
	var duplicate_same = _new_catalog()
	_check(
		not duplicate_same.load_from_records([same_settlement]),
		"duplicate provider id in one settlement rejected"
	)


func _test_required_fields_and_tiles() -> void:
	var missing_display: Dictionary = _record("north")
	missing_display.erase("display_name")
	_expect_invalid(missing_display, "missing display_name", "missing required field 'display_name'")

	var missing_providers: Dictionary = _record("north")
	missing_providers.erase("providers")
	_expect_invalid(missing_providers, "missing providers", "missing required field 'providers'")

	var empty_providers: Dictionary = _record("north")
	empty_providers["providers"] = []
	_expect_invalid(empty_providers, "empty providers", "must not be empty")

	var empty_faction: Dictionary = _record("north")
	empty_faction["faction_id"] = ""
	_expect_invalid(empty_faction, "empty faction id", "'faction_id' must be a non-empty string")

	var bad_center_size: Dictionary = _record("north")
	bad_center_size["center"] = [1]
	_expect_invalid(bad_center_size, "short center", "'center' must be a tile")

	var bad_center_negative: Dictionary = _record("north")
	bad_center_negative["center"] = [-1, 2]
	_expect_invalid(bad_center_negative, "negative center", "'center' must be a tile")

	var bad_center_fraction: Dictionary = _record("north")
	bad_center_fraction["center"] = [1.5, 2]
	_expect_invalid(bad_center_fraction, "fractional center", "'center' must be a tile")

	var missing_resource: Dictionary = _record("north")
	missing_resource["providers"] = [{"id": "north_provider", "tile": [1, 1]}]
	_expect_invalid(
		missing_resource, "provider missing resource", "missing required field 'resource_id'"
	)

	var empty_resource: Dictionary = _record("north")
	empty_resource["providers"] = [_provider("north_provider", "", [1, 1])]
	_expect_invalid(
		empty_resource, "provider empty resource", "'resource_id' must be a non-empty string"
	)

	var bad_provider_tile: Dictionary = _record("north")
	bad_provider_tile["providers"] = [_provider("north_provider", "grain", [-1, 1])]
	_expect_invalid(bad_provider_tile, "negative provider tile", "'tile' must be a tile")

	var missing_provider_id: Dictionary = _record("north")
	missing_provider_id["providers"] = [{"resource_id": "grain", "tile": [1, 1]}]
	_expect_invalid(
		missing_provider_id, "provider missing id", "provider requires a non-empty string 'id'"
	)


func _test_no_v1_data() -> void:
	var forbidden_tokens: Array[String] = [
		"addons/",
		"wimmelworld",
		"personal.json",
		"political.json",
		"aurora",
		"dornwald",
		"ork_warband",
	]
	for path in DEFAULT_PATHS:
		_check(FileAccess.file_exists(path), "settlement data file exists: " + path)
		var lowered: String = FileAccess.get_file_as_string(path).to_lower()
		for token in forbidden_tokens:
			_check(not lowered.contains(token), "%s contains no V1 token '%s'" % [path, token])


func _expect_invalid(record: Dictionary, label: String, needle: String) -> void:
	var catalog = _new_catalog()
	_check(not catalog.load_from_records([record]), label + " is rejected")
	_check(not catalog.is_valid(), label + " marks catalog invalid")
	_check(_has_error(catalog, needle), label + " reports '" + needle + "'")


func _record(id: String) -> Dictionary:
	return {
		"id": id,
		"display_name": "Settlement " + id,
		"faction_id": "valley",
		"center": [1, 2],
		"providers": [_provider(id + "_provider", "grain", [3, 4])],
	}


func _provider(id: String, resource_id: String, tile: Array) -> Dictionary:
	return {
		"id": id,
		"resource_id": resource_id,
		"tile": tile,
	}
