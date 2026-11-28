extends Node


const WorldScaleScript = preload("res://src/world/world_scale.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const TerrainGenerationJobScript = preload("res://src/world/terrain_generation_job.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const ClockScript = preload("res://src/kernel/sim_clock.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_incremental_matches_sync()
	_test_progress_and_chunks()
	_test_step_budget_and_finalization()
	_test_seed_reproducibility()
	_test_no_rng_clock_or_worldmap_mutation()
	_test_world_scale_4096_chunks()
	_test_invalid_dimensions_and_cancel()

	if _failures.is_empty():
		print("V2_TERRAIN_GENERATION_JOB_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_TERRAIN_GENERATION_JOB_TESTS_FAILED: " + failure)
		print("V2_TERRAIN_GENERATION_JOB_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _run_to_end(job, budget_usec: int) -> void:
	var guard: int = 0
	while not job.is_done() and guard < 200000:
		job.step(budget_usec)
		guard += 1
	if not job.is_done():
		_failures.append("job did not finish within guard")


func _test_incremental_matches_sync() -> void:
	var width: int = 256
	var height: int = 192
	var seed: int = 20261109

	var job = TerrainGenerationJobScript.new(width, height, seed)
	_run_to_end(job, 200)
	var job_result: Dictionary = job.finish()
	var sync_result: Dictionary = TerrainGeneratorScript.new().generate(width, height, seed)

	_check(bool(job_result.get("ok", false)), "incremental job result ok")
	_check(bool(sync_result.get("ok", false)), "sync result ok")
	_check_eq(int(job_result.get("width", 0)), width, "incremental width")
	_check_eq(int(job_result.get("height", 0)), height, "incremental height")
	_check_eq(int(job_result.get("seed", 0)), seed, "incremental seed")
	_check_eq(job_result.get("errors", []), [], "incremental has no errors")
	_check(
		job_result.get("walkable") == sync_result.get("walkable"),
		"incremental walkable equals synchronous walkable"
	)
	_check(
		job_result.get("biomes") == sync_result.get("biomes"),
		"incremental biomes equal synchronous biomes"
	)
	_check_eq(
		(job_result.get("walkable") as PackedByteArray).size(),
		width * height,
		"incremental walkable fully sized"
	)


func _test_progress_and_chunks() -> void:
	var width: int = 256
	var height: int = 192
	var job = TerrainGenerationJobScript.new(width, height, 111)

	_check_eq(job.chunks_total(), 48, "256x192 has 8x6=48 chunks")
	_check_eq(job.chunks_done(), 0, "no chunks done before stepping")
	_check_eq(job.generated_rows(), 0, "no rows generated before stepping")
	_check_eq(job.progress(), 0.0, "progress starts at 0")

	var last_progress: float = job.progress()
	var last_chunks: int = job.chunks_done()
	var monotonic: bool = true
	var in_range: bool = true
	var chunk_multiple: bool = true

	while not job.is_done():
		job.step(100)
		var current_progress: float = job.progress()
		var current_chunks: int = job.chunks_done()
		if current_progress < last_progress - 0.000001:
			monotonic = false
		if current_progress < 0.0 or current_progress > 1.0:
			in_range = false
		if current_chunks < last_chunks:
			monotonic = false
		if current_chunks > job.chunks_total():
			in_range = false
		if current_chunks % 8 != 0 and current_chunks != job.chunks_total():
			chunk_multiple = false
		last_progress = current_progress
		last_chunks = current_chunks

	_check(monotonic, "progress and chunks_done are monotonic")
	_check(in_range, "progress stays in [0, 1] and chunks stay within total")
	_check(chunk_multiple, "chunks_done advances in full chunk rows")
	_check_eq(job.chunks_done(), 48, "all chunks done at the end")
	_check_eq(job.generated_rows(), 192, "all rows generated at the end")
	_check_eq(job.progress(), 1.0, "progress is 1.0 when done")


func _test_step_budget_and_finalization() -> void:
	var width: int = 256
	var height: int = 192
	var job = TerrainGenerationJobScript.new(width, height, 7)

	job.step(1)
	_check(job.generated_rows() >= 1, "positive budget generates at least one row")
	_check(not job.is_done(), "not done after first row")

	while job.generated_rows() < height and not job.is_done():
		job.step(1)

	_check_eq(job.generated_rows(), height, "all rows generated")
	_check_eq(job.chunks_done(), job.chunks_total(), "chunks_done reaches total before finalization")
	_check(not job.is_done(), "job is not done before the largest-component pass")
	_check(job.progress() < 1.0, "progress is below 1.0 before finalization")

	var partial: Dictionary = job.result()
	_check(not bool(partial.get("ok", true)), "partial result is not ok")

	var final_result: Dictionary = job.finish()
	_check(bool(final_result.get("ok", false)), "finalized result is ok")
	_check(job.is_done(), "job done after finalization")
	_check_eq(job.progress(), 1.0, "progress is 1.0 after finalization")


func _test_seed_reproducibility() -> void:
	var width: int = 128
	var height: int = 96

	var first = TerrainGenerationJobScript.new(width, height, 12345)
	_run_to_end(first, 250)
	var first_result: Dictionary = first.finish()

	var second = TerrainGenerationJobScript.new(width, height, 12345)
	_run_to_end(second, 5000)
	var second_result: Dictionary = second.finish()

	var other = TerrainGenerationJobScript.new(width, height, 54321)
	_run_to_end(other, 250)
	var other_result: Dictionary = other.finish()

	_check(
		first_result.get("walkable") == second_result.get("walkable"),
		"same seed -> identical walkable"
	)
	_check(
		first_result.get("biomes") == second_result.get("biomes"),
		"same seed -> identical biomes"
	)
	_check(
		first_result.get("walkable") != other_result.get("walkable")
		or first_result.get("biomes") != other_result.get("biomes"),
		"different seed -> different arrays"
	)


func _test_no_rng_clock_or_worldmap_mutation() -> void:
	var kernel = KernelScript.new(987654)
	var rng_before: Dictionary = kernel.rng_streams().get_state()

	var clock = ClockScript.new()
	clock.advance_ticks(1234)
	var clock_before: Dictionary = clock.get_state()

	var map = WorldMapScript.new(8, 8, true)
	map.set_walkable(1, 1, false)
	var map_before: Dictionary = map.get_state()

	var job = TerrainGenerationJobScript.new(128, 96, 20261109)
	_run_to_end(job, 200)
	job.finish()

	var rng_after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(rng_after["base_seed"], rng_before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			rng_after["streams"][stream_name],
			rng_before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)
	_check_eq(clock.get_state(), clock_before, "sim clock state unchanged")
	_check_eq(map.get_state(), map_before, "existing WorldMap is not mutated")


func _test_world_scale_4096_chunks() -> void:
	_check_eq(WorldScaleScript.chunks_per_axis(4096), 128, "4096 tiles = 128 chunks per axis")
	_check_eq(WorldScaleScript.total_chunks(4096), 16384, "4096 world = 16384 chunks")
	_check_eq(
		TerrainGenerationJobScript.chunks_total_for(4096, 4096),
		16384,
		"job chunk helper agrees with world scale"
	)

	var job = TerrainGenerationJobScript.new(4096, 4096, 20261109)
	_check_eq(job.chunks_total(), 16384, "4096 job exposes 16384 chunks")
	_check_eq(job.chunks_done(), 0, "4096 job starts at 0 chunks")
	_check_eq(job.generated_rows(), 0, "4096 job starts at 0 rows")
	_check_eq(job.progress(), 0.0, "4096 job progress starts at 0")
	job.cancel()
	_check(job.is_done(), "4096 job is terminal after cancel")
	var cancelled: Dictionary = job.result()
	_check(not bool(cancelled.get("ok", true)), "cancelled job result is not ok")
	_check(not cancelled.get("errors", []).is_empty(), "cancelled job reports an error")
	_check_eq((cancelled.get("walkable") as PackedByteArray).size(), 0, "cancel clears walkable")


func _test_invalid_dimensions_and_cancel() -> void:
	var zero_width = TerrainGenerationJobScript.new(0, 16, 1)
	_check(zero_width.is_done(), "zero width job is terminal")
	var zero_width_result: Dictionary = zero_width.result()
	_check(not bool(zero_width_result.get("ok", true)), "zero width result is not ok")
	_check(not zero_width_result.get("errors", []).is_empty(), "zero width reports an error")
	_check_eq((zero_width_result.get("walkable") as PackedByteArray).size(), 0, "zero width empty arrays")

	var zero_height = TerrainGenerationJobScript.new(16, 0, 1)
	_check(zero_height.is_done(), "zero height job is terminal")
	_check(not bool(zero_height.result().get("ok", true)), "zero height result is not ok")

	var cancelled = TerrainGenerationJobScript.new(128, 96, 1)
	cancelled.step(1)
	var progress_before_cancel: float = cancelled.progress()
	cancelled.cancel()
	_check(cancelled.is_done(), "cancelled job is terminal")
	_check(cancelled.is_cancelled(), "cancelled flag is set")
	_check_eq(cancelled.progress(), progress_before_cancel, "cancel freezes progress")
	_check(not bool(cancelled.result().get("ok", true)), "cancelled result is not ok")
	cancelled.step(1000)
	cancelled.finish()
	_check(cancelled.is_done(), "steps after cancel are no-ops")
