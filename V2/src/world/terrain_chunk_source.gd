extends RefCounted

## terrain_chunk_source.gd — chunk-lazy Terrainquelle (V2-902d).
##
## Liefert einzelne 32×32-Tiles-Chunks deterministisch aus
## (world_width, world_height, seed, cx, cy). Die Formel wird mit
## `TerrainGenerator.generate_chunk` geteilt; es entstehen nie Vollarrays der
## Welt. Chunks sind reine, abgeleitete Daten und nicht autoritativ: Siedlungen,
## Strassen, Agenten und Objekte bleiben global und chunkunabhaengig.
##
## Kein Sim-RNG, keine Clock, keine Events, keine Nodes. `Time` wird nicht
## verwendet; das Ergebnis haengt ausschliesslich von den Eingaben ab.
##
## Cache: begrenzte, deterministische FIFO-Reihenfolge. Ein Cache-Hit aendert
## die Reihenfolge nicht. Eviction entfernt nur abgeleitete Daten; ein erneutes
## Erzeugen liefert bit-identische Chunks. `preload_ring` erzeugt nur Chunks im
## angefragten Chebyshev-Quadrat, nie die Vollwelt.

const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")

const CHUNK_VERSION: int = 1
const DEFAULT_MAX_CACHED_CHUNKS: int = 64

var _world_width: int = 0
var _world_height: int = 0
var _seed: int = 0
var _chunk_tiles: int = WorldScaleScript.CHUNK_TILES
var _max_cached_chunks: int = DEFAULT_MAX_CACHED_CHUNKS
var _generator
var _cache: Dictionary = {}
var _order: Array[Vector2i] = []


func _init(
	world_width: int,
	world_height: int,
	seed: int,
	chunk_tiles: int = WorldScaleScript.CHUNK_TILES,
	max_cached_chunks: int = DEFAULT_MAX_CACHED_CHUNKS
) -> void:
	_world_width = world_width
	_world_height = world_height
	_seed = seed
	_chunk_tiles = max(1, chunk_tiles)
	_max_cached_chunks = max(1, max_cached_chunks)
	_generator = TerrainGeneratorScript.new()


func world_width() -> int:
	return _world_width


func world_height() -> int:
	return _world_height


func seed() -> int:
	return _seed


func chunk_size() -> int:
	return _chunk_tiles


func max_cached_chunks() -> int:
	return _max_cached_chunks


func cache_size() -> int:
	return _cache.size()


## Chunk-Anzahl pro Achse, ceil(Weltkante / Chunkkante).
func chunk_counts() -> Vector2i:
	return Vector2i(_count_axis(_world_width), _count_axis(_world_height))


## Erzeugt bzw. liest einen Chunk. Rueckgabe ist eine Kopie, damit Caller den
## Cache nicht veraendern koennen. Bei ungueltigen Koordinaten ist `ok` false
## und die Arrays sind leer.
func get_chunk(cx: int, cy: int) -> Dictionary:
	var counts: Vector2i = chunk_counts()
	if cx < 0 or cy < 0 or cx >= counts.x or cy >= counts.y:
		return _invalid_chunk(cx, cy)
	return _get_or_create(cx, cy).duplicate(true)


## Erzeugt/lädt das Chebyshev-Quadrat um `center_chunk` (radius >= 0), begrenzt
## auf die Welt. Rueckgabe ist die Anzahl der tatsaechlich angefragten Chunks.
## Nur diese Chunks werden materialisiert; es gibt keinen Vollwelt-Pfad.
func preload_ring(center_chunk: Vector2i, radius: int) -> int:
	if radius < 0:
		return 0
	var counts: Vector2i = chunk_counts()
	var loaded: int = 0
	for cy in range(center_chunk.y - radius, center_chunk.y + radius + 1):
		if cy < 0 or cy >= counts.y:
			continue
		for cx in range(center_chunk.x - radius, center_chunk.x + radius + 1):
			if cx < 0 or cx >= counts.x:
				continue
			_get_or_create(cx, cy)
			loaded += 1
	return loaded


## Loescht alle abgeleiteten Chunks. Keine Welt-/Objektwirkung.
func clear_cache() -> void:
	_cache.clear()
	_order.clear()


## Geladene Chunk-Keys, deterministisch sortiert (cy, dann cx).
func loaded_chunk_keys() -> Array[Vector2i]:
	var keys: Array = _cache.keys()
	keys.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		if a.y != b.y:
			return a.y < b.y
		return a.x < b.x
	)
	var result: Array[Vector2i] = []
	for key in keys:
		result.append(key)
	return result


## Materialisiert hoechstens den Chunk, der die Kachel enthaelt.
func tile_walkable(tx: int, ty: int) -> bool:
	if not _in_world(tx, ty):
		return false
	var chunk: Dictionary = _chunk_for_tile(tx, ty)
	if not bool(chunk.get("ok", false)):
		return false
	var width: int = int(chunk["width"])
	var lx: int = tx - int(chunk["x0"])
	var ly: int = ty - int(chunk["y0"])
	var walkable: PackedByteArray = chunk["walkable"]
	return walkable[ly * width + lx] != 0


## Materialisiert hoechstens den Chunk, der die Kachel enthaelt. Ausserhalb der
## Welt gibt es keine Kachel; dann wird -1 geliefert.
func tile_biome(tx: int, ty: int) -> int:
	if not _in_world(tx, ty):
		return -1
	var chunk: Dictionary = _chunk_for_tile(tx, ty)
	if not bool(chunk.get("ok", false)):
		return -1
	var width: int = int(chunk["width"])
	var lx: int = tx - int(chunk["x0"])
	var ly: int = ty - int(chunk["y0"])
	var biomes: PackedByteArray = chunk["biomes"]
	return int(biomes[ly * width + lx])


func _count_axis(tiles: int) -> int:
	if tiles <= 0:
		return 0
	return int((tiles + _chunk_tiles - 1) / _chunk_tiles)


func _in_world(tx: int, ty: int) -> bool:
	return tx >= 0 and ty >= 0 and tx < _world_width and ty < _world_height


func _chunk_for_tile(tx: int, ty: int) -> Dictionary:
	var cx: int = int(tx / _chunk_tiles)
	var cy: int = int(ty / _chunk_tiles)
	return _get_or_create(cx, cy)


func _get_or_create(cx: int, cy: int) -> Dictionary:
	var key := Vector2i(cx, cy)
	if _cache.has(key):
		return _cache[key]

	var chunk: Dictionary = _generator.generate_chunk(
		_world_width, _world_height, _seed, cx, cy, _chunk_tiles
	)
	chunk.erase("errors")
	chunk["version"] = CHUNK_VERSION
	_cache[key] = chunk
	_order.append(key)
	while _order.size() > _max_cached_chunks:
		var evicted: Vector2i = _order.pop_front()
		_cache.erase(evicted)
	return chunk


func _invalid_chunk(cx: int, cy: int) -> Dictionary:
	return {
		"ok": false,
		"cx": cx,
		"cy": cy,
		"x0": cx * _chunk_tiles,
		"y0": cy * _chunk_tiles,
		"width": 0,
		"height": 0,
		"walkable": PackedByteArray(),
		"biomes": PackedByteArray(),
		"version": CHUNK_VERSION,
	}
