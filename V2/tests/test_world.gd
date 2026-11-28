extends Node


const WorldMapScript = preload("res://src/world/world_map.gd")
const SpatialIndexScript = preload("res://src/world/spatial_index.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_map_walkable()
	_test_resource_store()
	_test_building_store()
	_test_road_store()
	_test_state_roundtrip()
	_test_state_schema_rejection()
	_test_spatial_matches_linear()
	_test_ties_deterministic()
	_test_index_add_remove_update()
	_test_no_dictionary_iteration_order()
	_test_no_rng_consumption()

	if _failures.is_empty():
		print("V2_WORLD_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WORLD_TESTS_FAILED: " + failure)
		print("V2_WORLD_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _test_map_walkable() -> void:
	var map = WorldMapScript.new(4, 3, true)
	_check_eq(map.width(), 4, "map width configured")
	_check_eq(map.height(), 3, "map height configured")
	_check(map.is_walkable(0, 0), "map starts walkable")
	_check_eq(map.map_version(), 0, "map version starts at 0")

	_check(map.set_walkable(1, 1, false), "in-bounds write accepted")
	_check(not map.is_walkable(1, 1), "walkable false read back")
	_check_eq(map.map_version(), 1, "map version bumps on change")

	_check(map.set_walkable(1, 1, false), "same-value write accepted")
	_check_eq(map.map_version(), 1, "same-value write does not bump version")
	_check(map.set_walkable(2, 1, true), "already-walkable write accepted")
	_check_eq(map.map_version(), 1, "already-walkable write does not bump version")

	_check(not map.set_walkable(-1, 0, true), "negative x write rejected")
	_check(not map.set_walkable(4, 0, true), "out-of-bounds x write rejected")
	_check(not map.set_walkable(0, -1, true), "negative y write rejected")
	_check(not map.set_walkable(0, 3, true), "out-of-bounds y write rejected")
	_check_eq(map.map_version(), 1, "rejected writes leave version unchanged")

	_check(not map.is_walkable(-1, 0), "negative x query safe")
	_check(not map.is_walkable(4, 0), "out-of-bounds x query safe")
	_check(not map.is_walkable(0, -1), "negative y query safe")
	_check(not map.is_walkable(0, 3), "out-of-bounds y query safe")

	var blocked = WorldMapScript.new(2, 2, false)
	_check(not blocked.is_walkable(0, 0), "blocked default is not walkable")


func _test_resource_store() -> void:
	var map = WorldMapScript.new(4, 4)
	_check_eq(map.resource_version(), 0, "resource version starts at 0")

	var wood: int = map.add_resource({"kind": "wood", "amount": 5})
	_check_eq(map.resource_version(), 1, "resource version bumps on add")
	_check(map.has_resource(wood), "resource exists after add")
	var record: Dictionary = map.get_resource(wood)
	_check_eq(record.get("kind"), "wood", "resource kind read back")
	_check_eq(record.get("amount"), 5, "resource amount read back")
	record["amount"] = 99
	_check_eq(map.get_resource(wood).get("amount"), 5, "returned resource record is a copy")

	var stone: int = map.add_resource({"kind": "stone", "amount": 2})
	_check(wood != stone, "resources receive distinct ids")
	_check_eq(map.resource_version(), 2, "resource version bumps per add")
	_check_eq(map.get_resource_ids(), [wood, stone], "resource ids are sorted and stable")

	_check(map.remove_resource(wood), "existing resource removed")
	_check_eq(map.resource_version(), 3, "resource version bumps on remove")
	_check_eq(map.get_resource(wood), {}, "removed resource is gone")
	_check(not map.has_resource(wood), "removed resource no longer exists")
	_check(not map.remove_resource(wood), "removing unknown resource returns false")
	_check_eq(map.resource_version(), 3, "failed removal does not bump version")
	_check_eq(map.map_version(), 0, "resource add/remove does not change map version")
	_check_eq(map.building_version(), 0, "resource add/remove does not change building version")


func _test_building_store() -> void:
	var map = WorldMapScript.new(4, 4)
	_check_eq(map.building_version(), 0, "building version starts at 0")

	var home: int = map.add_building({"kind": "home", "position": Vector2i(1, 1)})
	_check_eq(map.building_version(), 1, "building version bumps on add")
	_check(map.has_building(home), "building exists after add")
	var record: Dictionary = map.get_building(home)
	_check_eq(record.get("kind"), "home", "building kind read back")
	_check_eq(record.get("position"), Vector2i(1, 1), "building position read back")
	record["kind"] = "changed"
	_check_eq(map.get_building(home).get("kind"), "home", "returned building record is a copy")

	var shop: int = map.add_building({"kind": "shop", "position": Vector2i(3, 3)})
	_check(home != shop, "buildings receive distinct ids")
	_check_eq(map.building_version(), 2, "building version bumps per add")
	_check_eq(map.get_building_ids(), [home, shop], "building ids are sorted and stable")

	_check(map.remove_building(home), "existing building removed")
	_check_eq(map.building_version(), 3, "building version bumps on remove")
	_check_eq(map.get_building(home), {}, "removed building is gone")
	_check(not map.has_building(home), "removed building no longer exists")
	_check(not map.remove_building(home), "removing unknown building returns false")
	_check_eq(map.building_version(), 3, "failed removal does not bump version")
	_check_eq(map.map_version(), 0, "building add/remove does not change map version")
	_check_eq(map.resource_version(), 0, "building add/remove does not change resource version")


func _test_road_store() -> void:
	var map = WorldMapScript.new(4, 4)
	_check_eq(map.road_version(), 0, "road version starts at 0")
	_check_eq(map.road_count(), 0, "road count starts at 0")
	_check_eq(map.get_road_ids(), [], "road ids start empty")

	var first_road: int = map.add_road({"kind": "street", "from": Vector2i(0, 0), "to": Vector2i(3, 0)})
	_check_eq(map.road_version(), 1, "road version bumps on add")
	_check_eq(map.road_count(), 1, "road count bumps on add")
	_check(map.has_road(first_road), "road exists after add")
	var record: Dictionary = map.get_road(first_road)
	_check_eq(record.get("kind"), "street", "road kind read back")
	_check_eq(record.get("from"), Vector2i(0, 0), "road start read back")
	record["kind"] = "changed"
	_check_eq(map.get_road(first_road).get("kind"), "street", "returned road record is a copy")

	var second_road: int = map.add_road({"kind": "path", "from": Vector2i(0, 1), "to": Vector2i(3, 1)})
	_check(first_road != second_road, "roads receive distinct ids")
	_check_eq(map.road_version(), 2, "road version bumps per add")
	_check_eq(map.get_road_ids(), [first_road, second_road], "road ids are sorted and stable")

	_check(map.remove_road(first_road), "existing road removed")
	_check_eq(map.road_version(), 3, "road version bumps on remove")
	_check_eq(map.get_road(first_road), {}, "removed road is gone")
	_check(not map.has_road(first_road), "removed road no longer exists")
	_check(not map.remove_road(first_road), "removing unknown road returns false")
	_check_eq(map.road_version(), 3, "failed removal does not bump version")
	_check_eq(map.road_count(), 1, "failed removal leaves count unchanged")

	_check_eq(map.map_version(), 0, "road add/remove does not change map version")
	_check_eq(map.building_version(), 0, "road add/remove does not change building version")
	_check_eq(map.resource_version(), 0, "road add/remove does not change resource version")

	map.add_building({"kind": "home"})
	map.add_resource({"kind": "wood"})
	_check_eq(map.road_version(), 3, "building/resource add does not change road version")
	_check_eq(map.building_version(), 1, "building version tracks its own store")
	_check_eq(map.resource_version(), 1, "resource version tracks its own store")


func _test_state_roundtrip() -> void:
	var map = WorldMapScript.new(5, 4, false)
	map.set_walkable(2, 2, true)
	var home: int = map.add_building({"kind": "home", "position": Vector2i(2, 2)})
	var tree: int = map.add_resource({"kind": "wood", "amount": 3})
	var lane: int = map.add_road({"kind": "street", "from": Vector2i(0, 0), "to": Vector2i(4, 3)})
	var snapshot: Dictionary = map.get_state()

	var restored = WorldMapScript.new(1, 1, false)
	_check(restored.set_state(snapshot), "world state restore accepted")
	_check_eq(restored.width(), 5, "restored width")
	_check_eq(restored.height(), 4, "restored height")
	_check(restored.is_walkable(2, 2), "restored walkable cell")
	_check(not restored.is_walkable(0, 0), "restored blocked cell")
	_check_eq(restored.map_version(), map.map_version(), "restored map version")
	_check_eq(restored.building_version(), map.building_version(), "restored building version")
	_check_eq(restored.resource_version(), map.resource_version(), "restored resource version")
	_check_eq(restored.road_version(), map.road_version(), "restored road version")
	_check_eq(restored.get_building_ids(), map.get_building_ids(), "restored building selection")
	_check_eq(restored.get_resource_ids(), map.get_resource_ids(), "restored resource selection")
	_check_eq(restored.get_road_ids(), map.get_road_ids(), "restored road selection")
	_check_eq(restored.get_building(home), map.get_building(home), "restored building record")
	_check_eq(restored.get_resource(tree), map.get_resource(tree), "restored resource record")
	_check_eq(restored.get_road(lane), map.get_road(lane), "restored road record")


func _test_state_schema_rejection() -> void:
	var map = WorldMapScript.new(2, 2)
	var old_state: Dictionary = map.get_state()
	old_state["state_version"] = 1
	_check(not map.set_state(old_state), "old state schema version 1 is rejected")

	var missing_version: Dictionary = map.get_state()
	missing_version.erase("state_version")
	_check(not map.set_state(missing_version), "missing state version is rejected")


func _test_spatial_matches_linear() -> void:
	var objects: Array = [
		[101, Vector2i(0, 0)],
		[55, Vector2i(3, 4)],
		[90, Vector2i(-3, 2)],
		[7, Vector2i(10, 10)],
		[42, Vector2i(1, -2)],
		[13, Vector2i(2, 2)],
	]
	var index = SpatialIndexScript.new(4)
	for entry in objects:
		index.add_object(int(entry[0]), entry[1])

	var centers: Array = [
		Vector2i(0, 0),
		Vector2i(2, 2),
		Vector2i(-5, -5),
		Vector2i(100, 100),
	]
	for center in centers:
		for radius in [0, 1, 3, 5, 10]:
			var expected: Array = _linear_query(objects, center, radius)
			var actual: Array = index.query_radius(center, radius)
			_check_eq(
				actual,
				expected,
				"index matches linear reference center=%s radius=%d" % [str(center), int(radius)]
			)

	_check_eq(index.query_radius(Vector2i(0, 0), -1), [], "negative radius returns empty")
	_check_eq(index.query_radius(Vector2i(0, 0), 0), [101], "radius zero finds exact position only")


func _test_ties_deterministic() -> void:
	var index = SpatialIndexScript.new(8)
	index.add_object(50, Vector2i(12, 10))
	index.add_object(40, Vector2i(10, 12))
	index.add_object(30, Vector2i(8, 10))
	index.add_object(20, Vector2i(10, 8))
	_check_eq(
		index.query_radius(Vector2i(10, 10), 2),
		[30, 20, 40, 50],
		"ties ordered by distance, then x, then y, then id"
	)

	var same = SpatialIndexScript.new(8)
	same.add_object(9, Vector2i(5, 5))
	same.add_object(4, Vector2i(5, 5))
	_check_eq(same.query_radius(Vector2i(5, 5), 0), [4, 9], "same position ordered by id")


func _test_index_add_remove_update() -> void:
	var index = SpatialIndexScript.new(4)
	index.add_object(1, Vector2i(2, 2))
	_check_eq(index.query_radius(Vector2i(2, 2), 0), [1], "added object is indexed")
	_check_eq(index.revision(), 1, "add increments revision")

	_check(index.remove_object(1), "existing object removed")
	_check_eq(index.query_radius(Vector2i(2, 2), 0), [], "removed object is no longer indexed")
	_check(not index.remove_object(1), "removing unknown object returns false")
	_check_eq(index.object_count(), 0, "object count after removal")

	index.add_object(1, Vector2i(10, 10))
	_check_eq(index.query_radius(Vector2i(2, 2), 0), [], "re-added object not in old cell")
	_check_eq(index.query_radius(Vector2i(10, 10), 0), [1], "re-added object at new position")

	index.add_object(2, Vector2i(3, 3))
	index.add_object(2, Vector2i(30, 30))
	_check_eq(index.query_radius(Vector2i(3, 3), 0), [], "moved object removed from old cell")
	_check_eq(index.query_radius(Vector2i(30, 30), 0), [2], "moved object present at new cell")
	_check_eq(index.object_count(), 2, "move keeps object count")
	_check_eq(index.get_position(2), Vector2i(30, 30), "authoritative position is the new one")


func _test_no_dictionary_iteration_order() -> void:
	var objects: Array = [
		[70, Vector2i(3, 3)],
		[10, Vector2i(1, 1)],
		[99, Vector2i(-2, 2)],
		[5, Vector2i(0, 0)],
	]
	var forward = SpatialIndexScript.new(4)
	var reverse = SpatialIndexScript.new(4)
	for entry in objects:
		forward.add_object(int(entry[0]), entry[1])
	for i in range(objects.size() - 1, -1, -1):
		reverse.add_object(int(objects[i][0]), objects[i][1])

	for center in [Vector2i(0, 0), Vector2i(1, 1), Vector2i(-10, 10)]:
		for radius in [0, 2, 5]:
			_check_eq(
				forward.query_radius(center, radius),
				reverse.query_radius(center, radius),
				"insertion order does not affect result center=%s radius=%d"
				% [str(center), int(radius)]
			)

	var ordered = SpatialIndexScript.new(16)
	ordered.add_object(99, Vector2i(8, 0))
	ordered.add_object(1, Vector2i(1, 0))
	_check_eq(
		ordered.query_radius(Vector2i(0, 0), 10),
		[1, 99],
		"distance order overrides insertion order and id order"
	)


func _test_no_rng_consumption() -> void:
	var kernel = KernelScript.new(987654)
	var before: Dictionary = kernel.rng_streams().get_state()

	var map = WorldMapScript.new(8, 8, true)
	map.set_walkable(1, 1, false)
	var building: int = map.add_building({"kind": "home"})
	var resource: int = map.add_resource({"kind": "wood"})
	var road: int = map.add_road({"kind": "street"})
	map.remove_building(building)
	map.remove_resource(resource)
	map.remove_road(road)
	map.get_state()

	var index = SpatialIndexScript.new(4)
	for i in range(20):
		index.add_object(i, Vector2i((i * 7) % 17, (i * 3) % 11))
	for i in range(20):
		index.query_radius(Vector2i(0, 0), 8)
		index.query_radius(Vector2i(5, 5), 3)
	for i in range(0, 20, 2):
		index.remove_object(i)

	var after: Dictionary = kernel.rng_streams().get_state()
	_check_eq(after["base_seed"], before["base_seed"], "rng base seed unchanged")
	for stream_name in ["world", "agents", "economy"]:
		_check_eq(
			after["streams"][stream_name],
			before["streams"][stream_name],
			"rng stream '%s' unchanged" % stream_name
		)


func _linear_query(objects: Array, center: Vector2i, radius: int) -> Array:
	var result: Array = []
	if radius < 0:
		return result
	var radius_sq: int = radius * radius
	var entries: Array = []
	for entry in objects:
		var id: int = int(entry[0])
		var position: Vector2i = entry[1]
		var dx: int = position.x - center.x
		var dy: int = position.y - center.y
		var distance_sq: int = dx * dx + dy * dy
		if distance_sq <= radius_sq:
			entries.append([distance_sq, position.x, position.y, id])
	for i in range(1, entries.size()):
		var current: Array = entries[i]
		var j: int = i - 1
		while j >= 0 and _ref_less(current, entries[j]):
			entries[j + 1] = entries[j]
			j -= 1
		entries[j + 1] = current
	for entry in entries:
		result.append(int(entry[3]))
	return result


func _ref_less(a: Array, b: Array) -> bool:
	for index in range(4):
		if int(a[index]) != int(b[index]):
			return int(a[index]) < int(b[index])
	return false
