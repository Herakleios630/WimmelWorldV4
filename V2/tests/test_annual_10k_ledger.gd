extends Node

## Technical one-year grain-ledger run. This is NOT an M2 or M3 acceptance run.

const BuilderScript = preload("res://src/world/procedural_world_builder.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")

const SEED: int = 20261109
const SIZE: int = 1024
const AGENTS: int = 10000
const TICKS_PER_DAY: int = 10
const TOTAL_TICKS: int = 3650

var _failures: Array[String] = []


func _ready() -> void:
	var content: Dictionary = BuilderScript.new().build(SEED, SIZE, SIZE)
	var settlement: Dictionary = content["settlements"][0]
	var center: Vector2i = settlement["center"]
	var config: Dictionary = {
		"seed": SEED,
		"agent_count": AGENTS,
		"world_size": SIZE,
		"total_ticks": TOTAL_TICKS,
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
		"spawn_radius": 72,
		"ticks_per_day": TICKS_PER_DAY,
		"night_start_tick": 0,
		"night_end_tick": 4,
		"work_start_tick": 1,
		"work_end_tick": 8,
	}
	var runtime = SettlementRuntimeScript.new(config)
	if not runtime.is_configured():
		printerr("V2_ANNUAL_10K_LEDGER_FAILED: " + runtime.config_error())
		get_tree().quit(1)
		return
	runtime.advance_to(TOTAL_TICKS)
	var sid: String = String(settlement["id"])
	var counters: Dictionary = runtime.counters()
	var actual_agents: int = runtime.agent_ids().size()
	var year_one: Dictionary = runtime.grain_balance(1).get(sid, {})
	var year_two: Dictionary = runtime.grain_balance(2).get(sid, {})
	_check(int(year_one.get("year", 0)) == 1, "year one is archived")
	_check(int(year_two.get("year", 0)) == 2, "year two is current")
	_check(int(year_one.get("stock", -1)) >= 0, "year one stock is non-negative")
	_check(int(year_two.get("stock", -1)) >= 0, "year two stock is non-negative")
	_check(
		runtime.kernel().tick_index() == TOTAL_TICKS,
		"one-year tick target reached"
	)
	print((
		"V2_ANNUAL_10K_LEDGER_RAW note=NOT_M2_M3 agents=%d ticks=%d "
		+ "year1_bootstrap=%d year1_produced=%d year1_feed=%d "
		+ "year1_household=%d year1_stock=%d year2_stock=%d "
		+ "field_sows=%d field_harvests=%d work_entries=%d actual_agents=%d"
	) % [
		AGENTS,
		TOTAL_TICKS,
		int(year_one.get("bootstrap", 0)),
		int(year_one.get("produced", 0)),
		int(year_one.get("feed", 0)),
		int(year_one.get("household", 0)),
		int(year_one.get("stock", 0)),
		int(year_two.get("stock", 0)),
		int(counters.get("field_sows", 0)),
		int(counters.get("field_harvests", 0)),
		int(counters.get("work_entries", 0)),
		actual_agents,
	])
	if _failures.is_empty():
		print("V2_ANNUAL_10K_LEDGER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ANNUAL_10K_LEDGER_FAILED: " + failure)
		print("V2_ANNUAL_10K_LEDGER_TESTS_FAILED")
		get_tree().quit(1)


func _delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)
