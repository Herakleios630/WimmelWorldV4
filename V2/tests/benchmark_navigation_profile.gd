extends Node

## V2 navigation profile benchmark (technical reference only, V2-503 hint).
##
## This is a technical navigation profiling run, not an M2 or M3 acceptance run.
## There is no hierarchy, no road graph, no JPS, no smoothing, no teleports and
## no changed A* semantics. The raw numbers only describe the existing local A*
## with and without cache under a fixed load; they do not prove that V2-503 is
## unnecessary or necessary.
##
## Fixed deterministic load:
## - WorldMap 128x128, walkable default true
## - vertical walls every 16 cells with a fixed 3-cell gap; no RNG
## - 1000 unique start/goal pairs, reachability pre-checked with the existing
##   pathfinder; the pre-check is not measured and no Sim-RNG is used
## - modes:
##   cached_1k   : 1000 requests, each unique route once, cache max 1024
##   cached_10k  : 10000 requests, the 1000 routes repeated 10 times, cache 1024
##   uncached_1k : 1000 requests, each unique route once, cache max 0 (reference)
## - 50 warm-up requests per mode, the remaining requests are measured
##
## Per query time uses Time.get_ticks_usec (wall clock) around find_path only.
## The simulation clock, scheduler and RNG are captured before and after the
## run and compared; no simulation clock or scheduler state is used or changed.
## Percentiles use nearest-rank on the sorted measured samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).
## Reported hits/misses/success/path_cells_total cover the measured window;
## cache_size is the end state after the mode run.

const WorldMapScript = preload("res://src/world/world_map.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

const SEED: int = 20261108
const MAP_SIZE: int = 128
const WALL_SPACING: int = 16
const WALL_GAP_HALF: int = 1
const UNIQUE_ROUTES: int = 1000
const REPETITIONS: int = 10
const REQUESTS_1K: int = UNIQUE_ROUTES
const REQUESTS_10K: int = UNIQUE_ROUTES * REPETITIONS
const WARMUP_REQUESTS: int = 50
const CACHE_MAX_ENTRIES: int = 1024
const UNCACHED_MAX_ENTRIES: int = 0
const PAIR_STRIDE_A: int = 97
const PAIR_STRIDE_B: int = 131
const PAIR_OFFSET_A: int = 11
const PAIR_OFFSET_B: int = 5003

var _failures: Array[String] = []


func _ready() -> void:
	print(
		"V2_NAVIGATION_PROFILE percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1"
	)
	var kernel = KernelScript.new(SEED)
	var rng_before: Dictionary = kernel.rng_streams().get_state()
	var clock_before: Dictionary = kernel.clock().get_state()
	var scheduler_before: Dictionary = kernel.scheduler().get_state()

	var built: Dictionary = _build_map()
	var map = built["map"]
	var obstacles: int = int(built["obstacles"])
	var map_version_before: int = map.map_version()
	var pairs: Array = _build_pairs(map)

	var cached_1k: Dictionary = _run_mode(
		map, pairs, REQUESTS_1K, CACHE_MAX_ENTRIES
	)
	var cached_10k: Dictionary = _run_mode(
		map, pairs, REQUESTS_10K, CACHE_MAX_ENTRIES
	)
	var uncached_1k: Dictionary = _run_mode(
		map, pairs, REQUESTS_1K, UNCACHED_MAX_ENTRIES
	)

	var rng_after: Dictionary = kernel.rng_streams().get_state()
	var clock_after: Dictionary = kernel.clock().get_state()
	var scheduler_after: Dictionary = kernel.scheduler().get_state()

	_report("cached_1k", obstacles, cached_1k)
	_report("cached_10k", obstacles, cached_10k)
	_report("uncached_1k", obstacles, uncached_1k)
	_verify(
		pairs,
		cached_1k,
		cached_10k,
		uncached_1k,
		map_version_before,
		int(map.map_version()),
		rng_before,
		rng_after,
		clock_before,
		clock_after,
		scheduler_before,
		scheduler_after
	)

	if _failures.is_empty():
		print("V2_NAVIGATION_PROFILE_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_NAVIGATION_PROFILE_FAILED: " + failure)
		print("V2_NAVIGATION_PROFILE_FAILED")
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
## with a throwaway uncached pathfinder; no Sim-RNG is consumed and the
## pre-check is not part of any measurement.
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


## Run one mode: a fixed number of requests over the shared unique route list.
## The first WARMUP_REQUESTS requests are warm-up; statistics are reset at the
## boundary so hits/misses/success/path_cells_total cover the measured window.
func _run_mode(
	map, pairs: Array, requests: int, max_entries: int
) -> Dictionary:
	var pathfinder = GridPathfinderScript.new(map, max_entries)
	var samples: Array[int] = []
	var lengths: Array[int] = []
	var success: int = 0
	var path_cells_total: int = 0
	for request_index in range(requests):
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
		"requests": requests,
		"measured": samples.size(),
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
		"V2_NAVIGATION_PROFILE mode=%s map=%dx%d obstacles=%d "
		+ "unique_routes=%d requests=%d measured=%d total_us=%d "
		+ "p50_us=%d p95_us=%d p99_us=%d max_us=%d hits=%d misses=%d "
		+ "cache_size=%d success=%d path_cells_total=%d"
	) % [
			mode,
			MAP_SIZE,
			MAP_SIZE,
			obstacles,
			UNIQUE_ROUTES,
			int(result["requests"]),
			int(result["measured"]),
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


func _verify(
	pairs: Array,
	cached_1k: Dictionary,
	cached_10k: Dictionary,
	uncached_1k: Dictionary,
	map_version_before: int,
	map_version_after: int,
	rng_before: Dictionary,
	rng_after: Dictionary,
	clock_before: Dictionary,
	clock_after: Dictionary,
	scheduler_before: Dictionary,
	scheduler_after: Dictionary
) -> void:
	_check_eq(pairs.size(), UNIQUE_ROUTES, "unique route count")
	_check_eq(
		int(cached_1k["requests"]),
		REQUESTS_1K,
		"cached_1k request count"
	)
	_check_eq(
		int(cached_10k["requests"]),
		REQUESTS_10K,
		"cached_10k request count"
	)
	_check_eq(
		int(uncached_1k["requests"]),
		REQUESTS_1K,
		"uncached_1k request count"
	)
	_check_eq(
		int(cached_1k["measured"]),
		REQUESTS_1K - WARMUP_REQUESTS,
		"cached_1k measured count"
	)
	_check_eq(
		int(cached_10k["measured"]),
		REQUESTS_10K - WARMUP_REQUESTS,
		"cached_10k measured count"
	)
	_check_eq(
		int(uncached_1k["measured"]),
		REQUESTS_1K - WARMUP_REQUESTS,
		"uncached_1k measured count"
	)

	var cached_1k_lengths: Array = cached_1k["lengths"]
	var cached_10k_lengths: Array = cached_10k["lengths"]
	var uncached_1k_lengths: Array = uncached_1k["lengths"]
	_check_eq(
		cached_1k_lengths.size(),
		REQUESTS_1K,
		"cached_1k path length samples"
	)
	_check_eq(
		cached_10k_lengths.size(),
		REQUESTS_10K,
		"cached_10k path length samples"
	)
	_check_eq(
		uncached_1k_lengths.size(),
		REQUESTS_1K,
		"uncached_1k path length samples"
	)

	var mismatches_1k: int = 0
	for i in range(min(cached_1k_lengths.size(), uncached_1k_lengths.size())):
		if int(cached_1k_lengths[i]) != int(uncached_1k_lengths[i]):
			mismatches_1k += 1
	_check_eq(
		mismatches_1k, 0, "cached_1k and uncached_1k path lengths identical"
	)

	var mismatches_repetition: int = 0
	for i in range(cached_10k_lengths.size()):
		var reference_index: int = i % UNIQUE_ROUTES
		var expected: int = int(cached_1k_lengths[reference_index])
		if int(cached_10k_lengths[i]) != expected:
			mismatches_repetition += 1
	_check_eq(
		mismatches_repetition, 0,
		"cached_10k path lengths identical per repetition"
	)

	_check_eq(
		int(cached_1k["success"]),
		REQUESTS_1K - WARMUP_REQUESTS,
		"cached_1k measured success count"
	)
	_check_eq(
		int(cached_10k["success"]),
		REQUESTS_10K - WARMUP_REQUESTS,
		"cached_10k measured success count"
	)
	_check_eq(
		int(uncached_1k["success"]),
		REQUESTS_1K - WARMUP_REQUESTS,
		"uncached_1k measured success count"
	)
	_check_eq(
		int(cached_1k["success"]),
		int(uncached_1k["success"]),
		"cached_1k and uncached_1k success identical"
	)
	_check_eq(
		int(cached_1k["path_cells_total"]),
		int(uncached_1k["path_cells_total"]),
		"cached_1k and uncached_1k path cells identical"
	)
	var expected_10k_total: int = 0
	for i in range(WARMUP_REQUESTS, REQUESTS_10K):
		expected_10k_total += int(cached_1k_lengths[i % UNIQUE_ROUTES])
	_check_eq(
		int(cached_10k["path_cells_total"]),
		expected_10k_total,
		"cached_10k path cells match the measured window"
	)

	_check(int(uncached_1k["cache_size"]) == 0, "uncached_1k cache stays empty")
	_check(int(uncached_1k["hits"]) == 0, "uncached_1k has no cache hits")
	_check_eq(
		int(uncached_1k["misses"]),
		REQUESTS_1K - WARMUP_REQUESTS,
		"uncached_1k misses equal measured requests"
	)
	_check(
		int(cached_1k["cache_size"]) <= CACHE_MAX_ENTRIES,
		"cached_1k cache size <= %d" % CACHE_MAX_ENTRIES
	)
	_check(
		int(cached_10k["cache_size"]) <= CACHE_MAX_ENTRIES,
		"cached_10k cache size <= %d" % CACHE_MAX_ENTRIES
	)
	_check(
		int(cached_10k["hits"]) > 0,
		"cached_10k produces cache hits"
	)
	_check(
		int(cached_1k["misses"]) + int(cached_1k["hits"])
			== REQUESTS_1K - WARMUP_REQUESTS,
		"cached_1k hits and misses cover measured requests"
	)
	_check(
		int(cached_10k["misses"]) + int(cached_10k["hits"])
			== REQUESTS_10K - WARMUP_REQUESTS,
		"cached_10k hits and misses cover measured requests"
	)

	_check_eq(
		map_version_after,
		map_version_before,
		"pathfinding does not mutate the map"
	)
	_check(
		str(rng_after) == str(rng_before),
		"benchmark does not touch kernel RNG state"
	)
	_check(
		str(clock_after) == str(clock_before),
		"benchmark does not touch simulation clock state"
	)
	_check(
		str(scheduler_after) == str(scheduler_before),
		"benchmark does not touch scheduler state"
	)
