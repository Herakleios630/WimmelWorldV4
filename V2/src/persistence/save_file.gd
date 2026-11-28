extends RefCounted

## Versioned binary save file for V2 runtime/world states.
##
## Binary Variant serialization is used deliberately: runtime/world states contain
## Vector2i values, PackedByteArray grids and integer-keyed dictionaries. JSON
## would lose or reshape those types. The envelope is validated before a caller
## may restore anything.

const MAGIC: String = "WWSV2SAVE"
const FORMAT_VERSION: int = 1
const DEFAULT_KIND: String = "settlement_runtime"


static func encode(state: Dictionary, kind: String = DEFAULT_KIND) -> PackedByteArray:
	var envelope: Dictionary = {
		"magic": MAGIC,
		"format_version": FORMAT_VERSION,
		"kind": kind,
		"state": state.duplicate(true),
	}
	return var_to_bytes(envelope)


## Returns {ok, state, kind, error}. The state is only returned for a valid
## envelope with a supported version.
static func decode(data: PackedByteArray, expected_kind: String = "") -> Dictionary:
	if data.is_empty():
		return {"ok": false, "state": {}, "kind": "", "error": "empty save data"}
	var value: Variant = bytes_to_var(data)
	if not (value is Dictionary):
		return {"ok": false, "state": {}, "kind": "", "error": "save envelope is not a dictionary"}
	var envelope: Dictionary = value
	if String(envelope.get("magic", "")) != MAGIC:
		return {"ok": false, "state": {}, "kind": "", "error": "invalid save magic"}
	if int(envelope.get("format_version", -1)) != FORMAT_VERSION:
		return {"ok": false, "state": {}, "kind": "", "error": "unsupported save format version"}
	var kind: String = String(envelope.get("kind", ""))
	if not expected_kind.is_empty() and kind != expected_kind:
		return {"ok": false, "state": {}, "kind": kind, "error": "unexpected save kind"}
	var state: Variant = envelope.get("state", null)
	if not (state is Dictionary):
		return {"ok": false, "state": {}, "kind": kind, "error": "save state is not a dictionary"}
	return {"ok": true, "state": state, "kind": kind, "error": ""}


static func save_to_file(
	path: String,
	state: Dictionary,
	kind: String = DEFAULT_KIND
) -> bool:
	if path.is_empty():
		return false
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_buffer(encode(state, kind))
	file.close()
	return true


static func load_from_file(
	path: String,
	expected_kind: String = ""
) -> Dictionary:
	if path.is_empty():
		return {"ok": false, "state": {}, "kind": "", "error": "empty save path"}
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return {"ok": false, "state": {}, "kind": "", "error": "cannot open save file"}
	var data: PackedByteArray = file.get_buffer(file.get_length())
	file.close()
	return decode(data, expected_kind)
