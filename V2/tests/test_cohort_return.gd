extends Node

const BuilderScript = preload("res://src/world/procedural_world_builder.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SessionScript = preload("res://src/runtime/cohort_mode_session.gd")

const SIZE: int = 1024
const SEED: int = 20261109

var _failures: Array[String] = []


func _ready() -> void:
	var content: Dictionary = BuilderScript.new().build(SEED, SIZE, SIZE)
	var settlement: Dictionary = content["settlements"][0]
	var center: Vector2i = settlement["center"]
	var config: Dictionary = {
		"seed": SEED,
		"agent_count": 20,
		"world_size": SIZE,
		"total_ticks": 1000,
		"settlement_id": String(settlement["id"]),
		"settlement_center": center,
		"provider_resource_id": "grain",
		"provider_records": [{
			"id": "provider",
			"resource_id": "grain",
			"tile": center,
		}],
		"account_id": 1,
		"account_resource_id": 1,
		"account_capacity": 1000000,
		"account_cash": 1000000,
		"delivery_callback": Callable(self, "_delivery"),
		"decision_interval": 20,
		"first_due_span": 20,
		"ticks_per_tile": 3,
		"hunger_rate": 1.0,
		"energy_rate": 0.5,
		"sleep_recovery": 50.0,
		"max_energy": 100.0,
		"start_hunger_base": 60.0,
		"start_hunger_span": 40,
		"start_energy_base": 60.0,
		"start_energy_span": 40,
		"ticks_per_day": 10,
		"night_start_tick": 0,
		"night_end_tick": 4,
		"work_start_tick": 1,
		"work_end_tick": 8,
	}
	var detail = SettlementRuntimeScript.new(config)
	_check(detail.is_configured(), "detail runtime config is valid")
	detail.advance_to(100)
	var session = SessionScript.new(detail)
	_check(session.enter_cohort_mode(6), "detail enters cohort mode")
	_check_eq(session.advance_to(300), 20, "cohort advances 20 days")
	_check(session.exit_cohort_mode(), "cohort returns approximately to detail")
	_check_eq(session.mode(), "detail", "session is back in detail mode")
	_check_eq(session.detail().kernel().tick_index(), 300, "detail starts at cohort boundary")
	_check_eq(session.detail().agent_ids().size(), 20, "population is rebuilt")
	if _failures.is_empty():
		print("V2_COHORT_RETURN_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_COHORT_RETURN_TESTS_FAILED: " + failure)
		print("V2_COHORT_RETURN_TESTS_FAILED")
		get_tree().quit(1)


func _delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)
