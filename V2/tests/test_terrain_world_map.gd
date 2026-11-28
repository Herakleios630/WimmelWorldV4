extends Node

## Tests für die autoritative TerrainWorldMap.

const TerrainWorldMapScript = preload("res://src/world/terrain_world_map.gd")
const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")

const SIZE: int = 1024
const SEED: int = 20261109

var _failures: Array[String] = []


func _ready() -> void:
	_test_terrain_and_occupancy()
	_test_snapshot_mismatch()
	_test_source_boundaries()
	if _failures.is_empty():
		print("V2_TERRAIN_WORLD_MAP_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_TERRAIN_WORLD_MAP_TESTS_FAILED: " + failure)
		print("V2_TERRAIN_WORLD_MAP_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_terrain_and_occupancy() -> void:
	var snapshot: Dictionary = ProceduralWorldBuilderScript.new().build(SEED, SIZE, SIZE)
	var world = TerrainWorldMapScript.new(SIZE, SIZE, SEED, 256)
	_check_eq(world.width(), SIZE, "terrain world width")
	_check_eq(world.height(), SIZE, "terrain world height")
	_check_eq(world.world_seed(), SEED, "terrain world seed")
	_check(world.apply_content_snapshot(snapshot), "snapshot applies")
	_check(world.road_access_valid(), "every house has road access")
	_check_eq(world.building_count(), snapshot["buildings"].size(), "all buildings stored")
	_check_eq(world.road_count(), snapshot["roads"].size(), "all roads stored")

	var building: Dictionary = snapshot["buildings"][0]
	var tile: Vector2i = building["tile"]
	_check(
		not world.is_walkable(tile.x, tile.y),
		"building footprint blocks movement"
	)
	_check(
		not world.is_walkable(-1, 0),
		"out-of-bounds is not walkable"
	)
	_check(
		not world.terrain_source().tile_walkable(0, 0)
		or not world.is_walkable(0, 0),
		"water/out-of-bounds is not walkable"
	)

	var found_land: bool = false
	for y in range(400, 600):
		for x in range(400, 600):
			if world.is_walkable(x, y):
				found_land = true
				break
		if found_land:
			break
	_check(found_land, "unoccupied land remains walkable")
	_check(world.terrain_source().cache_size() > 0, "terrain chunks are materialized lazily")

	var state: Dictionary = world.get_state()
	var restored = TerrainWorldMapScript.new(SIZE, SIZE, SEED, 256)
	_check(restored.set_state(state), "terrain world state restores")
	_check_eq(restored.world_seed(), SEED, "terrain world seed roundtrips")
	_check_eq(restored.building_count(), world.building_count(), "buildings roundtrip")
	_check_eq(restored.road_count(), world.road_count(), "roads roundtrip")
	_check_eq(world.is_walkable(tile.x, tile.y), restored.is_walkable(tile.x, tile.y), "walkability roundtrips")
	_check(not restored.set_state({"state_version": 99}), "wrong world state version rejected")

	var broken: Dictionary = snapshot.duplicate(true)
	for raw in broken["buildings"]:
		if String(raw.get("kind", "")) == "house":
			raw["entrance"] = Vector2i(-1, -1)
			break
	var broken_world = TerrainWorldMapScript.new(SIZE, SIZE, SEED, 64)
	_check(not broken_world.apply_content_snapshot(broken), "broken house access is rejected")


func _test_snapshot_mismatch() -> void:
	var world = TerrainWorldMapScript.new(128, 128, SEED, 16)
	var snapshot: Dictionary = {"width": 64, "height": 64, "buildings": [], "roads": []}
	_check(not world.apply_content_snapshot(snapshot), "mismatched snapshot is rejected")


func _test_source_boundaries() -> void:
	var path: String = "res://src/world/terrain_world_map.gd"
	_check(FileAccess.file_exists(path), "terrain world source exists")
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
		"schedule_event",
	]:
		_check(not source.contains(token), "terrain world has no '%s'" % token)
