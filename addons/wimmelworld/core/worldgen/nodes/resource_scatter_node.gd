class_name WWResourceScatterNode
extends WWWorldGenNode

## Scatters resource nodes (trees, rocks, berries) using a deterministic
## per-tile hash, so the layout does not depend on iteration history.

func get_type_id() -> StringName:
	return &"resource_scatter"


func apply(map: WWWorldMap, ctx: Dictionary) -> void:
	var seed_value := int(ctx.get("seed", 0))

	var tree_density := [0.0, 0.005, 0.02, 0.35, 0.0, 0.10]
	var rock_density := [0.0, 0.0, 0.01, 0.01, 0.25, 0.0]
	var berry_density := [0.0, 0.005, 0.03, 0.02, 0.0, 0.02]

	for y in map.size.y:
		for x in map.size.x:
			var index := y * map.size.x + x
			if map.walkable[index] == 0:
				continue
			var biome := map.biomes[index]
			var trees: float = tree_density[biome]
			var rocks: float = rock_density[biome]
			var berries: float = berry_density[biome]
			if trees + rocks + berries <= 0.0:
				continue

			var roll := WWHash.hash01(x, y, seed_value ^ 0x51ED270B)
			var node: WWResourceNode = null
			if roll < trees:
				var amount := 25 + int(WWHash.hash01(x, y, seed_value + 1) * 45.0)
				node = WWResourceNode.new(&"tree", amount, 0.5)
			elif roll < trees + rocks:
				var amount := 20 + int(WWHash.hash01(x, y, seed_value + 2) * 40.0)
				node = WWResourceNode.new(&"rock", amount, 0.0)
			elif roll < trees + rocks + berries:
				var amount := 5 + int(WWHash.hash01(x, y, seed_value + 3) * 12.0)
				node = WWResourceNode.new(&"berry", amount, 2.0)

			if node != null:
				map.add_resource(Vector2i(x, y), node)
