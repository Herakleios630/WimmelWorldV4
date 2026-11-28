extends RefCounted

## Deterministic RoadGraph builder for explicit V2 settlement and road records.
##
## The builder receives already parsed data records from the caller. It reads no
## files, uses no RNG, no clock, no scheduler and no world state. Nodes are
## derived exclusively from the supplied settlement centers and provider tiles:
## `center:<settlement_id>` and `provider:<provider_id>`.
##
## Node ids are assigned deterministically from the sorted node keys (1..N).
## Clusters are assigned deterministically from the sorted settlement ids
## (0..n-1). Every settlement contributes one center->provider edge with the
## Manhattan cost of its tiles. Additional cross edges come only from the
## supplied road records.
##
## Invalid input is rejected as a whole: the result carries `ok == false`, a
## sorted `errors` array and empty mappings. The local graph is discarded, so no
## partial graph is ever returned.

const RoadGraphScript = preload("res://src/navigation/road_graph.gd")

const KIND_SETTLEMENT: String = "settlement"
const KIND_ENTRANCE: String = "entrance"
const NO_TILE: Vector2i = Vector2i(-1, -1)
const CENTER_PREFIX: String = "center:"
const PROVIDER_PREFIX: String = "provider:"


func build(settlements: Array, roads: Array) -> Dictionary:
	var errors: Array[String] = []
	var settlement_records: Dictionary = {}
	var provider_owner: Dictionary = {}
	_collect_settlements(settlements, settlement_records, provider_owner, errors)

	var settlement_ids: Array = settlement_records.keys()
	settlement_ids.sort()

	var cluster_by_settlement: Dictionary = {}
	for index in range(settlement_ids.size()):
		cluster_by_settlement[String(settlement_ids[index])] = index

	var key_meta: Dictionary = {}
	for raw_settlement_id in settlement_ids:
		var settlement_id: String = String(raw_settlement_id)
		var record: Dictionary = settlement_records[settlement_id]
		var cluster_id: int = int(cluster_by_settlement[settlement_id])
		key_meta[CENTER_PREFIX + settlement_id] = {
			"tile": record["center"],
			"cluster_id": cluster_id,
			"kind": KIND_SETTLEMENT,
			"is_portal": false,
		}
		var provider_ids: Array = (record["providers"] as Dictionary).keys()
		provider_ids.sort()
		for raw_provider_id in provider_ids:
			var provider_id: String = String(raw_provider_id)
			key_meta[PROVIDER_PREFIX + provider_id] = {
				"tile": record["providers"][provider_id],
				"cluster_id": cluster_id,
				"kind": KIND_ENTRANCE,
				"is_portal": true,
			}

	var sorted_keys: Array = key_meta.keys()
	sorted_keys.sort()

	var node_by_key: Dictionary = {}
	for index in range(sorted_keys.size()):
		node_by_key[String(sorted_keys[index])] = index + 1

	var graph = RoadGraphScript.new()
	for raw_key in sorted_keys:
		var key: String = String(raw_key)
		var meta: Dictionary = key_meta[key]
		var tile: Vector2i = meta["tile"]
		var added: bool = graph.add_node(
			int(node_by_key[key]),
			tile,
			int(meta["cluster_id"]),
			String(meta["kind"]),
			bool(meta["is_portal"])
		)
		if not added:
			errors.append("node '%s' could not be added" % key)

	var edge_seen: Dictionary = {}
	for raw_settlement_id in settlement_ids:
		var settlement_id: String = String(raw_settlement_id)
		var record: Dictionary = settlement_records[settlement_id]
		var center_key: String = CENTER_PREFIX + settlement_id
		var center_id: int = int(node_by_key[center_key])
		var provider_ids: Array = (record["providers"] as Dictionary).keys()
		provider_ids.sort()
		for raw_provider_id in provider_ids:
			var provider_id: String = String(raw_provider_id)
			var provider_key: String = PROVIDER_PREFIX + provider_id
			var center_tile: Vector2i = record["center"]
			var provider_tile: Vector2i = record["providers"][provider_id]
			var cost: int = _manhattan(center_tile, provider_tile)
			if cost <= 0:
				errors.append(
					"settlement '%s': center-provider edge '%s' has non-positive Manhattan cost"
					% [settlement_id, provider_key]
				)
				continue
			_add_edge(
				graph,
				center_id,
				int(node_by_key[provider_key]),
				cost,
				edge_seen,
				errors,
				"settlement '%s'" % settlement_id
			)

	for raw_road in roads:
		_process_road(raw_road, node_by_key, graph, edge_seen, errors)

	errors.sort()

	if not errors.is_empty():
		return {
			"ok": false,
			"graph": null,
			"node_by_key": {},
			"cluster_by_settlement": {},
			"errors": errors,
		}

	return {
		"ok": true,
		"graph": graph,
		"node_by_key": node_by_key,
		"cluster_by_settlement": cluster_by_settlement,
		"errors": errors,
	}


func _collect_settlements(
	settlements: Array,
	settlement_records: Dictionary,
	provider_owner: Dictionary,
	errors: Array[String]
) -> void:
	for raw in settlements:
		if not (raw is Dictionary):
			errors.append("settlements: entry is not a dictionary")
			continue
		var record: Dictionary = raw
		var id_value = record.get("id", null)
		if not _is_non_empty_string(id_value):
			errors.append("settlement: entry requires a non-empty string 'id'")
			continue
		var settlement_id: String = String(id_value)
		if settlement_records.has(settlement_id):
			errors.append("settlements: duplicate id '%s'" % settlement_id)
			continue
		var center: Vector2i = _normalize_tile(record.get("center", null))
		if center == NO_TILE:
			errors.append(
				"settlement '%s': 'center' must be a tile of two non-negative integers"
				% settlement_id
			)
			continue
		var providers_value = record.get("providers", null)
		if typeof(providers_value) != TYPE_ARRAY:
			errors.append("settlement '%s': 'providers' must be an array" % settlement_id)
			continue

		var providers: Dictionary = {}
		var provider_ids: Array = []
		var providers_ok: bool = true
		for raw_provider in providers_value:
			if not (raw_provider is Dictionary):
				errors.append(
					"settlement '%s': provider entry is not a dictionary" % settlement_id
				)
				providers_ok = false
				continue
			var provider: Dictionary = raw_provider
			var provider_id_value = provider.get("id", null)
			if not _is_non_empty_string(provider_id_value):
				errors.append(
					"settlement '%s': provider requires a non-empty string 'id'"
					% settlement_id
				)
				providers_ok = false
				continue
			var provider_id: String = String(provider_id_value)
			if providers.has(provider_id):
				errors.append(
					"settlement '%s': duplicate provider id '%s'"
					% [settlement_id, provider_id]
				)
				providers_ok = false
				continue
			if provider_owner.has(provider_id):
				errors.append("providers: duplicate provider id '%s'" % provider_id)
				providers_ok = false
				continue
			var provider_tile: Vector2i = _normalize_tile(provider.get("tile", null))
			if provider_tile == NO_TILE:
				errors.append(
					"provider '%s': 'tile' must be a tile of two non-negative integers"
					% provider_id
				)
				providers_ok = false
				continue
			providers[provider_id] = provider_tile
			provider_ids.append(provider_id)

		if not providers_ok:
			continue
		for raw_provider_id in provider_ids:
			provider_owner[String(raw_provider_id)] = settlement_id
		settlement_records[settlement_id] = {
			"center": center,
			"providers": providers,
		}


func _process_road(
	raw: Variant,
	node_by_key: Dictionary,
	graph,
	edge_seen: Dictionary,
	errors: Array[String]
) -> void:
	if not (raw is Dictionary):
		errors.append("road: entry is not a dictionary")
		return
	var record: Dictionary = raw
	var a_value = record.get("a", null)
	var b_value = record.get("b", null)
	var cost_value = record.get("cost", null)
	if not _is_non_empty_string(a_value) or not _is_non_empty_string(b_value):
		errors.append("road: requires non-empty string endpoints 'a' and 'b'")
		return
	var a_key: String = String(a_value)
	var b_key: String = String(b_value)
	var context: String = "road '%s'-'%s'" % [a_key, b_key]
	if not _is_integral_number(cost_value):
		errors.append("%s: cost must be a positive integer" % context)
		return
	var cost: int = int(round(float(cost_value)))
	if cost <= 0:
		errors.append("%s: cost must be a positive integer" % context)
		return

	var endpoints_ok: bool = true
	if not node_by_key.has(a_key):
		errors.append("%s: unknown endpoint '%s'" % [context, a_key])
		endpoints_ok = false
	if not node_by_key.has(b_key):
		errors.append("%s: unknown endpoint '%s'" % [context, b_key])
		endpoints_ok = false
	if not endpoints_ok:
		return

	_add_edge(
		graph,
		int(node_by_key[a_key]),
		int(node_by_key[b_key]),
		cost,
		edge_seen,
		errors,
		context
	)


func _add_edge(
	graph,
	a_id: int,
	b_id: int,
	cost: int,
	edge_seen: Dictionary,
	errors: Array[String],
	context: String
) -> void:
	if a_id == b_id:
		errors.append("%s: self edge is not allowed" % context)
		return
	var a: int = a_id if a_id < b_id else b_id
	var b: int = b_id if a_id < b_id else a_id
	var key: String = "%d:%d" % [a, b]
	if edge_seen.has(key):
		errors.append("%s: duplicate edge %d-%d" % [context, a, b])
		return
	edge_seen[key] = true
	if not graph.add_edge(a_id, b_id, cost):
		errors.append("%s: edge %d-%d rejected" % [context, a, b])


func _manhattan(a: Vector2i, b: Vector2i) -> int:
	return abs(a.x - b.x) + abs(a.y - b.y)


func _normalize_tile(value: Variant) -> Vector2i:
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


func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false
