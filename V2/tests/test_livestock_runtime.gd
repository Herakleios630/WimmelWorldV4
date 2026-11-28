extends Node

## Tests für aggregierte Herden, Tagesfütterung, Pflege und Anzeigemarkern.

const LivestockRuntimeScript = preload("res://src/world/livestock_runtime.gd")
const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")

const SEED: int = 20261109
const SIZE: int = 1024

var _failures: Array[String] = []


func _ready() -> void:
	_test_loading_and_daily_batch()
	_test_starting_feed_and_death()
	_test_care_and_production()
	_test_annual_lifecycle()
	_test_visual_markers_and_state()
	if _failures.is_empty():
		print("V2_LIVESTOCK_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_LIVESTOCK_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_LIVESTOCK_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _new_runtime():
	var content: Dictionary = ProceduralWorldBuilderScript.new().build(
		SEED, SIZE, SIZE
	)
	var runtime = LivestockRuntimeScript.new()
	_check(runtime.load_world(content, content["settlements"]), "herds load")
	return [runtime, content]


func _test_loading_and_daily_batch() -> void:
	var pair = _new_runtime()
	var runtime = pair[0]
	_check(runtime.herd_count() > 0, "farms create herds")
	var herd_id: String = runtime.herd_ids()[0]
	var herd: Dictionary = runtime.get_herd(herd_id)
	var sid: String = String(herd["settlement_id"])
	var feed: Dictionary = {sid: 1000}
	var result: Dictionary = runtime.advance_to_day(1, feed)
	_check(int(result["feed_consumed"].get(sid, 0)) > 0, "herd consumes feed")
	_check(int(feed[sid]) < 1000, "feed stock is reduced")
	_check(int(runtime.get_herd(herd_id)["fed_days"]) == 1, "fed day is tracked")
	var again: Dictionary = runtime.advance_to_day(1, feed)
	_check(int(again["feed_consumed"].get(sid, 0)) == 0, "same day is not processed twice")


func _test_starting_feed_and_death() -> void:
	var pair = _new_runtime()
	var runtime = pair[0]
	var starting: Dictionary = runtime.starting_feed_by_settlement()
	var total: int = 0
	for value in starting.values():
		total += int(value)
	_check(total > 0, "starting feed is provisioned")
	var herd_id: String = runtime.herd_ids()[0]
	var empty: Dictionary = {}
	var deaths: int = 0
	for day in range(1, 25):
		deaths += int(runtime.advance_to_day(day, empty).get("deaths", 0))
	_check(deaths > 0, "unfed herd dies")
	_check_eq(int(runtime.get_herd(herd_id)["count"]), 0, "dead herd has no animals")


func _test_care_and_production() -> void:
	var pair = _new_runtime()
	var runtime = pair[0]
	var herd_id: String = runtime.herd_ids()[0]
	var sid: String = String(runtime.get_herd(herd_id)["settlement_id"])
	var feed: Dictionary = {sid: 1000}
	runtime.advance_to_day(1, feed)
	_check(runtime.mark_care(herd_id, 2), "herd care is accepted")
	_check(not runtime.mark_care(herd_id, 2), "duplicate care is idempotent")
	var result: Dictionary = runtime.advance_to_day(2, feed)
	_check(int(result["cared_herds"]) >= 1, "care is consumed by the next day")
	_check(int(result["production"].get(sid, 0)) > 0, "fed and cared herd produces")
	_check(int(runtime.get_herd(herd_id)["care_done"]) == 0, "care resets for next day")


func _test_annual_lifecycle() -> void:
	var pair = _new_runtime()
	var runtime = pair[0]
	var herd_id: String = ""
	var sid: String = ""
	for candidate in runtime.herd_ids():
		var herd: Dictionary = runtime.get_herd(candidate)
		if int(herd["adults"]) >= 8:
			herd_id = candidate
			sid = String(herd["settlement_id"])
			break
	_check(not herd_id.is_empty(), "city herd with breeding stock exists")
	if herd_id.is_empty():
		return
	var feed: Dictionary = {sid: 100000}
	var lifecycle: Dictionary = {}
	for day in range(1, 366):
		_check(runtime.mark_care(herd_id, day), "herd is cared on day %d" % day)
		lifecycle = runtime.advance_to_day(day, feed)
	_check(int(lifecycle.get("births", 0)) > 0, "annual lifecycle creates a calf")
	_check(
		int(runtime.get_herd(herd_id)["pending_slaughter"]) > 0,
		"annual lifecycle queues surplus slaughter"
	)
	var slaughter: Dictionary = runtime.mark_slaughter(herd_id)
	_check(bool(slaughter.get("completed", false)), "farmer slaughter action completes")
	_check(int(slaughter.get("meat", 0)) > 0, "slaughter produces meat")
	_check_eq(int(runtime.get_herd(herd_id)["calves"]), 1, "calf cohort is stored")
	_check(
		int(runtime.get_herd(herd_id)["count"]) >= 8,
		"breeding stock is retained"
	)


func _test_visual_markers_and_state() -> void:
	var pair = _new_runtime()
	var runtime = pair[0]
	var first: Array = runtime.visual_markers(SEED)
	var second: Array = runtime.visual_markers(SEED)
	_check(not first.is_empty(), "visual animals exist")
	_check(first == second, "visual animals are deterministic")
	_check(first.size() <= runtime.herd_count() * 8, "visual animals are capped")
	for marker in first:
		_check(marker.get("position") is Vector2, "visual animal has a position")
	var state: Dictionary = runtime.get_state()
	var restored = LivestockRuntimeScript.new()
	_check(restored.set_state(state), "livestock state restores")
	_check(restored.get_state() == state, "livestock state roundtrips")
	_check(
		not restored.set_state({"state_version": 99, "herds": {}}),
		"wrong livestock state version is rejected"
	)
