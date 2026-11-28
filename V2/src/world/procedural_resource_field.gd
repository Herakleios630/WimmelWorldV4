extends RefCounted

## Deterministic global resource scatter (V2).
##
## Resources are a pure function of (world_width, world_height, seed, x, y)
## and the terrain formula. There is no full-world array, no RNG stream, no
## clock, no node, no chunk store and no map/save store. The renderer queries
## only visible chunk tiles; a later simulation can materialize individual
## resource nodes on demand.
##
## Resource kinds: tree, rock, berry. Water never contains resources. The
## returned dictionary is a fresh value and is empty for no resource.
##
## Density is intentionally a little abstract for 3 m tiles; it is not a
## one-to-one copy of V1 densities.

const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")

const BIOME_WATER: int = 0
const BIOME_SAND: int = 1
const BIOME_GRASS: int = 2
const BIOME_FOREST: int = 3
const BIOME_ROCK: int = 4

const KIND_TREE: String = "tree"
const KIND_ROCK: String = "rock"
const KIND_BERRY: String = "berry"

const TREE_FOREST_CHANCE: int = 26
const TREE_GRASS_CHANCE: int = 2
const ROCK_ROCK_CHANCE: int = 14
const ROCK_GRASS_CHANCE: int = 1
const BERRY_FOREST_CHANCE: int = 4
const BERRY_GRASS_CHANCE: int = 2

var _terrain


func _init() -> void:
	_terrain = TerrainGeneratorScript.new()


## Returns {} or {kind, amount, max_amount, regrow_per_day}.
func resource_at(
	world_width: int,
	world_height: int,
	seed: int,
	x: int,
	y: int
) -> Dictionary:
	if world_width <= 0 or world_height <= 0:
		return {}
	if x < 0 or y < 0 or x >= world_width or y >= world_height:
		return {}
	var biome: int = _terrain.raw_biome_at(
		world_width, world_height, seed, x, y
	)
	return _resource_for_tile(biome, seed, x, y)


func _resource_for_tile(
	biome: int,
	seed: int,
	x: int,
	y: int
) -> Dictionary:
	if biome == BIOME_WATER:
		return {}
	var roll: int = _hash01(x, y, seed + 1701) % 100
	if biome == BIOME_FOREST:
		if roll < TREE_FOREST_CHANCE:
			return _node(KIND_TREE, 25 + _hash01(x, y, seed + 1702) % 46, 0.5)
		if roll < TREE_FOREST_CHANCE + BERRY_FOREST_CHANCE:
			return _node(KIND_BERRY, 5 + _hash01(x, y, seed + 1703) % 13, 2.0)
		return {}
	if biome == BIOME_ROCK:
		if roll < ROCK_ROCK_CHANCE:
			return _node(KIND_ROCK, 20 + _hash01(x, y, seed + 1704) % 41, 0.0)
		return {}
	if biome == BIOME_GRASS:
		if roll < TREE_GRASS_CHANCE:
			return _node(KIND_TREE, 25 + _hash01(x, y, seed + 1705) % 46, 0.5)
		if roll < TREE_GRASS_CHANCE + BERRY_GRASS_CHANCE:
			return _node(KIND_BERRY, 5 + _hash01(x, y, seed + 1706) % 13, 2.0)
		if roll < TREE_GRASS_CHANCE + BERRY_GRASS_CHANCE + ROCK_GRASS_CHANCE:
			return _node(KIND_ROCK, 20 + _hash01(x, y, seed + 1707) % 41, 0.0)
	return {}


func _node(kind: String, amount: int, regrow_per_day: float) -> Dictionary:
	return {
		"kind": kind,
		"amount": amount,
		"max_amount": amount,
		"regrow_per_day": regrow_per_day,
	}


func _hash01(x: int, y: int, seed: int) -> int:
	var h: int = x * 374761393 + y * 668265263 + seed * 1274126177
	h = (h ^ (h >> 13)) * 1274126177
	h = h ^ (h >> 16)
	return int(h & 0x7FFFFFFF)
