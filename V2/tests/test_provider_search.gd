extends Node

const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")

var _failures: Array[String] = []


class AvailabilityProbe:
	var results: Array[bool] = []
	var calls: int = 0

	func check(_provider: Dictionary) -> bool:
		calls += 1
		if calls <= results.size():
			return results[calls - 1]
		return true


class MutatingProbe:
	var calls: int = 0

	func check(provider: Dictionary) -> bool:
		calls += 1
		provider["reserved"] = true
		provider["tile"] = [999, 999]
		return true


func _ready() -> void:
	_test_catalog_integration()
	_test_own_settlement_first()
	_test_cheaper_provider_wins()
	_test_stable_id_tiebreak()
	_test_availability_checked_twice()
	_test_availability_fallback()
	_test_confirmation_failure_tries_next()
	_test_all_candidates_fail_confirmation()
	_test_empty_or_missing_resource()
	_test_no_reservation_or_stock_change()
	_test_source_boundaries()

	if _failures.is_empty():
		print("V2_PROVIDER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_PROVIDER_TESTS_FAILED: " + failure)
		print("V2_PROVIDER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _manhattan(origin: Vector2i, tile: Vector2i) -> int:
	return abs(origin.x - tile.x) + abs(origin.y - tile.y)


func _select(
	origin: Vector2i,
	home_settlement_id: String,
	resource_id: String,
	providers: Array,
	availability: Callable
) -> Dictionary:
	return ProviderSearchScript.select_provider(
		origin,
		home_settlement_id,
		resource_id,
		providers,
		Callable(self, "_manhattan"),
		availability
	)


func _provider(
	id: String, settlement_id: String, resource_id: String, x: int, y: int
) -> Dictionary:
	return {
		"id": id,
		"settlement_id": settlement_id,
		"resource_id": resource_id,
		"tile": [x, y],
	}


func _test_catalog_integration() -> void:
	var catalog = SettlementCatalogScript.new()
	_check(catalog.load_defaults(), "settlement data loads for provider search")
	var probe := AvailabilityProbe.new()
	probe.results = [true, true]
	var result: Dictionary = _select(
		Vector2i(12, 12),
		"north",
		"grain",
		catalog.providers(),
		Callable(probe, "check")
	)
	_check_eq(result.get("found"), true, "catalog provider is found")
	_check_eq(result.get("provider_id"), "north_granary", "catalog provider id")
	_check_eq(result.get("settlement_id"), "north", "catalog provider settlement")
	_check_eq(result.get("resource_id"), "grain", "catalog provider resource")
	_check_eq(result.get("tile"), Vector2i(15, 12), "catalog provider tile")
	_check_eq(result.get("cost"), 3, "catalog provider cost")
	_check_eq(result.get("available"), true, "catalog provider is available")
	_check_eq(probe.calls, 2, "catalog availability checked twice")


func _test_own_settlement_first() -> void:
	var providers: Array = [
		_provider("south_grain_store", "south", "grain", 0, 0),
		_provider("north_grain_store", "north", "grain", 9, 9),
	]
	var probe := AvailabilityProbe.new()
	probe.results = [true, true]
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(result.get("provider_id"), "north_grain_store", "own settlement is preferred")
	_check_eq(result.get("settlement_id"), "north", "own settlement id returned")
	_check_eq(result.get("cost"), 18, "own settlement may be more expensive")
	_check_eq(result.get("found"), true, "own settlement provider found")


func _test_cheaper_provider_wins() -> void:
	var providers: Array = [
		_provider("south_far_grain", "south", "grain", 10, 0),
		_provider("south_near_grain", "south", "grain", 0, 3),
	]
	var probe := AvailabilityProbe.new()
	probe.results = [true, true]
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(result.get("provider_id"), "south_near_grain", "cheaper provider wins in a tier")
	_check_eq(result.get("cost"), 3, "cheaper provider cost returned")


func _test_stable_id_tiebreak() -> void:
	var providers: Array = [
		_provider("south_beta_grain", "south", "grain", 5, 0),
		_provider("south_alpha_grain", "south", "grain", 0, 5),
	]
	var probe := AvailabilityProbe.new()
	probe.results = [true, true]
	var forward: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(forward.get("provider_id"), "south_alpha_grain", "stable id breaks equal cost")
	_check_eq(forward.get("cost"), 5, "tiebreak keeps equal cost")

	var reversed: Array = providers.duplicate(true)
	reversed.reverse()
	var reverse_probe := AvailabilityProbe.new()
	reverse_probe.results = [true, true]
	var backward: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", reversed, Callable(reverse_probe, "check")
	)
	_check_eq(backward.get("provider_id"), "south_alpha_grain", "tiebreak ignores input order")


func _test_availability_checked_twice() -> void:
	var providers: Array = [
		_provider("north_grain_store", "north", "grain", 1, 0),
	]

	var available_probe := AvailabilityProbe.new()
	available_probe.results = [true, true]
	var available: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(available_probe, "check")
	)
	_check_eq(available.get("found"), true, "available provider is returned")
	_check_eq(available.get("available"), true, "available flag is true")
	_check_eq(available_probe.calls, 2, "availability checked exactly twice")

	var lost_probe := AvailabilityProbe.new()
	lost_probe.results = [true, false]
	var lost: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(lost_probe, "check")
	)
	_check_eq(lost_probe.calls, 2, "availability rechecked before return")
	_check_eq(lost.get("found"), false, "lost availability returns no provider")
	_check_eq(lost.get("available"), false, "lost availability is reported")
	_check_eq(lost.get("provider_id"), "", "lost availability returns empty provider id")
	_check_eq(lost.get("tile"), Vector2i(-1, -1), "lost availability returns empty tile")
	_check_eq(lost.get("cost"), -1, "lost availability returns no cost")
	_check_eq(lost.get("reason"), "availability_lost", "lost availability reason")


func _test_availability_fallback() -> void:
	var providers: Array = [
		_provider("south_cheap_grain", "south", "grain", 1, 0),
		_provider("south_next_grain", "south", "grain", 2, 0),
	]
	var probe := AvailabilityProbe.new()
	probe.results = [false, true, true]
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(result.get("provider_id"), "south_next_grain", "unavailable candidate is skipped")
	_check_eq(result.get("cost"), 2, "fallback candidate cost returned")
	_check_eq(probe.calls, 3, "calls follow first check then confirmation")


func _test_confirmation_failure_tries_next() -> void:
	var providers: Array = [
		_provider("south_first_grain", "south", "grain", 1, 0),
		_provider("south_second_grain", "south", "grain", 2, 0),
	]
	var probe := AvailabilityProbe.new()
	probe.results = [true, false, true, true]
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(result.get("found"), true, "next candidate is chosen after confirmation failure")
	_check_eq(result.get("provider_id"), "south_second_grain", "second candidate id")
	_check_eq(result.get("cost"), 2, "second candidate cost")
	_check_eq(result.get("available"), true, "second candidate is available")
	_check_eq(probe.calls, 4, "first and second candidate each checked twice")


func _test_all_candidates_fail_confirmation() -> void:
	var providers: Array = [
		_provider("south_first_grain", "south", "grain", 1, 0),
		_provider("south_second_grain", "south", "grain", 2, 0),
	]
	var before: Array = providers.duplicate(true)
	var probe := AvailabilityProbe.new()
	probe.results = [true, false, true, false]
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(probe.calls, 4, "every candidate is checked twice")
	_check_eq(result.get("found"), false, "no candidate survives confirmation")
	_check_eq(result.get("available"), false, "no candidate is reported available")
	_check_eq(result.get("provider_id"), "", "failed confirmation returns empty provider id")
	_check_eq(result.get("cost"), -1, "failed confirmation returns no cost")
	_check_eq(result.get("reason"), "availability_lost", "failed confirmation reason")
	_check(providers == before, "provider input is unchanged after failed confirmations")
	_check(not result.has("reserved"), "failed confirmation writes no reservation")

	var none_probe := AvailabilityProbe.new()
	none_probe.results = [false, false]
	var none_result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(none_probe, "check")
	)
	_check_eq(none_probe.calls, 2, "candidates failing the first check are not confirmed")
	_check_eq(none_result.get("found"), false, "no first-check pass returns no provider")
	_check_eq(none_result.get("reason"), "none_available", "unavailable reason without first pass")


func _test_empty_or_missing_resource() -> void:
	var providers: Array = [
		_provider("north_grain_store", "north", "grain", 1, 0),
		_provider("south_wood_store", "south", "wood", 2, 0),
	]

	var empty_probe := AvailabilityProbe.new()
	empty_probe.results = [true, true]
	var empty_result: Dictionary = _select(
		Vector2i(0, 0), "north", "", providers, Callable(empty_probe, "check")
	)
	_check_eq(empty_result.get("found"), false, "empty resource returns no provider")
	_check_eq(empty_result.get("provider_id"), "", "empty resource has no provider id")
	_check_eq(empty_result.get("reason"), "empty_resource", "empty resource reason")
	_check_eq(empty_probe.calls, 0, "empty resource does not probe availability")

	var missing_probe := AvailabilityProbe.new()
	missing_probe.results = [true, true]
	var missing_result: Dictionary = _select(
		Vector2i(0, 0), "north", "stone", providers, Callable(missing_probe, "check")
	)
	_check_eq(missing_result.get("found"), false, "missing resource returns no provider")
	_check_eq(missing_result.get("provider_id"), "", "missing resource has no provider id")
	_check_eq(missing_result.get("reason"), "no_candidates", "missing resource reason")
	_check_eq(missing_probe.calls, 0, "missing resource does not probe availability")

	var empty_id_result: Dictionary = _select(
		Vector2i(0, 0),
		"north",
		"grain",
		[_provider("north_broken", "north", "", 1, 0)],
		Callable(AvailabilityProbe.new(), "check")
	)
	_check_eq(empty_id_result.get("found"), false, "empty provider resource is not matched")


func _test_no_reservation_or_stock_change() -> void:
	var providers: Array = [
		_provider("north_grain_store", "north", "grain", 1, 0),
	]
	(providers[0] as Dictionary)["stock"] = 5
	var before: Array = providers.duplicate(true)
	var probe := MutatingProbe.new()
	var result: Dictionary = _select(
		Vector2i(0, 0), "north", "grain", providers, Callable(probe, "check")
	)
	_check_eq(result.get("found"), true, "selection succeeds with mutating availability probe")
	_check_eq(probe.calls, 2, "mutating probe is called twice")
	_check(providers == before, "provider input is not mutated")
	_check((providers[0] as Dictionary).has("stock"), "stock field remains present")
	_check_eq((providers[0] as Dictionary).get("stock"), 5, "stock value is unchanged")
	_check(not (providers[0] as Dictionary).has("reserved"), "no reservation is written")
	_check(not result.has("reserved"), "result carries no reservation")
	_check_eq((providers[0] as Dictionary).get("tile"), [1, 0], "provider tile is unchanged")


func _test_source_boundaries() -> void:
	var source_path: String = "res://src/decisions/provider_search.gd"
	_check(FileAccess.file_exists(source_path), "provider search source exists")
	var source: String = FileAccess.get_file_as_string(source_path)
	_check(not source.is_empty(), "provider search source is readable")

	var forbidden_api: Array[String] = [
		"RandomNumberGenerator",
		"randi",
		"randf",
		"RngStreams",
		"SimClock",
		"EventScheduler",
		"Time.get_ticks",
		"OS.get_ticks",
		"OS.get_unix_time",
	]
	for token in forbidden_api:
		_check(
			not source.contains(token),
			"provider search contains no time/random api '%s'" % token
		)

	var forbidden_navigation: Array[String] = [
		"WorldMap",
		"SpatialIndex",
		"AStar",
		"Pathfinder",
		"pathfinder",
		"find_path",
		"get_path",
		"pathfinding",
		"res://src/world/",
		"res://src/navigation/",
	]
	for token in forbidden_navigation:
		_check(
			not source.contains(token),
			"provider search contains no navigation token '%s'" % token
		)

	_check(not source.contains("preload("), "provider search has no preloaded world dependency")
