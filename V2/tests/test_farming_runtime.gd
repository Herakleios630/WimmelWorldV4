extends Node

## Tests für jährliches Feldwachstum, Aussaat und Ernte.

const FarmingRuntimeScript = preload("res://src/world/farming_runtime.gd")
const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")
const CalendarScript = preload("res://src/kernel/sim_calendar.gd")
const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_initial_fields()
	_test_sowing_and_harvest_windows()
	_test_field_work_progress()
	_test_crop_loss_and_state_roundtrip()
	_test_source_boundaries()
	if _failures.is_empty():
		print("V2_FARMING_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_FARMING_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_FARMING_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_runtime():
	var snapshot: Dictionary = ProceduralWorldBuilderScript.new().build()
	var runtime = FarmingRuntimeScript.new()
	_check(runtime.load_fields(snapshot["buildings"]), "snapshot fields load")
	return runtime


func _test_initial_fields() -> void:
	var runtime = _new_runtime()
	_check(runtime.field_count() > 0, "snapshot contains fields")
	for id in runtime.field_ids():
		var field: Dictionary = runtime.get_field(id)
		_check_eq(String(field["crop_type"]), "grain", "field '%s' crop type" % id)
		_check_eq(String(field["crop_state"]), "fallow", "field '%s' starts fallow" % id)
		_check_eq(int(field["crop_progress_days"]), 0, "field '%s' starts with zero progress" % id)


func _test_sowing_and_harvest_windows() -> void:
	var runtime = _new_runtime()
	var id: String = runtime.field_ids()[0]
	_check(not runtime.sow(id, 100), "summer sowing is rejected")
	_check(runtime.sow(id, 10), "spring sowing succeeds")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "sown", "field is sown")
	_check(not runtime.sow(id, 11), "already sown field cannot be sown twice")

	var before: Dictionary = runtime.advance_to_absolute_day(239)
	_check_eq(int(before["became_ripe"]), 0, "field not ripe before harvest window")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "growing", "field is growing")
	var ripe: Dictionary = runtime.advance_to_absolute_day(240)
	_check_eq(int(ripe["became_ripe"]), 1, "field ripens at harvest window")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "ripe", "field is ripe")
	_check_eq(runtime.harvest(id, 100)["reason"], "outside_harvest_window", "harvest outside window rejected")
	var harvested: Dictionary = runtime.harvest(id, 245)
	_check(bool(harvested["ok"]), "ripe field harvests in autumn")
	_check_eq(int(harvested["grain"]), BalanceProfileScript.FIELD_YIELD_GRAIN, "harvest yields grain")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "fallow", "harvested field becomes fallow")
	_check(not bool(runtime.harvest(id, 246)["ok"]), "fallow field cannot be harvested")


func _test_field_work_progress() -> void:
	var runtime = _new_runtime()
	var id: String = runtime.field_ids()[0]
	_check(runtime.begin_plowing(id, 10), "plowing starts in spring")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "plowing", "field is plowing")
	_check(not runtime.apply_plow_work(id, 1), "first plow action is not complete")
	_check(not runtime.apply_plow_work(id, 1), "second plow action is not complete")
	_check(runtime.apply_plow_work(id, 1), "third plow action completes")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "plowed", "field is plowed")
	_check(runtime.begin_sowing(id, 10), "sowing starts on a plowed field")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "sowing", "field is sowing")
	_check(not runtime.apply_sow_work(id, 1), "first sowing action is not complete")
	_check(runtime.apply_sow_work(id, 1), "second sowing action completes")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "sown", "field is sown after work")
	runtime.advance_to_absolute_day(239)
	_check_eq(String(runtime.get_field(id)["crop_state"]), "growing", "sown field is growing")
	_check(runtime.apply_maintenance_work(id, 1), "field care completes")
	runtime.advance_to_absolute_day(240)
	_check_eq(String(runtime.get_field(id)["crop_state"]), "ripe", "maintained field becomes ripe")
	_check(runtime.begin_harvest(id, 240), "maintained field can be harvested")

	var unmaintained = FarmingRuntimeScript.new()
	_check(
		unmaintained.load_fields([{
			"kind": "field",
			"id": "field_unmaintained",
			"crop_type": "grain",
			"crop_state": "ripe",
			"sown_absolute_day": 10,
			"maintenance_done": false,
		}]),
		"unmaintained field fixture loads"
	)
	_check(
		not unmaintained.begin_harvest("field_unmaintained", 240),
		"unmaintained field cannot be harvested"
	)

	var ripe = FarmingRuntimeScript.new()
	_check(
		ripe.load_fields([{
			"kind": "field",
			"id": "field_ripe",
			"crop_type": "grain",
			"crop_state": "ripe",
			"sown_absolute_day": 10,
		}]),
		"ripe field fixture loads"
	)
	_check(ripe.begin_harvest("field_ripe", 240), "harvest starts in autumn")
	_check_eq(String(ripe.get_field("field_ripe")["crop_state"]), "harvesting", "field is harvesting")
	var first: Dictionary = ripe.apply_harvest_work("field_ripe", 1, 240)
	_check(not bool(first["completed"]), "first harvest action is not complete")
	var second: Dictionary = ripe.apply_harvest_work("field_ripe", 1, 240)
	_check(bool(second["completed"]), "second harvest action completes")
	_check_eq(int(second["grain"]), BalanceProfileScript.FIELD_YIELD_GRAIN, "completed harvest yields grain")
	_check_eq(String(ripe.get_field("field_ripe")["crop_state"]), "fallow", "completed harvest resets field")


func _test_crop_loss_and_state_roundtrip() -> void:
	var runtime = _new_runtime()
	var id: String = runtime.field_ids()[0]
	_check(runtime.sow(id, 10), "field can be sown")
	runtime.advance_to_absolute_day(240)
	var lost: Dictionary = runtime.advance_to_absolute_day(281)
	_check_eq(int(lost["lost"]), 1, "unharvested crop is lost after harvest window")
	_check_eq(String(runtime.get_field(id)["crop_state"]), "fallow", "lost crop resets to fallow")

	runtime.sow(id, CalendarScript.DAYS_PER_YEAR + 10)
	runtime.advance_to_absolute_day(CalendarScript.DAYS_PER_YEAR + 245)
	var state: Dictionary = runtime.get_state()
	var restored = FarmingRuntimeScript.new()
	_check(restored.set_state(state), "farming state restores")
	_check_eq(restored.get_field(id), runtime.get_field(id), "farming field state roundtrips")
	_check(not restored.set_state({"state_version": 99}), "wrong state version rejected")
	_check(not restored.set_state({"state_version": 1, "fields": []}), "wrong fields type rejected")


func _test_source_boundaries() -> void:
	var path: String = "res://src/world/farming_runtime.gd"
	_check(FileAccess.file_exists(path), "farming source exists")
	var source: String = FileAccess.get_file_as_string(path)
	for token in [
		"RandomNumberGenerator",
		"randi",
		"randf",
		"RngStreams",
		"SimClock",
		"EventScheduler",
		"Time.get_ticks",
		"OS.get_ticks",
		"OS.get_unix_time",
		"WorldMap",
		"TerrainChunkSource",
	]:
		_check(not source.contains(token), "farming source has no '%s'" % token)
