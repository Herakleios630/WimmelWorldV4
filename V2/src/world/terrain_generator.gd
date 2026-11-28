extends RefCounted

## terrain_generator.gd — deterministische headless Terrainbasis (V2-902c).
##
## Erzeugt für eine angeforderte Größe einen großen zusammenhängenden Kontinent
## mit Wasserrand und wenigen Biomen. Die Walkability ist vollständig; Objekte,
## Siedlungen, Ressourcen und Rendering gehören nicht in diesen Slice.
##
## Determinismus: kein Sim-RNG, keine Clock, keine Events. Die einzige Zufalls-
## quelle ist eine explizite Integer-Hash-Funktion aus (x, y, seed). Das Ergebnis
## ist ein Dictionary mit festen Schlüsseln; die Daten selbst liegen als
## row-major PackedByteArray vor (index = y * width + x). Es wird nie über
## Dictionaries iteriert, um eine Ergebnisordnung zu bestimmen.
##
## Biomes: water=0, sand=1, grass=2, forest=3, rock=4.
## Walkability: walkable[i] == 0 genau dann, wenn biomes[i] == water. Jedes Land
## ist begehbar, auch Fels.
##
## Die per-Tile-Formel liegt in `_tile_biome_at` und wird von der vollen
## Zeilenerzeugung (`_generate_row`) und der chunkweisen Erzeugung
## (`generate_chunk`) gemeinsam genutzt. Damit sind beide Pfade fuer dieselbe
## Zelle bit-identisch.

const LandComponentFilterScript = preload("res://src/world/land_component_filter.gd")
const WorldScaleScript = preload("res://src/world/world_scale.gd")

const CHUNK_TILES: int = WorldScaleScript.CHUNK_TILES

const BIOME_WATER: int = 0
const BIOME_SAND: int = 1
const BIOME_GRASS: int = 2
const BIOME_FOREST: int = 3
const BIOME_ROCK: int = 4

## Küstenradius im normierten Ellipsenraum (0 = Zentrum, 1 = Randmitte).
## COAST_BASE ± COAST_AMPLITUDE bleibt strikt < 1, daher ist jede Randzelle
## Wasser und der Kern immer Land.
const COAST_BASE: float = 0.80
const COAST_AMPLITUDE: float = 0.12
const SAND_BAND: float = 0.88
const ANGLE_SEGMENTS: int = 256
const PATCH_CELL: int = 6
const FOREST_THRESHOLD: int = 40960
const ROCK_THRESHOLD: int = 6553

## Region, die garantiert zum Hauptkontinent gehoert (alle Zellen mit
## d < 0.68 sind Land; 0.6 liegt sicher darin). Sie dient der chunklokalen
## Nachbildung der Largest-Component-Bereinigung.
const SAFE_INTERIOR_RADIUS: float = 0.60
## Obergrenze fuer die lokale 4-Nachbar-Suche beim Chunk-Cleanup. Lose
## Rasterinseln der Kueste sind hoechstens wenige Zellen gross; der
## Hauptkontinent ueberschreitet die Grenze sofort. Damit bleibt der Aufwand
## pro Zelle konstant und es entstehen keine Vollarrays.
const ARTIFACT_COMPONENT_CAP: int = 64

## Cache fuer die rein rechnerischen Ellipsenparameter. Der Cache aendert keine
## Ergebnisse; er vermeidet nur wiederholte Dictionary-Allokationen bei vielen
## per-Tile-Abfragen auf demselben Generator.
var _layout_cache: Dictionary = {}


## Berechnet die normierten Ellipsenparameter einmal pro Welt. Sowohl der
## synchrone Generator als auch der inkrementelle Job verwenden exakt diesen
## Helfer, damit Zeilen bit-identisch erzeugt werden.
func _layout(width: int, height: int) -> Dictionary:
	var key := Vector2i(width, height)
	if _layout_cache.has(key):
		return _layout_cache[key]
	var cx: float = float(width - 1) * 0.5
	var cy: float = float(height - 1) * 0.5
	var layout: Dictionary = {
		"cx": cx,
		"cy": cy,
		"rx": max(cx, 1.0),
		"ry": max(cy, 1.0),
	}
	_layout_cache[key] = layout
	return layout


## Erzeugt genau eine Zeile y in Walkability und Biomes. Index = y * width + x.
func _generate_row(
	y: int,
	width: int,
	layout: Dictionary,
	seed: int,
	walkable: PackedByteArray,
	biomes: PackedByteArray
) -> void:
	var row_index: int = y * width
	for x in range(width):
		var index: int = row_index + x
		var biome: int = _tile_biome_at(x, y, layout, seed)
		biomes[index] = biome
		walkable[index] = 0 if biome == BIOME_WATER else 1


## Gemeinsame per-Tile-Formel fuer Vollgeneration und Chunks. Eine Zelle ist
## Wasser, wenn sie ausserhalb der Einheitsellipse liegt (d >= 1, damit sind
## alle Randzellen Wasser) oder jenseits der winkelabhaengigen Kueste. Sonst ist
## sie Land mit `_land_biome`. Walkability folgt direkt aus dem Biom.
func _tile_biome_at(x: int, y: int, layout: Dictionary, seed: int) -> int:
	var cx: float = layout["cx"]
	var cy: float = layout["cy"]
	var rx: float = layout["rx"]
	var ry: float = layout["ry"]
	var ny: float = (float(y) - cy) / ry
	var nx: float = (float(x) - cx) / rx
	var d: float = sqrt(nx * nx + ny * ny)
	if d >= 1.0:
		return BIOME_WATER
	var angle: float = atan2(ny, nx)
	var coast: float = COAST_BASE + COAST_AMPLITUDE * _angle_noise(angle, seed)
	if d >= coast:
		return BIOME_WATER
	return _land_biome(x, y, d, coast, seed)


## Erzeugt Walkability und Biomes für width × height Tiles.
## Rückgabe: {ok, width, height, seed, walkable, biomes, errors}.
func generate(width: int, height: int, seed: int) -> Dictionary:
	var errors: Array = []
	if width < 1:
		errors.append("width must be >= 1")
	if height < 1:
		errors.append("height must be >= 1")
	if not errors.is_empty():
		return {
			"ok": false,
			"width": max(0, width),
			"height": max(0, height),
			"seed": seed,
			"walkable": PackedByteArray(),
			"biomes": PackedByteArray(),
			"errors": errors,
		}

	var count: int = width * height
	var walkable := PackedByteArray()
	walkable.resize(count)
	var biomes := PackedByteArray()
	biomes.resize(count)

	var layout: Dictionary = _layout(width, height)
	for y in range(height):
		_generate_row(y, width, layout, seed, walkable, biomes)

	_keep_largest_land_component(width, height, walkable, biomes)

	return {
		"ok": true,
		"width": width,
		"height": height,
		"seed": seed,
		"walkable": walkable,
		"biomes": biomes,
		"errors": errors,
	}


## Liefert das Biom einer einzelnen Weltkachel inklusive der globalen
## Hauptkontinent-Bereinigung. Ausserhalb der Weltgrenzen ist das Ergebnis
## `BIOME_WATER`. Reihenfolge und Werte entsprechen exakt der betroffenen Zelle
## aus `generate()`/`generate_chunk()`.
func biome_at(world_width: int, world_height: int, seed: int, x: int, y: int) -> int:
	if x < 0 or y < 0 or x >= world_width or y >= world_height:
		return BIOME_WATER
	var layout: Dictionary = _layout(world_width, world_height)
	var biome: int = _tile_biome_at(x, y, layout, seed)
	if biome != BIOME_WATER and not _is_main_component_land(
		x, y, world_width, world_height, layout, seed
	):
		return BIOME_WATER
	return biome


## Begehbarkeit einer einzelnen Weltkachel. Ausserhalb der Weltgrenzen `false`.
## Entspricht `biome_at(...) != BIOME_WATER`.
func is_walkable_at(world_width: int, world_height: int, seed: int, x: int, y: int) -> bool:
	return biome_at(world_width, world_height, seed, x, y) != BIOME_WATER


## Rohes Biom OHNE Hauptkontinent-Bereinigung. Nur fuer lokale Nachbarschafts-
## Abfragen gedacht (z. B. tilegenaue Verfeinerung), wenn der Aufrufer bereits
## auf dem Hauptkontinent liegt: Ein Landpfad zwischen zwei Hauptkontinent-
## Kacheln kann keine abgetrennten Kuesteninseln benutzen, weil diese sonst
## verbunden waeren. Ausserhalb der Weltgrenzen sicherheitshalber `BIOME_WATER`.
func raw_biome_at(world_width: int, world_height: int, seed: int, x: int, y: int) -> int:
	if x < 0 or y < 0 or x >= world_width or y >= world_height:
		return BIOME_WATER
	return _tile_biome_at(x, y, _layout(world_width, world_height), seed)


## Erzeugt genau einen Chunk (chunk_tiles × chunk_tiles, am Weltende kleiner)
## aus derselben Kontinent-/Biomformel wie `generate()`. Es werden nur die Zellen
## dieses Chunks berechnet; es entstehen keine Vollarrays.
##
## Die Largest-Component-Bereinigung von `generate()` wird chunklokal
## nachgebildet: Nur winzige, diagonal abgetrennte Kuesteninseln werden Wasser.
## So entsprechen die Chunkdaten exakt dem Ausschnitt der synchronen
## Vollgeneration, ohne dass ein globaler Pass oder Vollarrays noetig sind.
##
## Rueckgabe: {ok, cx, cy, x0, y0, width, height, walkable, biomes, errors}.
## Die Rand-/Teilchunkgroesse ergibt sich aus der Weltecke.
func generate_chunk(
	world_width: int,
	world_height: int,
	seed: int,
	cx: int,
	cy: int,
	chunk_tiles: int = CHUNK_TILES
) -> Dictionary:
	var errors: Array = []
	if world_width < 1:
		errors.append("world_width must be >= 1")
	if world_height < 1:
		errors.append("world_height must be >= 1")
	if chunk_tiles < 1:
		errors.append("chunk_tiles must be >= 1")
	if cx < 0:
		errors.append("cx must be >= 0")
	if cy < 0:
		errors.append("cy must be >= 0")
	var stride: int = max(chunk_tiles, 1)
	var x0: int = cx * stride
	var y0: int = cy * stride
	if not errors.is_empty():
		return _chunk_failure(cx, cy, x0, y0, errors)

	var width: int = min(chunk_tiles, world_width - x0)
	var height: int = min(chunk_tiles, world_height - y0)
	if width <= 0 or height <= 0:
		errors.append("chunk out of world range")
		return _chunk_failure(cx, cy, x0, y0, errors)

	var count: int = width * height
	var walkable := PackedByteArray()
	walkable.resize(count)
	var biomes := PackedByteArray()
	biomes.resize(count)

	var layout: Dictionary = _layout(world_width, world_height)
	for ly in range(height):
		var row_index: int = ly * width
		var gy: int = y0 + ly
		for lx in range(width):
			var gx: int = x0 + lx
			var biome: int = _tile_biome_at(gx, gy, layout, seed)
			if biome != BIOME_WATER and not _is_main_component_land(
				gx, gy, world_width, world_height, layout, seed
			):
				biome = BIOME_WATER
			var index: int = row_index + lx
			biomes[index] = biome
			walkable[index] = 0 if biome == BIOME_WATER else 1

	return {
		"ok": true,
		"cx": cx,
		"cy": cy,
		"x0": x0,
		"y0": y0,
		"width": width,
		"height": height,
		"walkable": walkable,
		"biomes": biomes,
		"errors": errors,
	}


func _chunk_failure(cx: int, cy: int, x0: int, y0: int, errors: Array) -> Dictionary:
	return {
		"ok": false,
		"cx": cx,
		"cy": cy,
		"x0": x0,
		"y0": y0,
		"width": 0,
		"height": 0,
		"walkable": PackedByteArray(),
		"biomes": PackedByteArray(),
		"errors": errors,
	}


## Chunklokale Nachbildung des Largest-Component-Passes von `generate()`.
##
## Der Hauptkontinent enthaelt garantiert die sichere Innenregion. Kleine
## Rasterinseln an der Kueste sind nur ueber Diagonalen verbunden und werden vom
## globalen Pass zu Wasser. Eine Zelle gehoert also genau dann zum
## Hauptkontinent, wenn ihre 4-Nachbar-Landkomponente die sichere Innenregion
## erreicht. Fuer grosse Komponenten genuegt der Cap als Abbruch (Hauptkontinent),
## kleine Komponenten werden vollstaendig geprueft. Ergebnis ist deterministisch
## und benoetigt nur den lokalen Bereich, nie Vollarrays.
func _is_main_component_land(
	x: int,
	y: int,
	world_width: int,
	world_height: int,
	layout: Dictionary,
	seed: int
) -> bool:
	if _is_safe_interior(x, y, layout):
		return true

	var stride: int = world_width
	var start: int = y * stride + x
	var visited: Dictionary = {start: true}
	var queue: Array[int] = [start]
	var head: int = 0
	while head < queue.size():
		if queue.size() > ARTIFACT_COMPONENT_CAP:
			return true
		var index: int = queue[head]
		head += 1
		var cx: int = index % stride
		var cy: int = int(index / stride)
		if _append_component_neighbor(cx - 1, cy, world_width, world_height, layout, seed, visited, queue):
			return true
		if _append_component_neighbor(cx + 1, cy, world_width, world_height, layout, seed, visited, queue):
			return true
		if _append_component_neighbor(cx, cy - 1, world_width, world_height, layout, seed, visited, queue):
			return true
		if _append_component_neighbor(cx, cy + 1, world_width, world_height, layout, seed, visited, queue):
			return true
	return false


## Fuegt einen 4-Nachbarn hinzu, falls er rohes Land ist. Rueckgabe true, sobald
## die sichere Innenregion erreicht wurde.
func _append_component_neighbor(
	x: int,
	y: int,
	world_width: int,
	world_height: int,
	layout: Dictionary,
	seed: int,
	visited: Dictionary,
	queue: Array[int]
) -> bool:
	if x < 0 or y < 0 or x >= world_width or y >= world_height:
		return false
	if _tile_biome_at(x, y, layout, seed) == BIOME_WATER:
		return false
	if _is_safe_interior(x, y, layout):
		return true
	var index: int = y * world_width + x
	if visited.has(index):
		return false
	visited[index] = true
	queue.append(index)
	return false


func _is_safe_interior(x: int, y: int, layout: Dictionary) -> bool:
	var nx: float = (float(x) - layout["cx"]) / layout["rx"]
	var ny: float = (float(y) - layout["cy"]) / layout["ry"]
	return nx * nx + ny * ny < SAFE_INTERIOR_RADIUS * SAFE_INTERIOR_RADIUS


## Entfernt alle vom Hauptkontinent getrennten Landinseln deterministisch.
## Die größte Zusammenhangskomponente bleibt Land; alle anderen Landzellen
## werden zu Wasser. Reihenfolge ist row-major, Gleichstände bleiben beim zuerst
## gefundenen Bestand (nur bei strikt größerer Fläche ersetzt).
##
## Der eigentliche Pass liegt in `land_component_filter.gd`, damit derselbe
## Algorithmus sowohl synchron als auch schrittweise (zeitbudgetiert) läuft.
func _keep_largest_land_component(
	width: int,
	height: int,
	walkable: PackedByteArray,
	biomes: PackedByteArray
) -> void:
	var filter = LandComponentFilterScript.new()
	filter.start(width, height, walkable, biomes)
	filter.step(0)


func _land_biome(x: int, y: int, d: float, coast: float, seed: int) -> int:
	var ratio: float = d / coast
	if ratio >= SAND_BAND:
		return BIOME_SAND
	var patch: int = _hash2(int(x / PATCH_CELL), int(y / PATCH_CELL), seed + 7777) & 0xffff
	if patch >= FOREST_THRESHOLD:
		return BIOME_FOREST
	if patch <= ROCK_THRESHOLD:
		return BIOME_ROCK
	return BIOME_GRASS


## Periodefreies, geglättetes Winkelrauschen in [-1, 1]. Weil der Küstenradius
## nur vom Winkel abhängt, ist das Land um das Zentrum sternförmig und damit
## zusammenhängend.
func _angle_noise(angle: float, seed: int) -> float:
	var t: float = (angle + PI) / TAU
	var scaled: float = t * float(ANGLE_SEGMENTS)
	var bucket: int = int(floor(scaled))
	var frac: float = scaled - float(bucket)
	var a0: int = ((bucket % ANGLE_SEGMENTS) + ANGLE_SEGMENTS) % ANGLE_SEGMENTS
	var a1: int = (a0 + 1) % ANGLE_SEGMENTS
	var n0: float = _unit_noise(a0, seed)
	var n1: float = _unit_noise(a1, seed)
	return lerp(n0, n1, frac)


func _unit_noise(bucket: int, seed: int) -> float:
	var h: int = _hash2(bucket, 0, seed + 1013) & 0xffff
	return float(h) / 32767.5 - 1.0


## Explizite deterministische Integer-Hash-Funktion (kein Engine-RNG).
static func _hash2(x: int, y: int, seed: int) -> int:
	var h: int = x * 374761393 + y * 668265263 + seed * 1274126177
	h = (h ^ (h >> 13)) * 1274126177
	h = h ^ (h >> 16)
	return h & 0x7FFFFFFFFFFFFFFF
