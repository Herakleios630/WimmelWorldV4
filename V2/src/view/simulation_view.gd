extends RefCounted

## Read-only view over a simulation snapshot (V2-701, V2-902).
##
## The constructor takes an already serialized snapshot (for example
## `runtime.get_state()`), never the live runtime. Agent ids, positions,
## activities and the optional `hidden` metadata flag are copied into
## immutable view records during construction. The optional `world` section is
## copied the same way: dimensions, walkability, buildings, resources and roads.
## Later mutation of the caller's snapshot cannot influence the view.
##
## World records are plain dictionaries from the WorldMap stores. The view
## exposes the owning store id as an additional `id` field on every copied
## record. Record order is ascending by that id, so repeated queries are
## deterministic and independent of dictionary iteration order.
##
## Position fields on world records are interpreted as world-space points.
## `Vector2` and `Vector2i` are accepted. `visible_buildings` and
## `visible_resources` filter on that point against the camera rectangle; roads
## carry `from`/`to` and are returned unfiltered.
##
## The view has no write access to the runtime or store, no RNG, clock or
## scheduler calls and no Node/renderer dependency. Camera, zoom and visibility
## only filter the derived view records; the snapshot is never modified.

var _records: Array = []
var _record_by_id: Dictionary = {}

var _world_width: int = 0
var _world_height: int = 0
var _walkable: PackedByteArray = PackedByteArray()
var _building_records: Array = []
var _resource_records: Array = []
var _road_records: Array = []


func _init(snapshot: Dictionary) -> void:
	_read_agents(snapshot)
	_read_world(snapshot)


func _read_agents(snapshot: Dictionary) -> void:
	var store = snapshot.get("store", null)
	if not (store is Dictionary):
		return
	var ids_data = store.get("ids", null)
	var position_data = store.get("position", null)
	var activity_data = store.get("activity", null)
	var meta_data = store.get("meta", null)
	if not (ids_data is Array) or not (position_data is Array):
		return
	if not (activity_data is Array):
		return
	var count: int = ids_data.size()
	if position_data.size() != count or activity_data.size() != count:
		return
	var meta_map: Dictionary = meta_data if meta_data is Dictionary else {}
	for index in range(count):
		var id_value = ids_data[index]
		var position_value = position_data[index]
		var activity_value = activity_data[index]
		if typeof(id_value) != TYPE_INT:
			continue
		if not (position_value is Vector2):
			continue
		if typeof(activity_value) != TYPE_INT:
			continue
		var id: int = int(id_value)
		if _record_by_id.has(id):
			continue
		var hidden: bool = false
		var meta_value = meta_map.get(id, meta_map.get(str(id), null))
		if meta_value is Dictionary:
			hidden = bool(meta_value.get("hidden", false))
		var record: Dictionary = {
			"id": id,
			"position": position_value,
			"activity": int(activity_value),
			"hidden": hidden,
		}
		_records.append(record)
		_record_by_id[id] = record
	_records.sort_custom(
		func(left: Dictionary, right: Dictionary) -> bool:
			return int(left["id"]) < int(right["id"])
	)


func _read_world(snapshot: Dictionary) -> void:
	var world_data = snapshot.get("world", null)
	if not (world_data is Dictionary):
		return
	var width_value = world_data.get("width", null)
	var height_value = world_data.get("height", null)
	if typeof(width_value) != TYPE_INT or typeof(height_value) != TYPE_INT:
		return
	var width: int = int(width_value)
	var height: int = int(height_value)
	if width < 1 or height < 1:
		return
	_world_width = width
	_world_height = height
	var walkable_data = world_data.get("walkable", null)
	if walkable_data is PackedByteArray:
		if walkable_data.size() == width * height:
			_walkable = walkable_data.duplicate()
	_building_records = _read_store(world_data.get("buildings", null))
	_resource_records = _read_store(world_data.get("resources", null))
	_road_records = _read_store(world_data.get("roads", null))


func _read_store(store_data) -> Array:
	var result: Array = []
	if not (store_data is Dictionary):
		return result
	var items = store_data.get("items", null)
	if not (items is Dictionary):
		return result
	for key in items.keys():
		var value = items[key]
		if not (value is Dictionary):
			continue
		var record: Dictionary = value.duplicate(true)
		record["id"] = int(key)
		result.append(record)
	result.sort_custom(
		func(left: Dictionary, right: Dictionary) -> bool:
			return int(left["id"]) < int(right["id"])
	)
	return result


## Number of agents copied from the snapshot.
func agent_count() -> int:
	return _records.size()


## Copy of the immutable view record for `id`, or an empty dictionary when the
## id is not part of the snapshot.
func agent_record(id: int) -> Dictionary:
	if not _record_by_id.has(id):
		return {}
	return _record_by_id[id].duplicate(true)


## Copies of the view records whose position lies inside the camera's visible
## world rectangle, ordered by ascending id. Hidden agents are excluded unless
## `include_hidden` is true. Only the view output is filtered; the snapshot and
## the runtime are untouched.
func visible_agents(camera, include_hidden: bool = false) -> Array:
	var result: Array = []
	if camera == null:
		return result
	if not camera.has_method("visible_world_rect"):
		return result
	var rect: Rect2 = camera.visible_world_rect()
	for record in _records:
		if not include_hidden and bool(record["hidden"]):
			continue
		if rect.has_point(record["position"]):
			result.append(record.duplicate(true))
	return result


## Width of the copied world grid in tiles, or 0 when the snapshot has no
## valid world section.
func world_width() -> int:
	return _world_width


## Height of the copied world grid in tiles, or 0 when the snapshot has no
## valid world section.
func world_height() -> int:
	return _world_height


## Walkability of a copied world tile. Out-of-bounds tiles and a missing or
## inconsistent world section return false.
func world_is_walkable(tile: Vector2i) -> bool:
	if _world_width < 1 or _world_height < 1:
		return false
	if tile.x < 0 or tile.y < 0:
		return false
	if tile.x >= _world_width or tile.y >= _world_height:
		return false
	var index: int = tile.y * _world_width + tile.x
	if index < 0 or index >= _walkable.size():
		return false
	return _walkable[index] != 0


## Copies of all copied building records, ordered by ascending store id.
func buildings() -> Array:
	return _copy_records(_building_records)


## Copies of all copied resource records, ordered by ascending store id.
func resources() -> Array:
	return _copy_records(_resource_records)


## Copies of all copied road records, ordered by ascending store id.
func roads() -> Array:
	return _copy_records(_road_records)


## Copies of building records whose `position` lies inside the camera's visible
## world rectangle, ordered by ascending store id. Records without a valid
## position are skipped.
func visible_buildings(camera) -> Array:
	return _visible_records(_building_records, camera)


## Copies of resource records whose `position` lies inside the camera's visible
## world rectangle, ordered by ascending store id. Records without a valid
## position are skipped.
func visible_resources(camera) -> Array:
	return _visible_records(_resource_records, camera)


func _copy_records(records: Array) -> Array:
	var result: Array = []
	for record in records:
		result.append(record.duplicate(true))
	return result


func _visible_records(records: Array, camera) -> Array:
	var result: Array = []
	if camera == null:
		return result
	if not camera.has_method("visible_world_rect"):
		return result
	var rect: Rect2 = camera.visible_world_rect()
	for record in records:
		var position = _as_point(record.get("position", null))
		if position == null:
			continue
		if rect.has_point(position):
			result.append(record.duplicate(true))
	return result


func _as_point(value):
	if value is Vector2:
		return value
	if value is Vector2i:
		return Vector2(value.x, value.y)
	return null
