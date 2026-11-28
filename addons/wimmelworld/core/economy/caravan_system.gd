class_name WWCaravanSystem
extends WWSystem

## Visible trade caravans between a city and its villages. Food moves from
## villages to the city market; wood and stone move from the city storage back
## to the villages. Caravans are dispatched in the background even during
## fast-forward, but rendered only when agents are visible.

const EVENT_CARAVAN := &"caravan_dispatch"
const EVENT_ARRIVAL := &"caravan_arrival"
const DISPATCH_INTERVAL := 12 * 3600
const CARAVAN_SPEED := 1.4
const MAX_CARAVANS := 24

var map: WWWorldMap
var pathfinder: WWPathfinder
var road_graph: WWRoadGraph
var faction_system = null
var caravans: Array = []
var _next_id := 1


func _init(p_map: WWWorldMap, p_pathfinder: WWPathfinder) -> void:
	map = p_map
	pathfinder = p_pathfinder
	road_graph = WWRoadGraph.new(map)


func on_start(world: WWWorldSim) -> void:
	world.schedule_event(world.clock.tick_index + 1800, EVENT_CARAVAN, {})


func handled_event_kinds() -> Array:
	return [EVENT_CARAVAN, EVENT_ARRIVAL]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] == EVENT_CARAVAN:
		dispatch(world)
		world.schedule_event(
			world.clock.tick_index + DISPATCH_INTERVAL, EVENT_CARAVAN, {}
		)
	elif event["kind"] == EVENT_ARRIVAL:
		_arrive(world, int(event["data"].get("id", -1)))


func dispatch(world: WWWorldSim) -> void:
	if caravans.size() >= MAX_CARAVANS:
		return
	for faction_id in [0, 1]:
		var city: WWSettlement = null
		var villages: Array = []
		for settlement in map.settlements:
			if settlement.faction_id != faction_id:
				continue
			if settlement.settlement_type == &"city":
				city = settlement
			elif settlement.settlement_type == &"village":
				villages.append(settlement)
		if city == null:
			continue
		var city_market := _find_building(city.id, &"market")
		var city_storage := _find_building(city.id, &"storage")
		for village in villages:
			var village_market := _find_building(village.id, &"market")
			var village_storage := _find_building(village.id, &"storage")
			if city_market >= 0 and village_market >= 0:
				_dispatch_good(
					world, village, city, village_market, city_market,
					WWGoods.FOOD, 24
				)
			if city_storage >= 0 and village_storage >= 0:
				for good in [WWGoods.WOOD, WWGoods.STONE]:
					if map.buildings[city_storage].get_stock(good) < 8:
						continue
					_dispatch_good(
						world, city, village, city_storage, village_storage,
						good, 16
					)
					break
	_dispatch_foreign_trade(world)


func _dispatch_foreign_trade(world: WWWorldSim) -> void:
	if faction_system == null:
		return
	var cities := {}
	for settlement in map.settlements:
		if settlement.settlement_type == &"city":
			cities[settlement.faction_id] = settlement
	for a in [0, 1]:
		for b in [0, 1]:
			if a >= b:
				continue
			if not cities.has(a) or not cities.has(b):
				continue
			var relation: StringName = faction_system.get_relation(a, b)
			if relation != &"trade" and relation != &"alliance":
				continue
			var city_a: WWSettlement = cities[a]
			var city_b: WWSettlement = cities[b]
			var market_a := _find_building(city_a.id, &"market")
			var market_b := _find_building(city_b.id, &"market")
			if market_a >= 0 and market_b >= 0:
				_dispatch_good(
					world, city_a, city_b, market_a, market_b,
					WWGoods.FOOD, 20, true
				)
			var storage_a := _find_building(city_a.id, &"storage")
			var storage_b := _find_building(city_b.id, &"storage")
			if storage_a >= 0 and storage_b >= 0:
				for good in [WWGoods.WOOD, WWGoods.STONE]:
					if map.buildings[storage_a].get_stock(good) < 8:
						continue
					_dispatch_good(
						world, city_a, city_b, storage_a, storage_b,
						good, 16, true
					)
					break


func _dispatch_good(
	world: WWWorldSim,
	from_settlement: WWSettlement,
	to_settlement: WWSettlement,
	from_building: int,
	to_building: int,
	good: StringName,
	max_amount: int,
	foreign: bool = false
) -> bool:
	if caravans.size() >= MAX_CARAVANS:
		return false
	var source: WWBuilding = map.buildings[from_building]
	var amount := mini(max_amount, source.get_stock(good))
	if amount < 4:
		return false
	var source_pos := _building_position(from_building)
	var target_pos := _building_position(to_building)
	var previous_context: StringName = pathfinder.debug_context
	pathfinder.debug_context = &"caravan:route"
	var route := road_graph.find_route(source_pos, target_pos, pathfinder)
	pathfinder.debug_context = previous_context
	if route.size() < 2:
		return false
	var distance := 0.0
	for i in range(route.size() - 1):
		distance += route[i].distance_to(route[i + 1])
	var now := world.clock.tick_index
	var duration := maxi(30, int(ceil(distance / CARAVAN_SPEED)))
	source.take_stock(good, amount)
	var caravan := WWTradeCaravan.new()
	caravan.id = _next_id
	_next_id += 1
	caravan.from_settlement = from_settlement.id
	caravan.to_settlement = to_settlement.id
	caravan.from_building = from_building
	caravan.to_building = to_building
	caravan.good = good
	caravan.amount = amount
	caravan.foreign = foreign
	caravan.path = route
	caravan.start_time = now
	caravan.end_time = now + duration
	caravan.position = source_pos
	caravans.append(caravan)
	world.events.emit_event(&"caravan_departed", {
		"from": caravan.from_settlement,
		"to": caravan.to_settlement,
		"good": String(caravan.good),
		"amount": caravan.amount,
		"foreign": caravan.foreign,
	})
	world.schedule_event(caravan.end_time, EVENT_ARRIVAL, {"id": caravan.id})
	return true


func _arrive(world: WWWorldSim, id: int) -> void:
	for i in range(caravans.size() - 1, -1, -1):
		var caravan: WWTradeCaravan = caravans[i]
		if caravan.id != id:
			continue
		if caravan.to_building >= 0 and caravan.to_building < map.buildings.size():
			map.buildings[caravan.to_building].add_stock(
				caravan.good, caravan.amount
			)
		world.events.emit_event(&"caravan_arrived", {
			"from": caravan.from_settlement,
			"to": caravan.to_settlement,
			"good": String(caravan.good),
			"amount": caravan.amount,
		})
		caravans.remove_at(i)
		return


func _find_building(settlement_id: int, type: StringName) -> int:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.settlement_id == settlement_id and building.type == type:
			return i
	return -1


func _building_position(index: int) -> Vector2:
	var building: WWBuilding = map.buildings[index]
	var tile := building.entrance
	if tile.x < 0:
		tile = building.origin + building.size / 2
	return map.tile_center(tile)


func get_state() -> Dictionary:
	var units := []
	for caravan in caravans:
		units.append(caravan.get_state())
	return {"caravans": units, "next_id": _next_id}


func set_state(state: Dictionary) -> void:
	caravans.clear()
	for raw in state.get("caravans", []):
		var caravan := WWTradeCaravan.new()
		caravan.set_state(raw)
		caravans.append(caravan)
	_next_id = int(state.get("next_id", 1))
