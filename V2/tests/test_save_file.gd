extends Node

## Tests für das versionierte Binär-Saveformat.

const SaveFileScript = preload("res://src/persistence/save_file.gd")

const PATH: String = "user://v2_save_file_test.bin"

var _failures: Array[String] = []


func _ready() -> void:
	_test_envelope_roundtrip()
	_test_file_roundtrip()
	_test_rejections()
	if _failures.is_empty():
		print("V2_SAVE_FILE_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SAVE_FILE_TESTS_FAILED: " + failure)
		print("V2_SAVE_FILE_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _sample_state() -> Dictionary:
	return {
		"tick": 12345,
		"tile": Vector2i(7, 9),
		"bytes": PackedByteArray([1, 2, 3, 255]),
		"int_keys": {1: "a", 2: "b"},
		"nested": {"ok": true, "values": [1, 2, 3]},
	}


func _test_envelope_roundtrip() -> void:
	var state: Dictionary = _sample_state()
	var decoded: Dictionary = SaveFileScript.decode(SaveFileScript.encode(state))
	_check(bool(decoded["ok"]), "encoded state decodes")
	_check_eq(decoded["kind"], SaveFileScript.DEFAULT_KIND, "default kind")
	_check_eq(decoded["state"], state, "binary roundtrip preserves values and types")
	var typed: Dictionary = decoded["state"]
	_check(typed["tile"] is Vector2i, "Vector2i type survives")
	_check(typed["bytes"] is PackedByteArray, "PackedByteArray type survives")


func _test_file_roundtrip() -> void:
	var state: Dictionary = _sample_state()
	_check(SaveFileScript.save_to_file(PATH, state), "save file writes")
	var loaded: Dictionary = SaveFileScript.load_from_file(PATH, SaveFileScript.DEFAULT_KIND)
	_check(bool(loaded["ok"]), "save file loads")
	_check_eq(loaded["state"], state, "file roundtrip preserves state")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(PATH))


func _test_rejections() -> void:
	var empty: Dictionary = SaveFileScript.decode(PackedByteArray())
	_check(not bool(empty["ok"]), "empty bytes rejected")
	var wrong_kind: Dictionary = SaveFileScript.decode(
		SaveFileScript.encode(_sample_state(), "other_kind"),
		SaveFileScript.DEFAULT_KIND
	)
	_check(not bool(wrong_kind["ok"]), "wrong save kind rejected")
	var invalid: Dictionary = SaveFileScript.decode(var_to_bytes({"magic": "nope"}))
	_check(not bool(invalid["ok"]), "invalid magic rejected")
	_check(not SaveFileScript.save_to_file("", _sample_state()), "empty path rejected")
	_check(
		not bool(SaveFileScript.load_from_file("")["ok"]),
		"empty load path rejected"
	)
	_check(
		not bool(SaveFileScript.load_from_file("user://does_not_exist_v2.bin")["ok"]),
		"missing file rejected"
	)
