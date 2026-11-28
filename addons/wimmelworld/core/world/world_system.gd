class_name WWWorldSystem
extends WWSystem

## Persists the map itself (terrain layers, wear, roads, resources, buildings,
## spawn points) inside the simulation snapshot.

var map: WWWorldMap


func _init(p_map: WWWorldMap) -> void:
	map = p_map


func get_state() -> Dictionary:
	return map.get_state()


func set_state(state: Dictionary) -> void:
	map.set_state(state)
