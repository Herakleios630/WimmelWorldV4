extends Node


const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_world_scale_constants()
	_test_world_scale_chunks()
	_test_small_world_arrays_and_shape()
	_test_small_world_land_biomes()
	_test_small_world_connectivity()
	_test_determinism_same_seed()
	_test_determinism_different_seed()
	_test_walkability_matches_water()
	_test_no_rng_or_worldmap_mutation()
	_test_large_smoke_512()
	_test_invalid_dimensions()

	if _failures.is_empty():
		print("V2_TERRAIN_GENERATOR_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_TERRAIN_GENERATOR_TESTS_FAILED: " + failure)
		print("V2_TERRAIN_GENERATOR_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_world_scale_constants() -> void:
	_check_eq(WorldScaleScript.TILE_METERS, 3.0, "TILE_METERS is 3.0")
	_check_eq(WorldScaleScript.TILE_PX, 8, "TILE_PX is 8")
	_check_eq(WorldScaleScript.CHUNK_TILES, 32, "CHUNK_TILES is 32")
	_check_eq(WorldScaleScript.WORLD_TILES, 4096, "WORLD_TILES is 4096")
	_check_eq(WorldScaleScript.WORLD_PX, 32768, "WORLD_PX is 32768")
	_check_eq(
		WorldScaleScript.WORLD_PX,
		WorldScaleScript.WORLD_TILES * WorldScaleScript.TILE_PX,
		"WORLD_PX matches WORLD_TILES * TILE_PX"
	)


func _test_world_scale_chunks() -> void:
	_check_eq(WorldScaleScript.chunks_per_axis(), 128, "4096 / 32 = 128 chunks per axis")
	_check_eq(WorldScaleScript.total_chunks(), 16384, "128 * 128 = 16384 chunks total")
	_check_eq(
		WorldScaleScript.chunks_per_axis(WorldScaleScript.WORLD_TILES),
		128,
		"explicit world tile count matches default"
	)
	_check_eq(
		WorldScaleScript.total_chunks(WorldScaleScript.WORLD_TILES),
		16384,
		"explicit world tile count yields 16384 chunks"
	)


func _test_small_world_arrays_and_shape() -> void:
	var width: int = 128
	var height: int = 96
	var result: Dictionary = TerrainGeneratorScript.new().generate(width, height, 20261109)
	_check(bool(result.get("ok", false)), "small world generate ok")
	_check_eq(int(result.get("width", 0)), width, "result width")
	_check_eq(int(result.get("height", 0)), height, "result height")
	_check_eq(int(result.get("seed", 0)), 20261109, "result seed")
	_check_eq(result.get("errors", []), [], "no errors on valid dimensions")

	var walkable: PackedByteArray = result.get("walkable", PackedByteArray())
	var biomes: PackedByteArray = result.get("biomes", PackedByteArray())
	_check_eq(walkable.size(), width * height, "walkable array fully sized")
	_check_eq(biomes.size(), width * height, "biomes array fully sized")

	var land: int = 0
	for value in walkable:
		if value != 0:
			land += 1
	_check(land > 0, "land area is greater than 0")
	_check(land < width * height, "land area is less than 100 percent")

	var water_edge: bool = true
	for x in range(width):
		if walkable[x] != 0:
			water_edge = false
		if walkable[(height - 1) * width + x] != 0:
			water_edge = false
	for y in range(height):
		if walkable[y * width] != 0:
			water_edge = false
		if walkable[y * width + width - 1] != 0:
			water_edge = false
	_check(water_edge, "outer edge is water")


func _test_small_world_land_biomes() -> void:
	var width: int = 128
	var height: int = 96
	var result: Dictionary = TerrainGeneratorScript.new().generate(width, height, 20261109)
	var biomes: PackedByteArray = result.get("biomes", PackedByteArray())
	var seen: Dictionary = {}
	for value in biomes:
		seen[int(value)] = true
	_check(seen.size() >= 2, "at least two biomes are present")
	_check(seen.has(TerrainGeneratorScript.BIOME_WATER), "water biome present")
	_check(seen.has(TerrainGeneratorScript.BIOME_GRASS), "grass biome present")
	_check(seen.has(TerrainGeneratorScript.BIOME_SAND), "sand biome present")


func _test_small_world_connectivity() -> void:
	var width: int = 128
	var height: int = 96
	var result: Dictionary = TerrainGeneratorScript.new().generate(width, height, 20261109)
	var walkable: PackedByteArray = result.get("walkable", PackedByteArray())

	var start: int = -1
	for i in range(walkable.size()):
		if walkable[i] != 0:
			start = i
			break
	_check(start >= 0, "connectivity test found a land tile")

	var total_land: int = 0
	for value in walkable:
		if value != 0:
			total_land += 1

	var visited := PackedByteArray()
	visited.resize(walkable.size())
	var stack: Array[int] = [start]
	visited[start] = 1
	var reached: int = 0
	while not stack.is_empty():
		var index: int = stack.pop_back()
		reached += 1
		var x: int = index % width
		var y: int = int(index / width)
		if x > 0:
			_visit(walkable, visited, stack, index - 1)
		if x < width - 1:
			_visit(walkable, visited, stack, index + 1)
		if y > 0:
			_visit(walkable, visited, stack, index - width)
		if y < height - 1:
			_visit(walkable, visited, stack, index + width)

	_check_eq(reached, total_land, "all land is one connected component")


func _visit(walkable: PackedByteArray, visited: PackedByteArray, stack: Array[int], index: int) -> void:
	if walkable[index] == 0 or visited[index] != 0:
		return
	visited[index] = 1
	stack.append(index)


func _test_determinism_same_seed() -> void:
	var generator = TerrainGeneratorScript.new()
	var first: Dictionary = generator.generate(64, 48, 12345)
	var second: Dictionary = generator.generate(64, 48, 12345)
	_check(first.get("walkable") == second.get("walkable"), "same seed -> identical walkable")
	_check(first.get("biomes") == second.get("biomes"), "same seed -> identical biomes")


func _test_determinism_different_seed() -> void:
	var generator = TerrainGeneratorScript.new()
	var first: Dictionary = generator.generate(64, 48, 12345)
	var second: Dictionary = generator.generate(64, 48, 54321)
	var different: bool = (
		first.get("walkable") != second.get("walkable")
		or first.get("biomes") != second.get("biomes")
	)
	_check(different, "different seed -> different arrays")


func _test_walkability_matches_water() -> void:
	var result: Dictionary = TerrainGeneratorScript.new().generate(96, 64, 777)
	var walkable: PackedByteArray = result.get("walkable", PackedByteArray())
	var biomes: PackedByteArray = result.get("biomes", PackedByteArray())
	var consistent: bool = walkable.size() == biomes.size()
	for i in range(min(walkable.size(), biomes.size())):
		var is_water: bool = biomes[i] == TerrainGeneratorScript.BIOME_WATER
		var is_walkable: bool = walkable[i] != 0
		if is_water == is_walkable:
			consistent = false
			break
	_check(consistent, "walkable is 0 exactly for water and 1 for all land")


func _test_no_rng_or_worldmap_mutation() -> void:
	var kernel = KernelScript.new(987654)
	var before: Dictionary = kernel.rng_streams().get_state()

	var map = WorldMapScript.new(8, 8, true)
	map.set_walkable(1, 1, false)
	var map_before: Dictionary = map.get_state()

	var generator = TerrainGeneratorScript.new()
	generator.generate(128, 96, 20261109)
	generator.generate(512, 512, 20261109)

	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)
	_check_eq(map.get_state(), map_before, "existing WorldMap is not mutated")


func _test_large_smoke_512() -> void:
	var width: int = 512
	var height: int = 512
	var start_us: int = Time.get_ticks_usec()
	var result: Dictionary = TerrainGeneratorScript.new().generate(width, height, 20261109)
	var elapsed_us: int = Time.get_ticks_usec() - start_us
	_check(bool(result.get("ok", false)), "512x512 smoke generate ok")
	var walkable: PackedByteArray = result.get("walkable", PackedByteArray())
	var biomes: PackedByteArray = result.get("biomes", PackedByteArray())
	_check_eq(walkable.size(), width * height, "512 walkable array fully sized")
	_check_eq(biomes.size(), width * height, "512 biomes array fully sized")
	_check_eq(
		WorldScaleScript.chunks_per_axis(width),
		16,
		"512 tiles span 16 chunks per axis"
	)
	print("V2_TERRAIN_GENERATOR_512_US=%d" % elapsed_us)


func _test_invalid_dimensions() -> void:
	var generator = TerrainGeneratorScript.new()
	var zero_width: Dictionary = generator.generate(0, 16, 1)
	_check(not bool(zero_width.get("ok", true)), "zero width rejected")
	_check_eq(zero_width.get("walkable").size(), 0, "zero width returns empty walkable")
	_check(not zero_width.get("errors", []).is_empty(), "zero width reports an error")

	var zero_height: Dictionary = generator.generate(16, 0, 1)
	_check(not bool(zero_height.get("ok", true)), "zero height rejected")
	_check(not zero_height.get("errors", []).is_empty(), "zero height reports an error")
