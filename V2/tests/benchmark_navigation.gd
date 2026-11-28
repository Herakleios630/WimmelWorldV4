extends Node

## V2-503 technical navigation benchmark (local A* with/without cache).
##
## This is a technical navigation measurement only, not an M2 or M3 acceptance
## run. There is no hierarchy, no road graph, no JPS and no changed A* semantics.
## The raw numbers are meant to decide whether hierarchical routing (V2-503) has
## any measured need at all; they are not a proof that it is unnecessary.
##
## Fixed deterministic load for both modes:
## - WorldMap 128x128, walkable default true
## - vertical walls every 16 cells with a fixed 3-cell gap; no RNG
## - 200 unique start/goal pairs, reachability pre-checked and unreachable
##   candidates discarded; no Sim-RNG is used
## - 5 repetitions = 1000 requests in identical order for both modes
## - first 100 requests are warm-up, the remaining 900 are measured
## - mode `uncached`: GridPathfinder with max_cache_entries=0
## - mode `cached`: GridPathfinder with max_cache_entries=256
##
## Per query time is measured with Time.get_ticks_usec. Percentiles use
## nearest-rank on the sorted measured samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).
## Reported hits/misses/success/path_cells_total cover the measured window;
## cache_size is the end state after the run.

const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const SEED: int = 20261108
const MAP_SIZE: int = 128
const WALL_SPACING: int = 16
const WALL_GAP_HALF: int = 1
const UNIQUE_ROUTES: int = 200
const REPETITIONS: int = 5
const REQUESTS: int = UNIQUE_ROUTES * REPETITIONS
const WARMUP_REQUESTS: int = 100
const MEASURED_REQUESTS: int = REQUESTS - WARMUP_REQUESTS
const UNCACHED_MAX_ENTRIES: int = 0
const CACHED_MAX_ENTRIES: int = 256
const PAIR_STRIDE_A: int = 97
const PAIR_STRIDE_B: int = 131
const PAIR_OFFSET_A: int = 11
const PAIR_OFFSET_B: int = 5003

var _failures: Array[String] = []


func _ready() -> void:
	print(
		"V2_NAVIGATION_BENCH percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1"
	)
	var kernel = KernelScript.new(SEED)
	var rng_before: String = str(kernel.rng_streams().get_state())

	var built: Dictionary = _build_map()
	var map = built["map"]
	var obstacles: int = int(built["obstacles"])
	var pairs: Array = _build_pairs(map)

	var uncached_result: Dictionary = _run_mode(map, pairs, UNCACHED_MAX_ENTRIES)
	var cached_result: Dictionary = _run_mode(map, pairs, CACHED_MAX_ENTRIES)

	var rng_after: String = str(kernel.rng_streams().get_state())
	if rng_before != rng_after:
		_failures.append("benchmark consumed kernel RNG")

	_report("uncached", obstacles, uncached_result)
	_report("cached", obstacles, cached_result)
	_verify(uncached_result, cached_result)

	if _failures.is_empty():
		print("V2_NAVIGATION_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_NAVIGATION_BENCH_FAILED: " + failure)
		print("V2_NAVIGATION_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


## Build the fixed map. Each wall is a full vertical line with a centred gap, so
## the whole grid stays one connected walkable component.
func _build_map() -> Dictionary:
	var map = WorldMapScript.new(MAP_SIZE, MAP_SIZE, true)
	var obstacles: int = 0
	var x: int = WALL_SPACING
	while x < MAP_SIZE:
		var gap_y: int = (x / WALL_SPACING) * 8 + 4
		for y in range(MAP_SIZE):
			if abs(y - gap_y) <= WALL_GAP_HALF:
				continue
			map.set_walkable(x, y, false)
			obstacles += 1
		x += WALL_SPACING
	return {"map": map, "obstacles": obstacles}


## Deterministic request pairs from the row-major walkable cell list, using fixed
## integer strides only. Unreachable candidates are discarded after a pre-check
## with a throwaway uncached pathfinder; no Sim-RNG is consumed.
func _build_pairs(map) -> Array:
	var walkable: Array[Vector2i] = []
	for y in range(MAP_SIZE):
		for x in range(MAP_SIZE):
			if map.is_walkable(x, y):
				walkable.append(Vector2i(x, y))
	var cell_count: int = walkable.size()
	var checker = GridPathfinderScript.new(map, UNCACHED_MAX_ENTRIES)
	var pairs: Array = []
	var seen: Dictionary = {}
	var candidate: int = 0
	while pairs.size() < UNIQUE_ROUTES:
		var start: Vector2i = walkable[
			(candidate * PAIR_STRIDE_A + PAIR_OFFSET_A) % cell_count
		]
		var goal: Vector2i = walkable[
			(candidate * PAIR_STRIDE_B + PAIR_OFFSET_B) % cell_count
		]
		candidate += 1
		if start == goal:
			continue
		var key: String = "%d,%d|%d,%d" % [start.x, start.y, goal.x, goal.y]
		if seen.has(key):
			continue
		seen[key] = true
		if checker.find_path(start, goal).is_empty():
			continue
		pairs.append([start, goal])
	return pairs


## Run all requests in one mode and record the raw measured window.
func _run_mode(map, pairs: Array, max_entries: int) -> Dictionary:
	var pathfinder = GridPathfinderScript.new(map, max_entries)
	var samples: Array[int] = []
	var lengths: Array[int] = []
	var success: int = 0
	var path_cells_total: int = 0
	for request_index in range(REQUESTS):
		if request_index == WARMUP_REQUESTS:
			pathfinder.reset_statistics()
		var pair: Array = pairs[request_index % UNIQUE_ROUTES]
		var start: Vector2i = pair[0]
		var goal: Vector2i = pair[1]
		var started: int = Time.get_ticks_usec()
		var path: Array = pathfinder.find_path(start, goal)
		var elapsed: int = Time.get_ticks_usec() - started
		var length: int = path.size()
		lengths.append(length)
		if request_index >= WARMUP_REQUESTS:
			samples.append(elapsed)
			if length > 0:
				success += 1
			path_cells_total += length

	var sorted_samples: Array = samples.duplicate()
	sorted_samples.sort()
	return {
		"samples": sorted_samples,
		"lengths": lengths,
		"success": success,
		"path_cells_total": path_cells_total,
		"hits": pathfinder.hit_count(),
		"misses": pathfinder.miss_count(),
		"cache_size": pathfinder.size(),
	}


func _percentile(sorted_samples: Array, percentile: int) -> int:
	var count: int = sorted_samples.size()
	if count == 0:
		return -1
	var rank: int = int(ceil(float(percentile) * float(count) / 100.0))
	if rank < 1:
		rank = 1
	elif rank > count:
		rank = count
	return int(sorted_samples[rank - 1])


func _report(mode: String, obstacles: int, result: Dictionary) -> void:
	var samples: Array = result["samples"]
	var total_us: int = 0
	for sample in samples:
		total_us += int(sample)
	var max_us: int = int(samples[samples.size() - 1]) if not samples.is_empty() else -1
	print((
		"V2_NAVIGATION_BENCH mode=%s map=%dx%d obstacles=%d unique_routes=%d "
		+ "requests=%d measured=%d total_us=%d p50_us=%d p95_us=%d p99_us=%d "
		+ "max_us=%d hits=%d misses=%d cache_size=%d success=%d "
		+ "path_cells_total=%d"
	) % [
			mode,
			MAP_SIZE,
			MAP_SIZE,
			obstacles,
			UNIQUE_ROUTES,
			REQUESTS,
			samples.size(),
			total_us,
			_percentile(samples, 50),
			_percentile(samples, 95),
			_percentile(samples, 99),
			max_us,
			int(result["hits"]),
			int(result["misses"]),
			int(result["cache_size"]),
			int(result["success"]),
			int(result["path_cells_total"]),
		]
	)


func _verify(uncached_result: Dictionary, cached_result: Dictionary) -> void:
	var uncached_lengths: Array = uncached_result["lengths"]
	var cached_lengths: Array = cached_result["lengths"]
	_check_eq(uncached_lengths.size(), REQUESTS, "uncached request count")
	_check_eq(cached_lengths.size(), REQUESTS, "cached request count")

	var mismatches: int = 0
	for i in range(min(uncached_lengths.size(), cached_lengths.size())):
		if int(uncached_lengths[i]) != int(cached_lengths[i]):
			mismatches += 1
	_check_eq(mismatches, 0, "cached and uncached path lengths identical")

	_check_eq(
		int(uncached_result["success"]),
		MEASURED_REQUESTS,
		"uncached measured success count"
	)
	_check_eq(
		int(cached_result["success"]),
		MEASURED_REQUESTS,
		"cached measured success count"
	)
	_check_eq(
		int(uncached_result["success"]),
		int(cached_result["success"]),
		"cached and uncached success identical"
	)
	_check_eq(
		uncached_result["samples"].size(),
		MEASURED_REQUESTS,
		"uncached measured sample count"
	)
	_check_eq(
		cached_result["samples"].size(),
		MEASURED_REQUESTS,
		"cached measured sample count"
	)

	_check(int(uncached_result["cache_size"]) == 0, "uncached cache stays empty")
	_check(int(uncached_result["hits"]) == 0, "uncached has no cache hits")
	_check_eq(
		int(uncached_result["misses"]),
		MEASURED_REQUESTS,
		"uncached misses equal measured requests"
	)
	_check(
		int(cached_result["hits"]) > 0,
		"cached mode produces cache hits"
	)
	_check(
		int(cached_result["cache_size"]) <= CACHED_MAX_ENTRIES,
		"cached cache size <= %d" % CACHED_MAX_ENTRIES
	)
	_check(
		int(cached_result["misses"]) + int(cached_result["hits"])
			== MEASURED_REQUESTS,
		"cached hits and misses cover measured requests"
	)
	_check(
		int(uncached_result["path_cells_total"])
			== int(cached_result["path_cells_total"]),
		"cached and uncached path cells identical"
	)
