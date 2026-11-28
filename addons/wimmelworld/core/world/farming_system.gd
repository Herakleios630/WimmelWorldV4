class_name WWFarmingSystem
extends WWSystem

## Field crop growth. Fields are buildings; farmers harvest when ripe.

const GROW_INTERVAL_TICKS := 3600
const CROP_GROW_HOURS := 24
const EVENT_GROW := &"field_grow"

var map: WWWorldMap

var _accumulated := 0


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func on_start(world: WWWorldSim) -> void:
	world.schedule_event(world.clock.tick_index + GROW_INTERVAL_TICKS, EVENT_GROW, {})


func handled_event_kinds() -> Array:
	return [EVENT_GROW]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] != EVENT_GROW:
		return
	_grow_once()
	world.schedule_event(world.clock.tick_index + GROW_INTERVAL_TICKS, EVENT_GROW, {})


func tick(_world: WWWorldSim) -> void:
	_accumulated += 1
	if _accumulated < GROW_INTERVAL_TICKS:
		return
	_accumulated = 0
	_grow_once()


func _grow_once() -> void:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"field" or building.crop_ripe:
			continue
		building.crop_progress += 1.0
		if building.crop_progress >= float(CROP_GROW_HOURS):
			building.crop_progress = float(CROP_GROW_HOURS)
			building.crop_ripe = true


func get_state() -> Dictionary:
	return {"accumulated": _accumulated}


func set_state(state: Dictionary) -> void:
	_accumulated = int(state.get("accumulated", 0))
