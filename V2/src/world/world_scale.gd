extends RefCounted

const SimulationUnitsScript = preload("res://src/kernel/simulation_units.gd")

## world_scale.gd — verbindlicher Weltmaßstab (ADR 0007, V2-902c).
##
## Einzige Quelle der Wahrheit für Tile-, Pixel- und Chunkmaße. Es gibt keine
## versteckten alternativen Defaults; alle Helfer beziehen sich auf genau diese
## Konstanten. Rein rechnerisch, ohne RNG, Clock, Nodes oder Zustand.

## Fantasy-/Mittelalter-Maßstab: 1 Tile = 3 m. Die Welt bleibt 4096 x 4096
## Tiles (12.288 x 12.288 km). Rendering und Chunking sind davon getrennt.
const TILE_METERS: float = SimulationUnitsScript.METERS_PER_TILE
const TILE_PX: int = 8
const CHUNK_TILES: int = 32
const WORLD_TILES: int = 4096
const WORLD_PX: int = 32768


static func chunks_per_axis(world_tiles: int = WORLD_TILES) -> int:
	if world_tiles <= 0:
		return 0
	return int(world_tiles / CHUNK_TILES)


static func total_chunks(world_tiles: int = WORLD_TILES) -> int:
	var per_axis: int = chunks_per_axis(world_tiles)
	return per_axis * per_axis


static func tiles_to_pixels(tiles: int) -> int:
	return tiles * TILE_PX


static func tiles_to_meters(tiles: int) -> float:
	return float(tiles) * TILE_METERS
