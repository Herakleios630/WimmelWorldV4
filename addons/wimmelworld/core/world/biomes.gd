class_name WWBiomes
extends RefCounted

## Biome definitions. Pure data so that later this can move into the registry
## and be loaded from JSON/resources.

enum Type {
	WATER,
	SAND,
	GRASS,
	FOREST,
	ROCK,
	SWAMP,
}

## Roads are terrain-independent: a trodden or built road overrides the
## underlying biome for both travel cost and movement speed.
const ROAD_TRAVEL_COST := 0.55
const ROAD_SPEED_FACTOR := 1.35

const DEFS := {
	Type.WATER: {
		"name": "Wasser",
		"color": Color(0.20, 0.42, 0.62),
		"walkable": false,
		"tree_density": 0.0,
		"rock_density": 0.0,
		"berry_density": 0.0,
		"travel_cost": 99.0,
		"speed_factor": 0.0,
	},
	Type.SAND: {
		"name": "Sand",
		"color": Color(0.78, 0.72, 0.48),
		"walkable": true,
		"tree_density": 0.005,
		"rock_density": 0.0,
		"berry_density": 0.005,
		"travel_cost": 1.35,
		"speed_factor": 0.78,
	},
	Type.GRASS: {
		"name": "Gras",
		"color": Color(0.36, 0.60, 0.30),
		"walkable": true,
		"tree_density": 0.02,
		"rock_density": 0.01,
		"berry_density": 0.03,
		"travel_cost": 1.0,
		"speed_factor": 1.0,
	},
	Type.FOREST: {
		"name": "Wald",
		"color": Color(0.24, 0.47, 0.26),
		"walkable": true,
		"tree_density": 0.35,
		"rock_density": 0.01,
		"berry_density": 0.02,
		"travel_cost": 1.15,
		"speed_factor": 0.92,
	},
	Type.ROCK: {
		"name": "Fels",
		"color": Color(0.48, 0.48, 0.52),
		"walkable": true,
		"tree_density": 0.0,
		"rock_density": 0.25,
		"berry_density": 0.0,
		"travel_cost": 1.35,
		"speed_factor": 0.82,
	},
	Type.SWAMP: {
		"name": "Sumpf",
		"color": Color(0.32, 0.42, 0.30),
		"walkable": true,
		"tree_density": 0.10,
		"rock_density": 0.0,
		"berry_density": 0.02,
		"travel_cost": 2.2,
		"speed_factor": 0.55,
	},
}


static func get_def(biome: int) -> Dictionary:
	return DEFS.get(biome, DEFS[Type.GRASS])


static func get_color(biome: int) -> Color:
	return get_def(biome)["color"]
