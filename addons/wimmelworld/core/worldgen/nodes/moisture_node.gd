class_name WWMoistureNode
extends WWWorldGenNode

## Fills the map with an independent moisture noise in [0, 1].

func get_type_id() -> StringName:
	return &"moisture"


func apply(map: WWWorldMap, ctx: Dictionary) -> void:
	var noise := FastNoiseLite.new()
	noise.seed = int(ctx.get("seed", 0)) + 10007
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = float(params.get("frequency", 0.026))
	noise.fractal_type = FastNoiseLite.FRACTAL_FBM
	noise.fractal_octaves = int(params.get("octaves", 3))

	for y in map.size.y:
		for x in map.size.x:
			var raw := noise.get_noise_2d(float(x), float(y))
			map.set_moisture(x, y, (raw + 1.0) * 0.5)

	ctx["moisture_noise"] = noise
