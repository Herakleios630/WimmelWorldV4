class_name WWSettlement
extends RefCounted

## A named settlement. Cities are larger and own more workplaces; villages
## feed the city. Buildings and beings reference settlement ids so wandering
## can stay local instead of picking random tiles across the whole continent.

var id := -1
var name := "Siedlung"
var settlement_type := &"village"
var specialty := &"none"
var center := Vector2.ZERO
var radius := 12.0
var faction_id := 0
var building_ids: Array = []
var structure_ids: Array = []
var poi_tiles: Array = []
var links: Array = []


func contains_pos(pos: Vector2) -> bool:
	return center.distance_to(pos) <= radius


func get_state() -> Dictionary:
	var buildings := []
	for index in building_ids:
		buildings.append(int(index))
	var structures := []
	for index in structure_ids:
		structures.append(int(index))
	var points := []
	for tile in poi_tiles:
		points.append([tile.x, tile.y])
	var linked := []
	for linked_id in links:
		linked.append(int(linked_id))
	return {
		"id": id,
		"name": name,
		"type": String(settlement_type),
		"specialty": String(specialty),
		"center": [center.x, center.y],
		"radius": radius,
		"faction_id": faction_id,
		"buildings": buildings,
		"structures": structures,
		"pois": points,
		"links": linked,
	}


func set_state(state: Dictionary) -> void:
	id = int(state.get("id", -1))
	name = str(state.get("name", "Siedlung"))
	settlement_type = StringName(state.get("type", "village"))
	specialty = StringName(state.get("specialty", "none"))
	var center_raw: Array = state.get("center", [0.0, 0.0])
	center = Vector2(float(center_raw[0]), float(center_raw[1]))
	radius = float(state.get("radius", 12.0))
	faction_id = int(state.get("faction_id", 0))
	building_ids.clear()
	for index in state.get("buildings", []):
		building_ids.append(int(index))
	structure_ids.clear()
	for index in state.get("structures", []):
		structure_ids.append(int(index))
	poi_tiles.clear()
	for raw in state.get("pois", []):
		poi_tiles.append(Vector2i(int(raw[0]), int(raw[1])))
	links.clear()
	for linked_id in state.get("links", []):
		links.append(int(linked_id))
