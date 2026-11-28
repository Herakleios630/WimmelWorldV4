class_name WWWorldMap
extends RefCounted

## Data-only world grid. One cell is 1m x 1m. The map knows nothing about
## rendering or nodes; it stores terrain, height, moisture, walkability and
## resource nodes, plus a list of buildings.

const ROAD_WEAR_THRESHOLD := 40.0

var size := Vector2i.ZERO
var seed_value: int = 0
var biomes := PackedByteArray()
var heights := PackedFloat32Array()
var moisture := PackedFloat32Array()
var walkable := PackedByteArray()
var wear := PackedFloat32Array()
var roads := PackedByteArray()
var road_kind := PackedByteArray()
var resources: Dictionary = {}
var buildings: Array = []
var settlements: Array = []
var spawn_points: Array = []
var buildings_dirty := false
var buildings_version := 0
var road_version := 0
var path_version := 0
var resources_version := 0
var road_dirty: Dictionary = {}
var path_dirty: Dictionary = {}
var resources_by_type: Dictionary = {}
var building_tiles: Dictionary = {}


func setup(p_size: Vector2i) -> void:
	size = p_size
	var count := size.x * size.y
	biomes.resize(count)
	heights.resize(count)
	moisture.resize(count)
	walkable.resize(count)
	for i in count:
		walkable[i] = 1
	wear.resize(count)
	wear.fill(0.0)
	roads.resize(count)
	roads.fill(0)
	road_kind.resize(count)
	road_kind.fill(0)
	resources.clear()
	resources_version += 1
	resources_by_type.clear()
	buildings.clear()
	building_tiles.clear()
	settlements.clear()
	spawn_points.clear()
	buildings_dirty = false
	road_dirty.clear()
	path_dirty.clear()


func in_bounds(x: int, y: int) -> bool:
	return x >= 0 and y >= 0 and x < size.x and y < size.y


func index(x: int, y: int) -> int:
	return y * size.x + x


func get_biome(x: int, y: int) -> int:
	if not in_bounds(x, y):
		return WWBiomes.Type.WATER
	return int(biomes[index(x, y)])


func set_biome(x: int, y: int, biome: int) -> void:
	if in_bounds(x, y):
		biomes[index(x, y)] = biome


func get_height(x: int, y: int) -> float:
	if not in_bounds(x, y):
		return 0.0
	return heights[index(x, y)]


func set_height(x: int, y: int, value: float) -> void:
	if in_bounds(x, y):
		heights[index(x, y)] = value


func get_moisture(x: int, y: int) -> float:
	if not in_bounds(x, y):
		return 0.0
	return moisture[index(x, y)]


func set_moisture(x: int, y: int, value: float) -> void:
	if in_bounds(x, y):
		moisture[index(x, y)] = value


func is_walkable_tile(x: int, y: int) -> bool:
	return in_bounds(x, y) and walkable[index(x, y)] != 0


func set_walkable(x: int, y: int, value: bool) -> void:
	if not in_bounds(x, y):
		return
	var new_value := 1 if value else 0
	if walkable[index(x, y)] == new_value:
		return
	walkable[index(x, y)] = new_value
	path_version += 1
	path_dirty[Vector2i(x, y)] = new_value


func is_walkable_at(tile: Vector2i) -> bool:
	return is_walkable_tile(tile.x, tile.y)


func is_road(x: int, y: int) -> bool:
	return in_bounds(x, y) and roads[index(x, y)] != 0


## Marks a permanently built road (does not heal).
func set_road(x: int, y: int, value: bool) -> void:
	if not in_bounds(x, y):
		return
	var i := index(x, y)
	var old := roads[i]
	roads[i] = 1 if value else 0
	road_kind[i] = 1 if value else 0
	if old != roads[i]:
		road_version += 1
		path_version += 1
		road_dirty[Vector2i(x, y)] = roads[i]


func is_trodden_road(x: int, y: int) -> bool:
	return in_bounds(x, y) and road_kind[index(x, y)] == 2


## Decays foot traffic and removes unused trodden paths. Built roads are
## untouched. Returns the tiles whose trodden path disappeared.
func decay_wear(amount: float) -> Array:
	var removed := []
	for i in wear.size():
		if roads[i] != 0 and road_kind[i] == 1:
			continue
		if wear[i] <= 0.0:
			continue
		wear[i] = maxf(0.0, wear[i] - amount)
		if roads[i] != 0 and road_kind[i] == 2 and wear[i] < ROAD_WEAR_THRESHOLD * 0.5:
			roads[i] = 0
			road_kind[i] = 0
			var tile := Vector2i(i % size.x, i / size.x)
			removed.append(tile)
			road_dirty[tile] = 0
	if not removed.is_empty():
		road_version += 1
	return removed


func get_wear(x: int, y: int) -> float:
	if not in_bounds(x, y):
		return 0.0
	return wear[index(x, y)]


## Adds foot traffic to a tile. Returns true when a new trodden path forms.
func add_wear(x: int, y: int, amount: float) -> bool:
	if not in_bounds(x, y) or not is_walkable_tile(x, y):
		return false
	var i := index(x, y)
	if roads[i] != 0:
		return false
	wear[i] += amount
	if wear[i] >= ROAD_WEAR_THRESHOLD:
		roads[i] = 1
		road_kind[i] = 2
		road_version += 1
		road_dirty[Vector2i(x, y)] = 1
		return true
	return false


func get_travel_cost(x: int, y: int) -> float:
	if not in_bounds(x, y):
		return 99.0
	if is_road(x, y):
		return WWBiomes.ROAD_TRAVEL_COST
	return float(WWBiomes.get_def(get_biome(x, y)).get("travel_cost", 1.0))


func get_speed_factor(x: int, y: int) -> float:
	if not in_bounds(x, y):
		return 0.0
	if is_road(x, y):
		return WWBiomes.ROAD_SPEED_FACTOR
	return float(WWBiomes.get_def(get_biome(x, y)).get("speed_factor", 1.0))


func get_speed_factor_at(pos: Vector2) -> float:
	var tile := world_to_tile(pos)
	return get_speed_factor(tile.x, tile.y)


func has_resource(tile: Vector2i) -> bool:
	return resources.has(tile)


func get_resource(tile: Vector2i):
	return resources.get(tile, null)


func add_resource(tile: Vector2i, node: WWResourceNode) -> void:
	if is_walkable_tile(tile.x, tile.y):
		resources[tile] = node
		resources_version += 1
		if not resources_by_type.has(node.type):
			resources_by_type[node.type] = []
		resources_by_type[node.type].append(tile)


func add_settlement(settlement: WWSettlement) -> void:
	settlement.id = settlements.size()
	settlements.append(settlement)


func get_settlement(id: int) -> WWSettlement:
	if id < 0 or id >= settlements.size():
		return null
	return settlements[id]


func nearest_settlement(pos: Vector2) -> WWSettlement:
	var best: WWSettlement = null
	var best_distance := INF
	for settlement in settlements:
		var distance := pos.distance_squared_to(settlement.center)
		if distance < best_distance:
			best_distance = distance
			best = settlement
	return best


func add_building(building: WWBuilding) -> void:
	buildings.append(building)
	buildings_dirty = true
	buildings_version += 1
	for tile in building.get_footprint():
		if in_bounds(tile.x, tile.y):
			building_tiles[tile] = building
			if building.blocks_movement:
				walkable[index(tile.x, tile.y)] = 0
				path_version += 1
				path_dirty[tile] = 0
				if resources.has(tile):
					resources.erase(tile)
					resources_version += 1


func relocate_building(building: WWBuilding, new_origin: Vector2i) -> void:
	for tile in building.get_footprint():
		if building_tiles.get(tile) == building:
			building_tiles.erase(tile)
			if in_bounds(tile.x, tile.y):
				walkable[index(tile.x, tile.y)] = 1
				path_dirty[tile] = 1
				path_version += 1
	building.origin = new_origin
	building.entrance = Vector2i(-1, -1)
	for tile in building.get_footprint():
		if not in_bounds(tile.x, tile.y):
			continue
		building_tiles[tile] = building
		if building.blocks_movement:
			walkable[index(tile.x, tile.y)] = 0
			path_dirty[tile] = 0
			path_version += 1
			if resources.has(tile):
				resources.erase(tile)
				resources_version += 1
	buildings_dirty = true
	buildings_version += 1



func remove_building(building: WWBuilding) -> void:
	for tile in building.get_footprint():
		if building_tiles.get(tile) == building:
			building_tiles.erase(tile)
			if in_bounds(tile.x, tile.y):
				walkable[index(tile.x, tile.y)] = 1
				path_dirty[tile] = 1
				path_version += 1
	buildings.erase(building)
	buildings_dirty = true
	buildings_version += 1

func mark_buildings_dirty() -> void:
	buildings_dirty = true
	buildings_version += 1


func tile_center(tile: Vector2i) -> Vector2:
	return Vector2(float(tile.x) + 0.5, float(tile.y) + 0.5)


func world_to_tile(pos: Vector2) -> Vector2i:
	return Vector2i(floori(pos.x), floori(pos.y))


func get_state() -> Dictionary:
	var resource_state := {}
	for tile in resources:
		resource_state["%d,%d" % [tile.x, tile.y]] = resources[tile].get_state()
	var building_state := []
	for building in buildings:
		building_state.append(building.get_state())
	var spawn_state := []
	for tile in spawn_points:
		spawn_state.append([tile.x, tile.y])
	var wear_scaled := []
	for value in wear:
		wear_scaled.append(int(round(value * 1000.0)))

	return {
		"size": [size.x, size.y],
		"seed": str(seed_value),
		"biomes": Array(biomes),
		"walkable": Array(walkable),
		"wear": wear_scaled,
		"roads": Array(roads),
		"road_kind": Array(road_kind),
		"resources": resource_state,
		"buildings": building_state,
		"settlements": settlement_state(),
		"spawn_points": spawn_state,
	}


func settlement_state() -> Array:
	var state := []
	for settlement in settlements:
		state.append(settlement.get_state())
	return state


func set_state(state: Dictionary) -> void:
	var raw_size: Array = state.get("size", [size.x, size.y])
	var new_size := Vector2i(int(raw_size[0]), int(raw_size[1]))
	if new_size != size:
		setup(new_size)
	var count := size.x * size.y

	seed_value = int(state.get("seed", "0"))
	biomes = PackedByteArray(state.get("biomes", []))
	walkable = PackedByteArray(state.get("walkable", []))
	roads = PackedByteArray(state.get("roads", []))
	road_kind = PackedByteArray(state.get("road_kind", []))
	road_dirty.clear()
	path_dirty.clear()
	resources_by_type.clear()
	wear.resize(count)
	var scaled_wear: Array = state.get("wear", [])
	for i in count:
		if i < scaled_wear.size():
			wear[i] = float(scaled_wear[i]) / 1000.0
		else:
			wear[i] = 0.0

	heights.resize(count)
	moisture.resize(count)
	resources.clear()
	resources_version += 1
	var resource_state: Dictionary = state.get("resources", {})
	for key in resource_state:
		var parts: PackedStringArray = str(key).split(",")
		if parts.size() < 2:
			continue
		var tile := Vector2i(int(parts[0]), int(parts[1]))
		var node := WWResourceNode.new()
		node.set_state(resource_state[key])
		resources[tile] = node
		if not resources_by_type.has(node.type):
			resources_by_type[node.type] = []
		resources_by_type[node.type].append(tile)

	buildings.clear()
	building_tiles.clear()
	for raw in state.get("buildings", []):
		var building := WWBuilding.new()
		building.set_state(raw)
		buildings.append(building)
		for tile in building.get_footprint():
			if in_bounds(tile.x, tile.y):
				building_tiles[tile] = building

	settlements.clear()
	for raw in state.get("settlements", []):
		var settlement := WWSettlement.new()
		settlement.set_state(raw)
		settlements.append(settlement)

	spawn_points.clear()
	for raw in state.get("spawn_points", []):
		spawn_points.append(Vector2i(int(raw[0]), int(raw[1])))

	buildings_dirty = true


func rebuild_spawn_points() -> void:
	spawn_points.clear()
	for y in size.y:
		for x in size.x:
			if is_walkable_tile(x, y):
				var tile := Vector2i(x, y)
				if not resources.has(tile):
					spawn_points.append(tile)
