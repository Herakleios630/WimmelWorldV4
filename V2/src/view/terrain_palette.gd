extends RefCounted

## terrain_palette.gd — prozedurale Biome-/Tile-Farben (V2-902b).
##
## Rein rechnerisch: keine Nodes, keine Assets, kein RNG, keine Clock. Alle
## Farben und kleinen Muster haengen ausschliesslich von Biom und Tile-Koordinate
## ab. Die Biomwerte spiegeln den dokumentierten Enum aus
## `terrain_generator.gd` (water=0, sand=1, grass=2, forest=3, rock=4); die View
## bleibt damit unabhaengig von der Generator-Implementierung.

const BIOME_WATER: int = 0
const BIOME_SAND: int = 1
const BIOME_GRASS: int = 2
const BIOME_FOREST: int = 3
const BIOME_ROCK: int = 4

const EIGHTH: float = 0.125

const WATER_BASE: Color = Color(0.16, 0.42, 0.63)
const SAND_BASE: Color = Color(0.83, 0.76, 0.53)
const GRASS_BASE: Color = Color(0.40, 0.65, 0.31)
const FOREST_BASE: Color = Color(0.20, 0.44, 0.23)
const ROCK_BASE: Color = Color(0.52, 0.52, 0.55)
const UNKNOWN_BASE: Color = Color(0.55, 0.45, 0.75)

const WATER_MINIMAP: Color = Color(0.12, 0.33, 0.55)
const SAND_MINIMAP: Color = Color(0.70, 0.62, 0.38)
const GRASS_MINIMAP: Color = Color(0.30, 0.55, 0.24)
const FOREST_MINIMAP: Color = Color(0.13, 0.34, 0.16)
const ROCK_MINIMAP: Color = Color(0.42, 0.42, 0.45)
const UNKNOWN_MINIMAP: Color = Color(0.10, 0.10, 0.12)


static func base_color(biome: int) -> Color:
	if biome == BIOME_WATER:
		return WATER_BASE
	if biome == BIOME_SAND:
		return SAND_BASE
	if biome == BIOME_GRASS:
		return GRASS_BASE
	if biome == BIOME_FOREST:
		return FOREST_BASE
	if biome == BIOME_ROCK:
		return ROCK_BASE
	return UNKNOWN_BASE


static func minimap_color(biome: int) -> Color:
	if biome == BIOME_WATER:
		return WATER_MINIMAP
	if biome == BIOME_SAND:
		return SAND_MINIMAP
	if biome == BIOME_GRASS:
		return GRASS_MINIMAP
	if biome == BIOME_FOREST:
		return FOREST_MINIMAP
	if biome == BIOME_ROCK:
		return ROCK_MINIMAP
	return UNKNOWN_MINIMAP


## Coordinate-stable base color with a small deterministic shade offset.
static func tile_color(biome: int, tx: int, ty: int) -> Color:
	var base: Color = base_color(biome)
	var h: int = coord_hash(tx, ty, biome * 131 + 17)
	var step: int = (h % 5) - 2
	var amount: float = float(step) * 0.012
	if amount > 0.0:
		return base.lightened(amount)
	if amount < 0.0:
		return base.darkened(-amount)
	return base


## Number of small pixel marks drawn inside one tile (0..3).
static func detail_count(biome: int, tx: int, ty: int) -> int:
	var h: int = coord_hash(tx, ty, biome * 257 + 11)
	if biome == BIOME_WATER:
		return 1 if h % 4 == 0 else 0
	if biome == BIOME_SAND:
		return 1 if h % 6 == 0 else 0
	if biome == BIOME_GRASS:
		return 1 if h % 3 == 0 else 0
	if biome == BIOME_FOREST:
		return 2 + (h % 2)
	if biome == BIOME_ROCK:
		return 1 + (h % 2)
	return 0


## Tile-local rect in [0, 1] for one detail mark.
static func detail_rect(biome: int, tx: int, ty: int, index: int) -> Rect2:
	var h: int = coord_hash(tx, ty, biome * 1319 + index * 97 + 5)
	var px: int = h % 6
	var py: int = (h >> 7) % 6
	var size_px: int = 2 if biome == BIOME_FOREST or biome == BIOME_WATER else 1
	return Rect2(
		Vector2(float(tx) + float(px) * EIGHTH, float(ty) + float(py) * EIGHTH),
		Vector2(float(size_px) * EIGHTH, float(size_px) * EIGHTH)
	)


static func detail_color(biome: int, tx: int, ty: int, index: int) -> Color:
	var h: int = coord_hash(tx, ty, biome * 733 + index * 53 + 3)
	if biome == BIOME_WATER:
		return WATER_BASE.lightened(0.22)
	if biome == BIOME_SAND:
		return SAND_BASE.darkened(0.18)
	if biome == BIOME_GRASS:
		return GRASS_BASE.darkened(0.20 if h % 2 == 0 else 0.10)
	if biome == BIOME_FOREST:
		return FOREST_BASE.darkened(0.25)
	if biome == BIOME_ROCK:
		return ROCK_BASE.darkened(0.18)
	return UNKNOWN_BASE.darkened(0.20)


## Explicit integer hash (no engine RNG, no Time). Stable across runs.
static func coord_hash(x: int, y: int, salt: int) -> int:
	var h: int = x * 374761393 + y * 668265263 + salt * 1274126177
	h = (h ^ (h >> 13)) * 1274126177
	h = h ^ (h >> 16)
	return h & 0x7FFFFFFFFFFFFFFF
