extends Node2D

## Gemeinsame V2-Szene: Terrain, Content, Ressourcen und laufende Agenten.
##
## Die Node selbst simuliert nichts. Eine echte SettlementRuntime wird vorher
## aufgebaut und nur als Snapshot/Positionen an den lesenden Chunk-Renderer
## uebergeben.

const BuilderScript = preload("res://src/world/procedural_world_builder.gd")
const TerrainWorldMapScript = preload("res://src/world/terrain_world_map.gd")
const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const ChunkTerrainViewScript = preload("res://src/view/chunk_terrain_view.gd")
const CohortModeSessionScript = preload("res://src/runtime/cohort_mode_session.gd")
const SpeedProfileScript = preload("res://src/kernel/speed_profile.gd")

const SIZE: int = 4096
const SEED: int = 20261109
const AGENTS: int = 300

var _view
var _runtime
var _session
var _tick: int = 0
var _field_accum: float = 0.0


func _process(delta: float) -> void:
	if _runtime == null or _view == null:
		return
	if _session != null:
		_session.advance_wall_micros(int(delta * 1000000.0))
		if _session.mode() == "cohort":
			_view.set_agent_markers([])
			_view.set_animal_markers([])
		else:
			_runtime = _session.detail()
			_tick = _runtime.kernel().tick_index()
			_view.set_agent_markers(_markers(_runtime, _tick))
	else:
		_tick += 1
		_runtime.advance_to(_tick)
		_view.set_agent_markers(_markers(_runtime, _tick))
	_view.set_calendar_day(_session.current_day() if _session != null else 0)
	_field_accum += delta
	if _field_accum >= 0.25:
		_field_accum = 0.0
		_view.set_field_states(_field_states(_runtime))


func _ready() -> void:
	var content: Dictionary = BuilderScript.new().build(SEED, SIZE, SIZE)
	var settlement: Dictionary = content["settlements"][0]
	var center: Vector2i = settlement["center"]
	var world = TerrainWorldMapScript.new(SIZE, SIZE, SEED, 256)
	if not world.apply_content_snapshot(content):
		printerr("V2_UNIFIED_VISUAL_SMOKE_FAILED")
		get_tree().quit(1)
		return
	var config: Dictionary = {
		"seed": SEED,
		"agent_count": AGENTS,
		"world_size": SIZE,
		"total_ticks": 600,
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
		"spawn_radius": 36,
	}
	var runtime = SettlementRuntimeScript.new(config, world)
	if not runtime.is_configured():
		printerr("V2_UNIFIED_VISUAL_SMOKE_FAILED: " + runtime.config_error())
		get_tree().quit(1)
		return
	runtime.advance_to(0)
	_runtime = runtime
	_session = CohortModeSessionScript.new(runtime)
	_session.set_speed_level(3)
	_tick = 0

	_view = ChunkTerrainViewScript.new()
	_view.name = "UnifiedChunkTerrainView"
	add_child(_view)
	# full minimap disabled for profiling
	_view.set_world_content(runtime.world_content())
	_view.set_agent_markers(_markers(runtime, _tick))
	var animal_markers: Array = _animal_markers(runtime)
	if animal_markers.is_empty():
		printerr("V2_UNIFIED_VISUAL_SMOKE_FAILED: no livestock markers")
		get_tree().quit(1)
		return
	_view.set_animal_markers(animal_markers)
	_view.set_field_states(_field_states(runtime))
	_view.set_speed_status(_speed_text())
	_view.set_calendar_day(_session.current_day())
	_view.set_camera_center(Vector2(center))
	_view.start_loading()
	print("V2_UNIFIED_VISUAL_SMOKE_OK")


func _field_states(runtime) -> Dictionary:
	var result: Dictionary = {}
	var farming = runtime.farming()
	if farming == null:
		return result
	for field_id in farming.field_ids():
		var field: Dictionary = farming.get_field(field_id)
		var state: String = String(field.get("crop_state", "fallow"))
		if state == "growing" and not bool(field.get("maintenance_done", true)):
			state = "growing_unmaintained"
		result[field_id] = state
	return result


func _speed_text() -> String:
	if _session == null:
		return "Speed: 1x"
	return "Speed %d: %s   Agents: %s" % [
		_session.speed_level(),
		SpeedProfileScript.profile(_session.speed_level()).get("label", "?"),
		"on" if _session.render_agents() else "off",
	]


func _input(event: InputEvent) -> void:
	if not (event is InputEventKey) or not event.pressed or _session == null:
		return
	var code: int = int(event.keycode)
	if code >= KEY_0 and code <= KEY_9:
		var level: int = code - KEY_0
		_session.set_speed_level(level)
		_runtime = _session.detail()
		_view.set_agent_rendering_enabled(_session.render_agents())
		_view.set_animal_rendering_enabled(_session.render_agents())
		_view.set_agent_markers(_markers(_runtime, _runtime.kernel().tick_index()))
		_view.set_speed_status(_speed_text())
		_view.set_calendar_day(_session.current_day())
	_view.set_calendar_day(_session.current_day())


func _animal_markers(runtime) -> Array:
	var livestock = runtime.livestock()
	if livestock == null:
		return []
	return livestock.visual_markers(SEED)


func _markers(runtime, tick: int) -> Array:
	var markers: Array = []
	var store = runtime.store()
	var activity_array: Array = store.get_state().get("activity", [])
	var slice = runtime.runtime()
	for id in runtime.agent_ids():
		var slot: int = store.get_slot(id)
		var activity: int = 0
		if slot >= 0 and slot < activity_array.size():
			activity = int(activity_array[slot])
		markers.append({
			"id": id,
			"position": slice.position_at(id, tick),
			"activity": activity,
		})
	return markers


func _delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass
