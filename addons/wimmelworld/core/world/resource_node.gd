class_name WWResourceNode
extends RefCounted

## A single harvestable spot on the map (tree, rock, berry bush, ...).
## Amounts are simple counters; no per-item objects.

var type: StringName = &"tree"
var amount: int = 0
var max_amount: int = 0
var regrow_per_day: float = 0.0
var regrow_progress: float = 0.0


func _init(p_type: StringName = &"tree", p_amount: int = 0, p_regrow: float = 0.0) -> void:
	type = p_type
	amount = p_amount
	max_amount = p_amount
	regrow_per_day = p_regrow


func get_state() -> Dictionary:
	return {
		"type": String(type),
		"amount": amount,
		"max_amount": max_amount,
		"regrow_per_day": regrow_per_day,
		"regrow_progress": regrow_progress,
	}


func set_state(state: Dictionary) -> void:
	type = StringName(state.get("type", "tree"))
	amount = int(state.get("amount", 0))
	max_amount = int(state.get("max_amount", amount))
	regrow_per_day = float(state.get("regrow_per_day", 0.0))
	regrow_progress = float(state.get("regrow_progress", 0.0))
