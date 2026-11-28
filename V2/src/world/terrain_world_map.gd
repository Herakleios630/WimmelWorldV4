extends "res://src/world/world_map.gd"

## Authoritative world map backed by chunk-lazy terrain walkability.
##
## The base WorldMap owns occupancy (building footprints) and the object stores.
## Terrain water is queried lazily from TerrainChunkSource, so no full
## 4096x4096 terrain arrays are materialized. `is_walkable` is:
##     terrain land AND not blocked by a footprint.
##
## No clock, RNG, scheduler, events, Node or camera access. This class is a
## world/query owner, not a simulation loop.

const TerrainChunkSourceScript = preload("res://src/world/terrain_chunk_source.gd")
const ProceduralWorldBuilderScript = preload("res://src/world/procedural_world_builder.gd")
const WorldScaleScript = preload("res://src/world/world_scale.gd")

const CHUNK_TILES: int = WorldScaleScript.CHUNK_TILES
const DEFAULT_TERRAIN_CACHE_CHUNKS: int = 1024

var _terrain_source
var _world_seed: int = 0
var _use_terrain: bool = true
var _enforce_road_access: bool = true
var _content_applied: bool = false
var _content_snapshot: Dictionary = {}
var _road_tiles: Dictionary = {}
var _road_access_valid: bool = false


func _init(
	width: int = DEFAULT_WIDTH,
	height: int = DEFAULT_HEIGHT,
	seed: int = 20261109,
	terrain_cache_chunks: int = DEFAULT_TERRAIN_CACHE_CHUNKS,
	use_terrain: bool = true,
	enforce_road_access: bool = true
) -> void:
	super._init(width, height, true)
	_world_seed = seed
	_use_terrain = use_terrain
	_enforce_road_access = enforce_road_access
	_terrain_source = null
	if _use_terrain:
		_terrain_source = TerrainChunkSourceScript.new(
			width, height, seed, CHUNK_TILES, maxi(1, terrain_cache_chunks)
		)


func terrain_source():
	return _terrain_source


func world_seed() -> int:
	return _world_seed


## Terrain land AND free of a building footprint. Roads do not block movement.
func is_walkable(x: int, y: int) -> bool:
	if not super.in_bounds(x, y):
		return false
	if _terrain_source != null and not bool(_terrain_source.tile_walkable(x, y)):
		return false
	return super.is_walkable(x, y)


## Adds snapshot buildings and blocks their complete footprints. Roads are
## stored as records but do not change walkability.
func content_applied() -> bool:
	return _content_applied


func content_snapshot() -> Dictionary:
	return _content_snapshot.duplicate(true)


func road_access_valid() -> bool:
	return _road_access_valid


func is_road_tile(x: int, y: int) -> bool:
	return _road_tiles.has(Vector2i(x, y))


## Builds and applies the deterministic procedural document through this map.
## The map remains the single owner; the builder only returns data.
func apply_procedural_content(
	seed: int = -1, width: int = -1, height: int = -1
) -> bool:
	if _content_applied:
		return false
	var use_seed: int = _world_seed if seed < 0 else seed
	var use_width: int = super.width() if width < 0 else width
	var use_height: int = super.height() if height < 0 else height
	if use_width != super.width() or use_height != super.height():
		return false
	var snapshot: Dictionary = ProceduralWorldBuilderScript.new().build(
		use_seed, use_width, use_height
	)
	return apply_content_snapshot(snapshot)


func apply_content_snapshot(snapshot: Dictionary) -> bool:
	if _content_applied:
		return false
	var width: int = int(snapshot.get("width", 0))
	var height: int = int(snapshot.get("height", 0))
	if width != super.width() or height != super.height():
		return false
	for raw_blocked in snapshot.get("blocked", []):
		if not (raw_blocked is Vector2i):
			return false
		var blocked: Vector2i = raw_blocked
		if not super.in_bounds(blocked.x, blocked.y):
			return false
		super.set_walkable(blocked.x, blocked.y, false)
	for raw_building in snapshot.get("buildings", []):
		if not (raw_building is Dictionary):
			return false
		var building: Dictionary = raw_building
		var tile = building.get("tile", null)
		var size = building.get("size", null)
		if not (tile is Vector2i) or not (size is Vector2i):
			return false
		var origin: Vector2i = tile
		var footprint: Vector2i = size
		if footprint.x <= 0 or footprint.y <= 0:
			return false
		var record: Dictionary = building.duplicate(true)
		super.add_building(record)
		for yy in range(footprint.y):
			for xx in range(footprint.x):
				var cell := Vector2i(origin.x + xx, origin.y + yy)
				if not super.in_bounds(cell.x, cell.y):
					return false
				super.set_walkable(cell.x, cell.y, false)
	for raw_resource in snapshot.get("resources", []):
		if not (raw_resource is Dictionary):
			return false
		var resource: Dictionary = raw_resource
		if not (resource.get("tile", null) is Vector2i):
			return false
		super.add_resource(resource.duplicate(true))
	for raw_road in snapshot.get("roads", []):
		if raw_road is Dictionary:
			var road: Dictionary = raw_road
			super.add_road(road.duplicate(true))
			var points: Array = road.get("points", [])
			if points.is_empty():
				var from_tile = road.get("from_tile", null)
				var to_tile = road.get("to_tile", null)
				if from_tile is Vector2i and to_tile is Vector2i:
					points = [from_tile, to_tile]
			for raw_point in points:
				if raw_point is Vector2i:
					_road_tiles[raw_point] = true
	_content_applied = true
	_content_snapshot = snapshot.duplicate(true)
	_road_access_valid = (
		true if not _enforce_road_access else _validate_road_access(snapshot)
	)
	return _road_access_valid

func get_state() -> Dictionary:
	var state: Dictionary = super.get_state()
	state["terrain_world"] = {
		"content_applied": _content_applied,
		"content_snapshot": _content_snapshot.duplicate(true),
		"road_access_valid": _road_access_valid,
		"seed": _world_seed,
		"use_terrain": _use_terrain,
		"enforce_road_access": _enforce_road_access,
		"chunk_tiles": (
			_terrain_source.chunk_size() if _terrain_source != null else CHUNK_TILES
		),
		"cache_chunks": (
			_terrain_source.max_cached_chunks()
			if _terrain_source != null else DEFAULT_TERRAIN_CACHE_CHUNKS
		),
	}
	return state


func set_state(state: Dictionary) -> bool:
	if not super.set_state(state):
		return false
	var terrain_value = state.get("terrain_world", null)
	if not (terrain_value is Dictionary):
		return false
	var terrain: Dictionary = terrain_value
	var seed: int = int(terrain.get("seed", 0))
	var chunk_tiles: int = int(terrain.get("chunk_tiles", CHUNK_TILES))
	var cache_chunks: int = int(terrain.get("cache_chunks", DEFAULT_TERRAIN_CACHE_CHUNKS))
	if chunk_tiles < 1 or cache_chunks < 1:
		return false
	_world_seed = seed
	_use_terrain = bool(terrain.get("use_terrain", true))
	_enforce_road_access = bool(terrain.get("enforce_road_access", true))
	_content_applied = bool(
		terrain.get(
			"content_applied", super.building_count() > 0 or super.road_count() > 0
		)
	)
	var snapshot_value = terrain.get("content_snapshot", {})
	_content_snapshot = (
		(snapshot_value as Dictionary).duplicate(true)
		if snapshot_value is Dictionary else {}
	)
	_road_access_valid = bool(terrain.get("road_access_valid", false))
	_road_tiles.clear()
	for road_id in super.get_road_ids():
		var road: Dictionary = super.get_road(road_id)
		var points: Array = road.get("points", [])
		if points.is_empty():
			var from_tile = road.get("from_tile", null)
			var to_tile = road.get("to_tile", null)
			if from_tile is Vector2i and to_tile is Vector2i:
				points = [from_tile, to_tile]
		for raw_point in points:
			if raw_point is Vector2i:
				_road_tiles[raw_point] = true
	_terrain_source = null
	if _use_terrain:
		_terrain_source = TerrainChunkSourceScript.new(
			super.width(), super.height(), seed, chunk_tiles, cache_chunks
		)
	return true
## Every house entrance must be a road tile connected to its settlement center.
## The check uses only the snapshot road polylines; no terrain scan or event.
func _validate_road_access(snapshot: Dictionary) -> bool:
	var centers: Dictionary = {}
	for raw_settlement in snapshot.get("settlements", []):
		if not (raw_settlement is Dictionary):
			return false
		var settlement: Dictionary = raw_settlement
		var sid: String = String(settlement.get("id", ""))
		var center_value = settlement.get("center", null)
		if sid.is_empty() or not (center_value is Vector2i):
			return false
		var center: Vector2i = center_value
		if not _road_tiles.has(center):
			return false
		centers[sid] = center
	var reachable: Dictionary = {}
	for sid in centers.keys():
		reachable[sid] = _road_component(centers[sid])
	for raw_building in snapshot.get("buildings", []):
		if not (raw_building is Dictionary):
			return false
		var building: Dictionary = raw_building
		if String(building.get("kind", "")) != "house":
			continue
		var sid: String = String(building.get("settlement_id", ""))
		var entrance_value = building.get("entrance", null)
		if not centers.has(sid) or not (entrance_value is Vector2i):
			return false
		var entrance: Vector2i = entrance_value
		if not _road_tiles.has(entrance):
			return false
		if not (reachable[sid] as Dictionary).has(entrance):
			return false
	return true


func _road_component(center: Vector2i) -> Dictionary:
	var visited: Dictionary = {center: true}
	var queue: Array[Vector2i] = [center]
	var head: int = 0
	while head < queue.size():
		var current: Vector2i = queue[head]
		head += 1
		for direction in range(4):
			var next := Vector2i(
				current.x + (0 if direction < 2 else (-1 if direction == 2 else 1)),
				current.y + (-1 if direction == 0 else (1 if direction == 1 else 0))
			)
			if _road_tiles.has(next) and not visited.has(next):
				visited[next] = true
				queue.append(next)
	return visited