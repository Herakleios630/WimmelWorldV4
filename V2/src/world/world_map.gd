extends RefCounted

## Minimal deterministic world foundation (V2-201, V2-501).
##
## The map owns its walkable grid and version. Buildings, resources and roads
## live in separate stores with their own monotonically increasing version. No
## artwork, no external data, no path or economy logic. The map stores positions as
## plain records; this slice makes no assumptions about their gameplay meaning.
## Roads are static versioned records only; they do not affect walkability.

const STATE_VERSION: int = 2
const DEFAULT_WIDTH: int = 32
const DEFAULT_HEIGHT: int = 32


class StaticStore:
	var _items: Dictionary = {}
	var _version: int = 0
	var _next_id: int = 1

	func add(record: Dictionary) -> int:
		var id: int = _next_id
		_next_id += 1
		_items[id] = record.duplicate(true)
		_version += 1
		return id

	func remove(id: int) -> bool:
		if not _items.has(id):
			return false
		_items.erase(id)
		_version += 1
		return true

	func read(id: int) -> Dictionary:
		if not _items.has(id):
			return {}
		return _items[id].duplicate(true)

	func has(id: int) -> bool:
		return _items.has(id)

	func ids() -> Array[int]:
		var result: Array[int] = []
		for key in _items.keys():
			result.append(int(key))
		result.sort()
		return result

	func count() -> int:
		return _items.size()

	func version() -> int:
		return _version

	func get_state() -> Dictionary:
		return {
			"items": _items.duplicate(true),
			"version": _version,
			"next_id": _next_id,
		}

	func set_state(state: Dictionary) -> void:
		var items: Dictionary = state.get("items", {})
		_items = items.duplicate(true)
		_version = int(state.get("version", 0))
		_next_id = int(state.get("next_id", 1))


var _width: int
var _height: int
var _walkable: PackedByteArray
var _map_version: int = 0
var _buildings: StaticStore
var _resources: StaticStore
var _roads: StaticStore


func _init(
	width: int = DEFAULT_WIDTH,
	height: int = DEFAULT_HEIGHT,
	default_walkable: bool = true
) -> void:
	if width < 1 or height < 1:
		push_error("WorldMap._init: width and height must be >= 1")
	_width = max(1, width)
	_height = max(1, height)
	_walkable = PackedByteArray()
	_walkable.resize(_width * _height)
	_walkable.fill(1 if default_walkable else 0)
	_buildings = StaticStore.new()
	_resources = StaticStore.new()
	_roads = StaticStore.new()


func width() -> int:
	return _width


func height() -> int:
	return _height


func map_version() -> int:
	return _map_version


func in_bounds(x: int, y: int) -> bool:
	return x >= 0 and y >= 0 and x < _width and y < _height


func is_walkable(x: int, y: int) -> bool:
	if not in_bounds(x, y):
		return false
	return _walkable[y * _width + x] != 0


func set_walkable(x: int, y: int, walkable: bool) -> bool:
	if not in_bounds(x, y):
		return false
	var index: int = y * _width + x
	var value: int = 1 if walkable else 0
	if _walkable[index] == value:
		return true
	_walkable[index] = value
	_map_version += 1
	return true


func add_building(record: Dictionary) -> int:
	return _buildings.add(record)


func remove_building(id: int) -> bool:
	return _buildings.remove(id)


func get_building(id: int) -> Dictionary:
	return _buildings.read(id)


func has_building(id: int) -> bool:
	return _buildings.has(id)


func get_building_ids() -> Array[int]:
	return _buildings.ids()


func building_count() -> int:
	return _buildings.count()


func building_version() -> int:
	return _buildings.version()


func add_resource(record: Dictionary) -> int:
	return _resources.add(record)


func remove_resource(id: int) -> bool:
	return _resources.remove(id)


func get_resource(id: int) -> Dictionary:
	return _resources.read(id)


func has_resource(id: int) -> bool:
	return _resources.has(id)


func get_resource_ids() -> Array[int]:
	return _resources.ids()


func resource_count() -> int:
	return _resources.count()


func resource_version() -> int:
	return _resources.version()


func add_road(record: Dictionary) -> int:
	return _roads.add(record)


func remove_road(id: int) -> bool:
	return _roads.remove(id)


func get_road(id: int) -> Dictionary:
	return _roads.read(id)


func has_road(id: int) -> bool:
	return _roads.has(id)


func get_road_ids() -> Array[int]:
	return _roads.ids()


func road_count() -> int:
	return _roads.count()


func road_version() -> int:
	return _roads.version()


func get_state() -> Dictionary:
	return {
		"state_version": STATE_VERSION,
		"width": _width,
		"height": _height,
		"walkable": _walkable.duplicate(),
		"map_version": _map_version,
		"buildings": _buildings.get_state(),
		"resources": _resources.get_state(),
		"roads": _roads.get_state(),
	}


func set_state(state: Dictionary) -> bool:
	if int(state.get("state_version", -1)) != STATE_VERSION:
		push_error("WorldMap.set_state: unsupported state version")
		return false
	var width: int = int(state.get("width", 0))
	var height: int = int(state.get("height", 0))
	if width < 1 or height < 1:
		push_error("WorldMap.set_state: width and height must be >= 1")
		return false
	var walkable: PackedByteArray = state.get("walkable", PackedByteArray())
	if walkable.size() != width * height:
		push_error("WorldMap.set_state: walkable grid size does not match dimensions")
		return false
	_width = width
	_height = height
	_walkable = walkable.duplicate()
	_map_version = int(state.get("map_version", 0))
	_buildings.set_state(state.get("buildings", {}))
	_resources.set_state(state.get("resources", {}))
	_roads.set_state(state.get("roads", {}))
	return true
