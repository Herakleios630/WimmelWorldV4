class_name WWBuildingsNode
extends WWWorldGenNode

## Places a handful of houses on flat, free tiles. Sizes are data-driven so the
## village does not look like a grid of identical 2x2 boxes.

const HOUSE_VARIANTS := [
	{
		"size": Vector2i(4, 3),
		"capacity": 8,
		"color": Color(0.72, 0.52, 0.34),
	},
	{
		"size": Vector2i(3, 2),
		"capacity": 4,
		"color": Color(0.66, 0.46, 0.30),
	},
	{
		"size": Vector2i(3, 3),
		"capacity": 4,
		"color": Color(0.62, 0.55, 0.42),
	},
	{
		"size": Vector2i(4, 3),
		"capacity": 8,
		"color": Color(0.70, 0.58, 0.40),
	},
]


func get_type_id() -> StringName:
	return &"buildings"


func apply(map: WWWorldMap, ctx: Dictionary) -> void:
	var count := int(params.get("count", 6))
	if count <= 0 or map.size.x < 12 or map.size.y < 12:
		return

	var rng := WWRng.new(int(ctx.get("seed", 0)) + 7777)
	var capacity_multiplier := maxf(1.0, float(params.get("capacity_multiplier", 1.0)))
	var placed := 0
	var attempts := 0
	var max_attempts := count * 400

	while placed < count and attempts < max_attempts:
		attempts += 1
		var variant: Dictionary = HOUSE_VARIANTS[placed % HOUSE_VARIANTS.size()]
		var footprint: Vector2i = variant["size"]
		if map.size.x <= footprint.x + 3 or map.size.y <= footprint.y + 3:
			continue

		var x := 0
		var y := 0
		if params.has("center"):
			var center: Vector2 = params["center"]
			if not map.settlements.is_empty():
				var settlement := map.nearest_settlement(center)
				if settlement != null:
					center = settlement.center
			var radius := float(params.get("radius", 30.0))
			var angle := rng.randf() * TAU
			var distance := rng.randf() * radius
			x = clampi(
				int(round(center.x + cos(angle) * distance)),
				2,
				map.size.x - footprint.x - 2
			)
			y = clampi(
				int(round(center.y + sin(angle) * distance)),
				2,
				map.size.y - footprint.y - 2
			)
		else:
			x = rng.randi_range(2, map.size.x - footprint.x - 2)
			y = rng.randi_range(2, map.size.y - footprint.y - 2)
		var origin := Vector2i(x, y)

		if not _site_free(map, origin, footprint):
			continue
		if _too_close(map, origin, footprint):
			continue

		var capacity := int(round(float(variant["capacity"]) * capacity_multiplier))
		var color: Color = variant["color"]
		map.add_building(WWBuilding.new(&"house", origin, footprint, color, capacity))
		placed += 1


func _site_free(map: WWWorldMap, origin: Vector2i, size: Vector2i) -> bool:
	for oy in size.y:
		for ox in size.x:
			var tile := Vector2i(origin.x + ox, origin.y + oy)
			if not map.is_walkable_tile(tile.x, tile.y):
				return false
	return true


func _too_close(map: WWWorldMap, origin: Vector2i, size: Vector2i) -> bool:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		var a := Rect2i(origin - Vector2i.ONE, size + Vector2i(2, 2))
		var b := Rect2i(building.origin - Vector2i.ONE, building.size + Vector2i(2, 2))
		var overlap := (
			a.position.x < b.position.x + b.size.x
			and a.position.x + a.size.x > b.position.x
			and a.position.y < b.position.y + b.size.y
			and a.position.y + a.size.y > b.position.y
		)
		if overlap:
			return true
	return false
