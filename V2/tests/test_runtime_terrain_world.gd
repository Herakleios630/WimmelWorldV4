extends Node

## Testet die Injektion der autoritativen TerrainWorldMap in SettlementRuntime.

const BuilderScript = preload("res://src/world/procedural_world_builder.gd")
const TerrainWorldMapScript = preload("res://src/world/terrain_world_map.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")

const SIZE: int = 1024
const SEED: int = 20261109
const SAVE_PATH: String = "user://v2_runtime_terrain_test.save"

var _failures: Array[String] = []


func _ready() -> void:
	var snapshot: Dictionary = BuilderScript.new().build(SEED, SIZE, SIZE)
	var settlement: Dictionary = snapshot["settlements"][0]
	var center: Vector2i = settlement["center"]
	var world = TerrainWorldMapScript.new(SIZE, SIZE, SEED, 256)
	_check(world.apply_content_snapshot(snapshot), "world applies snapshot")
	_check(world.is_walkable(center.x, center.y), "settlement center is walkable")

	var config: Dictionary = {
		"seed": SEED,
		"agent_count": 20,
		"world_size": SIZE,
		"total_ticks": 100,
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
		"account_capacity": 100000,
		"account_cash": 100000,
		"delivery_callback": Callable(self, "_delivery"),
		"decision_interval": 20,
		"first_due_span": 10,
		"ticks_per_tile": 3,
		"hunger_rate": 1.0,
		"energy_rate": 0.5,
		"sleep_recovery": 50.0,
		"max_energy": 100.0,
		"start_hunger_base": 60.0,
		"start_hunger_span": 20,
		"start_energy_base": 60.0,
		"start_energy_span": 20,
	}
	var runtime = SettlementRuntimeScript.new(config, world)
	_check(runtime.is_configured(), "runtime accepts injected terrain world: " + runtime.config_error())
	_check(runtime.world() == world, "runtime owns the injected world")
	runtime.advance_to(100)
	_check(runtime.kernel().tick_index() == 100, "runtime advances with terrain world")

	var default_runtime = SettlementRuntimeScript.new(config)
	_check(default_runtime.is_configured(), "runtime defaults to terrain world: " + default_runtime.config_error())
	_check(
		default_runtime.world().has_method("terrain_source"),
		"default runtime world is terrain-backed"
	)
	_check(default_runtime.world().building_count() > 0, "default runtime loads buildings")
	_check(default_runtime.world().road_count() > 0, "default runtime loads roads")
	_check(
		default_runtime.world_content() == default_runtime.world().content_snapshot(),
		"runtime content is owned by the terrain world"
	)
	_check(default_runtime.farming().field_count() > 0, "default runtime loads fields")
	var field_workplaces: int = 0
	for workplace in default_runtime.workplaces():
		if String(workplace.get("job_id", "")) == "farmer" and workplace.has("field_id"):
			field_workplaces += 1
	_check(field_workplaces > 0, "fields become farmer workplaces")
	_check(
		default_runtime.livestock() != null
		and default_runtime.livestock().herd_count() > 0,
		"default runtime loads aggregate herds"
	)
	var herd_workplaces: int = 0
	for workplace in default_runtime.workplaces():
		if workplace.has("herd_id"):
			herd_workplaces += 1
	_check(herd_workplaces > 0, "herds become farmer workplaces")
	var seed_total: int = 0
	for value in default_runtime.field_seed_stock().values():
		seed_total += int(value)
	_check(seed_total > 0, "field seed bootstrap is present")
	_check(default_runtime.resource_state() != null, "default runtime owns resource state")
	var field_id: String = default_runtime.farming().field_ids()[0]
	_check(default_runtime.sow_field(field_id, 10), "default runtime sows a field")
	default_runtime.advance_to(100)
	_check(default_runtime.kernel().tick_index() == 100, "default terrain runtime advances")
	_check(
		int(default_runtime.counters().get("work_travel_starts", 0)) > 0,
		"field workplaces start agent travel"
	)
	var default_state: Dictionary = default_runtime.get_state()
	var default_restored = SettlementRuntimeScript.new()
	_check(
		default_restored.restore_state(default_state, Callable(self, "_delivery")),
		"default runtime state restores"
	)
	_check_eq(
		default_restored.farming().get_field(field_id),
		default_runtime.farming().get_field(field_id),
		"farming state restores"
	)

	var balance_config: Dictionary = config.duplicate(true)
	balance_config["ticks_per_day"] = 10
	balance_config["night_start_tick"] = 0
	balance_config["night_end_tick"] = 4
	balance_config["work_start_tick"] = 1
	balance_config["work_end_tick"] = 8
	balance_config["total_ticks"] = 40
	balance_config["household_food_per_agent_day"] = 1.0
	var balance_runtime = SettlementRuntimeScript.new(balance_config)
	_check(balance_runtime.is_configured(), "balance runtime config is valid")
	balance_runtime.advance_to(20)
	var balances: Dictionary = balance_runtime.grain_balance()
	var balance_sid: String = String(settlement["id"])
	var balance: Dictionary = balances.get(balance_sid, {})
	_check(int(balance.get("feed", 0)) > 0, "grain ledger records livestock feed")
	_check(int(balance.get("household", 0)) > 0, "grain ledger records household use")
	_check(int(balance.get("bootstrap", 0)) > 0, "grain ledger records starting feed")
	_check(int(balance.get("stock", -1)) >= 0, "grain stock never becomes negative")

	var annual_config: Dictionary = balance_config.duplicate(true)
	annual_config["total_ticks"] = 3650
	var annual_runtime = SettlementRuntimeScript.new(annual_config)
	_check(annual_runtime.is_configured(), "annual balance runtime config is valid")
	annual_runtime.advance_to(3650)
	var year_one: Dictionary = annual_runtime.grain_balance(1)
	var year_two: Dictionary = annual_runtime.grain_balance(2)
	_check_eq(int(year_one.get(balance_sid, {}).get("year", 0)), 1, "year one is archived")
	_check_eq(int(year_two.get(balance_sid, {}).get("year", 0)), 2, "year two is current")
	_check(
		int(year_one.get(balance_sid, {}).get("bootstrap", 0)) > 0,
		"archived year keeps bootstrap accounting"
	)
	_check(
		int(year_two.get(balance_sid, {}).get("stock", -1)) >= 0,
		"new year stock is non-negative"
	)

	var saved: Dictionary = runtime.get_state()
	var restored = SettlementRuntimeScript.new()
	_check(
		restored.restore_state(saved, Callable(self, "_delivery")),
		"runtime state restores"
	)
	_check(restored.kernel().tick_index() == 100, "restored tick is preserved")
	_check_eq(restored.counters(), runtime.counters(), "restored counters match")
	runtime.advance_to(140)
	restored.advance_to(140)
	_check_eq(restored.counters(), runtime.counters(), "restored continuation matches")
	_check_eq(restored.world().building_count(), runtime.world().building_count(), "restored world content matches")
	_check(runtime.save_to_file(SAVE_PATH), "runtime saves to file")
	var loaded_runtime = SettlementRuntimeScript.new()
	_check(loaded_runtime.load_from_file(SAVE_PATH, Callable(self, "_delivery")), "runtime loads from file")
	_check_eq(loaded_runtime.kernel().tick_index(), runtime.kernel().tick_index(), "file save preserves tick")
	_check_eq(loaded_runtime.counters(), runtime.counters(), "file save preserves counters")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))

	var season_config: Dictionary = config.duplicate(true)
	season_config["total_ticks"] = 3000
	season_config["ticks_per_day"] = 10
	season_config["night_start_tick"] = 0
	season_config["night_end_tick"] = 2
	season_config["work_start_tick"] = 2
	season_config["work_end_tick"] = 8
	season_config["household_food_per_agent_day"] = 1.0
	var season_runtime = SettlementRuntimeScript.new(season_config)
	_check(season_runtime.is_configured(), "season runtime config is valid")
	season_runtime.advance_to(3000)
	_check(
		int(season_runtime.counters().get("season_events", 0)) >= 3,
		"season batch events advance agriculture"
	)
	_check(
		int(season_runtime.counters().get("food_shortage_events", 0)) > 0,
		"food batch reports shortages without per-agent events"
	)

	var wrong = TerrainWorldMapScript.new(SIZE / 2, SIZE / 2, SEED, 64)
	var rejected = SettlementRuntimeScript.new(config, wrong)
	_check(not rejected.is_configured(), "mismatched injected world is rejected")

	if _failures.is_empty():
		print("V2_RUNTIME_TERRAIN_WORLD_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_RUNTIME_TERRAIN_WORLD_TESTS_FAILED: " + failure)
		print("V2_RUNTIME_TERRAIN_WORLD_TESTS_FAILED")
		get_tree().quit(1)


func _delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])
