extends RefCounted

## procedural_world_builder.gd — deterministischer globaler Weltinhalt (V2).
##
## Erzeugt einen separaten Content-Snapshot aus der Terrainformel. Es gibt
## keine Simulation, keine Events, keine Clock und keinen Sim-Zufall. Die
## einzige "Zufalls"-Quelle ist die bestehende Integer-Hash-Terrainformel aus
## (x, y, seed). Ein Snapshot ist damit rein aus (seed, width, height)
## reproduzierbar und wird nie in bestehende Karten- oder Persistenz-Stores
## geschrieben.
##
## Es wird kein Chunk-Store und kein Vollwelt-Array materialisiert. Jede
## Terrain-Abfrage laeuft per Formel direkt ueber `terrain_generator.gd`. Strassen
## nutzen einen Makro-A* (16-Tile-Zellen) ueber Zellmittelpunkte plus lokale,
## tilegenaue A*-Verfeinerung pro Makro-Segment.
##
## Snapshot-Schema (schema_version 1, generator_version 1):
##   {
##     schema_version, generator_version, seed, width, height,
##     factions: [{id, color:[r,g,b], villages, cities}],
##     settlements: [{id, display_name, faction_id, kind, center:Vector2i, radius}],
##     buildings: [{id, settlement_id, faction_id, kind, tile:Vector2i, size:Vector2i,
##                  entrance:Vector2i, capacity:int, blocks_movement:bool}],
##     roads: [{id, kind, from_tile:Vector2i, to_tile:Vector2i,
##              points:Array[Vector2i], from_settlement, to_settlement}],
##   }
##
## Jedes Wohnhaus wird an einer internen 1-Tile-Strasse platziert. Sein
## `entrance` ist ein Strassentile ausserhalb des Footprints; der Test prueft
## die Straßenverbindung bis zum Siedlungszentrum. Footprints blockieren
## automatisch ueber den abgeleiteten Occupancy-Index.
##
## IDs sind stabil: `<faction>_city_<n>`, `<faction>_village_<n>`,
## `<settlement>_building_<n>`, `street_<settlement>_h/v` und `road_<nnn>`.

const TerrainGeneratorScript = preload("res://src/world/terrain_generator.gd")

const SCHEMA_VERSION: int = 1
const GENERATOR_VERSION: int = 1
const DEFAULT_SEED: int = 20261109
const DEFAULT_WORLD_SIZE: int = 4096

## Makro-Zellkante und lokaler Suchrand fuer die tilegenaue Verfeinerung.
const MACRO_CELL: int = 16
const LOCAL_MARGIN: int = 4

const BIOME_WATER: int = 0
const NEIGHBOR_DX = [0, -1, 1, 0]
const NEIGHBOR_DY = [-1, 0, 0, 1]
const INFINITE_SCORE: int = 0x7fffffff

const ANCHOR_FACTOR: float = 0.42
const ANCHOR_ANGLE_STEPS: int = 32
const MAX_ANCHOR_RINGS: int = 96

## Fantasy-/Mittelalter-Maße in Tiles (1 Tile = 3 m).
const CITY_RADIUS: int = 72
const VILLAGE_RADIUS: int = 30
const CITY_HOUSE_COUNT: int = 450
const VILLAGE_HOUSE_COUNT: int = 85
const CITY_WORK_COUNT: int = 30
const VILLAGE_WORK_COUNT: int = 8
const CITY_BLOCK_TILES: int = 10
const VILLAGE_BLOCK_TILES: int = 8
const ROAD_EXTRA_TILES: int = 0

const HOUSE_SIZES: Array = [
	Vector2i(4, 3),
	Vector2i(3, 2),
	Vector2i(3, 3),
]
const HOUSE_CAPACITIES: Array = [8, 4, 4]

## V1-nahe Betriebe. Die Anzahl bleibt 30 je Stadt und 8 je Dorf.
const CITY_WORK_CATALOG: Array = [
	{"kind": "market", "size": Vector2i(3, 3)},
	{"kind": "storage", "size": Vector2i(3, 2)},
	{"kind": "storage", "size": Vector2i(3, 2)},
	{"kind": "temple", "size": Vector2i(3, 3)},
	{"kind": "cemetery", "size": Vector2i(3, 2)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "farm", "size": Vector2i(4, 3)},
	{"kind": "farm", "size": Vector2i(4, 3)},
	{"kind": "farm", "size": Vector2i(4, 3)},
	{"kind": "woodcutter", "size": Vector2i(3, 2)},
	{"kind": "woodcutter", "size": Vector2i(3, 2)},
	{"kind": "quarry", "size": Vector2i(3, 2)},
	{"kind": "quarry", "size": Vector2i(3, 2)},
	{"kind": "gatherer", "size": Vector2i(3, 2)},
	{"kind": "gatherer", "size": Vector2i(3, 2)},
	{"kind": "hunter_lodge", "size": Vector2i(3, 2)},
	{"kind": "hunter_lodge", "size": Vector2i(3, 2)},
	{"kind": "butcher", "size": Vector2i(3, 2)},
	{"kind": "butcher", "size": Vector2i(3, 2)},
	{"kind": "granary", "size": Vector2i(3, 2)},
	{"kind": "storage", "size": Vector2i(3, 2)},
	{"kind": "timber_yard", "size": Vector2i(3, 2)},
	{"kind": "farm", "size": Vector2i(4, 3)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "woodcutter", "size": Vector2i(3, 2)},
	{"kind": "quarry", "size": Vector2i(3, 2)},
	{"kind": "gatherer", "size": Vector2i(3, 2)},
]

const VILLAGE_WORK_CATALOG: Array = [
	{"kind": "farm", "size": Vector2i(4, 3)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "field", "size": Vector2i(5, 4)},
	{"kind": "cemetery", "size": Vector2i(3, 2)},
	{"kind": "timber_yard", "size": Vector2i(3, 2)},
	{"kind": "gatherer", "size": Vector2i(3, 2)},
	{"kind": "hunter_lodge", "size": Vector2i(3, 2)},
	{"kind": "granary", "size": Vector2i(3, 2)},
]

## Feste Fraktionskonfiguration. Farben sind RGB-Ganzzahlen in 0..255.
const FACTIONS: Array = [
	{"id": "aurora", "color": [120, 200, 255], "villages": 4, "cities": 1, "angle_deg": 45},
	{"id": "dornwald", "color": [80, 150, 80], "villages": 4, "cities": 1, "angle_deg": 135},
	{"id": "orc", "color": [180, 110, 60], "villages": 2, "cities": 0, "angle_deg": 225},
	{"id": "undead", "color": [150, 120, 180], "villages": 1, "cities": 0, "angle_deg": 315},
]

var _seed: int = 0
var _width: int = 0
var _height: int = 0
var _generator
var _macro_cols: int = 0
var _macro_rows: int = 0
var _macro_walk: Dictionary = {}
var _walk_cache: Dictionary = {}
var _raw_walk_cache: Dictionary = {}
var _occupied: Dictionary = {}
var _road_tiles: Dictionary = {}
var _settlements: Array = []
var _buildings: Array = []
var _roads: Array = []
var _road_sequence: int = 0
var _building_sequence: int = 0


## Baut einen vollstaendigen Snapshot. Reine Funktion der Eingaben.
func build(
	seed: int = DEFAULT_SEED,
	width: int = DEFAULT_WORLD_SIZE,
	height: int = DEFAULT_WORLD_SIZE
) -> Dictionary:
	if width < 1 or height < 1:
		return _empty_snapshot(seed, width, height)

	_seed = seed
	_width = width
	_height = height
	_generator = TerrainGeneratorScript.new()
	_macro_walk = {}
	_walk_cache = {}
	_raw_walk_cache = {}
	_occupied = {}
	_road_tiles = {}
	_settlements = []
	_buildings = []
	_roads = []
	_road_sequence = 0
	_building_sequence = 0

	_macro_cols = int((_width + MACRO_CELL - 1) / MACRO_CELL)
	_macro_rows = int((_height + MACRO_CELL - 1) / MACRO_CELL)

	var min_dim: int = mini(_width, _height)
	var ring_radius: int = maxi(150, int(float(min_dim) / 26.0))
	var min_distance: int = maxi(120, int(float(ring_radius) * 0.75))

	var factions_out: Array = []
	for cfg in FACTIONS:
		var faction_id: String = String(cfg["id"])
		var anchor: Vector2i = _anchor_for(cfg)
		for c in range(int(cfg["cities"])):
			var center: Vector2i = _pick_city_center(
				anchor, CITY_RADIUS, min_distance, min_dim
			)
			_add_settlement(
				"%s_city_%d" % [faction_id, c],
				faction_id,
				"city",
				center,
				CITY_RADIUS
			)
		for v in range(int(cfg["villages"])):
			var center: Vector2i = _pick_village_center(
				anchor,
				v,
				int(cfg["villages"]),
				VILLAGE_RADIUS,
				ring_radius,
				min_distance,
				min_dim
			)
			_add_settlement(
				"%s_village_%d" % [faction_id, v],
				faction_id,
				"village",
				center,
				VILLAGE_RADIUS
			)
		factions_out.append({
			"id": faction_id,
			"color": (cfg["color"] as Array).duplicate(),
			"villages": int(cfg["villages"]),
			"cities": int(cfg["cities"]),
		})

	_build_roads()
	_build_settlement_layouts()

	return {
		"schema_version": SCHEMA_VERSION,
		"generator_version": GENERATOR_VERSION,
		"seed": _seed,
		"width": _width,
		"height": _height,
		"factions": factions_out,
		"settlements": _settlements.duplicate(true),
		"buildings": _buildings.duplicate(true),
		"roads": _roads.duplicate(true),
	}


func _empty_snapshot(seed: int, width: int, height: int) -> Dictionary:
	return {
		"schema_version": SCHEMA_VERSION,
		"generator_version": GENERATOR_VERSION,
		"seed": seed,
		"width": maxi(0, width),
		"height": maxi(0, height),
		"factions": [],
		"settlements": [],
		"buildings": [],
		"roads": [],
	}


# --- Siedlungsplatzierung -------------------------------------------------


func _anchor_for(cfg: Dictionary) -> Vector2i:
	var rx: float = float(_width - 1) * 0.5
	var ry: float = float(_height - 1) * 0.5
	var angle: float = TAU * float(cfg["angle_deg"]) / 360.0
	var nominal := Vector2i(
		clampi(int(round(rx + cos(angle) * rx * ANCHOR_FACTOR)), 0, _width - 1),
		clampi(int(round(ry + sin(angle) * ry * ANCHOR_FACTOR)), 0, _height - 1)
	)
	return _resolve_anchor(nominal)


## Sucht deterministisch die naechste begehbare Kachel um den Nominalanker.
func _resolve_anchor(nominal: Vector2i) -> Vector2i:
	if _walkable_tile(nominal):
		return nominal
	var step: int = maxi(2, int(float(mini(_width, _height)) / 128.0))
	for ring in range(1, MAX_ANCHOR_RINGS + 1):
		var radius: int = ring * step
		for a in range(ANCHOR_ANGLE_STEPS):
			var angle: float = TAU * float(a) / float(ANCHOR_ANGLE_STEPS)
			var candidate := Vector2i(
				nominal.x + int(round(cos(angle) * float(radius))),
				nominal.y + int(round(sin(angle) * float(radius)))
			)
			if _walkable_tile(candidate):
				return candidate
	return _first_walkable_from_center()


func _first_walkable_from_center() -> Vector2i:
	var cx: int = int((_width - 1) / 2)
	var cy: int = int((_height - 1) / 2)
	var max_radius: int = maxi(_width, _height)
	for radius in range(0, max_radius + 1):
		for dy in range(-radius, radius + 1):
			for dx in range(-radius, radius + 1):
				if maxi(abs(dx), abs(dy)) != radius:
					continue
				var candidate := Vector2i(cx + dx, cy + dy)
				if _walkable_tile(candidate):
					return candidate
	return Vector2i(cx, cy)


func _pick_city_center(
	anchor: Vector2i,
	settlement_radius: int,
	min_distance: int,
	min_dim: int
) -> Vector2i:
	var step: int = maxi(4, int(float(min_dim) / 256.0))
	for ring in range(0, MAX_ANCHOR_RINGS):
		var radius: int = ring * step
		var angle_count: int = 1 if ring == 0 else 24
		for a in range(angle_count):
			var angle: float = TAU * float(a) / float(angle_count)
			var candidate := Vector2i(
				anchor.x + int(round(cos(angle) * float(radius))),
				anchor.y + int(round(sin(angle) * float(radius)))
			)
			if _is_valid_center(candidate, settlement_radius, min_distance):
				return candidate
	return anchor


func _pick_village_center(
	anchor: Vector2i,
	index: int,
	count: int,
	settlement_radius: int,
	ring_radius: int,
	min_distance: int,
	min_dim: int
) -> Vector2i:
	var base_angle: float = TAU * float(index) / float(maxi(count, 1))
	var ring_step: int = maxi(8, int(float(ring_radius) * 0.5))
	for ring in range(0, MAX_ANCHOR_RINGS):
		var radius: int = ring_radius + ring * ring_step
		for a in range(24):
			var angle: float = base_angle + TAU * float(a) / 24.0
			var candidate := Vector2i(
				anchor.x + int(round(cos(angle) * float(radius))),
				anchor.y + int(round(sin(angle) * float(radius)))
			)
			if _is_valid_center(candidate, settlement_radius, min_distance):
				return candidate
	return _pick_city_center(anchor, settlement_radius, min_distance, min_dim)


func _is_valid_center(
	candidate: Vector2i,
	settlement_radius: int,
	min_distance: int
) -> bool:
	if not _walkable_tile(candidate):
		return false
	if not _has_land_room(candidate, settlement_radius + ROAD_EXTRA_TILES + 2):
		return false
	var min_sq: int = min_distance * min_distance
	for settlement in _settlements:
		if _dist2(candidate, settlement["center"]) < min_sq:
			return false
	return true


## Alle Tiles im Siedlungsradius muessen Land sein. Nur so koennen Kreuz-
## Strassen und Haeuser ohne Wasserunterbrechung platziert werden.
func _has_land_room(center: Vector2i, radius: int) -> bool:
	var radius_sq: int = radius * radius
	for dy in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			if dx * dx + dy * dy > radius_sq:
				continue
			if not _raw_walkable_tile(center + Vector2i(dx, dy)):
				return false
	return true


func _add_settlement(
	id: String,
	faction_id: String,
	kind: String,
	center: Vector2i,
	radius: int
) -> void:
	_settlements.append({
		"id": id,
		"display_name": _display_name(faction_id, kind, id),
		"faction_id": faction_id,
		"kind": kind,
		"center": center,
		"radius": radius,
	})


func _display_name(faction_id: String, kind: String, id: String) -> String:
	var base: String = faction_id.capitalize()
	if kind == "city":
		return "%s City %s" % [base, id.substr(id.rfind("_") + 1)]
	return "%s Village %s" % [base, id.substr(id.rfind("_") + 1)]


# --- Gebaeude -------------------------------------------------------------


func _occupy(tile: Vector2i, size: Vector2i) -> void:
	for yy in range(size.y):
		for xx in range(size.x):
			_occupied[Vector2i(tile.x + xx, tile.y + yy)] = true


# --- Strassennetz ---------------------------------------------------------


func _build_roads() -> void:
	if _settlements.is_empty():
		return
	var by_id: Dictionary = {}
	var ids: Array = []
	for settlement in _settlements:
		var sid: String = String(settlement["id"])
		by_id[sid] = settlement
		ids.append(sid)
	ids.sort()

	var in_tree: Dictionary = {ids[0]: true}
	var best: Dictionary = {}
	for i in range(1, ids.size()):
		var to: String = String(ids[i])
		best[to] = [
			_dist2(by_id[ids[0]]["center"], by_id[to]["center"]),
			String(ids[0]),
		]

	var edges: Array = []
	while edges.size() < ids.size() - 1:
		var have: bool = false
		var chosen_to: String = ""
		var chosen_from: String = ""
		var chosen_weight: int = 0
		for i in range(1, ids.size()):
			var to: String = String(ids[i])
			if in_tree.has(to) or not best.has(to):
				continue
			var candidate: Array = best[to]
			var weight: int = int(candidate[0])
			var from_id: String = String(candidate[1])
			if (
				not have
				or weight < chosen_weight
				or (weight == chosen_weight and from_id < chosen_from)
				or (
					weight == chosen_weight
					and from_id == chosen_from
					and to < chosen_to
				)
			):
				have = true
				chosen_to = to
				chosen_from = from_id
				chosen_weight = weight
		if not have:
			break
		edges.append([chosen_from, chosen_to])
		in_tree[chosen_to] = true
		best.erase(chosen_to)
		for i in range(1, ids.size()):
			var to: String = String(ids[i])
			if in_tree.has(to):
				continue
			var weight: int = _dist2(
				by_id[chosen_to]["center"], by_id[to]["center"]
			)
			if not best.has(to):
				best[to] = [weight, chosen_to]
				continue
			var current: Array = best[to]
			if weight < int(current[0]) or (
				weight == int(current[0]) and chosen_to < String(current[1])
			):
				best[to] = [weight, chosen_to]

	var oriented: Array = []
	for edge in edges:
		var a: String = String(edge[0])
		var b: String = String(edge[1])
		if a < b:
			oriented.append([a, b])
		else:
			oriented.append([b, a])
	oriented.sort_custom(func(left: Array, right: Array) -> bool:
		if String(left[0]) != String(right[0]):
			return String(left[0]) < String(right[0])
		return String(left[1]) < String(right[1])
	)

	var road_records: Array = []
	for i in range(oriented.size()):
		var from_id: String = String(oriented[i][0])
		var to_id: String = String(oriented[i][1])
		var from_center: Vector2i = by_id[from_id]["center"]
		var to_center: Vector2i = by_id[to_id]["center"]
		var points: Array = _route(from_center, to_center)
		if points.size() < 2:
			points = [from_center, to_center]
		road_records.append({
			"id": "road_%03d" % i,
			"kind": "road",
			"from_tile": from_center,
			"to_tile": to_center,
			"points": points,
			"from_settlement": from_id,
			"to_settlement": to_id,
		})
		_register_road_points(points)
	_roads = road_records


func _register_road_points(points: Array) -> void:
	for raw_point in points:
		_road_tiles[raw_point] = true


func _add_road_record(
	id: String,
	points: Array,
	from_settlement: String,
	to_settlement: String
) -> void:
	if points.size() < 2:
		return
	_roads.append({
		"id": id,
		"kind": "road",
		"from_tile": points[0],
		"to_tile": points[points.size() - 1],
		"points": points,
		"from_settlement": from_settlement,
		"to_settlement": to_settlement,
	})
	_register_road_points(points)


func _build_settlement_layouts() -> void:
	for settlement in _settlements:
		_build_internal_roads(settlement)
		_place_settlement_buildings(settlement)


## 1-Tile-Straßenraster innerhalb der Siedlung. Jede Straße ist mit den
## Querstraßen und dem Zentrum verbunden; das Zentrum hängt am globalen Netz.
func _build_internal_roads(settlement: Dictionary) -> void:
	var center: Vector2i = settlement["center"]
	var settlement_id: String = String(settlement["id"])
	var radius: int = int(settlement["radius"]) + ROAD_EXTRA_TILES
	var block: int = (
		CITY_BLOCK_TILES
		if String(settlement["kind"]) == "city"
		else VILLAGE_BLOCK_TILES
	)
	var offsets: Array = [0]
	for distance in range(block, radius + 1, block):
		offsets.append(distance)
		offsets.append(-distance)
	offsets.sort()
	var index: int = 0
	for offset in offsets:
		var horizontal: Array = []
		for x in range(center.x - radius, center.x + radius + 1):
			horizontal.append(Vector2i(x, center.y + int(offset)))
		_add_road_record(
			"street_%s_h_%02d" % [settlement_id, index],
			horizontal,
			settlement_id,
			settlement_id
		)
		var vertical: Array = []
		for y in range(center.y - radius, center.y + radius + 1):
			vertical.append(Vector2i(center.x + int(offset), y))
		_add_road_record(
			"street_%s_v_%02d" % [settlement_id, index],
			vertical,
			settlement_id,
			settlement_id
		)
		index += 1


func _place_settlement_buildings(settlement: Dictionary) -> void:
	var center: Vector2i = settlement["center"]
	var settlement_id: String = String(settlement["id"])
	var faction_id: String = String(settlement["faction_id"])
	var radius: int = int(settlement["radius"]) + ROAD_EXTRA_TILES
	var is_city: bool = String(settlement["kind"]) == "city"
	var house_count: int = CITY_HOUSE_COUNT if is_city else VILLAGE_HOUSE_COUNT
	var work_count: int = CITY_WORK_COUNT if is_city else VILLAGE_WORK_COUNT
	var candidates: Array = _settlement_road_candidates(center, radius)
	var cursor: Dictionary = {"road": 0, "side": 0}
	for i in range(house_count):
		var size: Vector2i = HOUSE_SIZES[i % HOUSE_SIZES.size()]
		var capacity: int = HOUSE_CAPACITIES[i % HOUSE_CAPACITIES.size()]
		var site: Array = _take_building_site(candidates, cursor, size)
		if site.is_empty():
			return
		_append_building(
			settlement_id,
			faction_id,
			"house",
			site[0],
			size,
			capacity,
			site[1]
		)
	var work_catalog: Array = CITY_WORK_CATALOG if is_city else VILLAGE_WORK_CATALOG
	for i in range(work_count):
		var spec: Dictionary = work_catalog[i % work_catalog.size()]
		var size: Vector2i = spec["size"]
		var site: Array = _take_building_site(candidates, cursor, size)
		if site.is_empty():
			return
		_append_building(
			settlement_id,
			faction_id,
			String(spec["kind"]),
			site[0],
			size,
			0,
			site[1]
		)


## Verbraucht Straßen-/Seitenkandidaten monoton. Dadurch wird jede mögliche
## Platzierung pro Siedlung höchstens einmal geprüft, statt für jedes Haus
## wieder von vorne über alle Straßen zu laufen.
func _take_building_site(
	candidates: Array,
	cursor: Dictionary,
	size: Vector2i
) -> Array:
	var road_index: int = int(cursor["road"])
	var side: int = int(cursor["side"])
	while road_index < candidates.size():
		var road_tile: Vector2i = candidates[road_index]
		var tile: Vector2i = _adjacent_building_tile(road_tile, size, side)
		side += 1
		if side >= 4:
			side = 0
			road_index += 1
		if _placed_building(tile, size):
			cursor["road"] = road_index
			cursor["side"] = side
			return [tile, road_tile]
	cursor["road"] = road_index
	cursor["side"] = side
	return []


## Deterministische Kandidaten: Strassentiles im Siedlungsgebiet, sortiert nach
## Distanz zum Zentrum, dann y/x. Keine Dictionary-Iteration fuer die Ordnung.
func _settlement_road_candidates(center: Vector2i, radius: int) -> Array:
	var result: Array = []
	for y in range(center.y - radius, center.y + radius + 1):
		for x in range(center.x - radius, center.x + radius + 1):
			var tile := Vector2i(x, y)
			if _road_tiles.has(tile):
				result.append(tile)
	result.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		var da: int = _dist2(a, center)
		var db: int = _dist2(b, center)
		if da != db:
			return da < db
		if a.y != b.y:
			return a.y < b.y
		return a.x < b.x
	)
	return result


func _adjacent_building_tile(road_tile: Vector2i, size: Vector2i, side: int) -> Vector2i:
	match side:
		0:
			return Vector2i(road_tile.x - 1, road_tile.y - size.y)
		1:
			return Vector2i(road_tile.x - 1, road_tile.y + 1)
		2:
			return Vector2i(road_tile.x - size.x, road_tile.y - 1)
		_:
			return Vector2i(road_tile.x + 1, road_tile.y - 1)


## Footprint-Pruefung inkl. automatischer Blockade: keine Ueberlappung mit
## Gebaeuden, Strassentiles oder Wasser. Der Entrance selbst ist das
## angrenzende Strassentile und liegt ausserhalb des Footprints.
func _placed_building(tile: Vector2i, size: Vector2i) -> bool:
	for yy in range(size.y):
		for xx in range(size.x):
			var cell := Vector2i(tile.x + xx, tile.y + yy)
			if not _in_bounds(cell):
				return false
			if _occupied.has(cell):
				return false
			if _road_tiles.has(cell):
				return false
			if not _raw_walkable_tile(cell):
				return false
	return true


func _append_building(
	settlement_id: String,
	faction_id: String,
	kind: String,
	tile: Vector2i,
	size: Vector2i,
	capacity: int,
	entrance: Vector2i
) -> void:
	_building_sequence += 1
	var record: Dictionary = {
		"id": "%s_building_%d" % [settlement_id, _building_sequence],
		"settlement_id": settlement_id,
		"faction_id": faction_id,
		"kind": kind,
		"tile": tile,
		"size": size,
		"entrance": entrance,
		"capacity": capacity,
		"blocks_movement": true,
	}
	if kind == "field":
		record["crop_type"] = "grain"
		record["crop_state"] = "fallow"
		record["sown_absolute_day"] = 0
		record["crop_progress_days"] = 0
		record["last_harvest_year"] = -1
	_buildings.append(record)
	_occupy(tile, size)


## Routet eine Kante ueber Makro-A* und verfeinert jedes Makro-Segment
## tilegenau. Es werden nur Punkte innerhalb der Welt erzeugt.
func _route(from_tile: Vector2i, to_tile: Vector2i) -> Array:
	var macro_cells: Array = _macro_path(from_tile, to_tile)
	var waypoints: Array = [from_tile]
	if macro_cells.size() <= 1:
		waypoints.append(to_tile)
	else:
		for i in range(1, macro_cells.size()):
			if i == macro_cells.size() - 1:
				waypoints.append(to_tile)
			else:
				waypoints.append(_macro_center(macro_cells[i] as Vector2i))
	var points: Array = [from_tile]
	for i in range(1, waypoints.size()):
		var segment: Array = _tile_path(
			waypoints[i - 1] as Vector2i, waypoints[i] as Vector2i
		)
		for j in range(1, segment.size()):
			points.append(segment[j])
	return points


func _macro_path(from_tile: Vector2i, to_tile: Vector2i) -> Array:
	var start_cell := Vector2i(from_tile.x / MACRO_CELL, from_tile.y / MACRO_CELL)
	var goal_cell := Vector2i(to_tile.x / MACRO_CELL, to_tile.y / MACRO_CELL)
	if start_cell == goal_cell:
		return [start_cell]
	var start_index: int = _macro_index(start_cell)
	var goal_index: int = _macro_index(goal_cell)
	var g_score: Dictionary = {start_index: 0}
	var came_from: Dictionary = {}
	var closed: Dictionary = {}
	var open: Array = []
	var sequence: int = 0
	_heap_push(open, [
		_cell_heuristic(start_cell, goal_cell), sequence, 0, start_index
	])
	sequence += 1
	while not open.is_empty():
		var entry: Array = _heap_pop(open)
		var current_index: int = int(entry[3])
		if closed.has(current_index):
			continue
		var current_g: int = int(entry[2])
		if current_g > int(g_score[current_index]):
			continue
		if current_index == goal_index:
			return _macro_reconstruct(came_from, start_index, goal_index)
		closed[current_index] = true
		var cx: int = current_index % _macro_cols
		var cy: int = int(current_index / _macro_cols)
		for direction in range(4):
			var nx: int = cx + int(NEIGHBOR_DX[direction])
			var ny: int = cy + int(NEIGHBOR_DY[direction])
			if nx < 0 or ny < 0 or nx >= _macro_cols or ny >= _macro_rows:
				continue
			var next_cell := Vector2i(nx, ny)
			if not _macro_walkable(next_cell):
				continue
			var next_index: int = ny * _macro_cols + nx
			if closed.has(next_index):
				continue
			var tentative_g: int = current_g + 1
			if g_score.has(next_index) and tentative_g >= int(g_score[next_index]):
				continue
			g_score[next_index] = tentative_g
			came_from[next_index] = current_index
			var estimate: int = tentative_g + _cell_heuristic(next_cell, goal_cell)
			_heap_push(open, [estimate, sequence, tentative_g, next_index])
			sequence += 1
	return []


func _macro_reconstruct(
	came_from: Dictionary, start_index: int, goal_index: int
) -> Array:
	var indices: Array = []
	var current: int = goal_index
	indices.append(current)
	while current != start_index:
		if not came_from.has(current):
			return []
		current = int(came_from[current])
		indices.append(current)
	indices.reverse()
	var cells: Array = []
	for index in indices:
		cells.append(Vector2i(int(index) % _macro_cols, int(index) / _macro_cols))
	return cells


func _macro_walkable(cell: Vector2i) -> bool:
	var index: int = _macro_index(cell)
	if _macro_walk.has(index):
		return bool(_macro_walk[index])
	var center: Vector2i = _macro_center(cell)
	var walkable: bool = _generator.is_walkable_at(
		_width, _height, _seed, center.x, center.y
	)
	_macro_walk[index] = walkable
	return walkable


func _macro_center(cell: Vector2i) -> Vector2i:
	return Vector2i(
		clampi(cell.x * MACRO_CELL + MACRO_CELL / 2, 0, _width - 1),
		clampi(cell.y * MACRO_CELL + MACRO_CELL / 2, 0, _height - 1)
	)


func _macro_index(cell: Vector2i) -> int:
	return cell.y * _macro_cols + cell.x


func _cell_heuristic(from: Vector2i, to: Vector2i) -> int:
	return abs(from.x - to.x) + abs(from.y - to.y)


## Tilegenaue A*-Verfeinerung in einem lokal begrenzten Rechteck. Rohe
## Biomabfragen genuegen, weil Anfrage- und Zielpunkt auf dem Hauptkontinent
## liegen; ein reiner Landpfad kann keine abgetrennten Inseln nutzen.
func _tile_path(from_tile: Vector2i, to_tile: Vector2i) -> Array:
	if from_tile == to_tile:
		return [from_tile]
	var min_x: int = maxi(0, mini(from_tile.x, to_tile.x) - LOCAL_MARGIN)
	var max_x: int = mini(_width - 1, maxi(from_tile.x, to_tile.x) + LOCAL_MARGIN)
	var min_y: int = maxi(0, mini(from_tile.y, to_tile.y) - LOCAL_MARGIN)
	var max_y: int = mini(_height - 1, maxi(from_tile.y, to_tile.y) + LOCAL_MARGIN)
	var cols: int = max_x - min_x + 1
	var rows: int = max_y - min_y + 1
	var count: int = cols * rows
	var start_index: int = (from_tile.y - min_y) * cols + (from_tile.x - min_x)
	var goal_index: int = (to_tile.y - min_y) * cols + (to_tile.x - min_x)
	if not _local_walkable(from_tile):
		return [from_tile, to_tile]
	if not _local_walkable(to_tile):
		return [from_tile, to_tile]

	var g_score := PackedInt32Array()
	g_score.resize(count)
	g_score.fill(INFINITE_SCORE)
	g_score[start_index] = 0
	var came_from := PackedInt32Array()
	came_from.resize(count)
	came_from.fill(-1)
	var closed := PackedByteArray()
	closed.resize(count)
	var open: Array = []
	var sequence: int = 0
	_heap_push(open, [
		abs(from_tile.x - to_tile.x) + abs(from_tile.y - to_tile.y),
		sequence,
		0,
		start_index,
	])
	sequence += 1
	while not open.is_empty():
		var entry: Array = _heap_pop(open)
		var current_index: int = int(entry[3])
		if closed[current_index] != 0:
			continue
		var current_g: int = int(entry[2])
		if current_g > g_score[current_index]:
			continue
		if current_index == goal_index:
			return _reconstruct_tiles(came_from, start_index, goal_index, min_x, min_y, cols)
		closed[current_index] = 1
		var cx: int = current_index % cols
		var cy: int = int(current_index / cols)
		for direction in range(4):
			var nx: int = cx + int(NEIGHBOR_DX[direction])
			var ny: int = cy + int(NEIGHBOR_DY[direction])
			if nx < 0 or ny < 0 or nx >= cols or ny >= rows:
				continue
			var next_index: int = ny * cols + nx
			if closed[next_index] != 0:
				continue
			var world := Vector2i(min_x + nx, min_y + ny)
			if not _local_walkable(world):
				continue
			var tentative_g: int = current_g + 1
			if tentative_g >= g_score[next_index]:
				continue
			g_score[next_index] = tentative_g
			came_from[next_index] = current_index
			var estimate: int = tentative_g + abs(
				world.x - to_tile.x
			) + abs(world.y - to_tile.y)
			_heap_push(open, [estimate, sequence, tentative_g, next_index])
			sequence += 1
	return [from_tile, to_tile]


func _local_walkable(world: Vector2i) -> bool:
	if not _in_bounds(world):
		return false
	return _generator.raw_biome_at(
		_width, _height, _seed, world.x, world.y
	) != BIOME_WATER


func _reconstruct_tiles(
	came_from: PackedInt32Array,
	start_index: int,
	goal_index: int,
	min_x: int,
	min_y: int,
	cols: int
) -> Array:
	var indices: Array = []
	var current: int = goal_index
	indices.append(current)
	while current != start_index:
		if came_from[current] < 0:
			return []
		current = came_from[current]
		indices.append(current)
	indices.reverse()
	var tiles: Array = []
	for index in indices:
		tiles.append(Vector2i(min_x + int(index) % cols, min_y + int(index) / cols))
	return tiles


# --- Hilfsfunktionen ------------------------------------------------------


func _walkable_tile(tile: Vector2i) -> bool:
	if not _in_bounds(tile):
		return false
	var index: int = tile.y * _width + tile.x
	if _walk_cache.has(index):
		return bool(_walk_cache[index])
	var walkable: bool = _generator.is_walkable_at(
		_width, _height, _seed, tile.x, tile.y
	)
	_walk_cache[index] = walkable
	return walkable


## Schnelle lokale Landpruefung ohne globalen Komponenten-BFS. Siedlungen
## werden am Ende ohnehin mit `_walkable_tile` auf dem Hauptkontinent geprueft;
## innerhalb eines Siedlungsraums genuegt die lokale Wasserpruefung.
func _raw_walkable_tile(tile: Vector2i) -> bool:
	if not _in_bounds(tile):
		return false
	var index: int = tile.y * _width + tile.x
	if _raw_walk_cache.has(index):
		return bool(_raw_walk_cache[index])
	var walkable: bool = _generator.raw_biome_at(
		_width, _height, _seed, tile.x, tile.y
	) != BIOME_WATER
	_raw_walk_cache[index] = walkable
	return walkable


func _in_bounds(tile: Vector2i) -> bool:
	return tile.x >= 0 and tile.y >= 0 and tile.x < _width and tile.y < _height


static func _dist2(a: Vector2i, b: Vector2i) -> int:
	var dx: int = a.x - b.x
	var dy: int = a.y - b.y
	return dx * dx + dy * dy


func _entry_less(a: Array, b: Array) -> bool:
	if int(a[0]) != int(b[0]):
		return int(a[0]) < int(b[0])
	return int(a[1]) < int(b[1])


func _heap_push(heap: Array, entry: Array) -> void:
	heap.append(entry)
	var index: int = heap.size() - 1
	while index > 0:
		var parent: int = (index - 1) >> 1
		if not _entry_less(heap[index], heap[parent]):
			break
		var swap: Array = heap[index]
		heap[index] = heap[parent]
		heap[parent] = swap
		index = parent


func _heap_pop(heap: Array) -> Array:
	var top: Array = heap[0]
	var last: Array = heap.pop_back()
	if not heap.is_empty():
		heap[0] = last
		var index: int = 0
		while true:
			var left: int = index * 2 + 1
			var right: int = left + 1
			var smallest: int = index
			if left < heap.size() and _entry_less(heap[left], heap[smallest]):
				smallest = left
			if right < heap.size() and _entry_less(heap[right], heap[smallest]):
				smallest = right
			if smallest == index:
				break
			var swap: Array = heap[index]
			heap[index] = heap[smallest]
			heap[smallest] = swap
			index = smallest
	return top
