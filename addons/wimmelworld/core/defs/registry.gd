class_name WWRegistry
extends RefCounted

## Data-driven definition store. Definitions are plain dictionaries so they
## can come from resources, JSON or code and can be serialized verbatim.
##
## Categories are free-form, e.g. "races", "jobs", "buildings", "activities",
## "biomes", "resource_nodes", "crops", "animals", "factions".

var _categories: Dictionary = {}


func register(category: StringName, id: StringName, definition: Dictionary) -> void:
	if not _categories.has(category):
		_categories[category] = {}
	_categories[category][id] = definition


func unregister(category: StringName, id: StringName) -> void:
	if not _categories.has(category):
		return
	_categories[category].erase(id)
	if _categories[category].is_empty():
		_categories.erase(category)


func has_def(category: StringName, id: StringName) -> bool:
	return _categories.has(category) and _categories[category].has(id)


func get_def(category: StringName, id: StringName) -> Dictionary:
	if not has_def(category, id):
		return {}
	return _categories[category][id]


func get_ids(category: StringName) -> Array:
	if not _categories.has(category):
		return []
	return _categories[category].keys()


func get_category(category: StringName) -> Dictionary:
	if not _categories.has(category):
		return {}
	return _categories[category]


func get_categories() -> Array:
	return _categories.keys()


func clear() -> void:
	_categories.clear()


func get_state() -> Dictionary:
	return _categories.duplicate(true)


func set_state(state: Dictionary) -> void:
	_categories = state.duplicate(true)
