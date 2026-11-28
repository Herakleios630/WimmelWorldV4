class_name WWSettlementsNode
extends WWWorldGenNode

## Creates the named city/village records before buildings are placed. The
## generator later associates buildings and local POIs with these settlements.

func get_type_id() -> StringName:
	return &"settlements"


func apply(map: WWWorldMap, _ctx: Dictionary) -> void:
	var centers: Array = params.get("centers", [])
	var roles: Array = params.get("roles", [])
	var specialties: Array = params.get("specialties", [])
	var faction_override: Array = params.get("factions", [])
	var names := {0: "Aurora", 1: "Dornwald", 3: "Ork-Waaagh"}
	var counters := {0: 0, 1: 0, 3: 0}
	for i in centers.size():
		var center := _resolve_land_center(map, centers[i])
		var role := StringName(roles[i]) if i < roles.size() else &"village"
		var faction_id := (
			int(faction_override[i])
			if i < faction_override.size()
			else (0 if center.x < float(map.size.x) * 0.5 else 1)
		)
		var settlement := WWSettlement.new()
		settlement.center = center
		settlement.settlement_type = role
		settlement.specialty = (
			StringName(specialties[i])
			if i < specialties.size()
			else (&"services" if role == &"city" else &"none")
		)
		settlement.faction_id = faction_id
		settlement.radius = 18.0 if role == &"city" else 12.0
		var faction_name: String = names.get(faction_id, "Fremde")
		if faction_id >= 3:
			settlement.name = "%s Lager" % faction_name
			_add_spore_bed(map, center)
		elif role == &"city":
			settlement.name = "%s Stadt" % faction_name
		else:
			counters[faction_id] = int(counters[faction_id]) + 1
			settlement.name = "%s Dorf %d" % [faction_name, counters[faction_id]]
		map.add_settlement(settlement)

	var cities := {0: -1, 1: -1}
	for settlement in map.settlements:
		if settlement.settlement_type == &"city":
			cities[settlement.faction_id] = settlement.id
	for settlement in map.settlements:
		if settlement.settlement_type != &"village":
			continue
		var city_id: int = cities[settlement.faction_id]
		if city_id < 0:
			continue
		settlement.links.append(city_id)
		var city: WWSettlement = map.get_settlement(city_id)
		if city != null:
			city.links.append(settlement.id)


func _resolve_land_center(map: WWWorldMap, center: Vector2) -> Vector2:
	var tile := Vector2i(center)
	for required in [12, 9, 6, 3]:
		if _has_land_room(map, tile, required):
			return map.tile_center(tile)
	for radius in range(1, 80):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if absi(ox) != radius and absi(oy) != radius:
					continue
				var candidate := tile + Vector2i(ox, oy)
				for required in [12, 9, 6, 3]:
					if _has_land_room(map, candidate, required):
						return map.tile_center(candidate)
	return center


func _has_land_room(map: WWWorldMap, origin: Vector2i, radius: int) -> bool:
	for oy in range(-radius, radius + 1):
		for ox in range(-radius, radius + 1):
			if not map.is_walkable_tile(origin.x + ox, origin.y + oy):
				return false
	return true


func _add_spore_bed(map: WWWorldMap, center: Vector2) -> void:
	var start := Vector2i(center) - Vector2i(2, 2)
	for radius in range(0, 6):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				var site := start + Vector2i(ox, oy)
				var free := true
				for y in 2:
					for x in 2:
						if not map.is_walkable_tile(site.x + x, site.y + y):
							free = false
							break
					if not free:
						break
				if not free:
					continue
				var bed := WWBuilding.new(
					&"spore_bed", site, Vector2i(2, 2), Color(0.42, 0.65, 0.30), 0
				)
				bed.max_health = 8.0
				bed.health = 8.0
				map.add_building(bed)
				return
