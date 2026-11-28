class_name WWTradeCaravan
extends RefCounted

var id := 0
var from_settlement := -1
var to_settlement := -1
var from_building := -1
var to_building := -1
var good := &""
var amount := 0
var foreign := false
var path := PackedVector2Array()
var start_time := 0
var end_time := 0
var position := Vector2.ZERO


func get_position_at(time: float) -> Vector2:
	if path.is_empty():
		return position
	if time <= float(start_time):
		return path[0]
	if time >= float(end_time):
		return path[path.size() - 1]
	var total := 0.0
	for i in range(path.size() - 1):
		total += path[i].distance_to(path[i + 1])
	if total <= 0.0:
		return path[path.size() - 1]
	var remaining := (time - float(start_time)) / maxf(1.0, float(end_time - start_time)) * total
	for i in range(path.size() - 1):
		var segment := path[i].distance_to(path[i + 1])
		if remaining <= segment:
			var ratio := remaining / maxf(0.001, segment)
			return path[i].lerp(path[i + 1], ratio)
		remaining -= segment
	return path[path.size() - 1]


func get_state() -> Dictionary:
	var points := []
	for point in path:
		points.append([point.x, point.y])
	return {
		"id": id,
		"from": from_settlement,
		"to": to_settlement,
		"from_building": from_building,
		"to_building": to_building,
		"good": String(good),
		"amount": amount,
		"foreign": foreign,
		"path": points,
		"start": start_time,
		"end": end_time,
		"x": position.x,
		"y": position.y,
	}


func set_state(state: Dictionary) -> void:
	id = int(state.get("id", 0))
	from_settlement = int(state.get("from", -1))
	to_settlement = int(state.get("to", -1))
	from_building = int(state.get("from_building", -1))
	to_building = int(state.get("to_building", -1))
	good = StringName(state.get("good", ""))
	amount = int(state.get("amount", 0))
	foreign = bool(state.get("foreign", false))
	path = PackedVector2Array()
	for raw in state.get("path", []):
		path.append(Vector2(float(raw[0]), float(raw[1])))
	start_time = int(state.get("start", 0))
	end_time = int(state.get("end", 0))
	position = Vector2(float(state.get("x", 0.0)), float(state.get("y", 0.0)))
