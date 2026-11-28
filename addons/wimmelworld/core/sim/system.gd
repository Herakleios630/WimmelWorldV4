class_name WWSystem
extends RefCounted

## Base class for simulation systems. Systems are duck-typed, so a plain
## RefCounted with a tick() method works too, but this base provides the
## common save/load hooks.

func tick(_world) -> void:
	pass


func on_event(_event: Dictionary) -> void:
	pass


func get_state() -> Dictionary:
	return {}


func set_state(_state: Dictionary) -> void:
	pass
