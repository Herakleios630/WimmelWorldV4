class_name WWBuilding
extends RefCounted

## Minimal building instance. Construction, interiors and jobs come later;
## for now a building is a footprint that blocks movement.

var type: StringName = &"house"
var origin := Vector2i.ZERO
var size := Vector2i.ONE
var color := Color(0.7, 0.5, 0.35)
var capacity: int = 4
var work_slots: int = 0
var job_id: StringName = &""
var stock: Dictionary = {}
var entrance := Vector2i(-1, -1)
var build_wood: int = 0
var build_stone: int = 0
var build_time: int = 0
var build_progress: int = 0
var build_capacity: int = 0
var crop_progress: float = 0.0
var crop_ripe: bool = false
var crop_type: StringName = &""
var grave_count: int = 0
var faction_id: int = 0
var settlement_id: int = -1
var max_health: float = 1.0
var health: float = 1.0
var destroyed: bool = false
var blocks_movement: bool = true
var structure: bool = false
var graves: Array = []


func _init(
	p_type: StringName = &"house",
	p_origin := Vector2i.ZERO,
	p_size := Vector2i.ONE,
	p_color := Color(0.7, 0.5, 0.35),
	p_capacity: int = 4,
	p_work_slots: int = 0,
	p_job_id: StringName = &"",
	p_stock: Dictionary = {}
) -> void:
	type = p_type
	origin = p_origin
	size = p_size
	color = p_color
	capacity = p_capacity
	work_slots = p_work_slots
	job_id = p_job_id
	stock = p_stock.duplicate()


func add_stock(good: StringName, amount: int) -> void:
	if amount <= 0:
		return
	stock[good] = int(stock.get(good, 0)) + amount


func take_stock(good: StringName, amount: int) -> int:
	var have := int(stock.get(good, 0))
	var taken := mini(amount, have)
	if taken <= 0:
		return 0
	stock[good] = have - taken
	return taken


func get_stock(good: StringName) -> int:
	return int(stock.get(good, 0))


func is_fortification() -> bool:
	return type in [&"wall", &"keep", &"gate", &"watchtower"]


func init_graves() -> void:
	_ensure_grave_layout()
	var occupied := mini(grave_count, _grave_capacity())
	for i in graves.size():
		if occupied <= 0:
			break
		var grave: Dictionary = graves[i]
		var take := mini(int(grave["capacity"]), occupied)
		grave["used"] = take
		occupied -= take
	grave_count = _grave_usage()


func add_grave() -> bool:
	_ensure_grave_layout()
	for grave in graves:
		if int(grave["used"]) < int(grave["capacity"]):
			grave["used"] = int(grave["used"]) + 1
			grave_count = _grave_usage()
			return true
	_add_grave_slot(1)
	if graves.is_empty():
		return false
	graves[graves.size() - 1]["used"] = 1
	grave_count = _grave_usage()
	return true


func take_grave() -> bool:
	if graves.is_empty() and grave_count > 0:
		init_graves()
	for i in range(graves.size() - 1, -1, -1):
		var grave: Dictionary = graves[i]
		if int(grave["used"]) > 0:
			grave["used"] = int(grave["used"]) - 1
			grave_count = _grave_usage()
			return true
	return false


func grave_capacity() -> int:
	return _grave_capacity()


func _grave_capacity() -> int:
	var total := 0
	for grave in graves:
		total += int(grave["capacity"])
	return total


func _grave_usage() -> int:
	var total := 0
	for grave in graves:
		total += int(grave["used"])
	return total


func _ensure_grave_layout() -> void:
	if not graves.is_empty():
		return
	for i in 8:
		_add_grave_slot(1 if i % 5 != 4 else 4)


func _add_grave_slot(capacity: int) -> void:
	var index := graves.size()
	var column := index % 4
	var row := index / 4
	var offset := Vector2i(-2 + column * 2, size.y + 2 + row * 2)
	graves.append({
		"x": offset.x,
		"y": offset.y,
		"kind": "crypt" if capacity > 1 else "grave",
		"capacity": capacity,
		"used": 0,
	})


func is_workplace() -> bool:
	return work_slots > 0 and job_id != &""


func covers(tile: Vector2i) -> bool:
	return (
		tile.x >= origin.x
		and tile.y >= origin.y
		and tile.x < origin.x + size.x
		and tile.y < origin.y + size.y
	)


func get_footprint() -> Array:
	var tiles := []
	for y in range(origin.y, origin.y + size.y):
		for x in range(origin.x, origin.x + size.x):
			tiles.append(Vector2i(x, y))
	return tiles


func get_state() -> Dictionary:
	return {
		"type": String(type),
		"origin": [origin.x, origin.y],
		"size": [size.x, size.y],
		"color": [color.r, color.g, color.b, color.a],
		"capacity": capacity,
		"work_slots": work_slots,
		"job_id": String(job_id),
		"stock": stock.duplicate(),
		"entrance": [entrance.x, entrance.y],
		"build_wood": build_wood,
		"build_stone": build_stone,
		"build_time": build_time,
		"build_progress": build_progress,
		"build_capacity": build_capacity,
		"crop_progress": crop_progress,
		"crop_ripe": crop_ripe,
		"crop_type": String(crop_type),
		"grave_count": grave_count,
		"faction_id": faction_id,
		"settlement_id": settlement_id,
		"max_health": max_health,
		"health": health,
		"destroyed": destroyed,
		"blocks_movement": blocks_movement,
		"structure": structure,
		"graves": graves.duplicate(true),
	}


func set_state(state: Dictionary) -> void:
	type = StringName(state.get("type", "house"))
	var o: Array = state.get("origin", [0, 0])
	var s: Array = state.get("size", [1, 1])
	origin = Vector2i(int(o[0]), int(o[1]))
	size = Vector2i(int(s[0]), int(s[1]))
	var c: Array = state.get("color", [0.7, 0.5, 0.35, 1.0])
	color = Color(float(c[0]), float(c[1]), float(c[2]), float(c[3]))
	capacity = int(state.get("capacity", 4))
	work_slots = int(state.get("work_slots", 0))
	job_id = StringName(state.get("job_id", ""))
	var saved_entrance: Array = state.get("entrance", [-1, -1])
	entrance = Vector2i(int(saved_entrance[0]), int(saved_entrance[1]))
	build_wood = int(state.get("build_wood", 0))
	build_stone = int(state.get("build_stone", 0))
	build_time = int(state.get("build_time", 0))
	build_progress = int(state.get("build_progress", 0))
	build_capacity = int(state.get("build_capacity", 0))
	crop_progress = float(state.get("crop_progress", 0.0))
	crop_ripe = bool(state.get("crop_ripe", false))
	crop_type = StringName(state.get("crop_type", ""))
	grave_count = int(state.get("grave_count", 0))
	faction_id = int(state.get("faction_id", 0))
	settlement_id = int(state.get("settlement_id", -1))
	max_health = float(state.get("max_health", 1.0))
	health = float(state.get("health", max_health))
	destroyed = bool(state.get("destroyed", false))
	blocks_movement = bool(state.get("blocks_movement", true))
	structure = bool(state.get("structure", false))
	graves.clear()
	for raw in state.get("graves", []):
		graves.append({
			"x": int(raw.get("x", 0)),
			"y": int(raw.get("y", 0)),
			"kind": str(raw.get("kind", "grave")),
			"capacity": int(raw.get("capacity", 1)),
			"used": int(raw.get("used", 0)),
		})

	stock.clear()
	var saved_stock: Dictionary = state.get("stock", {})
	for key in saved_stock:
		stock[StringName(key)] = int(saved_stock[key])
