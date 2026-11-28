class_name WWWorkplacesNode
extends WWWorldGenNode

## Places the first village economy: market, storage, woodcutter hut, quarry
## and gatherer hut. Workers and carriers are assigned later by the being
## system; this node only creates the buildings, their job slots and the
## market's starting food stock.

const FOOTPRINT := Vector2i(2, 2)


func get_type_id() -> StringName:
	return &"workplaces"


func apply(map: WWWorldMap, _ctx: Dictionary) -> void:
	if map.size.x < 12 or map.size.y < 12:
		return

	var center: Vector2
	if params.has("center"):
		center = params["center"]
		if not map.settlements.is_empty():
			var settlement := map.nearest_settlement(center)
			if settlement != null:
				center = settlement.center
	else:
		center = _house_center(map)
	var role := StringName(params.get("role", "village"))
	var specialty := StringName(params.get("specialty", "none"))
	var slot_multiplier := maxf(1.0, float(params.get("job_slots_multiplier", 1.0)))
	if role == &"camp":
		return
	var center_tile := _nearest_walkable_tile(map, Vector2i(center))
	var reachable := _reachable_from(map, center_tile, 64)
	var specs := [
		{
			"type": &"market",
			"job": &"shopkeeper",
			"slots": 1,
			"color": Color(0.62, 0.46, 0.72),
			"target": center,
			"stock": {WWGoods.FOOD: 30},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"storage",
			"job": &"",
			"slots": 0,
			"color": Color(0.55, 0.50, 0.40),
			"target": center + Vector2(5, 0),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"field",
			"job": &"farmer",
			"slots": 2,
			"color": Color(0.64, 0.72, 0.28),
			"target": center + Vector2(-6, 4),
			"stock": {},
			"size": Vector2i(4, 3),
		},
		{
			"type": &"farm",
			"job": &"",
			"slots": 0,
			"color": Color(0.58, 0.44, 0.30),
			"target": center + Vector2(6, 4),
			"stock": {},
			"size": Vector2i(3, 2),
		},
		{
			"type": &"woodcutter",
			"job": &"woodcutter",
			"slots": 3,
			"color": Color(0.45, 0.55, 0.30),
			"target": _nearest_resource(map, &"tree", center),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"quarry",
			"job": &"miner",
			"slots": 3,
			"color": Color(0.50, 0.50, 0.55),
			"target": _nearest_resource(map, &"rock", center),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"gatherer",
			"job": &"gatherer",
			"slots": 3,
			"color": Color(0.40, 0.65, 0.35),
			"target": _nearest_resource(map, &"berry", center),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"hunter_lodge",
			"job": &"hunter",
			"slots": 2,
			"color": Color(0.45, 0.38, 0.28),
			"target": _nearest_resource(map, &"tree", center) + Vector2(4, 4),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"butcher",
			"job": &"butcher",
			"slots": 1,
			"color": Color(0.65, 0.35, 0.35),
			"target": center + Vector2(0, -5),
			"stock": {},
			"size": Vector2i(2, 2),
		},
		{
			"type": &"cemetery",
			"job": &"",
			"slots": 0,
			"color": Color(0.40, 0.42, 0.40),
			"target": center + Vector2(-6, -4),
			"stock": {},
			"size": Vector2i(3, 2),
		},
	]

	specs = _role_specs(specs, role, specialty, center, map)

	for i in specs.size():
		var spec: Dictionary = specs[i]
		var target: Vector2 = spec["target"]
		var size: Vector2i = spec.get("size", FOOTPRINT)
		var site := _find_site_near(map, target, size, reachable)
		if site.x < 0:
			continue
		var building := WWBuilding.new(
			StringName(spec["type"]),
			site,
			size,
			spec["color"],
			0,
			int(round(float(spec["slots"]) * slot_multiplier)),
			StringName(spec["job"]),
			spec["stock"]
		)
		if building.type == &"cemetery":
			building.grave_count = 3
			building.structure = true
			building.init_graves()
		if building.type == &"field":
			building.crop_progress = float(WWFarmingSystem.CROP_GROW_HOURS)
			building.crop_ripe = true
		var entrance := _find_reachable_entrance(map, site, size, reachable)
		if entrance.x < 0:
			continue
		building.entrance = entrance
		map.add_building(building)


func _role_specs(
	specs: Array, role: StringName, specialty: StringName, center: Vector2, map: WWWorldMap
) -> Array:
	var result := []
	for spec in specs:
		var type := StringName(spec["type"])
		var keep := type in [&"market", &"storage"]
		if type in [&"hunter_lodge", &"butcher"]:
			keep = true
		if role == &"city":
			if type == &"gatherer":
				keep = true
		else:
			if type in [&"field", &"farm"]:
				keep = true
			if type == &"woodcutter" and specialty == &"wood":
				keep = true
			elif type == &"quarry" and specialty == &"stone":
				keep = true
			elif type == &"gatherer" and specialty == &"gather":
				keep = true
		if not keep:
			continue
		var copy: Dictionary = spec.duplicate(true)
		if type == &"market":
			if role == &"city":
				copy["stock"] = {WWGoods.FOOD: 160}
				copy["slots"] = 2
			else:
				copy["stock"] = {WWGoods.FOOD: 20}
				copy["slots"] = 1
		result.append(copy)
	if role == &"village":
		var extra := _specialty_spec(specialty, center, map)
		if not extra.is_empty():
			result.append(extra)
	result.append(_cemetery_spec(role, center, map))
	if role == &"city":
		result.append({
			"type": &"temple", "job": &"", "slots": 0,
			"color": Color(0.72, 0.66, 0.46),
			"target": center + Vector2(2, -7), "stock": {},
			"size": Vector2i(3, 2),
		})
	return result


func _cemetery_spec(
	role: StringName, center: Vector2, map: WWWorldMap
) -> Dictionary:
	var distance := (
		float(WWFortificationsNode.CITY_WALL_RADIUS) + 8.0
		if role == &"city"
		else 10.0
	)
	var direction := -1.0 if center.x < float(map.size.x) * 0.5 else 1.0
	return {
		"type": &"cemetery", "job": &"", "slots": 0,
		"color": Color(0.40, 0.42, 0.40),
		"target": center + Vector2(distance * direction, 0), "stock": {},
		"size": Vector2i(3, 2),
	}


func _specialty_spec(
	specialty: StringName, center: Vector2, map: WWWorldMap
) -> Dictionary:
	match specialty:
		&"farm":
			return {
				"type": &"field", "job": &"farmer", "slots": 2,
				"color": Color(0.64, 0.72, 0.28),
				"target": center + Vector2(-10, 6), "stock": {},
				"size": Vector2i(4, 3),
			}
		&"wood":
			return {
				"type": &"woodcutter", "job": &"woodcutter", "slots": 3,
				"color": Color(0.45, 0.55, 0.30),
				"target": _nearest_resource(map, &"tree", center) + Vector2(5, 5),
				"stock": {}, "size": Vector2i(2, 2),
			}
		&"stone":
			return {
				"type": &"quarry", "job": &"miner", "slots": 3,
				"color": Color(0.50, 0.50, 0.55),
				"target": _nearest_resource(map, &"rock", center) + Vector2(5, 5),
				"stock": {}, "size": Vector2i(2, 2),
			}
		&"gather":
			return {
				"type": &"gatherer", "job": &"gatherer", "slots": 3,
				"color": Color(0.40, 0.65, 0.35),
				"target": _nearest_resource(map, &"berry", center) + Vector2(5, 5),
				"stock": {}, "size": Vector2i(2, 2),
			}
		&"hunt":
			return {
				"type": &"hunter_lodge", "job": &"hunter", "slots": 3,
				"color": Color(0.45, 0.38, 0.28),
				"target": _nearest_resource(map, &"tree", center) + Vector2(7, 2),
				"stock": {}, "size": Vector2i(2, 2),
			}
		_:
			return {}


func _house_center(map: WWWorldMap) -> Vector2:
	if map.buildings.is_empty():
		return Vector2(map.size) * 0.5

	var sum := Vector2.ZERO
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"house":
			continue
		sum += Vector2(building.origin) + Vector2(building.size) * 0.5
	if sum == Vector2.ZERO:
		return Vector2(map.size) * 0.5
	return sum / float(map.buildings.size())


func _nearest_resource(map: WWWorldMap, type: StringName, fallback: Vector2) -> Vector2:
	var best := fallback
	var best_distance := INF
	var candidates: Array = map.resources_by_type.get(type, [])
	for tile in candidates:
		if not map.resources.has(tile):
			continue
		var node: WWResourceNode = map.resources[tile]
		if node.type != type:
			continue
		var distance := fallback.distance_squared_to(map.tile_center(tile))
		if distance < best_distance:
			best_distance = distance
			best = map.tile_center(tile)
	return best


func _nearest_walkable_tile(map: WWWorldMap, target: Vector2i) -> Vector2i:
	if map.is_walkable_tile(target.x, target.y):
		return target
	for radius in range(1, 64):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if absi(ox) != radius and absi(oy) != radius:
					continue
				var tile := target + Vector2i(ox, oy)
				if map.is_walkable_tile(tile.x, tile.y):
					return tile
	return Vector2i(-1, -1)


func _reachable_from(map: WWWorldMap, start: Vector2i, max_radius: int) -> Dictionary:
	var result := {}
	if start.x < 0 or not map.is_walkable_tile(start.x, start.y):
		return result
	var queue := [start]
	result[start] = true
	while not queue.is_empty():
		var tile: Vector2i = queue.pop_back()
		for direction in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var next: Vector2i = tile + direction
			if result.has(next):
				continue
			if absi(next.x - start.x) > max_radius or absi(next.y - start.y) > max_radius:
				continue
			if not map.is_walkable_tile(next.x, next.y):
				continue
			result[next] = true
			queue.append(next)
	return result


func _find_reachable_entrance(map: WWWorldMap, origin: Vector2i, size: Vector2i, reachable: Dictionary) -> Vector2i:
	var candidates: Array = []
	for x in range(origin.x - 1, origin.x + size.x + 1):
		candidates.append(Vector2i(x, origin.y - 1))
		candidates.append(Vector2i(x, origin.y + size.y))
	for y in range(origin.y, origin.y + size.y):
		candidates.append(Vector2i(origin.x - 1, y))
		candidates.append(Vector2i(origin.x + size.x, y))
	for tile in candidates:
		if map.is_walkable_tile(tile.x, tile.y) and reachable.has(tile):
			return tile
	return Vector2i(-1, -1)


func _find_site_near(map: WWWorldMap, target: Vector2, size: Vector2i, reachable: Dictionary = {}) -> Vector2i:
	var base := Vector2i(
		int(round(target.x - float(size.x) * 0.5)),
		int(round(target.y - float(size.y) * 0.5))
	)
	for radius in range(0, 30):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if radius > 0 and maxi(absi(ox), absi(oy)) != radius:
					continue
				var x := base.x + ox
				var y := base.y + oy
				if x < 2 or y < 2 or x + size.x >= map.size.x - 1 or y + size.y >= map.size.y - 1:
					continue
				var free := true
				for sy in size.y:
					for sx in size.x:
						var tile := Vector2i(x + sx, y + sy)
						if not map.is_walkable_tile(tile.x, tile.y) or map.has_resource(tile):
							free = false
							break
					if not free:
						break
				if free:
					return Vector2i(x, y)
	return Vector2i(-1, -1)
