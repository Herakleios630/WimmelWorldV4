extends Node

## Tests fuer den deterministischen globalen Ressourcen-Scatter.
##
## Kein Chunk-, Karten-, Save-, RNG- oder Clock-Zugriff. Ressourcen sind eine
## reine Funktion aus Weltgroesse, Seed und Tile.

const ResourceFieldScript = preload("res://src/world/procedural_resource_field.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")

const W: int = 512
const H: int = 512
const SEED: int = 20261109

var _failures: Array[String] = []
var _field
var _terrain


func _ready() -> void:
	_field = ResourceFieldScript.new()
	_terrain = TerrainGeneratorScript.new()
	_test_determinism_and_bounds()
	_test_resource_values()
	_test_biome_density()
	_test_source_boundaries()
	if _failures.is_empty():
		print("V2_RESOURCE_FIELD_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_RESOURCE_FIELD_TESTS_FAILED: " + failure)
		print("V2_RESOURCE_FIELD_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_determinism_and_bounds() -> void:
	var coords: Array[Vector2i] = [
		Vector2i(0, 0),
		Vector2i(1, 2),
		Vector2i(123, 456),
		Vector2i(255, 255),
	]
	for coordinate in coords:
		var first: Dictionary = _field.resource_at(W, H, SEED, coordinate.x, coordinate.y)
		var second: Dictionary = _field.resource_at(W, H, SEED, coordinate.x, coordinate.y)
		_check_eq(first, second, "resource deterministic at %s" % str(coordinate))
	_check(_field.resource_at(W, H, SEED, -1, 0).is_empty(), "negative x has no resource")
	_check(_field.resource_at(W, H, SEED, 0, -1).is_empty(), "negative y has no resource")
	_check(_field.resource_at(W, H, SEED, W, 0).is_empty(), "x at width has no resource")
	_check(_field.resource_at(W, H, SEED, 0, H).is_empty(), "y at height has no resource")
	_check(_field.resource_at(0, H, SEED, 0, 0).is_empty(), "zero width has no resource")


func _test_resource_values() -> void:
	var kinds: Dictionary = {"tree": true, "rock": true, "berry": true}
	var seen: Dictionary = {}
	for y in range(0, H):
		for x in range(0, W):
			var resource: Dictionary = _field.resource_at(W, H, SEED, x, y)
			if resource.is_empty():
				continue
			seen[String(resource["kind"])] = true
			_check(kinds.has(String(resource["kind"])), "known resource kind")
			var amount: int = int(resource["amount"])
			var maximum: int = int(resource["max_amount"])
			var regrow: float = float(resource["regrow_per_day"])
			_check(amount > 0, "resource amount positive")
			_check(maximum >= amount, "resource max_amount >= amount")
			_check(regrow >= 0.0, "resource regrow non-negative")
	_check(seen.size() > 0, "resource scatter produces at least one kind")
	for kind in kinds.keys():
		_check(seen.has(kind), "resource kind '%s' appears" % kind)


func _test_biome_density() -> void:
	var forest_total: int = 0
	var forest_trees: int = 0
	var rock_total: int = 0
	var rock_resources: int = 0
	var water_total: int = 0
	var water_resources: int = 0
	for y in range(0, H):
		for x in range(0, W):
			var biome: int = _terrain.raw_biome_at(W, H, SEED, x, y)
			var resource: Dictionary = _field.resource_at(W, H, SEED, x, y)
			if biome == 0:
				water_total += 1
				if not resource.is_empty():
					water_resources += 1
			elif biome == 3:
				forest_total += 1
				if not resource.is_empty() and String(resource["kind"]) == "tree":
					forest_trees += 1
			elif biome == 4:
				rock_total += 1
				if not resource.is_empty() and String(resource["kind"]) == "rock":
					rock_resources += 1
	_check_eq(water_resources, 0, "water has no resources")
	_check(water_total > 0, "sample contains water")
	_check(forest_total > 0, "sample contains forest")
	_check(rock_total > 0, "sample contains rock")
	_check(forest_trees > 0, "forest contains trees")
	_check(rock_resources > 0, "rock biome contains rocks")
	_check(
		float(forest_trees) / float(forest_total)
		> float(rock_resources) / float(rock_total),
		"tree density in forest exceeds rock density in rock"
	)


func _test_source_boundaries() -> void:
	var source_path: String = "res://src/world/procedural_resource_field.gd"
	_check(FileAccess.file_exists(source_path), "resource source exists")
	var source: String = FileAccess.get_file_as_string(source_path)
	_check(not source.is_empty(), "resource source is readable")
	_check(source.contains("terrain_generator.gd"), "resource uses terrain formula")
	for token in [
		"TerrainChunkSource",
		"RandomNumberGenerator",
		"randi",
		"randf",
		"RngStreams",
		"SimClock",
		"EventScheduler",
		"Time.get_ticks",
		"OS.get_ticks",
		"OS.get_unix_time",
		"WorldMap",
		"SaveStore",
		"res://src/world/world_map.gd",
		"res://src/world/terrain_chunk_source.gd",
	]:
		_check(not source.contains(token), "resource source has no forbidden token '%s'" % token)
