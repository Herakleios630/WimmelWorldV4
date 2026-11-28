extends Node

## Tests fuer die chunk-lazy Terrainquelle (V2-902d). Kein Vollgenerierungs-
## aufruf fuer die grosse Welt; nur kleine Welten werden zum Vergleich komplett
## erzeugt.

const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const TerrainChunkSourceScript = preload("res://src/world/terrain_chunk_source.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_chunk_zero_and_edge()
	_test_chunk_matches_full_generation()
	_test_determinism()
	_test_tile_queries()
	_test_cache_hit_and_eviction()
	_test_preload_ring()
	_test_no_rng_clock_or_authoritative_objects()
	_test_world_scale_and_no_full_generation()

	if _failures.is_empty():
		print("V2_TERRAIN_CHUNK_SOURCE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_TERRAIN_CHUNK_SOURCE_TESTS_FAILED: " + failure)
		print("V2_TERRAIN_CHUNK_SOURCE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_chunk_zero_and_edge() -> void:
	var source = TerrainChunkSourceScript.new(100, 70, 20261109)
	var origin: Dictionary = source.get_chunk(0, 0)
	_check(bool(origin.get("ok", false)), "origin chunk ok")
	_check_eq(int(origin.get("cx", -1)), 0, "origin cx")
	_check_eq(int(origin.get("cy", -1)), 0, "origin cy")
	_check_eq(int(origin.get("x0", -1)), 0, "origin x0")
	_check_eq(int(origin.get("y0", -1)), 0, "origin y0")
	_check_eq(int(origin.get("width", 0)), 32, "origin width")
	_check_eq(int(origin.get("height", 0)), 32, "origin height")
	_check_eq((origin.get("walkable") as PackedByteArray).size(), 1024, "origin walkable size")
	_check_eq((origin.get("biomes") as PackedByteArray).size(), 1024, "origin biomes size")
	_check_eq(int(origin.get("version", -1)), TerrainChunkSourceScript.CHUNK_VERSION, "origin version")
	_check(_chunk_is_consistent(origin), "origin walkable matches water")

	# 100x70 -> letzter Chunk: x0=96 (width 4), y0=64 (height 6).
	var edge: Dictionary = source.get_chunk(3, 2)
	_check(bool(edge.get("ok", false)), "edge chunk ok")
	_check_eq(int(edge.get("x0", -1)), 96, "edge x0")
	_check_eq(int(edge.get("y0", -1)), 64, "edge y0")
	_check_eq(int(edge.get("width", 0)), 4, "edge width is partial")
	_check_eq(int(edge.get("height", 0)), 6, "edge height is partial")
	_check_eq((edge.get("walkable") as PackedByteArray).size(), 24, "edge walkable size")
	_check_eq((edge.get("biomes") as PackedByteArray).size(), 24, "edge biomes size")
	_check(_chunk_is_consistent(edge), "edge walkable matches water")
	_check(_biomes_in_range(edge), "edge biomes in range")

	var out_of_range: Dictionary = source.get_chunk(4, 2)
	_check(not bool(out_of_range.get("ok", true)), "chunk beyond world rejected")
	_check_eq((out_of_range.get("walkable") as PackedByteArray).size(), 0, "rejected chunk empty")
	_check_eq(int(out_of_range.get("version", -1)), TerrainChunkSourceScript.CHUNK_VERSION, "rejected chunk version")


func _test_chunk_matches_full_generation() -> void:
	var width: int = 128
	var height: int = 96
	var seed: int = 20261109
	var full: Dictionary = TerrainGeneratorScript.new().generate(width, height, seed)
	var full_walkable: PackedByteArray = full.get("walkable", PackedByteArray())
	var full_biomes: PackedByteArray = full.get("biomes", PackedByteArray())
	var source = TerrainChunkSourceScript.new(width, height, seed)
	var counts: Vector2i = source.chunk_counts()
	_check_eq(counts, Vector2i(4, 3), "128x96 spans 4x3 chunks")

	var mismatches: int = 0
	for cy in range(counts.y):
		for cx in range(counts.x):
			var chunk: Dictionary = source.get_chunk(cx, cy)
			var cw: int = int(chunk["width"])
			var ch: int = int(chunk["height"])
			var x0: int = int(chunk["x0"])
			var y0: int = int(chunk["y0"])
			var walkable: PackedByteArray = chunk["walkable"]
			var biomes: PackedByteArray = chunk["biomes"]
			for ly in range(ch):
				for lx in range(cw):
					var local: int = ly * cw + lx
					var global: int = (y0 + ly) * width + (x0 + lx)
					if walkable[local] != full_walkable[global]:
						mismatches += 1
					if biomes[local] != full_biomes[global]:
						mismatches += 1
	_check_eq(mismatches, 0, "chunkwise tiles equal synchronous full generation")


func _test_determinism() -> void:
	var first = TerrainChunkSourceScript.new(128, 96, 12345)
	var second = TerrainChunkSourceScript.new(128, 96, 12345)
	var other = TerrainChunkSourceScript.new(128, 96, 54321)

	var a: Dictionary = first.get_chunk(2, 1)
	var b: Dictionary = second.get_chunk(2, 1)
	_check_eq(a.get("walkable"), b.get("walkable"), "same seed -> identical chunk walkable")
	_check_eq(a.get("biomes"), b.get("biomes"), "same seed -> identical chunk biomes")

	var different: bool = false
	var counts: Vector2i = first.chunk_counts()
	for cy in range(counts.y):
		for cx in range(counts.x):
			var left: Dictionary = first.get_chunk(cx, cy)
			var right: Dictionary = other.get_chunk(cx, cy)
			if left.get("walkable") != right.get("walkable") or left.get("biomes") != right.get("biomes"):
				different = true
	_check(different, "different seed -> at least one chunk differs")


func _test_tile_queries() -> void:
	var width: int = 100
	var height: int = 70
	var seed: int = 424242
	var full: Dictionary = TerrainGeneratorScript.new().generate(width, height, seed)
	var full_walkable: PackedByteArray = full.get("walkable", PackedByteArray())
	var full_biomes: PackedByteArray = full.get("biomes", PackedByteArray())
	var source = TerrainChunkSourceScript.new(width, height, seed)

	var mismatches: int = 0
	for ty in range(height):
		for tx in range(width):
			var expected_walkable: bool = full_walkable[ty * width + tx] != 0
			var expected_biome: int = int(full_biomes[ty * width + tx])
			if source.tile_walkable(tx, ty) != expected_walkable:
				mismatches += 1
			if source.tile_biome(tx, ty) != expected_biome:
				mismatches += 1
	_check_eq(mismatches, 0, "tile queries match full generation in bounds")

	_check(not source.tile_walkable(-1, 0), "tile_walkable outside left is false")
	_check(not source.tile_walkable(width, 0), "tile_walkable outside right is false")
	_check(not source.tile_walkable(0, -1), "tile_walkable outside top is false")
	_check(not source.tile_walkable(0, height), "tile_walkable outside bottom is false")
	_check_eq(source.tile_biome(-1, 0), -1, "tile_biome outside left is -1")
	_check_eq(source.tile_biome(width, 0), -1, "tile_biome outside right is -1")
	_check_eq(source.tile_biome(0, height), -1, "tile_biome outside bottom is -1")

	# Randzelle innerhalb der Welt ist Wasser.
	_check(not source.tile_walkable(width - 1, height - 1), "in-world corner is water")
	_check_eq(source.tile_biome(width - 1, height - 1), TerrainGeneratorScript.BIOME_WATER, "in-world corner biome water")

	# Materialisierung: nur der betroffene Chunk.
	source.clear_cache()
	_check_eq(source.cache_size(), 0, "cache empty after clear")
	source.tile_walkable(50, 35)
	_check_eq(source.cache_size(), 1, "tile query materializes exactly one chunk")
	source.tile_biome(50, 35)
	_check_eq(source.cache_size(), 1, "same tile reuses one chunk")
	# x=31 -> chunk 0, x=32 -> chunk 1.
	source.clear_cache()
	source.tile_walkable(31, 0)
	_check_eq(source.cache_size(), 1, "x=31 stays in chunk 0")
	source.tile_walkable(32, 0)
	_check_eq(source.cache_size(), 2, "x=32 starts chunk 1")


func _test_cache_hit_and_eviction() -> void:
	var source = TerrainChunkSourceScript.new(128, 96, 777, 32, 2)
	var a: Dictionary = source.get_chunk(0, 0)
	var a_walkable: PackedByteArray = a["walkable"]
	var a_biomes: PackedByteArray = a["biomes"]
	source.get_chunk(1, 0)
	_check_eq(source.cache_size(), 2, "cache filled to capacity")

	var hit: Dictionary = source.get_chunk(0, 0)
	_check_eq(source.cache_size(), 2, "cache hit does not grow cache")
	_check_eq(hit.get("walkable"), a_walkable, "cache hit returns identical walkable")

	source.get_chunk(2, 0)
	_check_eq(source.cache_size(), 2, "insert evicts at capacity")
	var keys: Array = source.loaded_chunk_keys()
	_check(not keys.has(Vector2i(0, 0)), "FIFO evicted the oldest chunk")
	_check(keys.has(Vector2i(1, 0)), "second chunk still cached")
	_check(keys.has(Vector2i(2, 0)), "newest chunk cached")

	var reloaded: Dictionary = source.get_chunk(0, 0)
	_check_eq(reloaded.get("walkable"), a_walkable, "reload after eviction is deterministic (walkable)")
	_check_eq(reloaded.get("biomes"), a_biomes, "reload after eviction is deterministic (biomes)")
	_check_eq(source.cache_size(), 2, "reload respects capacity")


func _test_preload_ring() -> void:
	var source = TerrainChunkSourceScript.new(4096, 4096, 20261109, 32, 32)
	var counts: Vector2i = source.chunk_counts()
	_check_eq(counts, Vector2i(128, 128), "4096 world spans 128x128 chunks")

	var loaded: int = source.preload_ring(Vector2i(64, 64), 1)
	_check_eq(loaded, 9, "radius 1 ring loads 3x3 chunks")
	_check_eq(source.cache_size(), 9, "ring chunks are cached")
	_check(source.cache_size() < counts.x * counts.y, "ring does not prebake the world")

	var keys: Array = source.loaded_chunk_keys()
	var expected_ok: bool = keys.size() == 9
	for cy in range(63, 66):
		for cx in range(63, 66):
			if not keys.has(Vector2i(cx, cy)):
				expected_ok = false
	_check(expected_ok, "ring contains exactly the 3x3 chunk keys")

	# Am Weltrand wird der Ring auf die Welt begrenzt.
	var corner = TerrainChunkSourceScript.new(4096, 4096, 20261109, 32, 32)
	var corner_loaded: int = corner.preload_ring(Vector2i(0, 0), 1)
	_check_eq(corner_loaded, 4, "corner ring clips to 2x2 chunks")
	_check_eq(corner.cache_size(), 4, "corner ring caches only clipped chunks")


func _test_no_rng_clock_or_authoritative_objects() -> void:
	var kernel = KernelScript.new(987654)
	var rng_before: Dictionary = kernel.rng_streams().get_state()

	var map = WorldMapScript.new(8, 8, true)
	map.set_walkable(2, 2, false)
	map.add_road({"a": 1})
	var map_before: Dictionary = map.get_state()

	var source = TerrainChunkSourceScript.new(128, 96, 20261109, 32, 8)
	source.get_chunk(0, 0)
	source.get_chunk(1, 1)
	source.tile_walkable(10, 10)
	source.tile_biome(10, 10)
	source.preload_ring(Vector2i(1, 1), 1)
	source.clear_cache()

	var rng_after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(rng_after["base_seed"], rng_before["base_seed"], "kernel base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			rng_after["streams"][stream_name],
			rng_before["streams"][stream_name],
			"kernel stream '%s' unchanged" % stream_name
		)
	_check_eq(map.get_state(), map_before, "existing WorldMap is not mutated")

	var chunk: Dictionary = source.get_chunk(0, 0)
	for forbidden in ["settlements", "roads", "agents", "objects"]:
		_check(not chunk.has(forbidden), "chunk has no authoritative '%s'" % forbidden)
	_check(not source.has_method("add_settlement"), "source has no settlement logic")
	_check(not source.has_method("add_road"), "source has no road logic")


func _test_world_scale_and_no_full_generation() -> void:
	_check_eq(WorldScaleScript.CHUNK_TILES, 32, "chunk size is 32")
	_check_eq(WorldScaleScript.WORLD_TILES, 4096, "world size is 4096")
	_check_eq(WorldScaleScript.chunks_per_axis(4096), 128, "128 chunks per axis")
	_check_eq(WorldScaleScript.total_chunks(4096), 16384, "16384 chunks total")

	# Nur ein einzelner Chunk der 4096er-Welt; keine Vollarrays.
	var source = TerrainChunkSourceScript.new(4096, 4096, 20261109)
	var chunk: Dictionary = source.get_chunk(0, 0)
	_check_eq(int(chunk["width"]), 32, "single chunk width")
	_check_eq(int(chunk["height"]), 32, "single chunk height")
	_check_eq((chunk["walkable"] as PackedByteArray).size(), 1024, "single chunk walkable size")
	_check_eq((chunk["biomes"] as PackedByteArray).size(), 1024, "single chunk biomes size")
	_check_eq(source.cache_size(), 1, "only one chunk materialized")


func _chunk_is_consistent(chunk: Dictionary) -> bool:
	var walkable: PackedByteArray = chunk["walkable"]
	var biomes: PackedByteArray = chunk["biomes"]
	if walkable.size() != biomes.size():
		return false
	for i in range(walkable.size()):
		var is_water: bool = biomes[i] == TerrainGeneratorScript.BIOME_WATER
		var is_walkable: bool = walkable[i] != 0
		if is_water == is_walkable:
			return false
	return true


func _biomes_in_range(chunk: Dictionary) -> bool:
	var biomes: PackedByteArray = chunk["biomes"]
	for value in biomes:
		if value < TerrainGeneratorScript.BIOME_WATER or value > TerrainGeneratorScript.BIOME_ROCK:
			return false
	return true
