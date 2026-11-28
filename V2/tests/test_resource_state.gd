extends Node

## Tests fuer die sparsame, veränderbare Ressourcen-State-Schicht.

const ResourceStateScript = preload("res://src/world/resource_state.gd")
const ResourceFieldScript = preload("res://src/world/procedural_resource_field.gd")

const W: int = 512
const H: int = 512
const SEED: int = 20261109

var _failures: Array[String] = []
var _field
var _state
var _tile: Vector2i = Vector2i(-1, -1)


func _ready() -> void:
	_field = ResourceFieldScript.new()
	_state = ResourceStateScript.new(_field)
	_test_find_resource()
	_test_consume_and_regrow()
	_test_state_roundtrip()
	_test_source_boundaries()
	if _failures.is_empty():
		print("V2_RESOURCE_STATE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_RESOURCE_STATE_TESTS_FAILED: " + failure)
		print("V2_RESOURCE_STATE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_find_resource() -> void:
	for y in range(0, H):
		for x in range(0, W):
			var resource: Dictionary = _field.resource_at(W, H, SEED, x, y)
			if not resource.is_empty() and int(resource["amount"]) > 2:
				_tile = Vector2i(x, y)
				return
	_failures.append("no resource tile found")


func _test_consume_and_regrow() -> void:
	if _tile.x < 0:
		return
	var base: Dictionary = _field.resource_at(W, H, SEED, _tile.x, _tile.y)
	var before: int = int(_state.resource_at(W, H, SEED, _tile)["amount"])
	_check_eq(before, int(base["amount"]), "state starts at base amount")
	_check_eq(_state.consume(W, H, SEED, _tile, 2), 2, "consume requested amount")
	var after: Dictionary = _state.resource_at(W, H, SEED, _tile)
	_check_eq(int(after["amount"]), before - 2, "amount decreases")
	_check_eq(_state.changed_count(), 1, "one sparse override stored")
	_check_eq(_state.consume(W, H, SEED, _tile, 100000), before - 2, "consume saturates at zero")
	_check_eq(int(_state.resource_at(W, H, SEED, _tile)["amount"]), 0, "depleted resource remains known")
	_check_eq(_state.consume(W, H, SEED, Vector2i(0, 0), 1), _consume_water(), "water has no resource")
	var regrow: float = float(base["regrow_per_day"])
	if regrow > 0.0:
		_state.advance_hours(48.0)
		_check(
			int(_state.resource_at(W, H, SEED, _tile)["amount"]) > 0,
			"resource regrows after a day"
		)
	else:
		_state.advance_hours(48.0)
		_check_eq(
			int(_state.resource_at(W, H, SEED, _tile)["amount"]),
			0,
			"non-regrowing resource stays empty"
		)
	_check_eq(_field.resource_at(W, H, SEED, _tile.x, _tile.y)["amount"], base["amount"], "base field is unchanged")


func _consume_water() -> int:
	for y in range(0, H):
		for x in range(0, W):
			var biome: int = _field._terrain.raw_biome_at(W, H, SEED, x, y)
			if biome == 0:
				return _state.consume(W, H, SEED, Vector2i(x, y), 1)
	return 0


func _test_state_roundtrip() -> void:
	if _tile.x < 0:
		return
	_state.consume(W, H, SEED, _tile, 1)
	var state: Dictionary = _state.get_state()
	var restored = ResourceStateScript.new(_field)
	_check(restored.set_state(state), "resource state restores")
	_check_eq(restored.resource_at(W, H, SEED, _tile), _state.resource_at(W, H, SEED, _tile), "resource state roundtrips")
	_check(not restored.set_state({"state_version": 99}), "wrong resource state version rejected")
	_check(not restored.set_state({"state_version": 1, "overrides": []}), "wrong overrides type rejected")


func _test_source_boundaries() -> void:
	for path in [
		"res://src/world/resource_state.gd",
	]:
		_check(FileAccess.file_exists(path), "resource state source exists")
		var source: String = FileAccess.get_file_as_string(path)
		for token in [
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
			"TerrainChunkSource",
		]:
			_check(not source.contains(token), "resource state source has no '%s'" % token)
