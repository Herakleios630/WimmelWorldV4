class_name WWSaveManager
extends RefCounted

## JSON save/load for a world simulation. The payload is a versioned snapshot;
## definitions travel with it so a save stays self-contained.

const FORMAT_NAME := "wimmelworld"
const FORMAT_VERSION := 1


static func save_to_file(path: String, world) -> Error:
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return FileAccess.get_open_error()
	file.store_string(to_json_string(world))
	file.close()
	return OK


static func load_from_file(path: String, world) -> Error:
	if not FileAccess.file_exists(path):
		return ERR_FILE_NOT_FOUND
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return FileAccess.get_open_error()
	var text := file.get_as_text()
	file.close()
	return from_json_string(text, world)


static func to_json_string(world) -> String:
	var data: Dictionary = world.snapshot()
	data["format"] = FORMAT_NAME
	data["format_version"] = FORMAT_VERSION
	return JSON.stringify(data, "\t")


static func from_json_string(text: String, world) -> Error:
	var parsed = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return ERR_PARSE_ERROR
	if parsed.get("format", "") != FORMAT_NAME:
		return ERR_INVALID_DATA
	if int(parsed.get("format_version", 0)) > FORMAT_VERSION:
		return ERR_FILE_UNRECOGNIZED
	world.restore(parsed)
	return OK
