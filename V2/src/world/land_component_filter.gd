extends RefCounted

## land_component_filter.gd — schrittweise Largest-Component-Bereinigung.
##
## Dieselbe Semantik wie der bisherige synchrone Pass in `terrain_generator.gd`:
## Die größte 4-Nachbar-Landkomponente bleibt Land, alle anderen Landzellen
## werden Wasser. Reihenfolge ist row-major; Gleichstände bleiben beim zuerst
## gefundenen Bestand (nur strikt größere Flächen ersetzen). Nachbarreihenfolge
## ist links, rechts, oben, unten.
##
## Der Filter arbeitet in drei Phasen (SCAN, KEEP, CLEAR) und kann über `step`
## zeitbudgetiert laufen. `Time.get_ticks_usec` wird ausschließlich zur
## Budgetmessung verwendet, nie als Simulations- oder Ergebniszeit. `step(0)`
## läuft ohne Zeitmessung bis zum Ende und ist der synchrone Pfad.
##
## `start` übernimmt die übergebenen PackedArrays als Arbeitsreferenzen; die
## CLEAR-Phase mutiert sie in place, genau wie der synchrone Pass.

const PHASE_SCAN: int = 0
const PHASE_KEEP: int = 1
const PHASE_CLEAR: int = 2
const PHASE_DONE: int = 3

const BATCH: int = 4096

var _width: int = 0
var _height: int = 0
var _count: int = 0
var _walkable: PackedByteArray
var _biomes: PackedByteArray
var _visited: PackedByteArray
var _keep: PackedByteArray
var _queue: PackedInt32Array
var _best_cells: PackedInt32Array
var _best_size: int = 0
var _scan_index: int = 0
var _head: int = 0
var _active: bool = false
var _phase: int = PHASE_DONE
var _keep_index: int = 0
var _clear_index: int = 0


func start(
	width: int,
	height: int,
	walkable: PackedByteArray,
	biomes: PackedByteArray
) -> void:
	_width = max(0, width)
	_height = max(0, height)
	_count = _width * _height
	_walkable = walkable
	_biomes = biomes
	_visited = PackedByteArray()
	_visited.resize(_count)
	_keep = PackedByteArray()
	_queue = PackedInt32Array()
	_best_cells = PackedInt32Array()
	_best_size = 0
	_scan_index = 0
	_head = 0
	_active = false
	_keep_index = 0
	_clear_index = 0
	_phase = PHASE_SCAN if _count > 0 else PHASE_DONE


func done() -> bool:
	return _phase == PHASE_DONE


## Fortschritt in [0, 1]. SCAN zählt halb, KEEP und CLEAR je ein Viertel.
func progress() -> float:
	match _phase:
		PHASE_SCAN:
			if _count <= 0:
				return 1.0
			return 0.5 * clampf(float(_scan_index) / float(_count), 0.0, 1.0)
		PHASE_KEEP:
			var keep_ratio: float = 1.0
			if _best_size > 0:
				keep_ratio = clampf(float(_keep_index) / float(_best_size), 0.0, 1.0)
			return 0.5 + 0.25 * keep_ratio
		PHASE_CLEAR:
			var clear_ratio: float = 1.0
			if _count > 0:
				clear_ratio = clampf(float(_clear_index) / float(_count), 0.0, 1.0)
			return 0.75 + 0.25 * clear_ratio
		_:
			return 1.0


## Verarbeitet Arbeit bis zum Budget. `budget_usec <= 0` bedeutet unbegrenzt
## (synchroner Pfad, keine Clock-Abfrage). Ein positiver Call verarbeitet
## mindestens einen Batch und gibt danach `done()` zurück.
func step(budget_usec: int) -> bool:
	if _phase == PHASE_DONE:
		return true
	if budget_usec <= 0:
		while _phase != PHASE_DONE:
			_advance_phase()
		return true
	var started_us: int = Time.get_ticks_usec()
	var did_work: bool = false
	while _phase != PHASE_DONE:
		if did_work and Time.get_ticks_usec() - started_us >= budget_usec:
			break
		_advance_phase()
		did_work = true
	return _phase == PHASE_DONE


func _advance_phase() -> void:
	match _phase:
		PHASE_SCAN:
			_scan_batch()
		PHASE_KEEP:
			_keep_batch()
		PHASE_CLEAR:
			_clear_batch()


func _scan_batch() -> void:
	var processed: int = 0
	while processed < BATCH:
		if _active:
			if _head >= _queue.size():
				if _queue.size() > _best_size:
					_best_size = _queue.size()
					_best_cells = _queue
				_queue = PackedInt32Array()
				_head = 0
				_active = false
				continue
			var current: int = _queue[_head]
			_head += 1
			var x: int = current % _width
			var y: int = int(current / _width)
			if x > 0:
				_enqueue_land(current - 1)
			if x < _width - 1:
				_enqueue_land(current + 1)
			if y > 0:
				_enqueue_land(current - _width)
			if y < _height - 1:
				_enqueue_land(current + _width)
			processed += 1
			continue

		if _scan_index >= _count:
			_begin_apply()
			return
		var index: int = _scan_index
		_scan_index += 1
		processed += 1
		if _walkable[index] == 0 or _visited[index] != 0:
			continue
		_visited[index] = 1
		_queue = PackedInt32Array()
		_queue.append(index)
		_head = 0
		_active = true


func _enqueue_land(index: int) -> void:
	if _walkable[index] == 0 or _visited[index] != 0:
		return
	_visited[index] = 1
	_queue.append(index)


func _begin_apply() -> void:
	_keep = PackedByteArray()
	_keep.resize(_count)
	_keep_index = 0
	_clear_index = 0
	if _best_size == 0:
		_phase = PHASE_DONE
		return
	_phase = PHASE_KEEP


func _keep_batch() -> void:
	var processed: int = 0
	while processed < BATCH and _keep_index < _best_cells.size():
		_keep[_best_cells[_keep_index]] = 1
		_keep_index += 1
		processed += 1
	if _keep_index >= _best_cells.size():
		_phase = PHASE_CLEAR


func _clear_batch() -> void:
	var processed: int = 0
	while processed < BATCH and _clear_index < _count:
		var index: int = _clear_index
		_clear_index += 1
		processed += 1
		if _walkable[index] != 0 and _keep[index] == 0:
			_walkable[index] = 0
			_biomes[index] = 0
	if _clear_index >= _count:
		_phase = PHASE_DONE
