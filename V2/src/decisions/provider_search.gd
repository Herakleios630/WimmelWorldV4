extends RefCounted

const NO_PROVIDER_ID: String = ""
const NO_SETTLEMENT_ID: String = ""
const NO_TILE: Vector2i = Vector2i(-1, -1)
const NO_COST: int = -1


static func select_provider(
	origin_tile: Vector2i,
	home_settlement_id: String,
	resource_id: String,
	providers: Array,
	estimated_cost: Callable,
	availability: Callable
) -> Dictionary:
	var result: Dictionary = _empty_result(resource_id)
	if resource_id.is_empty():
		result["reason"] = "empty_resource"
		return result
	if not estimated_cost.is_valid():
		result["reason"] = "invalid_cost_callable"
		return result
	if not availability.is_valid():
		result["reason"] = "invalid_availability_callable"
		return result

	var candidates: Array = []
	for raw in providers:
		var candidate: Dictionary = _make_candidate(
			raw, origin_tile, resource_id, estimated_cost
		)
		if not candidate.is_empty():
			candidates.append(candidate)

	if candidates.is_empty():
		result["reason"] = "no_candidates"
		return result

	candidates.sort_custom(
		func(a, b): return _compare_candidates(a, b, home_settlement_id)
	)

	var saw_first_pass: bool = false
	for candidate in candidates:
		var offered: Dictionary = (candidate["provider"] as Dictionary).duplicate(true)
		if not bool(availability.call(offered)):
			continue

		saw_first_pass = true

		var confirm: Dictionary = (candidate["provider"] as Dictionary).duplicate(true)
		if not bool(availability.call(confirm)):
			continue

		return {
			"found": true,
			"provider_id": String(candidate["provider_id"]),
			"settlement_id": String(candidate["settlement_id"]),
			"tile": candidate["tile"],
			"resource_id": resource_id,
			"cost": candidate["cost"],
			"available": true,
			"reason": "selected",
		}

	result["reason"] = "availability_lost" if saw_first_pass else "none_available"
	return result


static func _empty_result(resource_id: String) -> Dictionary:
	return {
		"found": false,
		"provider_id": NO_PROVIDER_ID,
		"settlement_id": NO_SETTLEMENT_ID,
		"tile": NO_TILE,
		"resource_id": resource_id,
		"cost": NO_COST,
		"available": false,
		"reason": "none",
	}


static func _make_candidate(
	raw: Variant,
	origin_tile: Vector2i,
	resource_id: String,
	estimated_cost: Callable
) -> Dictionary:
	if typeof(raw) != TYPE_DICTIONARY:
		return {}
	var provider: Dictionary = raw
	if not _is_non_empty_string(provider.get("id", null)):
		return {}
	if not _is_non_empty_string(provider.get("settlement_id", null)):
		return {}
	if not _is_non_empty_string(provider.get("resource_id", null)):
		return {}
	if String(provider["resource_id"]) != resource_id:
		return {}

	var tile: Vector2i = _normalize_tile(provider.get("tile", null))
	if tile == NO_TILE:
		return {}

	var cost: Variant = estimated_cost.call(origin_tile, tile)
	if typeof(cost) != TYPE_INT and typeof(cost) != TYPE_FLOAT:
		return {}

	return {
		"provider_id": String(provider["id"]),
		"settlement_id": String(provider["settlement_id"]),
		"tile": tile,
		"cost": cost,
		"provider": provider.duplicate(true),
	}


static func _compare_candidates(
	a: Dictionary,
	b: Dictionary,
	home_settlement_id: String
) -> bool:
	var tier_a: int = 0 if String(a["settlement_id"]) == home_settlement_id else 1
	var tier_b: int = 0 if String(b["settlement_id"]) == home_settlement_id else 1
	if tier_a != tier_b:
		return tier_a < tier_b

	var cost_a: float = float(a["cost"])
	var cost_b: float = float(b["cost"])
	if cost_a != cost_b:
		return cost_a < cost_b

	var id_a: String = String(a["provider_id"])
	var id_b: String = String(b["provider_id"])
	if id_a != id_b:
		return id_a < id_b

	var settlement_a: String = String(a["settlement_id"])
	var settlement_b: String = String(b["settlement_id"])
	if settlement_a != settlement_b:
		return settlement_a < settlement_b

	var tile_a: Vector2i = a["tile"]
	var tile_b: Vector2i = b["tile"]
	if tile_a.x != tile_b.x:
		return tile_a.x < tile_b.x
	return tile_a.y < tile_b.y


static func _normalize_tile(value: Variant) -> Vector2i:
	if value is Vector2i:
		var tile: Vector2i = value
		if tile.x < 0 or tile.y < 0:
			return NO_TILE
		return tile
	if typeof(value) != TYPE_ARRAY:
		return NO_TILE
	var array: Array = value
	if array.size() != 2:
		return NO_TILE
	if not _is_integral_number(array[0]) or not _is_integral_number(array[1]):
		return NO_TILE
	var x: int = int(round(float(array[0])))
	var y: int = int(round(float(array[1])))
	if x < 0 or y < 0:
		return NO_TILE
	return Vector2i(x, y)


static func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


static func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false
