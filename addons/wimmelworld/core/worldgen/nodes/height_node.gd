class_name WWHeightNode
extends WWWorldGenNode

## Fills the map with fractal noise height values in [0, 1].

func get_type_id() -> StringName:
	return &"height"


func apply(map: WWWorldMap, ctx: Dictionary) -> void:
	var noise := FastNoiseLite.new()
	noise.seed = int(ctx.get("seed", 0))
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = float(params.get("frequency", 0.018))
	noise.fractal_type = FastNoiseLite.FRACTAL_FBM
	noise.fractal_octaves = int(params.get("octaves", 4))

	var continent := bool(params.get("continent", false))
	var half_width := maxf(1.0, float(map.size.x) * 0.5)
	var half_height := maxf(1.0, float(map.size.y) * 0.5)
	for y in map.size.y:
		for x in map.size.x:
			var raw := noise.get_noise_2d(float(x), float(y))
			var height := (raw + 1.0) * 0.5
			if continent:
				var nx := (float(x) - half_width) / half_width
				var ny := (float(y) - half_height) / half_height
				var distance := sqrt(nx * nx + ny * ny)
				var shore := noise.get_noise_2d(float(x) * 0.7, float(y) * 0.7) * 0.06
				var mask := clampf((1.04 - distance) / 0.38 + shore, 0.0, 1.0)
				height = lerpf(0.10, maxf(height, 0.47), mask)
			map.set_height(x, y, height)

	ctx["height_noise"] = noise
