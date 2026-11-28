class_name WWFortificationsNode
extends WWWorldGenNode

## Cities receive an enclosing wall with gates. Villages receive a watchtower
## instead of random wall pieces. Gates are walkable structures; walls block.

const CITY_WALL_RADIUS := 17
const CITY_WALL_HEALTH := 18.0
const GATE_HEALTH := 30.0


func get_type_id() -> StringName:
	return &"fortifications"


func apply(map: WWWorldMap, _ctx: Dictionary) -> void:
	if map.size.x < 32 or map.size.y < 32:
		return
	if bool(params.get("from_settlements", false)):
		for settlement in map.settlements:
			if settlement.faction_id >= 2:
				continue
			if settlement.settlement_type == &"city":
				_add_city_defenses(map, settlement)
			elif settlement.settlement_type == &"village":
				_add_watchtower(map, settlement.center)
		return
	var center: Vector2
	if params.has("center"):
		center = params["center"]
	else:
		center = _house_center(map)
	var role := StringName(params.get("role", "city"))
	if role == &"camp":
		return
	if role == &"village":
		_add_watchtower(map, center)
		return
	var settlement := map.nearest_settlement(center)
	if settlement != null:
		_add_city_defenses(map, settlement)
	else:
		_add_city_defenses_at(map, center, Rect2i())


func _add_watchtower(map: WWWorldMap, center: Vector2) -> void:
	var site := _find_site_near(map, center, Vector2i(2, 2))
	if site.x < 0:
		return
	var tower := WWBuilding.new(
		&"watchtower", site, Vector2i(2, 2), Color(0.42, 0.40, 0.38), 0
	)
	tower.structure = true
	tower.max_health = 30.0
	tower.health = 30.0
	map.add_building(tower)


func _add_city_defenses(map: WWWorldMap, settlement: WWSettlement) -> void:
	_add_city_defenses_at(map, settlement.center, _city_bounds(map, settlement))


func _add_city_defenses_at(map: WWWorldMap, center: Vector2, bounds: Rect2i) -> void:
	var keep_site := _find_site_near(map, center, Vector2i(3, 3))
	if keep_site.x >= 0:
		var keep := WWBuilding.new(
			&"keep", keep_site, Vector2i(3, 3), Color(0.36, 0.36, 0.40), 0
		)
		keep.structure = true
		keep.max_health = 40.0
		keep.health = 40.0
		map.add_building(keep)

	if bounds.size.x <= 0 or bounds.size.y <= 0:
		var center_tile := Vector2i(center)
		bounds = Rect2i(
			center_tile - Vector2i(CITY_WALL_RADIUS, CITY_WALL_RADIUS),
			Vector2i(CITY_WALL_RADIUS * 2 + 1, CITY_WALL_RADIUS * 2 + 1)
		)
	var left := bounds.position.x
	var top := bounds.position.y
	var right := bounds.end.x - 1
	var bottom := bounds.end.y - 1
	var center_tile := Vector2i(center)
	var gates := {}
	var requests := [
		[Vector2i(center_tile.x, top), true],
		[Vector2i(center_tile.x, bottom), true],
		[Vector2i(left, center_tile.y), false],
		[Vector2i(right, center_tile.y), false],
	]
	for request in requests:
		var gate := _find_gate_tile(map, request[0], bool(request[1]))
		if (
			gate.x >= 0
			and map.in_bounds(gate.x, gate.y)
			and map.is_walkable_tile(gate.x, gate.y)
		):
			gates[gate] = true
	var wall_tiles := {}
	for x in range(left, right + 1):
		wall_tiles[Vector2i(x, top)] = true
		wall_tiles[Vector2i(x, bottom)] = true
	for y in range(top + 1, bottom):
		wall_tiles[Vector2i(left, y)] = true
		wall_tiles[Vector2i(right, y)] = true
	for tile in wall_tiles:
		if map.is_road(tile.x, tile.y):
			gates[tile] = true
	var ordered_gates: Array = gates.keys()
	ordered_gates.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		return a.y < b.y or (a.y == b.y and a.x < b.x)
	)
	var separated_gates := {}
	for tile in ordered_gates:
		var too_close := false
		for other in separated_gates:
			if maxi(absi(tile.x - other.x), absi(tile.y - other.y)) <= 1:
				too_close = true
				break
		if not too_close:
			separated_gates[tile] = true
	gates = separated_gates
	for tile in wall_tiles:
		if gates.has(tile):
			continue
		if not map.in_bounds(tile.x, tile.y):
			continue
		if not map.is_walkable_tile(tile.x, tile.y):
			continue
		if map.building_tiles.has(tile):
			continue
		var wall := WWBuilding.new(
			&"wall", tile, Vector2i.ONE, Color(0.48, 0.47, 0.45), 0
		)
		wall.structure = true
		wall.max_health = CITY_WALL_HEALTH
		wall.health = CITY_WALL_HEALTH
		map.add_building(wall)

	for tile in gates:
		if not map.in_bounds(tile.x, tile.y):
			continue
		map.set_walkable(tile.x, tile.y, true)
		map.resources.erase(tile)
		var gate := WWBuilding.new(
			&"gate", tile, Vector2i.ONE, Color(0.62, 0.55, 0.38), 0
		)
		gate.structure = true
		gate.max_health = GATE_HEALTH
		gate.health = GATE_HEALTH
		gate.blocks_movement = false
		map.add_building(gate)
	_connect_gate_roads(map, gates)


func _connect_gate_roads(map: WWWorldMap, gates: Dictionary) -> void:
	for gate_value in gates:
		var gate: Vector2i = gate_value
		map.set_road(gate.x, gate.y, true)
		for radius in range(1, 4):
			for oy in range(-radius, radius + 1):
				for ox in range(-radius, radius + 1):
					if absi(ox) != radius and absi(oy) != radius:
						continue
					var tile := gate + Vector2i(ox, oy)
					if map.is_road(tile.x, tile.y):
						_draw_road_line(map, gate, tile)


func _draw_road_line(map: WWWorldMap, from: Vector2i, to: Vector2i) -> void:
	var steps := maxi(absi(to.x - from.x), absi(to.y - from.y))
	for i in steps + 1:
		var ratio := float(i) / float(maxi(1, steps))
		var tile: Vector2i = Vector2i(
			int(round(lerpf(float(from.x), float(to.x), ratio))),
			int(round(lerpf(float(from.y), float(to.y), ratio)))
		)
		if map.is_walkable_tile(tile.x, tile.y):
			map.set_road(tile.x, tile.y, true)


func _city_bounds(map: WWWorldMap, settlement: WWSettlement) -> Rect2i:
	var min_x := int(settlement.center.x) - CITY_WALL_RADIUS
	var max_x := int(settlement.center.x) + CITY_WALL_RADIUS
	var min_y := int(settlement.center.y) - CITY_WALL_RADIUS
	var max_y := int(settlement.center.y) + CITY_WALL_RADIUS
	for building in map.buildings:
		if building.structure:
			continue
		var owner := map.nearest_settlement(
			Vector2(building.origin) + Vector2(building.size) * 0.5
		)
		if owner == null or owner.id != settlement.id:
			continue
		min_x = mini(min_x, building.origin.x)
		max_x = maxi(max_x, building.origin.x + building.size.x)
		min_y = mini(min_y, building.origin.y)
		max_y = maxi(max_y, building.origin.y + building.size.y)
	min_x = clampi(min_x - 2, 2, map.size.x - 3)
	max_x = clampi(max_x + 2, min_x + 2, map.size.x - 2)
	min_y = clampi(min_y - 2, 2, map.size.y - 3)
	max_y = clampi(max_y + 2, min_y + 2, map.size.y - 2)
	return Rect2i(min_x, min_y, max_x - min_x + 1, max_y - min_y + 1)


func _find_gate_tile(map: WWWorldMap, start: Vector2i, horizontal: bool) -> Vector2i:
	for offset in range(0, 10):
		for sign in ([1] if offset == 0 else [-1, 1]):
			var tile := start
			if horizontal:
				tile.x += offset * sign
			else:
				tile.y += offset * sign
			if map.in_bounds(tile.x, tile.y) and map.is_walkable_tile(tile.x, tile.y):
				return tile
	return Vector2i(-1, -1)


func _house_center(map: WWWorldMap) -> Vector2:
	var sum := Vector2.ZERO
	var count := 0
	for building in map.buildings:
		if building.type != &"house":
			continue
		sum += Vector2(building.origin) + Vector2(building.size) * 0.5
		count += 1
	if count == 0:
		return Vector2(map.size) * 0.5
	return sum / float(count)


func _find_site_near(map: WWWorldMap, target: Vector2, size: Vector2i) -> Vector2i:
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
