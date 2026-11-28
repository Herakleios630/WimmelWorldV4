extends RefCounted

## terrain_tile_atlas.gd — prozeduraler Tile-Atlas fuer den V2-Chunk-Renderer.
##
## Layout: **3 Spalten x 5 Zeilen = 24 x 40 px**. Jede Zelle ist 8 x 8 px
## (8 px/Tile). Spalte = Variante (0..2), Zeile = Biom
## (water=0, sand=1, grass=2, forest=3, rock=4). Damit liegt jede Biomzeile
## kompakt hintereinander und `source_rect()` ist `(variante*8, biom*8, 8, 8)`.
##
## Alle Pixel entstehen beim Aufbau rein rechnerisch aus Biom, Variante und
## einem festen Detailmuster. Kein RNG, keine Clock, keine Assets. Nach dem
## Aufbau sind Image und Textur unveraendert; `image()` liefert eine defensive
## Kopie, `texture()` die geteilte, nur lesend zu verwendende Atlastextur.

const TerrainPaletteScript = preload("res://src/view/terrain_palette.gd")

const TILE_PX: int = 8
const VARIANT_COUNT: int = 3
const BIOME_COUNT: int = 5

const ATLAS_COLUMNS: int = VARIANT_COUNT
const ATLAS_ROWS: int = BIOME_COUNT
const ATLAS_WIDTH: int = ATLAS_COLUMNS * TILE_PX
const ATLAS_HEIGHT: int = ATLAS_ROWS * TILE_PX

## Helligkeitsversatz je Variante (relativ zur Biombasisfarbe).
const VARIANT_SHADES: Array = [-0.05, 0.0, 0.06]

## Kleine, feste Pixelmuster je Variante (Positionen innerhalb einer 8x8-Kachel).
const VARIANT_PATTERNS: Array = [
	[[2, 3], [5, 4], [3, 6]],
	[[3, 2], [6, 5], [4, 7], [1, 4]],
	[[1, 5], [6, 2], [4, 4], [2, 6], [5, 7]],
]

var _image: Image
var _texture: ImageTexture


func _init() -> void:
	_image = Image.create(ATLAS_WIDTH, ATLAS_HEIGHT, false, Image.FORMAT_RGBA8)
	for biome in range(BIOME_COUNT):
		for variant in range(VARIANT_COUNT):
			_paint_tile(biome, variant)
	_texture = ImageTexture.create_from_image(_image)


## Defensive Kopie des Atlasbilds. Aufrufer koennen sie frei veraendern.
func image() -> Image:
	return _image.duplicate()


## Geteilte Atlastextur. Nach dem Aufbau unveraenderlich; nur lesend nutzen.
func texture() -> ImageTexture:
	return _texture


func variant_count() -> int:
	return VARIANT_COUNT


func biome_count() -> int:
	return BIOME_COUNT


## Deterministische Variante 0..2 aus (tx, ty, biome): reiner Integer-Hash,
## keine Engine-Zufallsquelle. `biome` wird auf gueltige Zeilen begrenzt.
func variant_for(biome: int, tx: int, ty: int) -> int:
	var row: int = clampi(biome, 0, BIOME_COUNT - 1)
	var h: int = tx * 374761393 + ty * 668265263 + row * 1274126177
	h = (h ^ (h >> 13)) * 1274126177
	h = h ^ (h >> 16)
	return int((h & 0x7FFFFFFFFFFFFFFF) % VARIANT_COUNT)


## Quellrechteck der Atlaskachel fuer ein Tile (Zeile = Biom, Spalte = Variante).
func source_rect(biome: int, tx: int, ty: int) -> Rect2i:
	var row: int = clampi(biome, 0, BIOME_COUNT - 1)
	var column: int = variant_for(row, tx, ty)
	return Rect2i(
		column * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX
	)


func _paint_tile(biome: int, variant: int) -> void:
	var base: Color = TerrainPaletteScript.base_color(biome)
	var shade: float = float(VARIANT_SHADES[variant])
	var color: Color = base
	if shade > 0.0:
		color = base.lightened(shade)
	elif shade < 0.0:
		color = base.darkened(-shade)
	var origin := Vector2i(variant * TILE_PX, biome * TILE_PX)
	for y in range(TILE_PX):
		for x in range(TILE_PX):
			_image.set_pixel(origin.x + x, origin.y + y, color)
	var mark: Color = _detail_color(biome)
	var pattern: Array = VARIANT_PATTERNS[variant]
	for cell in pattern:
		_image.set_pixel(
			origin.x + int(cell[0]), origin.y + int(cell[1]), mark
		)


func _detail_color(biome: int) -> Color:
	var base: Color = TerrainPaletteScript.base_color(biome)
	if biome == TerrainPaletteScript.BIOME_WATER:
		return base.lightened(0.20)
	return base.darkened(0.18)
