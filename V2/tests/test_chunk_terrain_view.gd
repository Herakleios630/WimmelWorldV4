extends Node

## Tests fuer den sichtbaren 8-px-Chunk-Renderer (V2-902b) mit Tile-Atlas und
## begrenztem Texturcache.
##
## Geprueft werden: Atlaslayout/-determinismus (5 Biome x 3 Varianten, 8x8),
## korrektes Atlaskachel-Blitten in LOD-abhaengige Chunk-Texturen (256/128/64/32),\n## Cache-Panning ohne
## Re-Bake, deterministische FIFO-Eviction, konsistente Bake-/Renderzaehler,
## eine gecachte Minimap-Textur ohne per-Chunk-Draw-Rects, die strikte
## View-Only-Semantik von Kamera, Zoom und Reset sowie unveraenderte
## Simulations-/RNG-/Clock-Zustaende.

const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const TerrainPaletteScript = preload("res://src/view/terrain_palette.gd")
const TerrainTileAtlasScript = preload("res://src/view/terrain_tile_atlas.gd")
const ChunkTerrainViewScript = preload("res://src/view/chunk_terrain_view.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const WORLD_CENTER := Vector2(2048.0, 2048.0)
const SQUARE_SCREEN := Vector2(1280.0, 1280.0)
const MAX_SOURCE_CACHE: int = 1024

var _failures: Array[String] = []


func _ready() -> void:
	_test_world_scale_and_renderer_constants()
	_test_lod_selection_and_texture_sizes()
	_test_world_content_snapshot_roundtrip()
	_test_palette_is_deterministic()
	_test_atlas_layout_and_determinism()
	_test_visible_tile_and_chunk_ranges()
	_test_default_zoom_ranges()
	_test_ring_one_expansion_and_clamping()
	_test_no_chunks_outside_world()
	_test_no_full_world_generation()
	_test_fullscreen_visible_range_is_complete()
	_test_extreme_fullscreen_cache_is_bounded()
	_test_loading_progress_is_monotonic_and_completes()
	_test_loading_cancel_and_resize()
	_test_baked_chunk_textures_use_atlas()
	_test_counts_are_consistent()
	_test_refresh_is_stable()
	_test_cache_panning_and_fifo()
	_test_minimap_is_cached_texture()
	_test_draw_path_uses_chunk_textures()
	_test_camera_reset_and_zoom_are_view_only()
	_test_no_simulation_rng_clock_mutation()
	_test_no_authoritative_objects_in_chunks()

	if _failures.is_empty():
		print("V2_CHUNK_TERRAIN_VIEW_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_CHUNK_TERRAIN_VIEW_TESTS_FAILED: " + failure)
		print("V2_CHUNK_TERRAIN_VIEW_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _new_view(screen_px: Vector2, center_tiles: Vector2, zoom: float):
	var view = ChunkTerrainViewScript.new()
	view.set_screen_size(screen_px)
	view.set_camera_center(center_tiles)
	view.set_zoom_level(zoom)
	view.refresh_visible()
	return view


func _new_view_with_capacity(
	screen_px: Vector2, center_tiles: Vector2, zoom: float, capacity: int
):
	var view = ChunkTerrainViewScript.new(capacity)
	view.set_screen_size(screen_px)
	view.set_camera_center(center_tiles)
	view.set_zoom_level(zoom)
	view.refresh_visible()
	return view


func _test_world_scale_and_renderer_constants() -> void:
	_check_eq(WorldScaleScript.TILE_PX, 8, "world scale tile px is 8")
	_check_eq(ChunkTerrainViewScript.TILE_PX, WorldScaleScript.TILE_PX, "renderer uses 8 px tiles")
	_check_eq(ChunkTerrainViewScript.CHUNK_TILES, 32, "renderer uses 32 tile chunks")
	_check_eq(ChunkTerrainViewScript.WORLD_TILES, 4096, "renderer world is 4096 tiles")
	_check_eq(ChunkTerrainViewScript.WORLD_SEED, 20261109, "renderer seed is 20261109")
	_check_eq(ChunkTerrainViewScript.DEFAULT_ZOOM, 0.5, "default zoom is 0.5")
	_check_eq(
		float(ChunkTerrainViewScript.TILE_PX) * ChunkTerrainViewScript.DEFAULT_ZOOM,
		4.0,
		"default zoom shows 4 px per tile"
	)
	_check_eq(
		ChunkTerrainViewScript.ZOOM_LEVELS,
		[0.25, 0.5, 1.0, 2.0, 3.0, 4.0],
		"zoom levels span 0.25 to 4"
	)
	_check_eq(
		ChunkTerrainViewScript.LOD_ZOOM_MIN,
		[1.0, 0.5, 0.25, 0.0],
		"LOD zoom thresholds are ordered"
	)
	_check_eq(
		ChunkTerrainViewScript.LOD_TILE_PX,
		[8, 4, 2, 1],
		"LOD resolutions are 8, 4, 2 and 1 px per tile"
	)
	_check_eq(
		ChunkTerrainViewScript.SOURCE_CACHE_CHUNKS,
		1024,
		"source cache is sized for the draw range"
	)
	_check_eq(
		ChunkTerrainViewScript.DEFAULT_TEXTURE_CACHE,
		256,
		"texture cache starts at the default floor"
	)
	_check_eq(
		ChunkTerrainViewScript.MAX_TEXTURE_CACHE,
		2048,
		"texture cache is hard-capped at 2048 chunks"
	)

	var view = ChunkTerrainViewScript.new()
	_check_eq(view.camera().center(), WORLD_CENTER, "camera starts at world center")
	_check_eq(view.camera().zoom(), ChunkTerrainViewScript.DEFAULT_ZOOM, "camera starts at default zoom")
	_check_eq(view.source().max_cached_chunks(), ChunkTerrainViewScript.SOURCE_CACHE_CHUNKS, "source uses the view capacity")
	_check_eq(view.texture_cache_capacity(), ChunkTerrainViewScript.DEFAULT_TEXTURE_CACHE, "view texture cache starts at the floor")
	_check_eq(view.baked_texture_size(), Vector2i(256, 256), "baked chunk texture is 256x256")
	_check_eq(ChunkTerrainViewScript.TILE_PX * ChunkTerrainViewScript.CHUNK_TILES, 256, "8 px tiles and 32 tile chunks yield 256 px")
	view.free()


func _test_lod_selection_and_texture_sizes() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 0.5)
	_check_eq(view.current_lod(), 1, "zoom 0.5 selects L1")
	_check_eq(view.lod_tile_px(), 4, "L1 stores 4 px per tile")
	_check_eq(view.lod_texture_size(), Vector2i(128, 128), "L1 chunk texture is 128x128")
	var texture: Texture2D = view.chunk_texture(
		Vector2i(view.draw_chunk_range().position.x, view.draw_chunk_range().position.y)
	)
	_check(texture != null, "L1 chunk is baked")
	if texture != null:
		_check_eq(
			Vector2i(texture.get_width(), texture.get_height()),
			Vector2i(128, 128),
			"L1 baked texture uses the reduced resolution"
		)

	view.set_zoom_level(1.0)
	view.refresh_visible()
	_check_eq(view.current_lod(), 0, "zoom 1.0 selects L0")
	_check_eq(view.lod_tile_px(), 8, "L0 stores 8 px per tile")
	_check_eq(view.lod_texture_size(), Vector2i(256, 256), "L0 chunk texture is 256x256")
	texture = view.chunk_texture(
		Vector2i(view.draw_chunk_range().position.x, view.draw_chunk_range().position.y)
	)
	_check(texture != null, "L0 chunk is baked after LOD change")
	if texture != null:
		_check_eq(
			Vector2i(texture.get_width(), texture.get_height()),
			Vector2i(256, 256),
			"LOD change rebakes the chunk at full resolution"
		)

	view.set_zoom_level(0.25)
	view.refresh_visible()
	_check_eq(view.current_lod(), 2, "zoom 0.25 selects L2")
	_check_eq(view.lod_tile_px(), 2, "L2 stores 2 px per tile")
	_check_eq(view.lod_texture_size(), Vector2i(64, 64), "L2 chunk texture is 64x64")
	texture = view.chunk_texture(
		Vector2i(view.draw_chunk_range().position.x, view.draw_chunk_range().position.y)
	)
	_check(texture != null, "L2 chunk is baked at the farthest zoom")
	if texture != null:
		_check_eq(
			Vector2i(texture.get_width(), texture.get_height()),
			Vector2i(64, 64),
			"L2 baked texture uses the reduced resolution"
		)
	var bakes_before_switch: int = view.texture_bake_count()
	view.set_zoom_level(0.5)
	view.refresh_visible()
	_check_eq(
		view.texture_bake_count(),
		bakes_before_switch,
		"switching back reuses the cached LOD textures"
	)
	view.free()


func _test_world_content_snapshot_roundtrip() -> void:
	var view = ChunkTerrainViewScript.new()
	var content := {
		"settlements": [{"id": "a", "center": Vector2i(10, 20), "radius": 3}],
		"buildings": [{"id": "b", "tile": Vector2i(10, 20), "size": Vector2i(2, 2)}],
		"roads": [{"id": "r", "points": [Vector2i(10, 20), Vector2i(12, 20)]}],
	}
	view.set_world_content(content)
	_check_eq(view.world_content_counts(), {"settlements": 1, "buildings": 1, "roads": 1, "fields": 0}, "world content counts")
	(content["settlements"] as Array).clear()
	_check_eq(
		view.world_content()["settlements"].size(),
		1,
		"view keeps a defensive content copy"
	)
	view.set_world_content({})
	_check_eq(view.world_content_counts()["settlements"], 0, "empty content clears the layer")
	view.free()


func _test_palette_is_deterministic() -> void:
	_check_eq(TerrainPaletteScript.BIOME_WATER, TerrainGeneratorScript.BIOME_WATER, "water enum matches")
	_check_eq(TerrainPaletteScript.BIOME_SAND, TerrainGeneratorScript.BIOME_SAND, "sand enum matches")
	_check_eq(TerrainPaletteScript.BIOME_GRASS, TerrainGeneratorScript.BIOME_GRASS, "grass enum matches")
	_check_eq(TerrainPaletteScript.BIOME_FOREST, TerrainGeneratorScript.BIOME_FOREST, "forest enum matches")
	_check_eq(TerrainPaletteScript.BIOME_ROCK, TerrainGeneratorScript.BIOME_ROCK, "rock enum matches")

	var coords: Array[Vector2i] = [
		Vector2i(0, 0),
		Vector2i(1, 2),
		Vector2i(123, 456),
		Vector2i(2048, 2048),
	]
	for biome in range(5):
		for coord in coords:
			var tx: int = coord.x
			var ty: int = coord.y
			_check_eq(
				TerrainPaletteScript.tile_color(biome, tx, ty),
				TerrainPaletteScript.tile_color(biome, tx, ty),
				"tile color is deterministic for biome %d at %s" % [biome, str(coord)]
			)
			var count: int = TerrainPaletteScript.detail_count(biome, tx, ty)
			_check_eq(
				count,
				TerrainPaletteScript.detail_count(biome, tx, ty),
				"detail count is deterministic for biome %d at %s" % [biome, str(coord)]
			)
			for index in range(count):
				_check_eq(
					TerrainPaletteScript.detail_rect(biome, tx, ty, index),
					TerrainPaletteScript.detail_rect(biome, tx, ty, index),
					"detail rect is deterministic"
				)
				_check_eq(
					TerrainPaletteScript.detail_color(biome, tx, ty, index),
					TerrainPaletteScript.detail_color(biome, tx, ty, index),
					"detail color is deterministic"
				)

	var seen: Dictionary = {}
	for biome in range(5):
		seen[str(TerrainPaletteScript.base_color(biome))] = true
		_check_eq(
			TerrainPaletteScript.minimap_color(biome),
			TerrainPaletteScript.minimap_color(biome),
			"minimap color is deterministic for biome %d" % biome
		)
	_check_eq(seen.size(), 5, "all five biomes have distinct base colors")
	_check_eq(
		TerrainPaletteScript.coord_hash(1, 2, 3),
		TerrainPaletteScript.coord_hash(1, 2, 3),
		"coordinate hash is deterministic"
	)
	_check(
		TerrainPaletteScript.coord_hash(1, 2, 3) != TerrainPaletteScript.coord_hash(2, 1, 3),
		"coordinate hash is coordinate sensitive"
	)


func _test_atlas_layout_and_determinism() -> void:
	_check_eq(TerrainTileAtlasScript.TILE_PX, 8, "atlas tile is 8 px")
	_check_eq(TerrainTileAtlasScript.VARIANT_COUNT, 3, "atlas has 3 variants")
	_check_eq(TerrainTileAtlasScript.BIOME_COUNT, 5, "atlas has 5 biomes")
	_check_eq(TerrainTileAtlasScript.ATLAS_COLUMNS, 3, "atlas has 3 columns")
	_check_eq(TerrainTileAtlasScript.ATLAS_ROWS, 5, "atlas has 5 rows")
	_check_eq(TerrainTileAtlasScript.ATLAS_WIDTH, 24, "atlas is 24 px wide")
	_check_eq(TerrainTileAtlasScript.ATLAS_HEIGHT, 40, "atlas is 40 px high")
	_check_eq(TerrainTileAtlasScript.TILE_PX * TerrainTileAtlasScript.VARIANT_COUNT, TerrainTileAtlasScript.ATLAS_WIDTH, "columns times tile px")
	_check_eq(TerrainTileAtlasScript.TILE_PX * TerrainTileAtlasScript.BIOME_COUNT, TerrainTileAtlasScript.ATLAS_HEIGHT, "rows times tile px")

	var atlas = TerrainTileAtlasScript.new()
	_check_eq(atlas.variant_count(), 3, "atlas variant_count")
	_check_eq(atlas.biome_count(), 5, "atlas biome_count")
	_check(atlas.texture() != null, "atlas texture is built")
	var image: Image = atlas.image()
	_check_eq(image.get_size(), Vector2i(24, 40), "atlas image is 24x40")

	var coords: Array[Vector2i] = [
		Vector2i(0, 0),
		Vector2i(1, 2),
		Vector2i(123, 456),
		Vector2i(2048, 2048),
		Vector2i(-7, 9),
	]
	for biome in range(5):
		var signatures: Dictionary = {}
		for variant in range(3):
			var origin := Vector2i(variant * 8, biome * 8)
			signatures[_tile_signature(image, origin)] = true
		_check_eq(signatures.size(), 3, "biome %d has three distinct variants" % biome)
		for coord in coords:
			var tx: int = coord.x
			var ty: int = coord.y
			var variant: int = atlas.variant_for(biome, tx, ty)
			_check(variant >= 0 and variant < 3, "variant in 0..2 for biome %d at %s" % [biome, str(coord)])
			_check_eq(
				variant,
				atlas.variant_for(biome, tx, ty),
				"variant is deterministic for biome %d at %s" % [biome, str(coord)]
			)
			var rect: Rect2i = atlas.source_rect(biome, tx, ty)
			_check_eq(rect.size, Vector2i(8, 8), "source rect is 8x8")
			_check_eq(rect.position, Vector2i(variant * 8, biome * 8), "source rect maps column/row")
			_check_eq(
				atlas.source_rect(biome, tx, ty),
				rect,
				"source rect is deterministic"
			)

	var copy: Image = atlas.image()
	copy.set_pixel(0, 0, Color(1.0, 0.0, 1.0, 1.0))
	_check(
		atlas.image().get_pixel(0, 0) != Color(1.0, 0.0, 1.0, 1.0),
		"atlas image() returns a defensive copy"
	)

	var file := FileAccess.open("res://src/view/terrain_tile_atlas.gd", FileAccess.READ)
	_check(file != null, "atlas source is readable")
	if file != null:
		var source: String = file.get_as_text()
		_check(not source.contains("randi"), "atlas uses no randi")
		_check(not source.contains("randf"), "atlas uses no randf")
		_check(not source.contains("RandomNumberGenerator"), "atlas uses no RNG object")
		_check(not source.contains("Time."), "atlas uses no clock")
		_check(not source.contains("OS.get_ticks"), "atlas uses no OS ticks")


func _test_visible_tile_and_chunk_ranges() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	_check_eq(view.camera().viewport_size(), Vector2(160, 160), "camera viewport is 160 tiles at 1280 px")
	_check_eq(view.visible_tile_rect(), Rect2i(2008, 2008, 80, 80), "visible tiles at world center")
	_check_eq(view.visible_chunk_range(), Rect2i(62, 62, 4, 4), "visible chunks at world center")
	_check_eq(view.draw_chunk_range(), Rect2i(61, 61, 6, 6), "draw range includes ring 1")
	_check_eq(view.loaded_chunk_count(), 36, "draw range loads exactly 36 chunks")
	_check_eq(view.source().cache_size(), 36, "source cache holds exactly the draw range")
	view.free()

	var corner = _new_view(SQUARE_SCREEN, Vector2.ZERO, 2.0)
	_check_eq(corner.visible_tile_rect(), Rect2i(0, 0, 40, 40), "top-left visible tiles are clamped")
	_check_eq(corner.visible_chunk_range(), Rect2i(0, 0, 2, 2), "top-left visible chunks")
	_check_eq(corner.draw_chunk_range(), Rect2i(0, 0, 3, 3), "top-left ring is clamped")
	_check_eq(corner.loaded_chunk_count(), 9, "top-left loads 9 chunks")
	corner.free()

	var far = _new_view(SQUARE_SCREEN, Vector2(4096.0, 4096.0), 2.0)
	_check_eq(far.visible_tile_rect(), Rect2i(4056, 4056, 40, 40), "bottom-right visible tiles are clamped")
	_check_eq(far.visible_chunk_range(), Rect2i(126, 126, 2, 2), "bottom-right visible chunks")
	_check_eq(far.draw_chunk_range(), Rect2i(125, 125, 3, 3), "bottom-right ring is clamped")
	_check_eq(far.loaded_chunk_count(), 9, "bottom-right loads 9 chunks")
	far.free()


func _test_default_zoom_ranges() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, ChunkTerrainViewScript.DEFAULT_ZOOM)
	_check_eq(view.camera().viewport_size(), Vector2(160, 160), "camera viewport is 160 tiles at 1280 px")
	_check_eq(view.visible_tile_rect(), Rect2i(1888, 1888, 320, 320), "default zoom shows 320 tiles")
	_check_eq(view.visible_chunk_range(), Rect2i(59, 59, 10, 10), "default zoom visible chunks")
	_check_eq(view.draw_chunk_range(), Rect2i(58, 58, 12, 12), "default zoom draw range includes ring 1")
	_check_eq(view.loaded_chunk_count(), 144, "default zoom loads exactly 144 chunks")
	_check_eq(view.source().cache_size(), 144, "source cache holds the default draw range")
	_check_eq(view.baked_chunk_count(), 144, "default zoom bakes the whole draw range")
	view.free()


func _test_ring_one_expansion_and_clamping() -> void:
	var center = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var visible: Rect2i = center.visible_chunk_range()
	var draw: Rect2i = center.draw_chunk_range()
	_check_eq(visible.size, Vector2i(4, 4), "center visible chunk size")
	_check_eq(draw.size, Vector2i(6, 6), "center draw chunk size grows by ring 1")
	_check_eq(
		draw.size.x * draw.size.y - visible.size.x * visible.size.y,
		20,
		"ring 1 adds the full 20 chunk border"
	)
	center.free()

	var clipped = _new_view(SQUARE_SCREEN, Vector2.ZERO, 2.0)
	var clipped_visible: Rect2i = clipped.visible_chunk_range()
	var clipped_draw: Rect2i = clipped.draw_chunk_range()
	_check_eq(clipped_visible.size, Vector2i(2, 2), "corner visible chunk size")
	_check_eq(clipped_draw.size, Vector2i(3, 3), "corner ring is clipped to the world")
	_check_eq(
		clipped_draw.size.x * clipped_draw.size.y - clipped_visible.size.x * clipped_visible.size.y,
		5,
		"clamped ring adds only the in-world 5 chunk border"
	)
	clipped.free()


func _test_no_chunks_outside_world() -> void:
	var configurations: Array = [
		[SQUARE_SCREEN, WORLD_CENTER, 1.0],
		[SQUARE_SCREEN, Vector2.ZERO, 2.0],
		[SQUARE_SCREEN, Vector2(4096.0, 4096.0), 4.0],
		[Vector2(1920.0, 1080.0), Vector2(16.0, 4079.0), 1.0],
	]
	for configuration in configurations:
		var view = _new_view(configuration[0], configuration[1], configuration[2])
		var counts: Vector2i = view.source().chunk_counts()
		var draw: Rect2i = view.draw_chunk_range()
		_check(draw.position.x >= 0, "draw range x >= 0")
		_check(draw.position.y >= 0, "draw range y >= 0")
		_check(draw.position.x + draw.size.x <= counts.x, "draw range fits x chunk grid")
		_check(draw.position.y + draw.size.y <= counts.y, "draw range fits y chunk grid")
		for key in view.loaded_chunk_keys():
			_check(draw.has_point(key), "loaded chunk %s is inside the draw range" % str(key))
			_check(
				key.x >= 0 and key.y >= 0 and key.x < counts.x and key.y < counts.y,
				"loaded chunk %s is inside the world" % str(key)
			)
		_check(
			view.source().cache_size() <= MAX_SOURCE_CACHE,
			"source cache stays within its configured capacity"
		)
		_check(
			view.loaded_chunk_count() <= view.texture_cache_capacity(),
			"texture cache respects its capacity"
		)
		view.free()


func _test_no_full_world_generation() -> void:
	var view = _new_view(Vector2(1920.0, 1080.0), WORLD_CENTER, 1.0)
	var counts: Vector2i = view.source().chunk_counts()
	var total: int = counts.x * counts.y
	var draw: Rect2i = view.draw_chunk_range()
	_check_eq(total, 16384, "world has 16384 chunks")
	_check(view.source().cache_size() <= MAX_SOURCE_CACHE, "cache is bounded by the source capacity")
	_check(view.source().cache_size() < total, "cache does not contain the whole world")
	_check(view.loaded_chunk_count() < total, "view never loads the whole world")
	_check(
		view.loaded_chunk_count() <= draw.size.x * draw.size.y,
		"loaded chunks are limited to the draw range"
	)
	for chunk in view.source().loaded_chunk_keys():
		var data: Dictionary = view.source().get_chunk(chunk.x, chunk.y)
		_check_eq((data.get("biomes") as PackedByteArray).size(), 1024, "chunk biome array is one chunk")
		_check_eq((data.get("walkable") as PackedByteArray).size(), 1024, "chunk walkable array is one chunk")
	view.free()


func _test_fullscreen_visible_range_is_complete() -> void:
	var view = _new_view(Vector2(1920.0, 1080.0), WORLD_CENTER, 0.25)
	var visible: Rect2i = view.visible_chunk_range()
	var draw: Rect2i = view.draw_chunk_range()
	var visible_count: int = visible.size.x * visible.size.y
	var draw_count: int = draw.size.x * draw.size.y
	_check(
		visible_count > 256,
		"fullscreen 0.25 visible range exceeds the old 256 texture cache"
	)
	_check_eq(
		view.texture_cache_capacity(),
		draw_count,
		"cache capacity is raised to the fullscreen draw range"
	)
	_check(
		view.texture_cache_capacity() <= ChunkTerrainViewScript.MAX_TEXTURE_CACHE,
		"raised capacity stays under the hard limit"
	)
	_check_eq(
		view.loaded_chunk_count(),
		draw_count,
		"the whole fullscreen draw range is baked"
	)
	_check_eq(
		view.rendered_chunk_count(),
		visible_count,
		"every fullscreen visible chunk is rendered"
	)
	for key in _range_keys(visible):
		_check(
			view.chunk_texture(key) != null,
			"visible fullscreen chunk %s is baked" % str(key)
		)

	view.set_camera_center(
		WORLD_CENTER + Vector2(float(ChunkTerrainViewScript.CHUNK_TILES), 0.0)
	)
	view.refresh_visible()
	var moved_visible: Rect2i = view.visible_chunk_range()
	_check_eq(
		view.rendered_chunk_count(),
		moved_visible.size.x * moved_visible.size.y,
		"panning never leaves a visible chunk empty"
	)
	_check(
		view.texture_cache_capacity() >= view.draw_chunk_count(),
		"capacity tracks the moved draw range"
	)
	_check(
		view.loaded_chunk_count() <= ChunkTerrainViewScript.MAX_TEXTURE_CACHE,
		"cache stays bounded after panning"
	)
	view.free()


func _test_extreme_fullscreen_cache_is_bounded() -> void:
	var view = ChunkTerrainViewScript.new()
	view.set_screen_size(Vector2(3840.0, 2160.0))
	view.set_camera_center(WORLD_CENTER)
	view.set_zoom_level(0.25)
	var desired: Array[Vector2i] = view.desired_chunk_keys()
	var visible: Rect2i = view.visible_chunk_range()
	var visible_count: int = visible.size.x * visible.size.y
	var capacity: int = view.texture_cache_capacity()
	_check_eq(
		capacity,
		ChunkTerrainViewScript.MAX_TEXTURE_CACHE,
		"4K draw range is capped at the hard texture limit"
	)
	_check(
		visible_count <= capacity,
		"4K visible chunks fit under the hard cap"
	)
	_check(
		desired.size() <= capacity,
		"4K ring plan is bounded by the hard cap"
	)
	var plan: Dictionary = {}
	for key in desired:
		plan[key] = true
	for key in _range_keys(visible):
		_check(
			plan.has(key),
			"visible 4K chunk %s has priority in the plan" % str(key)
		)
	view.free()


func _test_loading_progress_is_monotonic_and_completes() -> void:
	var view = ChunkTerrainViewScript.new()
	view.set_screen_size(Vector2(1280.0, 720.0))
	view.set_camera_center(WORLD_CENTER)
	view.set_zoom_level(0.5)
	view.start_loading()
	_check(view.loading_active(), "start_loading begins an active load")
	_check(view.loading_total_count() > 0, "loading has a positive chunk total")
	_check_eq(view.loading_progress(), 0.0, "loading progress starts at zero")

	var last: float = -1.0
	var steps: int = 0
	while view.loading_active() and steps < 1000:
		view.advance_loading(4)
		var progress: float = view.loading_progress()
		_check(progress >= last, "loading progress is monotonic")
		_check(progress >= 0.0 and progress <= 1.0, "loading progress stays within 0..1")
		last = progress
		steps += 1
	_check(not view.loading_active(), "incremental loading finishes")
	_check_eq(view.loading_progress(), 1.0, "loading progress ends at one")
	_check_eq(
		view.rendered_chunk_count(),
		view.visible_chunk_count(),
		"incremental loading bakes every visible chunk"
	)
	view.free()


func _test_loading_cancel_and_resize() -> void:
	var view = ChunkTerrainViewScript.new()
	view.set_screen_size(Vector2(1280.0, 720.0))
	view.set_camera_center(WORLD_CENTER)
	view.set_zoom_level(0.5)
	view.start_loading()
	view.advance_loading(8)
	_check(view.loaded_chunk_count() > 0, "startup loading bakes chunks incrementally")
	view.cancel_loading()
	_check(not view.loading_active(), "cancel_loading stops the active load")
	_check_eq(view.loading_done_count(), 0, "cancel resets the loading plan")
	var bakes_after_cancel: int = view.texture_bake_count()
	view.advance_loading(8)
	_check_eq(
		view.texture_bake_count(),
		bakes_after_cancel,
		"advancing after cancel bakes nothing"
	)

	view.start_loading()
	view.advance_loading(8)
	var progress_before: float = view.loading_progress()
	var total_before: int = view.loading_total_count()
	_check(view.loading_active(), "restarted load is active before resize")
	_check(
		view.handle_viewport_resize(Vector2(1920.0, 1080.0)),
		"resize during loading succeeds"
	)
	_check(view.loading_active(), "loading continues after resize")
	_check(
		view.loading_progress() >= progress_before,
		"progress stays monotonic across resize"
	)
	_check(
		view.loading_total_count() > total_before,
		"resize updates the loading plan for the larger viewport"
	)
	_check(
		view.texture_cache_capacity() >= view.draw_chunk_count(),
		"resize updates the cache capacity to the draw range"
	)
	view.complete_loading()
	_check(not view.loading_active(), "completed resized load is inactive")
	_check_eq(view.loading_progress(), 1.0, "completed resized load ends at one")
	_check_eq(
		view.rendered_chunk_count(),
		view.visible_chunk_count(),
		"resize reloads every visible chunk"
	)
	view.free()


func _test_baked_chunk_textures_use_atlas() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	_check_eq(view.baked_texture_size(), Vector2i(256, 256), "baked texture size is 256x256")
	var draw: Rect2i = view.draw_chunk_range()
	var key := Vector2i(draw.position.x + 1, draw.position.y + 1)
	var texture: Texture2D = view.chunk_texture(key)
	_check(texture != null, "draw-range chunk has a baked texture")
	if texture == null:
		view.free()
		return
	_check_eq(texture.get_width(), 256, "chunk texture width")
	_check_eq(texture.get_height(), 256, "chunk texture height")

	var baked: Image = texture.get_image()
	_check(baked != null, "baked texture exposes its image headless")
	var atlas = view.atlas()
	var atlas_image: Image = atlas.image()
	var chunk: Dictionary = view.source().get_chunk(key.x, key.y)
	var x0: int = int(chunk.get("x0", 0))
	var y0: int = int(chunk.get("y0", 0))
	var width: int = int(chunk.get("width", 0))
	var biomes: PackedByteArray = chunk.get("biomes", PackedByteArray())
	var locals: Array[Vector2i] = [
		Vector2i(0, 0),
		Vector2i(1, 0),
		Vector2i(0, 1),
		Vector2i(5, 7),
		Vector2i(width - 1, int(chunk.get("height", 0)) - 1),
	]
	for local in locals:
		var tx: int = x0 + local.x
		var ty: int = y0 + local.y
		var biome: int = int(biomes[local.y * width + local.x])
		var source: Rect2i = atlas.source_rect(biome, tx, ty)
		var dest := Vector2i(local.x * 8, local.y * 8)
		_check(
			_region_equal(baked, dest, atlas_image, source.position, Vector2i(8, 8)),
			"tile at %s is copied from atlas rect %s" % [str(local), str(source)]
		)
	view.free()


func _test_counts_are_consistent() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var visible: Rect2i = view.visible_chunk_range()
	_check_eq(
		view.rendered_chunk_count(),
		visible.size.x * visible.size.y,
		"every visible chunk is rendered"
	)
	_check_eq(
		view.baked_chunk_count(),
		view.loaded_chunk_count(),
		"baked chunk count equals loaded chunk count"
	)
	_check_eq(
		view.texture_bake_count(),
		view.baked_chunk_count(),
		"each cached chunk was baked exactly once"
	)
	_check(
		view.rendered_chunk_count() <= view.loaded_chunk_count(),
		"rendered chunks are a subset of loaded chunks"
	)

	view.set_camera_center(WORLD_CENTER + Vector2(32.0, 0.0))
	view.refresh_visible()
	_check_eq(
		view.baked_chunk_count(),
		view.loaded_chunk_count(),
		"counts stay consistent after moving"
	)
	_check(
		view.texture_bake_count() >= view.baked_chunk_count(),
		"bake operations cover the cached textures"
	)
	_check(
		view.rendered_chunk_count() <= view.loaded_chunk_count(),
		"rendered subset holds after moving"
	)
	view.free()


func _test_refresh_is_stable() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var keys: Array[Vector2i] = view.loaded_chunk_keys()
	var key: Vector2i = keys[0]
	var texture_before: Texture2D = view.chunk_texture(key)
	var bake_before: int = view.texture_bake_count()
	var count_before: int = view.loaded_chunk_count()

	view.refresh_visible()
	view.refresh_visible()
	_check_eq(view.texture_bake_count(), bake_before, "refresh without movement bakes nothing")
	_check_eq(view.loaded_chunk_count(), count_before, "refresh without movement keeps the cache")
	_check(
		view.chunk_texture(key) == texture_before,
		"refresh keeps the same texture instance (no deep copy)"
	)

	view.set_camera_center(WORLD_CENTER + Vector2(0.5, 0.5))
	view.refresh_visible()
	_check_eq(view.texture_bake_count(), bake_before, "sub-chunk movement bakes nothing")

	var old_key := Vector2i(61, 61)
	_check(view.chunk_texture(old_key) != null, "old chunk is cached before moving away")
	view.set_camera_center(Vector2(3000.0, 3000.0))
	view.refresh_visible()
	_check(
		view.chunk_texture(old_key) != null,
		"cached textures outside the draw range are retained within the cache"
	)
	_check_eq(view.baked_chunk_count(), view.loaded_chunk_count(), "counts stay consistent after moving")
	view.free()


func _test_cache_panning_and_fifo() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var bake0: int = view.texture_bake_count()
	var retained_key := Vector2i(62, 62)
	var retained_texture: Texture2D = view.chunk_texture(retained_key)
	_check(retained_texture != null, "retained key is baked initially")

	view.set_camera_center(WORLD_CENTER + Vector2(16.0, 0.0))
	view.refresh_visible()
	_check_eq(
		view.texture_bake_count(),
		bake0,
		"panning within the cache ring bakes no new chunk"
	)
	_check(
		view.chunk_texture(retained_key) == retained_texture,
		"panning within the ring keeps the same texture instance"
	)

	var bake1: int = view.texture_bake_count()
	view.set_camera_center(WORLD_CENTER + Vector2(80.0, 0.0))
	view.refresh_visible()
	_check(
		view.texture_bake_count() > bake1,
		"entering a new chunk bakes new textures"
	)
	_check_eq(
		view.baked_chunk_count(),
		view.loaded_chunk_count(),
		"counts stay consistent after new bakes"
	)
	view.free()

	var requested_capacity: int = 10
	var fifo = _new_view_with_capacity(
		SQUARE_SCREEN, WORLD_CENTER, 4.0, requested_capacity
	)
	var capacity: int = fifo.texture_cache_capacity()
	_check(
		capacity >= requested_capacity,
		"dynamic cache capacity respects the configured floor"
	)
	_check_eq(
		capacity,
		fifo.draw_chunk_count(),
		"dynamic cache capacity is raised to the draw range"
	)
	_check_eq(fifo.loaded_chunk_count(), capacity, "cache fills its capacity")
	var order0: Array[Vector2i] = fifo.texture_cache_order()
	var loaded0: Dictionary = {}
	for key in order0:
		loaded0[key] = true

	fifo.set_camera_center(WORLD_CENTER + Vector2(64.0, 0.0))
	fifo.refresh_visible()
	var order1: Array[Vector2i] = fifo.texture_cache_order()
	var desired1: Dictionary = {}
	for key in fifo.desired_chunk_keys():
		desired1[key] = true
	var loaded1: Dictionary = {}
	for key in order1:
		loaded1[key] = true

	_check(
		fifo.loaded_chunk_count() <= capacity,
		"FIFO cache stays within capacity"
	)
	for key in fifo.desired_chunk_keys():
		_check(loaded1.has(key), "desired chunk %s stays cached" % str(key))

	var new_bakes: int = 0
	for key in order1:
		if not loaded0.has(key):
			new_bakes += 1
	_check(new_bakes > 0, "moving to a new area bakes new chunks")
	var overflow: int = maxi(0, order0.size() + new_bakes - capacity)
	var non_desired_old: Array[Vector2i] = []
	for key in order0:
		if not desired1.has(key):
			non_desired_old.append(key)
	var expected_evicted: int = mini(overflow, non_desired_old.size())
	var actual_evicted: Array[Vector2i] = []
	for key in order0:
		if not loaded1.has(key):
			actual_evicted.append(key)
	_check_eq(actual_evicted.size(), expected_evicted, "eviction count matches FIFO overflow")
	_check_eq(
		actual_evicted,
		non_desired_old.slice(0, expected_evicted),
		"FIFO evicts the oldest non-desired chunks in insertion order"
	)
	fifo.free()

	var first = _new_view_with_capacity(
		SQUARE_SCREEN, WORLD_CENTER, 4.0, requested_capacity
	)
	var second = _new_view_with_capacity(
		SQUARE_SCREEN, WORLD_CENTER, 4.0, requested_capacity
	)
	for view_run in [first, second]:
		view_run.set_camera_center(WORLD_CENTER + Vector2(64.0, 0.0))
		view_run.refresh_visible()
		view_run.set_camera_center(WORLD_CENTER + Vector2(96.0, 32.0))
		view_run.refresh_visible()
	_check_eq(first.texture_cache_order(), second.texture_cache_order(), "FIFO eviction is deterministic")
	_check_eq(first.loaded_chunk_keys(), second.loaded_chunk_keys(), "loaded keys are deterministic")
	_check_eq(first.texture_bake_count(), second.texture_bake_count(), "bake counts are deterministic")
	_check_eq(first.minimap_build_count(), second.minimap_build_count(), "minimap builds are deterministic")
	first.free()
	second.free()


func _test_minimap_is_cached_texture() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var visible: Rect2i = view.visible_chunk_range()
	var texture: ImageTexture = view.minimap_texture()
	_check(texture != null, "minimap texture exists after refresh")
	if texture != null:
		_check_eq(
			Vector2i(texture.get_width(), texture.get_height()),
			visible.size,
			"minimap texture covers the visible chunk grid"
		)
	var builds: int = view.minimap_build_count()
	_check_eq(builds, 1, "one minimap texture build after the first refresh")

	view.refresh_visible()
	view.refresh_visible()
	_check_eq(view.minimap_build_count(), builds, "refresh without changes does not rebuild the minimap")
	_check(view.minimap_texture() == texture, "minimap keeps the same texture instance")

	view.set_camera_center(WORLD_CENTER + Vector2(16.0, 0.0))
	view.refresh_visible()
	_check(view.minimap_build_count() > builds, "changing the visible chunks rebuilds the minimap texture")
	var moved_visible: Rect2i = view.visible_chunk_range()
	var moved_texture: ImageTexture = view.minimap_texture()
	if moved_texture != null:
		_check_eq(
			Vector2i(moved_texture.get_width(), moved_texture.get_height()),
			moved_visible.size,
			"rebuilt minimap follows the visible chunk grid"
		)
	view.free()

	var file := FileAccess.open("res://src/view/chunk_terrain_view.gd", FileAccess.READ)
	_check(file != null, "renderer source is readable")
	if file != null:
		var source: String = file.get_as_text()
		var start: int = source.find("func _draw_minimap")
		_check(start >= 0, "minimap draw function exists")
		if start >= 0:
			var block: String = source.substr(start)
			var next_function: int = block.find("\nfunc ", 1)
			if next_function >= 0:
				block = block.substr(0, next_function)
			_check(block.contains("draw_texture_rect"), "minimap draws the cached texture")
			_check(block.contains("_minimap_texture"), "minimap draw uses the cached texture")
			_check(not block.contains("for "), "minimap draw has no per-chunk loop")
			_check(
				_count_occurrences(block, "draw_rect(") <= 7,
				"minimap draw uses only a few non-chunk rects"
			)


func _test_draw_path_uses_chunk_textures() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	_check_eq(view.draw_strategy(), "chunk_texture", "renderer draw strategy is chunk textures")
	var file := FileAccess.open("res://src/view/chunk_terrain_view.gd", FileAccess.READ)
	_check(file != null, "renderer source is readable")
	if file != null:
		var source: String = file.get_as_text()
		_check(source.contains("draw_texture_rect"), "renderer uses draw_texture_rect")
		_check(
			not source.contains("func _draw_visible_tiles"),
			"per-tile draw loop is removed"
		)
		var start: int = source.find("func _draw_visible_chunks")
		_check(start >= 0, "chunk draw function exists")
		if start >= 0:
			var block: String = source.substr(start)
			var next_function: int = block.find("\nfunc ", 1)
			if next_function >= 0:
				block = block.substr(0, next_function)
			_check(block.contains("draw_texture_rect"), "chunk draw path uses draw_texture_rect")
			_check(not block.contains("draw_rect"), "chunk draw path has no per-tile draw_rect")

		var bake_start: int = source.find("func _bake_chunk_texture")
		_check(bake_start >= 0, "chunk bake function exists")
		if bake_start >= 0:
			var bake_block: String = source.substr(bake_start)
			var bake_next: int = bake_block.find("\nfunc ", 1)
			if bake_next >= 0:
				bake_block = bake_block.substr(0, bake_next)
			_check(bake_block.contains("blit_rect"), "bake copies atlas tiles via blit_rect")
			_check(
				not bake_block.contains("tile_color"),
				"bake performs no per-tile palette color computation"
			)
			_check(
				not bake_block.contains("detail_count"),
				"bake performs no per-tile detail computation"
			)
	view.free()


func _test_camera_reset_and_zoom_are_view_only() -> void:
	var view = ChunkTerrainViewScript.new()
	view.set_screen_size(SQUARE_SCREEN)
	view.reset_camera()
	_check_eq(view.camera().center(), WORLD_CENTER, "reset puts the camera at world center")
	_check_eq(view.camera().zoom(), ChunkTerrainViewScript.DEFAULT_ZOOM, "reset restores default zoom")
	view.refresh_visible()

	var fixed_before: Dictionary = view.source().get_chunk(62, 62)
	view.set_camera_center(Vector2(100.0, 200.0))
	view.set_zoom_level(4.0)
	_check_eq(view.camera().center(), Vector2(100.0, 200.0), "camera center is view state")
	_check_eq(view.camera().zoom(), 4.0, "zoom is view state")
	view.reset_camera()
	_check_eq(view.camera().center(), WORLD_CENTER, "reset after moving returns to center")
	_check_eq(view.camera().zoom(), ChunkTerrainViewScript.DEFAULT_ZOOM, "reset after zooming restores zoom")
	var fixed_after: Dictionary = view.source().get_chunk(62, 62)
	_check_eq(fixed_before.get("biomes"), fixed_after.get("biomes"), "reset does not change chunk biomes")
	_check_eq(fixed_before.get("walkable"), fixed_after.get("walkable"), "reset does not change walkability")

	view.set_zoom_level(2.6)
	_check_eq(view.camera().zoom(), 3.0, "zoom snaps to a supported level")
	view.reset_camera()
	_check_eq(view.camera().zoom(), 0.5, "reset returns to the default zoom")
	_check(view.zoom_step(1), "zoom step up from default succeeds")
	_check_eq(view.camera().zoom(), 1.0, "step up reaches 1")
	_check(view.zoom_step(1), "second zoom step up succeeds")
	_check_eq(view.camera().zoom(), 2.0, "step up reaches 2")
	_check(view.zoom_step(1), "third zoom step up succeeds")
	_check_eq(view.camera().zoom(), 3.0, "step up reaches 3")
	_check(view.zoom_step(1), "fourth zoom step up succeeds")
	_check_eq(view.camera().zoom(), 4.0, "step up reaches 4")
	_check(not view.zoom_step(1), "zoom step up stops at the maximum")
	_check_eq(view.camera().zoom(), 4.0, "maximum zoom is unchanged")
	view.reset_camera()
	_check(view.zoom_step(-1), "zoom step down from default succeeds")
	_check_eq(view.camera().zoom(), 0.25, "step down reaches 0.25")
	_check(not view.zoom_step(-1), "zoom step down stops at the minimum")
	_check_eq(view.camera().zoom(), 0.25, "minimum zoom is unchanged")
	_check(not view.set_zoom_level(0.0), "zero zoom is rejected")
	_check(not view.set_zoom_level(-1.0), "negative zoom is rejected")
	view.free()


func _test_no_simulation_rng_clock_mutation() -> void:
	var kernel = KernelScript.new(20261109)
	var tick_before: int = kernel.tick_index()
	var rng_before: Dictionary = kernel.rng_streams().get_state()
	var scheduler_before: int = kernel.scheduler().size()

	var view = _new_view(Vector2(1280.0, 720.0), WORLD_CENTER, 2.0)
	view.set_camera_center(Vector2(10.0, 10.0))
	view.refresh_visible()
	view.set_zoom_level(4.0)
	view.refresh_visible()
	view.visible_tile_rect()
	view.visible_chunk_range()
	view.draw_chunk_range()
	view.desired_chunk_keys()
	view.loaded_chunk_keys()
	view.texture_cache_order()
	view.minimap_texture()
	view.minimap_build_count()
	view.rendered_chunk_count()
	view.reset_camera()
	view.refresh_visible()
	view.free()

	_check_eq(kernel.tick_index(), tick_before, "renderer does not advance the clock")
	_check_eq(
		kernel.rng_streams().get_state()["base_seed"],
		rng_before["base_seed"],
		"renderer does not change the base seed"
	)
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			kernel.rng_streams().get_state()["streams"][stream_name],
			rng_before["streams"][stream_name],
			"renderer consumes no RNG stream '%s'" % stream_name
		)
	_check_eq(kernel.scheduler().size(), scheduler_before, "renderer leaves the scheduler unchanged")

	var fresh = ChunkTerrainViewScript.new()
	_check(not fresh.has_method("advance"), "renderer has no simulation advance")
	_check(not fresh.has_method("step"), "renderer has no simulation step")
	_check(not fresh.has_method("create_agent"), "renderer creates no agents")
	_check(not fresh.has_method("add_settlement"), "renderer creates no settlements")
	fresh.free()


func _test_no_authoritative_objects_in_chunks() -> void:
	var view = _new_view(SQUARE_SCREEN, WORLD_CENTER, 2.0)
	var chunk: Dictionary = view.source().get_chunk(62, 62)
	for forbidden in ["settlements", "roads", "agents", "objects", "buildings", "resources"]:
		_check(not chunk.has(forbidden), "chunk has no authoritative '%s'" % forbidden)
	_check_eq(int(chunk.get("width", 0)), 32, "chunk width is 32 tiles")
	_check_eq(int(chunk.get("height", 0)), 32, "chunk height is 32 tiles")
	view.free()


func _range_keys(rect: Rect2i) -> Array[Vector2i]:
	var keys: Array[Vector2i] = []
	for cy in range(rect.position.y, rect.position.y + rect.size.y):
		for cx in range(rect.position.x, rect.position.x + rect.size.x):
			keys.append(Vector2i(cx, cy))
	return keys


func _tile_signature(image: Image, origin: Vector2i) -> String:
	var parts: Array[String] = []
	for y in range(8):
		for x in range(8):
			var color: Color = image.get_pixel(origin.x + x, origin.y + y)
			parts.append(
				"%d,%d,%d,%d" % [color.r8, color.g8, color.b8, color.a8]
			)
	return "|".join(parts)


func _region_equal(
	left: Image,
	left_origin: Vector2i,
	right: Image,
	right_origin: Vector2i,
	size: Vector2i
) -> bool:
	for y in range(size.y):
		for x in range(size.x):
			if (
				left.get_pixel(left_origin.x + x, left_origin.y + y)
				!= right.get_pixel(right_origin.x + x, right_origin.y + y)
			):
				return false
	return true


func _count_occurrences(text: String, needle: String) -> int:
	var count: int = 0
	var index: int = text.find(needle)
	while index >= 0:
		count += 1
		index = text.find(needle, index + needle.length())
	return count
