class_name WWRoadSystem
extends WWSystem

## Heals unused trodden paths once per simulated hour. Built roads are
## permanent and never decay.

const DECAY_INTERVAL_TICKS := 3600
const DECAY_AMOUNT := 0.5
const EVENT_DECAY := &"road_decay"

var map: WWWorldMap
var pathfinder: WWPathfinder

var _accumulated := 0


func _init(p_map: WWWorldMap, p_pathfinder: WWPathfinder) -> void:
	map = p_map
	pathfinder = p_pathfinder


func on_start(world: WWWorldSim) -> void:
	world.schedule_event(world.clock.tick_index + DECAY_INTERVAL_TICKS, EVENT_DECAY, {})


func handled_event_kinds() -> Array:
	return [EVENT_DECAY]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] != EVENT_DECAY:
		return
	_decay_once(world)
	world.schedule_event(world.clock.tick_index + DECAY_INTERVAL_TICKS, EVENT_DECAY, {})


func tick(world: WWWorldSim) -> void:
	_accumulated += 1
	if _accumulated < DECAY_INTERVAL_TICKS:
		return
	_accumulated = 0
	_decay_once(world)


func _decay_once(world: WWWorldSim) -> void:
	var removed := map.decay_wear(DECAY_AMOUNT)
	for i in removed.size():
		var tile: Vector2i = removed[i]
		pathfinder.update_tile(tile)
		world.events.emit_event(&"road_healed", {"x": tile.x, "y": tile.y})


func get_state() -> Dictionary:
	return {"accumulated": _accumulated}


func set_state(state: Dictionary) -> void:
	_accumulated = int(state.get("accumulated", 0))
