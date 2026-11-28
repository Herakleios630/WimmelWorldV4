extends Node

var _frame_times: Array = []
var _measuring := false
var _main_ref = null
var _event_total := 0
var _event_frames := 0


func _process(delta: float) -> void:
	if _measuring:
		_frame_times.append(delta * 1000.0)
		if _main_ref != null:
			_event_total += int(_main_ref.sim.last_processed)
			_event_frames += 1


func _ready() -> void:
	var started := Time.get_ticks_msec()
	var main = preload("res://demo/main.tscn").instantiate()
	_main_ref = main
	main._large_world = true
	add_child(main)
	await get_tree().process_frame
	var build_ms := Time.get_ticks_msec() - started
	var houses := 0
	var housing := 0
	for building in main.world.buildings:
		if building.type == &"house":
			houses += 1
			housing += building.capacity
	print(
		"BENCH build_ms=", build_ms,
		" settlements=", main.world.settlements.size(),
		" houses=", houses,
		" housing=", housing,
		" beings=", main.being_system.beings.size(),
		" animals=", main.animal_system.animals.size()
	)
	main.sim.clock.set_speed_index(1)
	main.camera.position = Vector2(main.world.size) * float(WWWorldView.TILE_PX) * 0.5
	main.camera.zoom = Vector2(0.5, 0.5)
	await get_tree().create_timer(3.0).timeout
	await _measure("speed1_far", 2.0)
	var city: WWSettlement = null
	for settlement in main.world.settlements:
		if settlement.settlement_type == &"city":
			city = settlement
			break
	if city != null:
		main.camera.position = city.center * float(WWWorldView.TILE_PX)
		main.camera.zoom = Vector2(2.0, 2.0)
	await _measure("speed1_close", 2.0)
	main.sim.clock.set_speed_index(3)
	await _measure("speed3_close", 2.0)
	print("BENCH animals_final=", main.animal_system.animals.size())
	get_tree().quit()


func _measure(label: String, seconds: float) -> void:
	_frame_times.clear()
	_event_total = 0
	_event_frames = 0
	_measuring = true
	await get_tree().create_timer(seconds).timeout
	_measuring = false
	if _frame_times.is_empty():
		print("BENCH ", label, " no_frames")
		return
	_frame_times.sort()
	var count := _frame_times.size()
	var total := 0.0
	for value in _frame_times:
		total += float(value)
	var p50: float = _frame_times[int(float(count - 1) * 0.50)]
	var p95: float = _frame_times[int(float(count - 1) * 0.95)]
	var p99: float = _frame_times[int(float(count - 1) * 0.99)]
	print(
		"BENCH ", label,
		" fps=", Engine.get_frames_per_second(),
		" avg_ms=", snappedf(total / float(count), 0.01),
		" p50_ms=", snappedf(p50, 0.01),
		" p95_ms=", snappedf(p95, 0.01),
		" p99_ms=", snappedf(p99, 0.01),
		" events_per_frame=", snappedf(float(_event_total) / float(maxi(1, _event_frames)), 0.01)
	)
