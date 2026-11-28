extends RefCounted

## Sparse mutable overlays on top of the deterministic global resource field.
##
## The base field remains a pure function of seed/world/tile. Only tiles whose
## amount changed are stored here. There is no clock, RNG, scheduler, chunk or
## map access. `advance_hours` regrows stored resource tiles deterministically.

const ResourceFieldScript = preload("res://src/world/procedural_resource_field.gd")

const STATE_VERSION: int = 1

var _field
var _overrides: Dictionary = {}


func _init(field = null) -> void:
	_field = field if field != null else ResourceFieldScript.new()


## Returns {} or {kind, amount, max_amount, regrow_per_day}. Depleted tiles
## remain present with amount == 0.
func resource_at(
	world_width: int,
	world_height: int,
	seed: int,
	tile: Vector2i
) -> Dictionary:
	var base: Dictionary = _field.resource_at(
		world_width, world_height, seed, tile.x, tile.y
	)
	if base.is_empty():
		return {}
	if not _overrides.has(tile):
		return base
	var stored: Dictionary = _overrides[tile]
	return {
		"kind": String(stored["kind"]),
		"amount": int(stored["amount"]),
		"max_amount": int(stored["max_amount"]),
		"regrow_per_day": float(stored["regrow_per_day"]),
	}


## Consumes up to `requested` units. Returns the actual consumed amount.
func consume(
	world_width: int,
	world_height: int,
	seed: int,
	tile: Vector2i,
	requested: int
) -> int:
	if requested <= 0:
		return 0
	var base: Dictionary = _field.resource_at(
		world_width, world_height, seed, tile.x, tile.y
	)
	if base.is_empty():
		return 0
	var state: Dictionary = _state_for(tile, base)
	var available: int = int(state["amount"])
	var taken: int = mini(available, requested)
	if taken <= 0:
		return 0
	state["amount"] = available - taken
	_overrides[tile] = state
	return taken


## Regrows all changed tiles. Returns the number of tiles that reached their
## maximum amount during this call.
func advance_hours(hours: float) -> int:
	if hours <= 0.0:
		return 0
	var reached_max: int = 0
	var tiles: Array = _overrides.keys()
	tiles.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		if a.y != b.y:
			return a.y < b.y
		return a.x < b.x
	)
	for raw_tile in tiles:
		var tile: Vector2i = raw_tile
		var state: Dictionary = _overrides[tile]
		var maximum: int = int(state["max_amount"])
		var amount: int = int(state["amount"])
		if amount >= maximum:
			continue
		var fraction: float = float(state.get("fraction", 0.0))
		fraction += float(state["regrow_per_day"]) * hours / 24.0
		var whole: int = int(floor(fraction))
		fraction -= float(whole)
		var next_amount: int = mini(maximum, amount + whole)
		state["amount"] = next_amount
		state["fraction"] = fraction
		_overrides[tile] = state
		if next_amount >= maximum:
			reached_max += 1
	return reached_max


func changed_count() -> int:
	return _overrides.size()


func get_state() -> Dictionary:
	var stored: Dictionary = {}
	var tiles: Array = _overrides.keys()
	tiles.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		if a.y != b.y:
			return a.y < b.y
		return a.x < b.x
	)
	for raw_tile in tiles:
		var tile: Vector2i = raw_tile
		stored["%d,%d" % [tile.x, tile.y]] = (_overrides[tile] as Dictionary).duplicate(true)
	return {
		"state_version": STATE_VERSION,
		"overrides": stored,
	}


func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		return false
	var raw_overrides: Variant = state.get("overrides", {})
	if not (raw_overrides is Dictionary):
		return false
	var next: Dictionary = {}
	for raw_key in (raw_overrides as Dictionary).keys():
		var parts: PackedStringArray = String(raw_key).split(",")
		if parts.size() != 2:
			return false
		var tile := Vector2i(int(parts[0]), int(parts[1]))
		var raw: Variant = raw_overrides[raw_key]
		if not (raw is Dictionary):
			return false
		var record: Dictionary = raw
		if not record.has("kind") or not record.has("amount") or not record.has("max_amount"):
			return false
		next[tile] = {
			"kind": String(record["kind"]),
			"amount": int(record["amount"]),
			"max_amount": int(record["max_amount"]),
			"regrow_per_day": float(record.get("regrow_per_day", 0.0)),
			"fraction": float(record.get("fraction", 0.0)),
		}
	_overrides = next
	return true


func _state_for(tile: Vector2i, base: Dictionary) -> Dictionary:
	if _overrides.has(tile):
		return (_overrides[tile] as Dictionary).duplicate(true)
	return {
		"kind": String(base["kind"]),
		"amount": int(base["amount"]),
		"max_amount": int(base["max_amount"]),
		"regrow_per_day": float(base["regrow_per_day"]),
		"fraction": 0.0,
	}
