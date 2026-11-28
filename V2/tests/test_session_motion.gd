extends Node

const BuilderScript = preload("res://src/world/procedural_world_builder.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SessionScript = preload("res://src/runtime/cohort_mode_session.gd")
const SIZE: int = 1024
const SEED: int = 20261109

func _ready() -> void:
	var content: Dictionary = BuilderScript.new().build(SEED, SIZE, SIZE)
	var settlement: Dictionary = content["settlements"][0]
	var center: Vector2i = settlement["center"]
	var config: Dictionary = {
		"seed": SEED, "agent_count": 20, "world_size": SIZE, "total_ticks": 1000,
		"settlement_id": String(settlement["id"]), "settlement_center": center,
		"provider_resource_id": "grain",
		"provider_records": [{"id": "provider", "resource_id": "grain", "tile": center}],
		"account_id": 1, "account_resource_id": 1, "account_capacity": 1000000,
		"account_cash": 1000000, "delivery_callback": Callable(self, "_delivery"),
		"decision_interval": 20, "first_due_span": 20, "ticks_per_tile": 3,
		"hunger_rate": 1.0, "energy_rate": 0.5, "sleep_recovery": 50.0,
		"max_energy": 100.0, "start_hunger_base": 60.0, "start_hunger_span": 40,
		"start_energy_base": 60.0, "start_energy_span": 40,
		"ticks_per_day": 86400, "night_start_tick": 0, "night_end_tick": 4,
		"work_start_tick": 1, "work_end_tick": 8,
	}
	var detail = SettlementRuntimeScript.new(config)
	var session = SessionScript.new(detail)
	session.set_speed_level(3)
	var id: int = detail.agent_ids()[0]
	var before: Vector2 = detail.runtime().position_at(id, detail.kernel().tick_index())
	var ticks: int = session.advance_wall_micros(1000000)
	var after: Vector2 = detail.runtime().position_at(id, detail.kernel().tick_index())
	var moved: int = 0
	for aid in detail.agent_ids():
		if detail.runtime().position_at(aid, detail.kernel().tick_index()) != Vector2(663.0, 663.0):
			moved += 1
	print("V2_SESSION_MOTION_START ticks=%d before=%s after=%s changed=%s moved=%d counters=%s" % [ticks, str(before), str(after), str(before != after), moved, str(detail.counters())])
	session.set_speed_level(6)
	print("V2_SESSION_SPEED6 day=%d ticks=%d" % [session.current_day(), session.detail().kernel().tick_index()])
	session.set_speed_level(7)
	for _frame in range(60):
		session.advance_wall_micros(16666)
	print("V2_SESSION_SPEED7 day=%d ticks=%d last=%d" % [session.current_day(), session.detail().kernel().tick_index(), session.cohort().last_day()])
	session.set_speed_level(3)
	session.advance_wall_micros(1000000)
	var after_rebuild: Vector2 = session.detail().runtime().position_at(id, session.detail().kernel().tick_index())
	print("V2_SESSION_MOTION_REBUILD tick=%d pos=%s" % [session.detail().kernel().tick_index(), str(after_rebuild)])
	get_tree().quit(0)

func _delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass
