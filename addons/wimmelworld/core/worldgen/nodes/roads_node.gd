class_name WWRoadsNode
extends WWWorldGenNode

## Connects buildings to a central anchor with simple dirt roads. This is the
## "built" half of the road system. Trodden paths can later emerge at runtime
## from repeated use on top of the same road flag.

func get_type_id() -> StringName:
	return &"roads"


func apply(map: WWWorldMap, _ctx: Dictionary) -> void:
	if map.buildings.is_empty():
		return
	var anchor := _find_anchor(map)
	if anchor.x < 0:
		return

	var pathfinder := WWPathfinder.new(map)
	var settlement_anchors := {}
	for settlement in map.settlements:
		settlement_anchors[settlement.id] = _nearest_walkable(map, settlement.center)
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"house":
			continue
		var entrance := _find_entrance(map, building)
		if entrance.x < 0:
			continue
		var target := anchor
		if not map.settlements.is_empty():
			var settlement := map.nearest_settlement(
				Vector2(building.origin) + Vector2(building.size) * 0.5
			)
			if settlement != null:
				target = settlement_anchors.get(settlement.id, anchor)
		if target.x < 0 or not map.is_walkable_tile(target.x, target.y):
			target = anchor
		_draw_direct_road(map, pathfinder, entrance, target)

	_connect_settlement_roads(map, pathfinder, settlement_anchors)
	_connect_house_stubs(map, pathfinder)


func _connect_settlement_roads(
	map: WWWorldMap, pathfinder: WWPathfinder, anchors: Dictionary
) -> void:
	for city in map.settlements:
		if city.settlement_type != &"city":
			continue
		var city_tile: Vector2i = anchors.get(city.id, Vector2i(-1, -1))
		if city_tile.x < 0:
			continue
		for village in map.settlements:
			if (
				village.settlement_type != &"village"
				or village.faction_id != city.faction_id
			):
				continue
			var village_tile: Vector2i = anchors.get(village.id, Vector2i(-1, -1))
			if village_tile.x < 0:
				continue
			_draw_direct_road(map, pathfinder, village_tile, city_tile)


func _connect_house_stubs(map: WWWorldMap, pathfinder: WWPathfinder) -> void:
	for building in map.buildings:
		if building.type != &"house":
			continue
		var entrance: Vector2i = building.entrance
		if entrance.x < 0:
			entrance = _find_entrance(map, building)
		if entrance.x < 0:
			continue
		var road := _nearest_road(map, entrance, 12)
		if road.x >= 0:
			_draw_direct_road(map, pathfinder, entrance, road)


func _nearest_road(map: WWWorldMap, origin: Vector2i, max_radius: int) -> Vector2i:
	for radius in range(1, max_radius + 1):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if absi(ox) != radius and absi(oy) != radius:
					continue
				var tile := origin + Vector2i(ox, oy)
				if map.is_road(tile.x, tile.y):
					return tile
	return Vector2i(-1, -1)


func _draw_direct_road(
	map: WWWorldMap,
	pathfinder: WWPathfinder,
	from_tile: Vector2i,
	to_tile: Vector2i
) -> void:
	var steps := maxi(absi(to_tile.x - from_tile.x), absi(to_tile.y - from_tile.y))
	for i in steps + 1:
		var t := float(i) / float(maxi(1, steps))
		var tile := Vector2i(
			int(round(lerpf(float(from_tile.x), float(to_tile.x), t))),
			int(round(lerpf(float(from_tile.y), float(to_tile.y), t)))
		)
		if not map.is_walkable_tile(tile.x, tile.y):
			continue
		map.set_road(tile.x, tile.y, true)
		pathfinder.update_tile(tile)


func _find_anchor(map: WWWorldMap) -> Vector2i:
	var sum := Vector2.ZERO
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		sum += Vector2(building.origin) + Vector2(building.size) * 0.5
	var centroid := sum / float(map.buildings.size())
	return _nearest_walkable(map, centroid)


func _find_entrance(map: WWWorldMap, building: WWBuilding) -> Vector2i:
	var candidates: Array = []
	for x in range(building.origin.x - 1, building.origin.x + building.size.x + 1):
		candidates.append(Vector2i(x, building.origin.y - 1))
		candidates.append(Vector2i(x, building.origin.y + building.size.y))
	for y in range(building.origin.y, building.origin.y + building.size.y):
		candidates.append(Vector2i(building.origin.x - 1, y))
		candidates.append(Vector2i(building.origin.x + building.size.x, y))
	for i in candidates.size():
		var tile: Vector2i = candidates[i]
		if map.is_walkable_tile(tile.x, tile.y):
			return tile
	return Vector2i(-1, -1)


func _nearest_walkable(map: WWWorldMap, target: Vector2) -> Vector2i:
	var base := Vector2i(target)
	if map.is_walkable_tile(base.x, base.y):
		return base
	for radius in range(1, 64):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if absi(ox) != radius and absi(oy) != radius:
					continue
				var tile := base + Vector2i(ox, oy)
				if map.is_walkable_tile(tile.x, tile.y):
					return tile
	return Vector2i(-1, -1)
