extends RefCounted

## terrain_generation_job.gd — inkrementelle Vollgenerierung (V2-902c).
##
## Erzeugt dieselben `walkable`-/`biomes`-Arrays wie
## `TerrainGenerator.generate()` für dieselbe Größe und denselben Seed, aber in
## kleinen Zeitbudgets über `step(max_usec)`. Die Zeilenerzeugung nutzt exakt
## die Helfer des synchronen Generators; die Largest-Component-Bereinigung nutzt
## denselben `LandComponentFilter`, ebenfalls zeitbudgetiert.
##
## Kein Sim-RNG, keine Sim-Clock, keine Events, keine Nodes, keine UI. Die
## einzige Zeitquelle ist `Time.get_ticks_usec` zur Budgetmessung. Das Ergebnis
## hängt ausschließlich von (width, height, seed) ab.
##
## Fortschritt:
## - `chunks_total()` / `chunks_done()` zählen 32er-Chunks (ceil pro Achse).
## - `generated_rows()` zählt fertige Zeilen (0 .. height).
## - `progress()` ist monoton in [0, 1] und wird erst mit dem finalen
##   Largest-Component-Pass 1.0.
##
## `step(max_usec > 0)` verarbeitet mindestens eine Einheit (Zeile bzw. Batch).
## `step(max_usec <= 0)` und `finish()` laufen ohne Zeitbudget bis zum Ende.

const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const LandComponentFilterScript = preload("res://src/world/land_component_filter.gd")

const PHASE_ROWS: int = 0
const PHASE_COMPONENT: int = 1
const PHASE_DONE: int = 2
const PHASE_CANCELLED: int = 3

var _width: int = 0
var _height: int = 0
var _seed: int = 0
var _walkable: PackedByteArray
var _biomes: PackedByteArray
var _layout: Dictionary = {}
var _generator
var _filter
var _phase: int = PHASE_ROWS
var _generated_rows: int = 0
var _chunks_x: int = 0
var _chunks_y: int = 0
var _chunks_total: int = 0
var _chunks_done: int = 0
var _errors: Array = []
var _cancelled_progress: float = 0.0


func _init(width: int, height: int, seed: int) -> void:
	_width = width
	_height = height
	_seed = seed
	_chunks_x = chunks_per_axis(width)
	_chunks_y = chunks_per_axis(height)
	_chunks_total = _chunks_x * _chunks_y
	_errors = []
	_walkable = PackedByteArray()
	_biomes = PackedByteArray()

	if width < 1:
		_errors.append("width must be >= 1")
	if height < 1:
		_errors.append("height must be >= 1")
	if not _errors.is_empty():
		_phase = PHASE_DONE
		return

	var count: int = width * height
	_walkable.resize(count)
	_biomes.resize(count)
	_generator = TerrainGeneratorScript.new()
	_layout = _generator._layout(width, height)
	_phase = PHASE_ROWS


static func chunks_per_axis(tiles: int) -> int:
	if tiles <= 0:
		return 0
	var chunk_tiles: int = WorldScaleScript.CHUNK_TILES
	return int((tiles + chunk_tiles - 1) / chunk_tiles)


static func chunk_counts_for(width: int, height: int) -> Vector2i:
	return Vector2i(chunks_per_axis(width), chunks_per_axis(height))


static func chunks_total_for(width: int, height: int) -> int:
	var counts: Vector2i = chunk_counts_for(width, height)
	return counts.x * counts.y


func width() -> int:
	return _width


func height() -> int:
	return _height


func seed() -> int:
	return _seed


func generated_rows() -> int:
	return _generated_rows


func chunks_done() -> int:
	return _chunks_done


func chunks_total() -> int:
	return _chunks_total


func progress() -> float:
	match _phase:
		PHASE_ROWS:
			if _height <= 0:
				return 0.0
			return clampf(float(_generated_rows) / float(_height + 1), 0.0, 1.0)
		PHASE_COMPONENT:
			var filter_progress: float = 0.0
			if _filter != null:
				filter_progress = _filter.progress()
			return clampf(
				(float(_height) + filter_progress) / float(_height + 1),
				0.0,
				1.0
			)
		PHASE_DONE:
			if not _errors.is_empty():
				return 0.0
			return 1.0
		PHASE_CANCELLED:
			return _cancelled_progress
		_:
			return 0.0


func is_done() -> bool:
	return _phase == PHASE_DONE or _phase == PHASE_CANCELLED


func is_cancelled() -> bool:
	return _phase == PHASE_CANCELLED


func errors() -> Array:
	return _errors.duplicate()


## Verarbeitet Zeilen bzw. Component-Batches bis zum Budget. Positives Budget
## garantiert mindestens eine Einheit. Rückgabe: `is_done()`.
func step(max_usec: int) -> bool:
	if is_done():
		return true

	if max_usec <= 0:
		while not is_done():
			_advance_once(0)
		return true

	var started_us: int = Time.get_ticks_usec()
	var did_work: bool = false
	while not is_done():
		if did_work and Time.get_ticks_usec() - started_us >= max_usec:
			break
		var remaining: int = 0
		if not did_work:
			remaining = max_usec
		else:
			remaining = max(1, max_usec - (Time.get_ticks_usec() - started_us))
		_advance_once(remaining)
		did_work = true
	return is_done()


## Treibt den Job ohne Budget zu Ende und liefert das Ergebnis.
func finish() -> Dictionary:
	if not is_done():
		step(0)
	return result()


## Aktuelles Ergebnis. `ok` ist nur nach erfolgreicher Finalisierung true;
## während der Generierung sind die Arrays bereits vollständig allokiert.
func result() -> Dictionary:
	return {
		"ok": _phase == PHASE_DONE and _errors.is_empty(),
		"width": max(0, _width),
		"height": max(0, _height),
		"seed": _seed,
		"walkable": _walkable,
		"biomes": _biomes,
		"errors": _errors.duplicate(),
	}


## Bricht die Generierung sauber ab. Danach ist der Job terminal, das Ergebnis
## ist `ok == false` mit Fehler "cancelled" und leeren Arrays.
func cancel() -> void:
	if is_done():
		return
	_cancelled_progress = progress()
	_phase = PHASE_CANCELLED
	_errors.append("cancelled")
	_walkable = PackedByteArray()
	_biomes = PackedByteArray()
	_filter = null
	_generator = null


func _advance_once(budget_usec: int) -> void:
	match _phase:
		PHASE_ROWS:
			_generate_next_row()
		PHASE_COMPONENT:
			if _filter.step(budget_usec):
				_phase = PHASE_DONE


func _generate_next_row() -> void:
	var y: int = _generated_rows
	_generator._generate_row(y, _width, _layout, _seed, _walkable, _biomes)
	_generated_rows += 1
	if _generated_rows >= _height:
		_chunks_done = _chunks_total
		_begin_component()
	else:
		var full_bands: int = int(_generated_rows / WorldScaleScript.CHUNK_TILES)
		_chunks_done = full_bands * _chunks_x


func _begin_component() -> void:
	_generator = null
	_filter = LandComponentFilterScript.new()
	_filter.start(_width, _height, _walkable, _biomes)
	_phase = PHASE_COMPONENT
