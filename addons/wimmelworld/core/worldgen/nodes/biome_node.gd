class_name WWBiomeNode
extends WWWorldGenNode

## Classifies every tile into a biome from height and moisture and sets the
## base walkability.

func get_type_id() -> StringName:
	return &"biome"


func apply(map: WWWorldMap, _ctx: Dictionary) -> void:
	var water_level := float(params.get("water_level", 0.42))

	for y in map.size.y:
		for x in map.size.x:
			var index := y * map.size.x + x
			var h := map.heights[index]
			var m := map.moisture[index]
			var biome := WWBiomes.Type.GRASS

			if h < water_level:
				biome = WWBiomes.Type.WATER
			elif h < water_level + 0.035:
				biome = WWBiomes.Type.SAND
			elif h > 0.80:
				biome = WWBiomes.Type.ROCK
			elif m > 0.72 and h < 0.52:
				biome = WWBiomes.Type.SWAMP
			elif m > 0.64 and h > 0.50:
				biome = WWBiomes.Type.FOREST

			map.biomes[index] = biome
			map.walkable[index] = 0 if biome == WWBiomes.Type.WATER else 1
