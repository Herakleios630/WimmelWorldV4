class_name WWWorldGenConfig
extends RefCounted

## Data describing a world. `build_pipeline()` produces the node graph;
## `node_overrides` lets callers replace it entirely.

var seed_value: int = 0
var size := Vector2i(128, 96)
var water_level: float = 0.42
var continent: bool = true
var building_count: int = 6
var two_settlements: bool = false
var settlement_count: int = 0
var workplaces_per_settlement: int = 1
var village_workplaces_per_settlement: int = 1
var house_capacity_multiplier: float = 1.0
var village_building_fraction: float = 0.5
var job_slots_multiplier: float = 1.0
var extra_villages_per_faction: int = 0
var faction_settlement_spread: float = 0.0
var use_faction_templates: bool = false
var include_optional_factions: bool = true
var ork_camp: bool = false
var node_overrides: Array = []


func _init(p_seed: int = 0, p_size: Vector2i = Vector2i(128, 96)) -> void:
	seed_value = p_seed
	size = p_size


func build_pipeline() -> Array:
	if not node_overrides.is_empty():
		return node_overrides

	var pipeline := [
		{
			"type": "height",
			"params": {
				"frequency": 0.018,
				"octaves": 4,
				"continent": continent,
			},
		},
		{"type": "moisture", "params": {"frequency": 0.026}},
		{"type": "biome", "params": {"water_level": water_level}},
		{"type": "resource_scatter", "params": {}},
	]

	var settlements := settlement_count
	if settlements <= 0 and two_settlements:
		settlements = 2
	if settlements >= 2 and not use_faction_templates:
		var centers := _settlement_centers(settlements)
		var roles := _settlement_roles(settlements)
		var specialties := _settlement_specialties(settlements)
		var settlement_factions := []
		for center in centers:
			settlement_factions.append(
				0 if center.x < float(size.x) * 0.5 else 1
			)
		if ork_camp:
			centers.append(Vector2(float(size.x) * 0.5, float(size.y) * 0.68))
			roles.append(&"camp")
			specialties.append(&"spore")
			settlement_factions.append(3)
		pipeline.append({
			"type": "settlements",
			"params": {
				"centers": centers,
				"roles": roles,
				"specialties": specialties,
				"factions": settlement_factions,
			},
		})
		for i in centers.size():
			var center: Vector2 = centers[i]
			var is_city: bool = StringName(roles[i]) == &"city"
			var count := building_count
			if not is_city:
				count = maxi(3, int(round(float(building_count) * village_building_fraction)))
			pipeline.append({
				"type": "buildings",
				"params": {
					"count": count,
					"center": center,
					"radius": 20.0 if is_city else 17.0,
					"capacity_multiplier": house_capacity_multiplier,
				},
			})
		for i in centers.size():
			var center: Vector2 = centers[i]
			var is_city: bool = StringName(roles[i]) == &"city"
			var sets := workplaces_per_settlement if is_city else village_workplaces_per_settlement
			for copy in maxi(1, sets):
				var offset := _workplace_offset(copy)
				pipeline.append({
					"type": "workplaces",
					"params": {
						"center": center + offset,
						"role": roles[i],
						"specialty": specialties[i],
						"job_slots_multiplier": job_slots_multiplier,
					},
				})
	elif not use_faction_templates:
		pipeline.append({"type": "buildings", "params": {"count": building_count}})
		pipeline.append({"type": "workplaces", "params": {}})

	if use_faction_templates:
		var plan := _faction_settlement_plan()
		_append_settlement_pipeline(pipeline, plan)

	pipeline.append({"type": "roads", "params": {}})
	pipeline.append({"type": "fortifications", "params": {"from_settlements": true}})
	return pipeline


func _append_settlement_pipeline(pipeline: Array, plan: Dictionary) -> void:
	var centers: Array = plan.get("centers", [])
	if centers.is_empty():
		return
	pipeline.append({
		"type": "settlements",
		"params": {
			"centers": centers,
			"roles": plan["roles"],
			"specialties": plan["specialties"],
			"factions": plan["factions"],
		},
	})
	for i in centers.size():
		var center: Vector2 = centers[i]
		var role := StringName(plan["roles"][i])
		var is_city := role == &"city"
		var count := building_count
		if not is_city:
			count = maxi(3, int(round(float(building_count) * village_building_fraction)))
		pipeline.append({
			"type": "buildings",
			"params": {
				"count": count,
				"center": center,
				"radius": 20.0 if is_city else 17.0,
				"capacity_multiplier": house_capacity_multiplier,
			},
		})
	for i in centers.size():
		var center: Vector2 = centers[i]
		var role := StringName(plan["roles"][i])
		var is_city := role == &"city"
		var sets := workplaces_per_settlement if is_city else village_workplaces_per_settlement
		for copy in maxi(1, sets):
			var offset := _workplace_offset(copy)
			pipeline.append({
				"type": "workplaces",
				"params": {
					"center": center + offset,
					"role": role,
					"specialty": plan["specialties"][i],
					"job_slots_multiplier": job_slots_multiplier,
				},
			})

func _faction_settlement_plan() -> Dictionary:
	var centers := []
	var roles := []
	var specialties := []
	var factions := []
	var definitions := WWDataCatalog.get_factions()
	for definition in definitions:
		if bool(definition.get("optional", false)) and not include_optional_factions:
			continue
		var settlement_data: Dictionary = definition.get("settlements", {})
		var city_count := int(settlement_data.get("city_count", 0))
		var village_count := int(settlement_data.get("village_count", 0))
		var camp_count := int(settlement_data.get("camp_count", 0))
		if village_count > 0:
			village_count += maxi(0, extra_villages_per_faction)
		var total := city_count + village_count + camp_count
		if total <= 0:
			continue
		var faction_id := int(definition.get("order", factions.size()))
		var side := .28 if faction_id == 0 else (.72 if faction_id == 1 else .5)
		var faction_roles := []
		for row in total:
			faction_roles.append(&"village")
		if camp_count > 0:
			faction_roles[0] = &"camp"
		if city_count > 0:
			var start := maxi(0, (total - city_count) / 2)
			for j in city_count:
				if start + j < faction_roles.size():
					faction_roles[start + j] = &"city"
		var village_specialties: Array = settlement_data.get(
			"village_specialties", ["farm", "wood", "stone", "gather", "hunt"]
		)
		var village_index := 0
		var spread := faction_settlement_spread if total > 1 else 0.0
		for row in total:
			var y_factor: float
			if camp_count > 0 and total == 1:
				y_factor = .68
			else:
				y_factor = lerpf(
					.18, .82, float(row + 1) / float(total + 1)
				)
			var column_offset := -spread if row % 2 == 0 else spread
			centers.append(Vector2(
				float(size.x) * (side + column_offset), float(size.y) * y_factor
			))
			var role: StringName = faction_roles[row]
			roles.append(role)
			if role == &"city":
				specialties.append(&"services")
			elif role == &"camp":
				specialties.append(&"spore")
			else:
				var specialty: StringName = &"farm"
				if not village_specialties.is_empty():
					specialty = StringName(
						village_specialties[village_index % village_specialties.size()]
					)
				specialties.append(specialty)
				village_index += 1
			factions.append(faction_id)
	return {
		"centers": centers,
		"roles": roles,
		"specialties": specialties,
		"factions": factions,
	}


func _settlement_centers(count: int) -> Array:
	var centers := []
	var rows := ceili(float(count) / 2.0)
	for i in count:
		var column := i % 2
		var row := i >> 1
		var x_factor := 0.28 if column == 0 else 0.72
		var y_factor := float(row + 1) / float(rows + 1)
		centers.append(Vector2(float(size.x) * x_factor, float(size.y) * y_factor))
	return centers


func _settlement_roles(count: int) -> Array:
	var roles := []
	var rows := ceili(float(count) / 2.0)
	var city_row := rows / 2
	for i in count:
		var row := i >> 1
		roles.append(&"city" if row == city_row else &"village")
	return roles


func _settlement_specialties(count: int) -> Array:
	var specialties := []
	var roles := _settlement_roles(count)
	var village_specialties := [&"farm", &"wood", &"stone", &"gather", &"hunt"]
	var index := {0: 0, 1: 0}
	for i in count:
		if roles[i] == &"city":
			specialties.append(&"services")
			continue
		var faction_id := 0 if i % 2 == 0 else 1
		var next := int(index[faction_id]) % village_specialties.size()
		specialties.append(village_specialties[next])
		index[faction_id] = int(index[faction_id]) + 1
	return specialties


func _workplace_offset(copy: int) -> Vector2:
	match copy:
		1:
			return Vector2(11.0, 7.0)
		2:
			return Vector2(-11.0, 7.0)
		3:
			return Vector2(11.0, -7.0)
		4:
			return Vector2(-11.0, -7.0)
		_:
			return Vector2.ZERO
