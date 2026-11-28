class_name WWNatureSystem
extends WWSystem

## Slow resource regeneration. Producers deplete trees/rocks/berries; this
## system lets trees and berries recover over simulated hours.

const REGROW_INTERVAL_TICKS := 3600
const EVENT_REGROW := &"nature_regrow"

var map: WWWorldMap

var _accumulated := 0


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func on_start(world: WWWorldSim) -> void:
	world.schedule_event(world.clock.tick_index + REGROW_INTERVAL_TICKS, EVENT_REGROW, {})


func handled_event_kinds() -> Array:
	return [EVENT_REGROW]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] != EVENT_REGROW:
		return
	_regrow_once()
	world.schedule_event(world.clock.tick_index + REGROW_INTERVAL_TICKS, EVENT_REGROW, {})


func tick(_world: WWWorldSim) -> void:
	_accumulated += 1
	if _accumulated < REGROW_INTERVAL_TICKS:
		return
	_accumulated = 0
	_regrow_once()


func _regrow_once() -> void:
	for tile in map.resources:
		var node: WWResourceNode = map.resources[tile]
		if node.regrow_per_day <= 0.0 or node.amount >= node.max_amount:
			continue
		node.regrow_progress += node.regrow_per_day / 24.0
		var gained := int(node.regrow_progress)
		if gained > 0:
			node.regrow_progress -= gained
			node.amount = mini(node.max_amount, node.amount + gained)


func get_state() -> Dictionary:
	return {"accumulated": _accumulated}


func set_state(state: Dictionary) -> void:
	_accumulated = int(state.get("accumulated", 0))
