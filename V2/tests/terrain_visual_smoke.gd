extends Node2D

## terrain_visual_smoke.gd — Fenster-Szene fuer den 8-px-Chunk-Renderer (V2-902b).
##
## Die Szene baut einen separaten prozeduralen Content-Snapshot und haengt eine
## lesende `ChunkTerrainView`-Node ein. Headless ist der Aufbau identisch; es
## gibt keine Simulationsschritte, keine Events, kein RNG und keinen Clock-Zugriff.

const ChunkTerrainViewScript = preload("res://src/view/chunk_terrain_view.gd")
const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")

var _terrain_view


func _ready() -> void:
	var content: Dictionary = ProceduralWorldBuilderScript.new().build()
	_terrain_view = ChunkTerrainViewScript.new()
	_terrain_view.name = "ChunkTerrainView"
	add_child(_terrain_view)
	_terrain_view.set_world_content(content)
	var focus := _first_city_center(content)
	if focus != Vector2i(-1, -1):
		_terrain_view.set_camera_center(Vector2(focus))
		_terrain_view.start_loading()
	print("V2_TERRAIN_VISUAL_SMOKE_OK")


func _first_city_center(content: Dictionary) -> Vector2i:
	for settlement in content.get("settlements", []):
		if String(settlement.get("kind", "")) == "city":
			return settlement.get("center", Vector2i(-1, -1))
	return Vector2i(-1, -1)
