extends RefCounted

## Verbindlicher Einheitenvertrag (ADR 0008).
##
## 1 Tick = 1 Sim-Sekunde
## 86.400 Ticks = 1 Sim-Tag
## 365 Sim-Tage = 1 Sim-Jahr
## 1 Tile = 3 m
## Fußgeschwindigkeit = 1,2 m/s = 0,4 Tiles/s
##
## Rein rechnerisch und zustandslos. Die Runtime darf eigene Tick-/Tile-
## Konfigurationen haben, muss sie aber auf diese Basis beziehen.

const TICKS_PER_SECOND: int = 1
const SECONDS_PER_DAY: int = 86400
const TICKS_PER_DAY: int = TICKS_PER_SECOND * SECONDS_PER_DAY
const SECONDS_PER_HOUR: int = 3600
const DAYS_PER_YEAR: int = 365
const TICKS_PER_YEAR: int = TICKS_PER_DAY * DAYS_PER_YEAR

const METERS_PER_TILE: float = 3.0
const TILE_PX: int = 8
const WALK_METERS_PER_SECOND: float = 1.2
const WALK_TILES_PER_SECOND: float = WALK_METERS_PER_SECOND / METERS_PER_TILE
const SECONDS_PER_TILE_AT_WALK: float = METERS_PER_TILE / WALK_METERS_PER_SECOND


static func seconds_to_ticks(seconds: float) -> int:
	return int(round(seconds * float(TICKS_PER_SECOND)))


static func ticks_to_seconds(ticks: int) -> float:
	return float(ticks) / float(TICKS_PER_SECOND)


static func days_to_ticks(days: float) -> int:
	return int(round(days * float(TICKS_PER_DAY)))


static func tiles_to_meters(tiles: float) -> float:
	return tiles * METERS_PER_TILE


static func meters_to_tiles(meters: float) -> float:
	return meters / METERS_PER_TILE


static func walk_seconds_for_tiles(tiles: float) -> float:
	return tiles / WALK_TILES_PER_SECOND
