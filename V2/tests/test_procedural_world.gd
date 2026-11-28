extends Node

## Tests fuer den deterministischen globalen Weltinhalt (procedural_world_builder).
##
## Prueft Snapshot-Determinismus, exakte Fraktionszaehler, Siedlungs-/
## Gebaeude-/Strasseninvarianten sowie die Quelltextgrenzen (kein Chunk-Store,
## kein Sim-Zufall, keine Clock, kein Karten-/Persistenz-Store).

const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")
const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")
const NEIGHBOR_DX = [0, -1, 1, 0]
const NEIGHBOR_DY = [-1, 0, 0, 1]

var _failures: Array[String] = []
var _snapshot: Dictionary = {}
var _generator


func _ready() -> void:
	_build_snapshot()
	_test_schema_and_defaults()
	_test_determinism()
	_test_faction_counts()
	_test_settlements()
	_test_buildings()
	_test_roads()
	_test_house_road_access()
	_test_source_boundaries()

	if _failures.is_empty():
		print("V2_PROCEDURAL_WORLD_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_PROCEDURAL_WORLD_TESTS_FAILED: " + failure)
		print("V2_PROCEDURAL_WORLD_TESTS_FAILED")
		get_tree().quit(1)


func _build_snapshot() -> void:
	_generator = TerrainGeneratorScript.new()
	_snapshot = ProceduralWorldBuilderScript.new().build()


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _normalize(value: Variant) -> Variant:
	if value is Dictionary:
		var keys: Array = value.keys()
		keys.sort_custom(func(left, right): return str(left) < str(right))
		var out: Array = []
		for key in keys:
			out.append([str(key), _normalize(value[key])])
		return out
	if value is Array:
		var out: Array = []
		for item in value:
			out.append(_normalize(item))
		return out
	if value is PackedByteArray:
		return value.duplicate()
	if value is Vector2i:
		return "v2i:%d,%d" % [value.x, value.y]
	if value is Vector2:
		return "v2:%s,%s" % [str(value.x), str(value.y)]
	return value


func _settlement_by_id() -> Dictionary:
	var by_id: Dictionary = {}
	for settlement in _snapshot["settlements"]:
		by_id[String(settlement["id"])] = settlement
	return by_id


func _faction_by_id() -> Dictionary:
	var by_id: Dictionary = {}
	for faction in _snapshot["factions"]:
		by_id[String(faction["id"])] = faction
	return by_id


func _test_schema_and_defaults() -> void:
	_check_eq(_snapshot["schema_version"], 1, "schema_version is 1")
	_check_eq(_snapshot["generator_version"], 1, "generator_version is 1")
	_check_eq(_snapshot["seed"], 20261109, "default seed")
	_check_eq(_snapshot["width"], 4096, "default width")
	_check_eq(_snapshot["height"], 4096, "default height")
	for key in ["seed", "width", "height", "factions", "settlements", "buildings", "roads"]:
		_check(_snapshot.has(key), "snapshot has key '%s'" % key)
	_check_eq(
		ProceduralWorldBuilderScript.DEFAULT_SEED, 20261109, "builder default seed constant"
	)
	_check_eq(
		ProceduralWorldBuilderScript.DEFAULT_WORLD_SIZE,
		4096,
		"builder default world size constant"
	)


func _test_determinism() -> void:
	var second: Dictionary = ProceduralWorldBuilderScript.new().build()
	_check(
		_normalize(_snapshot) == _normalize(second),
		"same seed/size yields a deeply identical snapshot"
	)
	# Auch auf derselben Instanz muss ein zweiter Build identisch sein.
	var shared = ProceduralWorldBuilderScript.new()
	var first_on_shared: Dictionary = shared.build(20261109, 1024, 1024)
	var second_on_shared: Dictionary = shared.build(20261109, 1024, 1024)
	_check(
		_normalize(first_on_shared) == _normalize(second_on_shared),
		"repeated build on one instance is identical"
	)


func _test_faction_counts() -> void:
	var expected: Dictionary = {
		"aurora": {"villages": 4, "cities": 1},
		"dornwald": {"villages": 4, "cities": 1},
		"orc": {"villages": 2, "cities": 0},
		"undead": {"villages": 1, "cities": 0},
	}
	_check_eq(_snapshot["factions"].size(), expected.size(), "four factions")
	var total_villages: int = 0
	var total_cities: int = 0
	for faction in _snapshot["factions"]:
		var fid: String = String(faction["id"])
		_check(expected.has(fid), "faction '%s' is configured" % fid)
		if not expected.has(fid):
			continue
		_check_eq(
			faction["villages"], expected[fid]["villages"], "faction '%s' village count" % fid
		)
		_check_eq(
			faction["cities"], expected[fid]["cities"], "faction '%s' city count" % fid
		)
		var color: Array = faction["color"]
		_check_eq(color.size(), 3, "faction '%s' has an RGB color" % fid)
		for channel in color:
			_check(
				int(channel) >= 0 and int(channel) <= 255,
				"faction '%s' color channel in 0..255" % fid
			)
		total_villages += int(faction["villages"])
		total_cities += int(faction["cities"])

	_check_eq(total_villages, 11, "total villages")
	_check_eq(total_cities, 2, "total cities")
	_check_eq(_snapshot["settlements"].size(), 13, "total settlements")
	_check_eq(_snapshot["buildings"].size(), 2 * 480 + 11 * 93, "total buildings")

	var built_cities: int = 0
	var built_villages: int = 0
	for settlement in _snapshot["settlements"]:
		if String(settlement["kind"]) == "city":
			built_cities += 1
		elif String(settlement["kind"]) == "village":
			built_villages += 1
		else:
			_failures.append("unexpected settlement kind " + str(settlement["kind"]))
	_check_eq(built_cities, total_cities, "placed cities match faction counters")
	_check_eq(built_villages, total_villages, "placed villages match faction counters")


func _test_settlements() -> void:
	var seen: Dictionary = {}
	var faction_ids: Dictionary = _faction_by_id()
	var width: int = int(_snapshot["width"])
	var height: int = int(_snapshot["height"])
	var seed: int = int(_snapshot["seed"])
	for settlement in _snapshot["settlements"]:
		var sid: String = String(settlement["id"])
		_check(not seen.has(sid), "settlement id '%s' is unique" % sid)
		seen[sid] = true
		_check(
			faction_ids.has(String(settlement["faction_id"])),
			"settlement '%s' has a valid faction" % sid
		)
		_check(int(settlement["radius"]) > 0, "settlement '%s' has a positive radius" % sid)
		var center: Vector2i = settlement["center"]
		_check(
			center.x >= 0 and center.y >= 0 and center.x < width and center.y < height,
			"settlement '%s' center is in world bounds" % sid
		)
		_check(
			_generator.is_walkable_at(width, height, seed, center.x, center.y),
			"settlement '%s' center is walkable land" % sid
		)
		_check(
			String(settlement["display_name"]) != "",
			"settlement '%s' has a display name" % sid
		)


func _test_buildings() -> void:
	var settlements: Dictionary = _settlement_by_id()
	var width: int = int(_snapshot["width"])
	var height: int = int(_snapshot["height"])
	var seed: int = int(_snapshot["seed"])
	var occupied: Dictionary = {}
	var counts: Dictionary = {}
	var kinds: Dictionary = {
		"house": true,
		"granary": true,
		"timber_yard": true,
		"market": true,
		"storage": true,
		"temple": true,
		"cemetery": true,
		"field": true,
		"farm": true,
		"woodcutter": true,
		"quarry": true,
		"gatherer": true,
		"hunter_lodge": true,
		"butcher": true,
	}
	for building in _snapshot["buildings"]:
		var bid: String = String(building["id"])
		var settlement_id: String = String(building["settlement_id"])
		_check(settlements.has(settlement_id), "building '%s' has valid settlement" % bid)
		_check(
			kinds.has(String(building["kind"])),
			"building '%s' has known kind" % bid
		)
		_check(bool(building["blocks_movement"]), "building '%s' blocks movement" % bid)
		_check(int(building["capacity"]) >= 0, "building '%s' has non-negative capacity" % bid)
		if String(building["kind"]) == "house":
			_check(int(building["capacity"]) > 0, "house '%s' has positive capacity" % bid)
		if String(building["kind"]) == "field":
			_check_eq(String(building.get("crop_type", "")), "grain", "field '%s' has grain crop" % bid)
			_check_eq(String(building.get("crop_state", "")), "fallow", "field '%s' starts fallow" % bid)
			_check_eq(int(building.get("crop_progress_days", -1)), 0, "field '%s' has zero progress" % bid)
			_check_eq(int(building.get("sown_absolute_day", -1)), 0, "field '%s' is not sown" % bid)
		if settlements.has(settlement_id):
			_check(
				String(building["faction_id"])
				== String(settlements[settlement_id]["faction_id"]),
				"building '%s' faction matches settlement" % bid
			)
		counts[settlement_id] = int(counts.get(settlement_id, 0)) + 1
		var tile: Vector2i = building["tile"]
		var size: Vector2i = building["size"]
		_check(size.x >= 1 and size.y >= 1, "building '%s' has positive size" % bid)
		var entrance: Vector2i = building["entrance"]
		var entrance_inside: bool = (
			entrance.x >= tile.x and entrance.y >= tile.y
			and entrance.x < tile.x + size.x and entrance.y < tile.y + size.y
		)
		_check(not entrance_inside, "building '%s' entrance is outside footprint" % bid)
		for yy in range(size.y):
			for xx in range(size.x):
				var cell := Vector2i(tile.x + xx, tile.y + yy)
				_check(
					cell.x >= 0 and cell.y >= 0 and cell.x < width and cell.y < height,
					"building '%s' footprint is in world bounds" % bid
				)
				_check(not occupied.has(cell), "building '%s' does not overlap" % bid)
				occupied[cell] = true
				_check(
					_generator.is_walkable_at(width, height, seed, cell.x, cell.y),
					"building '%s' footprint is walkable land" % bid
				)

	for settlement in _snapshot["settlements"]:
		var sid: String = String(settlement["id"])
		var expected: int = 480 if String(settlement["kind"]) == "city" else 93
		_check_eq(int(counts.get(sid, 0)), expected, "building count for '%s'" % sid)


func _test_roads() -> void:
	var settlements: Dictionary = _settlement_by_id()
	var width: int = int(_snapshot["width"])
	var height: int = int(_snapshot["height"])
	var seen_ids: Dictionary = {}
	var adjacency: Dictionary = {}
	for settlement in _snapshot["settlements"]:
		adjacency[String(settlement["id"])] = []
	for road in _snapshot["roads"]:
		var rid: String = String(road["id"])
		_check(not seen_ids.has(rid), "road id '%s' is unique" % rid)
		seen_ids[rid] = true
		var from_id: String = String(road["from_settlement"])
		var to_id: String = String(road["to_settlement"])
		_check(settlements.has(from_id), "road '%s' from-settlement is valid" % rid)
		_check(settlements.has(to_id), "road '%s' to-settlement is valid" % rid)
		_check(
			String(road["kind"]) == "path" or String(road["kind"]) == "road",
			"road '%s' has a valid kind" % rid
		)
		if from_id != to_id:
			_check(
				settlements.has(from_id) and settlements.has(to_id),
				"global road '%s' has both settlements" % rid
			)
			if settlements.has(from_id) and settlements.has(to_id):
				_check(
					road["from_tile"] == settlements[from_id]["center"],
					"global road '%s' from_tile is the from settlement center" % rid
				)
				_check(
					road["to_tile"] == settlements[to_id]["center"],
					"global road '%s' to_tile is the to settlement center" % rid
				)
				(adjacency[from_id] as Array).append(to_id)
				(adjacency[to_id] as Array).append(from_id)
		else:
			_check(String(rid).begins_with("street_"), "internal road '%s' is a street" % rid)
			_check(
				settlements.has(from_id),
				"internal road '%s' has a valid settlement" % rid
			)
		var points: Array = road["points"]
		_check(points.size() >= 2, "road '%s' has at least two points" % rid)
		if points.size() >= 2:
			_check(
				points[0] == road["from_tile"], "road '%s' starts at from_tile" % rid
			)
			_check(
				points[points.size() - 1] == road["to_tile"],
				"road '%s' ends at to_tile" % rid
			)
		for point in points:
			var tile: Vector2i = point
			_check(
				tile.x >= 0 and tile.y >= 0 and tile.x < width and tile.y < height,
				"road '%s' point is in world bounds" % rid
			)
			_check(
				_generator.raw_biome_at(width, height, int(_snapshot["seed"]), tile.x, tile.y) != 0,
				"road '%s' point is on land" % rid
			)
		for i in range(1, points.size()):
			var previous: Vector2i = points[i - 1]
			var current: Vector2i = points[i]
			_check(
				abs(previous.x - current.x) + abs(previous.y - current.y) == 1,
				"road '%s' is tile-contiguous at index %d" % [rid, i]
			)

	var global_roads: int = 0
	var street_roads: int = 0
	for road in _snapshot["roads"]:
		if String(road["from_settlement"]) == String(road["to_settlement"]):
			street_roads += 1
		else:
			global_roads += 1
	_check_eq(
		global_roads,
		_snapshot["settlements"].size() - 1,
		"global road network has MST edge count"
	)
	_check(street_roads > 0, "settlements have internal street records")

	if not adjacency.is_empty():
		var start: String = String(_snapshot["settlements"][0]["id"])
		var visited: Dictionary = {start: true}
		var queue: Array = [start]
		var head: int = 0
		while head < queue.size():
			var current: String = String(queue[head])
			head += 1
			for neighbor in adjacency[current]:
				var nid: String = String(neighbor)
				if not visited.has(nid):
					visited[nid] = true
					queue.append(nid)
		_check_eq(
			visited.size(),
			_snapshot["settlements"].size(),
			"all settlements are connected by the road network"
		)


func _test_house_road_access() -> void:
	var settlements: Dictionary = _settlement_by_id()
	var roads: Dictionary = {}
	for road in _snapshot["roads"]:
		for point in road["points"]:
			roads[point] = true
	var reachable_by_settlement: Dictionary = {}
	for settlement in _snapshot["settlements"]:
		var sid: String = String(settlement["id"])
		var center: Vector2i = settlement["center"]
		var reachable: Dictionary = {}
		if roads.has(center):
			reachable[center] = true
			var queue: Array = [center]
			var head: int = 0
			while head < queue.size():
				var current: Vector2i = queue[head]
				head += 1
				for direction in range(4):
					var next := Vector2i(
						int(current.x) + int(NEIGHBOR_DX[direction]),
						int(current.y) + int(NEIGHBOR_DY[direction])
					)
					if roads.has(next) and not reachable.has(next):
						reachable[next] = true
						queue.append(next)
		reachable_by_settlement[sid] = reachable
	var house_counts: Dictionary = {}
	for building in _snapshot["buildings"]:
		if String(building["kind"]) != "house":
			continue
		var settlement_id: String = String(building["settlement_id"])
		var tile: Vector2i = building["tile"]
		var size: Vector2i = building["size"]
		var entrance: Vector2i = building["entrance"]
		house_counts[settlement_id] = int(house_counts.get(settlement_id, 0)) + 1
		_check(roads.has(entrance), "house '%s' entrance is a road tile" % building["id"])
		var adjacent_to_footprint: bool = false
		for yy in range(size.y):
			for xx in range(size.x):
				var cell := Vector2i(tile.x + xx, tile.y + yy)
				_check(not roads.has(cell), "house '%s' footprint does not cover a road" % building["id"])
				if abs(cell.x - entrance.x) + abs(cell.y - entrance.y) == 1:
					adjacent_to_footprint = true
		_check(adjacent_to_footprint, "house '%s' entrance touches the footprint" % building["id"])
		_check(
			reachable_by_settlement[settlement_id].has(entrance),
			"house '%s' is connected to settlement center by roads" % building["id"]
		)
	for settlement in _snapshot["settlements"]:
		var sid: String = String(settlement["id"])
		var expected: int = 450 if String(settlement["kind"]) == "city" else 85
		_check_eq(int(house_counts.get(sid, 0)), expected, "house count for '%s'" % sid)


func _test_source_boundaries() -> void:
	var source_path: String = "res://src/world/procedural_world_builder.gd"
	_check(FileAccess.file_exists(source_path), "builder source exists")
	var source: String = FileAccess.get_file_as_string(source_path)
	_check(not source.is_empty(), "builder source is readable")
	_check(
		source.contains("res://src/world/terrain_generator.gd"),
		"builder uses the terrain generator"
	)

	var forbidden: Array[String] = [
		"TerrainChunkSource",
		"RandomNumberGenerator",
		"randi",
		"randf",
		"RngStreams",
		"SimClock",
		"EventScheduler",
		"Time.get_ticks",
		"OS.get_ticks",
		"OS.get_unix_time",
		"WorldMap",
		"SaveStore",
		"save_state",
		"load_state",
		"res://src/world/world_map.gd",
		"res://src/world/terrain_chunk_source.gd",
		"res://src/navigation/",
	]
	for token in forbidden:
		_check(
			not source.contains(token),
			"builder source contains no forbidden token '%s'" % token
		)
