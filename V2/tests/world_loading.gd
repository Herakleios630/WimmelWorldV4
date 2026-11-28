extends Control

## world_loading.gd — sichtbare Ladeanzeige für den 4096²-Job (V2-902c).
##
## Treibt ausschließlich `TerrainGenerationJob` über mehrere Frames und zeigt
## Fortschritt sowie Chunk-Zähler. Es gibt keine Simulation, keine Agenten und
## keine Karten-/Tile-Darstellung. Im Headless-Modus startet die Szene
## fehlerfrei und beendet sich nach vollständiger Generierung mit Exitcode 0.

const TerrainGenerationJobScript = preload("res://src/world/terrain_generation_job.gd")
const WorldScaleScript = preload("res://src/world/world_scale.gd")

const STEP_BUDGET_USEC: int = 8000
const TEST_SEED: int = 20261109

var _job
var _label: Label
var _bar: ProgressBar
var _completed: bool = false


func _ready() -> void:
	_build_ui()
	_job = TerrainGenerationJobScript.new(
		WorldScaleScript.WORLD_TILES,
		WorldScaleScript.WORLD_TILES,
		TEST_SEED
	)
	_update_ui()
	if _job.is_done():
		_finish_loading()
	else:
		set_process(true)
	print("V2_WORLD_LOADING_STARTED")


func _process(_delta: float) -> void:
	if _completed or _job == null or _job.is_done():
		return
	_job.step(STEP_BUDGET_USEC)
	_update_ui()
	if _job.is_done():
		_finish_loading()


func _build_ui() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var background := ColorRect.new()
	background.color = Color(0.96, 0.96, 0.94)
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(background)

	_label = Label.new()
	_label.position = Vector2(40.0, 40.0)
	_label.add_theme_color_override("font_color", Color(0.12, 0.12, 0.12))
	add_child(_label)

	_bar = ProgressBar.new()
	_bar.position = Vector2(40.0, 76.0)
	_bar.size = Vector2(420.0, 24.0)
	_bar.min_value = 0.0
	_bar.max_value = 1.0
	_bar.value = 0.0
	_bar.show_percentage = true
	add_child(_bar)


func _update_ui() -> void:
	if _label == null or _bar == null or _job == null:
		return
	_bar.value = _job.progress()
	_label.text = (
		"Welt wird geladen ... %d%%   Zeilen: %d/%d   Chunks: %d/%d"
	) % [
		int(round(_job.progress() * 100.0)),
		_job.generated_rows(),
		_job.height(),
		_job.chunks_done(),
		_job.chunks_total(),
	]


func _finish_loading() -> void:
	if _completed:
		return
	_completed = true
	set_process(false)
	var result: Dictionary = _job.finish()
	if bool(result.get("ok", false)):
		_label.text = "Welt bereit: %dx%d, %d Chunks" % [
			int(result.get("width", 0)),
			int(result.get("height", 0)),
			_job.chunks_total(),
		]
		_bar.value = 1.0
		print("V2_WORLD_LOADING_DONE")
	else:
		_label.text = "Weltgenerierung fehlgeschlagen: %s" % str(result.get("errors", []))
		print("V2_WORLD_LOADING_FAILED")
	if DisplayServer.get_name() == "headless":
		get_tree().quit(0 if bool(result.get("ok", false)) else 1)
