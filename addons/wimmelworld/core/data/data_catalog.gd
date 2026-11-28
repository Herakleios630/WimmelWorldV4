class_name WWDataCatalog
extends RefCounted

## Data-driven species, faction and trait definitions. JSON files live next
## to the addon and can be extended by mods. Missing data falls back to the
## built-in human defaults, so old saves and tests keep working.

const DATA_ROOT := "res://addons/wimmelworld/data"

static var _loaded := false
static var _species: Dictionary = {}
static var _political_traits: Dictionary = {}
static var _personal_traits: Dictionary = {}
static var _personal_pool: Array = []
static var _factions: Array = []


static func load_all() -> void:
	if _loaded:
		return
	_loaded = true
	_load_traits("%s/traits/political.json" % DATA_ROOT, _political_traits)
	_load_traits("%s/traits/personal.json" % DATA_ROOT, _personal_traits)
	for trait_id in _personal_traits:
		_personal_pool.append(trait_id)
	_load_species()
	_load_factions()


static func _read_json(path: String):
	if not FileAccess.file_exists(path):
		return null
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		push_warning("Cannot open faction data: %s" % path)
		return null
	var parsed = JSON.parse_string(file.get_as_text())
	if parsed == null:
		push_warning("Invalid JSON: %s" % path)
	return parsed


static func _load_traits(path: String, target: Dictionary) -> void:
	var parsed = _read_json(path)
	if parsed == null:
		return
	if parsed is Array:
		for trait_def in parsed:
			if trait_def is Dictionary and trait_def.has("id"):
				target[str(trait_def["id"])] = trait_def


static func _load_species() -> void:
	var dir := DirAccess.open("%s/species" % DATA_ROOT)
	if dir == null:
		return
	for file in dir.get_files():
		if not file.ends_with(".json"):
			continue
		var raw = _read_json("%s/species/%s" % [DATA_ROOT, file])
		if raw is Dictionary and raw.has("id"):
			_species[str(raw["id"])] = raw


static func _load_factions() -> void:
	var dir := DirAccess.open("%s/factions" % DATA_ROOT)
	if dir == null:
		return
	for file in dir.get_files():
		if not file.ends_with(".json"):
			continue
		var raw = _read_json("%s/factions/%s" % [DATA_ROOT, file])
		if not (raw is Dictionary) or not raw.has("id"):
			continue
		var political: Array = raw.get("political_traits", [])
		if political.size() != 5:
			push_warning(
				"Faction %s must define exactly 5 political traits" % str(raw["id"])
			)
		for trait_id in political:
			if not _political_traits.has(str(trait_id)):
				push_warning(
					"Faction %s references unknown trait %s"
					% [str(raw["id"]), str(trait_id)]
				)
		_factions.append(raw)
	_factions.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return int(a.get("order", 0)) < int(b.get("order", 0))
	)


static func get_species(species_id: StringName) -> Dictionary:
	load_all()
	return _species.get(String(species_id), {})


static func get_trait(trait_id: StringName) -> Dictionary:
	load_all()
	var key := String(trait_id)
	if _political_traits.has(key):
		return _political_traits[key]
	if _personal_traits.has(key):
		return _personal_traits[key]
	return {}


static func get_political_traits() -> Dictionary:
	load_all()
	return _political_traits


static func get_personal_traits() -> Dictionary:
	load_all()
	return _personal_traits


static func get_factions() -> Array:
	load_all()
	return _factions


static func faction_trait_modifiers(faction_definition: Dictionary) -> Dictionary:
	var modifiers := {}
	for trait_id in faction_definition.get("political_traits", []):
		var trait_def := get_trait(StringName(trait_id))
		var raw: Dictionary = trait_def.get("modifiers", {})
		for key in raw:
			modifiers[key] = float(modifiers.get(key, 0.0)) + float(raw[key])
	return modifiers


static func select_personal_traits(rng: WWRng, minimum: int = 3, maximum: int = 5) -> Array:
	load_all()
	if _personal_pool.is_empty():
		return []
	var pool := _personal_pool.duplicate()
	rng.shuffle(pool)
	var count := rng.randi_range(minimum, maximum)
	count = mini(count, pool.size())
	var selected := []
	for i in count:
		selected.append(StringName(pool[i]))
	return selected


static func apply_personal_traits(being: WWBeing, rng: WWRng) -> void:
	being.trait_ids = select_personal_traits(rng)
	being.trait_modifiers.clear()
	for trait_id in being.trait_ids:
		var trait_def := get_trait(trait_id)
		var raw: Dictionary = trait_def.get("modifiers", {})
		for key in raw:
			being.trait_modifiers[key] = (
				float(being.trait_modifiers.get(key, 0.0)) + float(raw[key])
			)


static func apply_species(being: WWBeing, species_id: StringName) -> void:
	load_all()
	var species := get_species(species_id)
	if species.is_empty():
		species = get_species(&"human")
	being.species_id = StringName(species.get("id", String(species_id)))
	being.adult_age_days = int(species.get("adult_age_days", 16 * 365))
	being.elder_age_days = int(species.get("elder_age_days", 60 * 365))
	being.max_age_days = int(species.get("max_age_days", 100 * 365))
	var reproduction: Dictionary = species.get("reproduction", {})
	being.reproduction_mode = StringName(reproduction.get("mode", "sexual"))
	being.gestation_days = int(reproduction.get("gestation_days", 280))
	being.daily_fertility = float(reproduction.get("daily_fertility", 0.002))
	being.birth_cooldown_default = int(reproduction.get("birth_cooldown_days", 180))
	being.spore_cap = int(reproduction.get("spore_cap", 0))
