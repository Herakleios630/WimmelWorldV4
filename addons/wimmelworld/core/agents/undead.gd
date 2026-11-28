class_name WWUndead
extends RefCounted

## A risen corpse. Kept outside the normal being population so it has no
## family, needs, job or demographics.

var id := 0
var kind := &"skeleton"
var position := Vector2.ZERO
var prev_position := Vector2.ZERO
var max_health := 0.4
var health := 0.4
var damage := 0.08
var speed := 1.0
var ranged := false
var attack_range := 1.5
var target := Vector2i(-1, -1)


func get_state() -> Dictionary:
	return {
		"id": id,
		"kind": String(kind),
		"x": position.x,
		"y": position.y,
		"max_health": max_health,
		"health": health,
		"damage": damage,
		"speed": speed,
		"ranged": ranged,
		"attack_range": attack_range,
	}


func set_state(state: Dictionary) -> void:
	id = int(state.get("id", 0))
	kind = StringName(state.get("kind", "skeleton"))
	position = Vector2(float(state.get("x", 0.0)), float(state.get("y", 0.0)))
	prev_position = position
	max_health = float(state.get("max_health", 0.4))
	health = float(state.get("health", max_health))
	damage = float(state.get("damage", 0.08))
	speed = float(state.get("speed", 1.0))
	ranged = bool(state.get("ranged", false))
	attack_range = float(state.get("attack_range", 1.5))
