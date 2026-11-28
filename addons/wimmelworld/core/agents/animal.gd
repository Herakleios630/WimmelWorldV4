class_name WWAnimal
extends RefCounted

var id: int = 0
var species: StringName = &"deer"
var position := Vector2.ZERO
var prev_position := Vector2.ZERO
var home_position := Vector2.ZERO
var owner_building: int = -1
var age_days: float = 0.0
var alive := true
var activity: StringName = &"wander"
var color_seed: int = 0
var hunger: float = 0.0
var days_starving: int = 0

var path := PackedVector2Array()
var path_durations := PackedFloat32Array()
var path_start_time: int = 0
var path_end_time: int = 0
var path_total_time: float = 0.0
var event_epoch: int = 0


func get_position_at(time: float) -> Vector2:
	if path.is_empty():
		return position
	if time <= float(path_start_time) or path.size() == 1:
		return path[0]
	if time >= float(path_end_time):
		return path[path.size() - 1]
	var elapsed := time - float(path_start_time)
	var previous := 0.0
	for i in range(path.size() - 1):
		var segment_end := path_total_time
		if i < path_durations.size():
			segment_end = path_durations[i]
		if elapsed <= segment_end:
			var duration := maxf(segment_end - previous, 0.0001)
			var ratio := clampf((elapsed - previous) / duration, 0.0, 1.0)
			return path[i].lerp(path[i + 1], ratio)
		previous = segment_end
	return path[path.size() - 1]


func sync_position(time: float) -> void:
	position = get_position_at(time)
	prev_position = position


func set_timed_path(points: PackedVector2Array, durations: PackedFloat32Array, start_time: int) -> void:
	path = points
	path_durations = durations
	path_start_time = start_time
	path_total_time = 0.0
	if not durations.is_empty():
		path_total_time = durations[durations.size() - 1]
	path_end_time = start_time + int(ceil(path_total_time))


func clear_timed_path() -> void:
	path = PackedVector2Array()
	path_durations = PackedFloat32Array()
	path_start_time = 0
	path_end_time = 0
	path_total_time = 0.0


func get_state() -> Dictionary:
	var flat_path := []
	for point in path:
		flat_path.append(point.x)
		flat_path.append(point.y)
	return {
		"id": id,
		"species": String(species),
		"position": [position.x, position.y],
		"home_position": [home_position.x, home_position.y],
		"owner_building": owner_building,
		"age_days": age_days,
		"alive": alive,
		"activity": String(activity),
		"color_seed": color_seed,
		"hunger": hunger,
		"days_starving": days_starving,
		"path": flat_path,
		"path_durations": Array(path_durations),
		"path_start_time": path_start_time,
		"path_end_time": path_end_time,
		"path_total_time": path_total_time,
		"event_epoch": event_epoch,
	}


func set_state(state: Dictionary) -> void:
	id = int(state.get("id", 0))
	species = StringName(state.get("species", "deer"))
	var pos: Array = state.get("position", [0.0, 0.0])
	position = Vector2(float(pos[0]), float(pos[1]))
	prev_position = position
	var home: Array = state.get("home_position", [position.x, position.y])
	home_position = Vector2(float(home[0]), float(home[1]))
	owner_building = int(state.get("owner_building", -1))
	age_days = float(state.get("age_days", 0.0))
	alive = bool(state.get("alive", true))
	activity = StringName(state.get("activity", "wander"))
	color_seed = int(state.get("color_seed", 0))
	hunger = float(state.get("hunger", 0.0))
	days_starving = int(state.get("days_starving", 0))

	path = PackedVector2Array()
	var flat: Array = state.get("path", [])
	var i := 0
	while i + 1 < flat.size():
		path.append(Vector2(float(flat[i]), float(flat[i + 1])))
		i += 2
	path_durations = PackedFloat32Array()
	for value in state.get("path_durations", []):
		path_durations.append(float(value))
	path_start_time = int(state.get("path_start_time", 0))
	path_end_time = int(state.get("path_end_time", 0))
	path_total_time = float(state.get("path_total_time", 0.0))
	event_epoch = int(state.get("event_epoch", 0))
