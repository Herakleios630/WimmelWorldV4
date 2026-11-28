extends Node


const DataCatalogScript = preload("res://src/data/data_catalog.gd")

const SPECIES_PATHS: Array[String] = ["res://data/species/human.json"]
const FACTION_PATHS: Array[String] = ["res://data/factions/valley.json"]
const TRAIT_PATHS: Array[String] = ["res://data/traits/core.json"]

var _failures: Array[String] = []


func _ready() -> void:
	_test_load_ok()
	_test_fields_and_types()
	_test_unknown_references()
	_test_duplicates()
	_test_order_independence()
	_test_no_v1_data()

	if _failures.is_empty():
		print("V2_DATA_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_DATA_TESTS_FAILED: " + failure)
		print("V2_DATA_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_catalog():
	return DataCatalogScript.new()


func _load_defaults(catalog) -> bool:
	return catalog.load_from_paths(SPECIES_PATHS, FACTION_PATHS, TRAIT_PATHS)


func _has_error(catalog, needle: String) -> bool:
	for message in catalog.errors():
		if message.contains(needle):
			return true
	return false


func _test_load_ok() -> void:
	var catalog = _new_catalog()
	_check(_load_defaults(catalog), "default data loads")
	_check(catalog.is_loaded(), "catalog reports loaded")
	_check(catalog.is_valid(), "catalog reports valid")
	_check_eq(catalog.errors(), [], "valid catalog has no errors")
	_check_eq(catalog.species_ids(), ["human"], "species id collected")
	_check_eq(catalog.faction_ids(), ["valley"], "faction id collected")
	_check_eq(
		catalog.trait_ids(),
		["calm_under_pressure", "quick_learner", "steady_hand"],
		"trait ids collected"
	)
	_check_eq(
		catalog.get_state()["valid"],
		true,
		"state marks catalog valid"
	)


func _test_fields_and_types() -> void:
	var catalog = _new_catalog()
	_check(_load_defaults(catalog), "default data loads for field checks")

	var human: Dictionary = catalog.get_species("human")
	_check_eq(human.get("id"), "human", "species id field")
	_check(not String(human.get("display_name", "")).is_empty(), "species display name present")
	for field in ["child_age", "adult_age", "elder_age", "max_age"]:
		_check(typeof(human.get(field)) == TYPE_INT, "species '%s' is int" % field)
		_check(int(human.get(field, -1)) >= 0, "species '%s' not negative" % field)
	_check(typeof(human.get("base_speed")) == TYPE_FLOAT, "species base_speed is float")
	_check(float(human.get("base_speed", 0.0)) > 0.0, "species base_speed positive")
	_check(
		typeof(human.get("hunger_rate_per_tick")) == TYPE_FLOAT,
		"species hunger_rate_per_tick is float"
	)
	_check(
		float(human.get("hunger_rate_per_tick", 0.0)) > 0.0,
		"species hunger_rate_per_tick positive"
	)
	_check(
		typeof(human.get("energy_rate_per_tick")) == TYPE_FLOAT,
		"species energy_rate_per_tick is float"
	)
	_check(
		float(human.get("energy_rate_per_tick", 0.0)) < 0.0,
		"species energy_rate_per_tick negative"
	)
	_check(human.get("traits") is Array, "species traits is array")
	for trait_id in human.get("traits", []):
		_check(catalog.has_trait(String(trait_id)), "species trait references known trait")

	var valley: Dictionary = catalog.get_faction("valley")
	_check_eq(valley.get("id"), "valley", "faction id field")
	_check(not String(valley.get("display_name", "")).is_empty(), "faction display name present")
	_check_eq(valley.get("species_id"), "human", "faction species reference")
	var color: Variant = valley.get("color")
	_check(color is Array and (color as Array).size() == 3, "faction color has three channels")
	for channel in valley.get("color", []):
		_check(typeof(channel) == TYPE_INT, "faction color channel is int")
		_check(int(channel) >= 0 and int(channel) <= 255, "faction color channel in 0..255")
	_check(valley.get("trait_ids") is Array, "faction trait_ids is array")
	for trait_id in valley.get("trait_ids", []):
		_check(catalog.has_trait(String(trait_id)), "faction trait references known trait")

	for trait_id in catalog.trait_ids():
		var trait_record: Dictionary = catalog.get_trait(trait_id)
		_check_eq(trait_record.get("id"), trait_id, "trait id field matches key")
		_check(
			not String(trait_record.get("display_name", "")).is_empty(),
			"trait display name present"
		)
		_check(
			typeof(trait_record.get("modifiers")) == TYPE_DICTIONARY,
			"trait modifiers is dictionary"
		)
		_check(
			not String(trait_record.get("description", "")).is_empty(),
			"trait description present"
		)

	var returned: Dictionary = catalog.get_species("human")
	returned["display_name"] = "mutated"
	_check_eq(catalog.get_species("human")["display_name"], "Human", "returned record is a copy")


func _test_unknown_references() -> void:
	var catalog = _new_catalog()
	var species: Array = [_species_record("human", ["missing_trait"])]
	var factions: Array = [_faction_record("valley", "missing_species", ["missing_trait"])]
	var traits: Array = [_trait_record("steady_hand")]
	_check(not catalog.load_from_records(species, factions, traits), "unknown references rejected")
	_check(not catalog.is_valid(), "unknown references mark catalog invalid")
	_check(_has_error(catalog, "unknown trait id 'missing_trait'"), "unknown trait id reported")
	_check(_has_error(catalog, "unknown species_id 'missing_species'"), "unknown species id reported")

	var missing_trait_catalog = _new_catalog()
	_check(
		not missing_trait_catalog.load_from_records(
			[_species_record("human", [])],
			[_faction_record("valley", "human", ["missing_trait"])],
			[_trait_record("steady_hand")]
		),
		"unknown faction trait id rejected"
	)
	_check(
		_has_error(missing_trait_catalog, "unknown trait id 'missing_trait'"),
		"unknown faction trait id reported"
	)


func _test_duplicates() -> void:
	var duplicate_species = _new_catalog()
	_check(
		not duplicate_species.load_from_records(
			[_species_record("human", []), _species_record("human", [])],
			[],
			[_trait_record("steady_hand")]
		),
		"duplicate species id rejected"
	)
	_check(
		_has_error(duplicate_species, "species: duplicate id 'human'"),
		"duplicate species id reported"
	)

	var duplicate_traits = _new_catalog()
	_check(
		not duplicate_traits.load_from_records(
			[_species_record("human", [])],
			[],
			[_trait_record("steady_hand"), _trait_record("steady_hand")]
		),
		"duplicate trait id rejected"
	)
	_check(
		_has_error(duplicate_traits, "traits: duplicate id 'steady_hand'"),
		"duplicate trait id reported"
	)

	var duplicate_factions = _new_catalog()
	_check(
		not duplicate_factions.load_from_records(
			[_species_record("human", [])],
			[_faction_record("valley", "human", []), _faction_record("valley", "human", [])],
			[_trait_record("steady_hand")]
		),
		"duplicate faction id rejected"
	)
	_check(
		_has_error(duplicate_factions, "factions: duplicate id 'valley'"),
		"duplicate faction id reported"
	)


func _test_order_independence() -> void:
	var traits_forward: Array = [
		_trait_record("alpha_trait"),
		_trait_record("beta_trait"),
	]
	var traits_reverse: Array = traits_forward.duplicate(true)
	traits_reverse.reverse()

	var species_forward: Array = [
		_species_record("human", ["alpha_trait"]),
		_species_record("other", ["beta_trait"]),
	]
	var species_reverse: Array = species_forward.duplicate(true)
	species_reverse.reverse()

	var factions_forward: Array = [
		_faction_record("north", "human", ["alpha_trait"]),
		_faction_record("south", "other", ["beta_trait"]),
	]
	var factions_reverse: Array = factions_forward.duplicate(true)
	factions_reverse.reverse()

	var forward = _new_catalog()
	_check(
		forward.load_from_records(species_forward, factions_forward, traits_forward),
		"forward record order valid"
	)
	var reverse = _new_catalog()
	_check(
		reverse.load_from_records(species_reverse, factions_reverse, traits_reverse),
		"reverse record order valid"
	)
	_check_eq(
		forward.get_state(),
		reverse.get_state(),
		"record order does not change validated data"
	)

	var first = _new_catalog()
	_check(_load_defaults(first), "first path load valid")
	var second = _new_catalog()
	_check(_load_defaults(second), "second path load valid")
	_check_eq(first.get_state(), second.get_state(), "repeat path load is identical")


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
	var data_paths: Array[String] = [
		"res://data/species/human.json",
		"res://data/factions/valley.json",
		"res://data/traits/core.json",
	]
	for path in data_paths:
		_check(FileAccess.file_exists(path), "data file exists: " + path)
		var text: String = FileAccess.get_file_as_string(path)
		var lowered: String = text.to_lower()
		for token in forbidden_tokens:
			_check(not lowered.contains(token), "%s contains no V1 token '%s'" % [path, token])

	var catalog = _new_catalog()
	_check(_load_defaults(catalog), "default data loads for provenance check")
	_check_eq(
		catalog.trait_ids(),
		["calm_under_pressure", "quick_learner", "steady_hand"],
		"trait ids are the own V2 set"
	)
	for record in catalog.get_state()["traits"]:
		_check(not (record as Dictionary).has("source_path"), "trait record has no V1 source path")
		_check(not (record as Dictionary).has("v1_id"), "trait record has no V1 id")
	for record in catalog.get_state()["species"]:
		_check(not (record as Dictionary).has("source_path"), "species record has no V1 source path")
	for record in catalog.get_state()["factions"]:
		_check(not (record as Dictionary).has("source_path"), "faction record has no V1 source path")


func _species_record(id: String, trait_ids: Array) -> Dictionary:
	return {
		"id": id,
		"display_name": "Species " + id,
		"child_age": 10,
		"adult_age": 18,
		"elder_age": 60,
		"max_age": 80,
		"base_speed": 1.0,
		"hunger_rate_per_tick": 0.1,
		"energy_rate_per_tick": -0.1,
		"traits": trait_ids,
	}


func _faction_record(id: String, species_id: String, trait_ids: Array) -> Dictionary:
	return {
		"id": id,
		"display_name": "Faction " + id,
		"color": [10, 20, 30],
		"species_id": species_id,
		"trait_ids": trait_ids,
	}


func _trait_record(id: String) -> Dictionary:
	return {
		"id": id,
		"display_name": "Trait " + id,
		"modifiers": {"factor": 1.0},
		"description": "Test trait.",
	}
