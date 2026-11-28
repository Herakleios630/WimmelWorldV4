class_name WWRng
extends RefCounted

## Seedable random number source with named sub-streams.
##
## Every subsystem gets its own derived stream so that adding or removing a
## consumer does not shift the numbers another consumer sees.

var _rng := RandomNumberGenerator.new()


func _init(seed_value: int = 0) -> void:
	_rng.seed = seed_value


func set_seed(seed_value: int) -> void:
	_rng.seed = seed_value


func get_seed() -> int:
	return _rng.seed


func next_u32() -> int:
	return _rng.randi()


func randi_range(from: int, to: int) -> int:
	return _rng.randi_range(from, to)


func next_int(max_exclusive: int) -> int:
	if max_exclusive <= 1:
		return 0
	return _rng.randi_range(0, max_exclusive - 1)


func randf() -> float:
	return _rng.randf()


func randf_range(from: float, to: float) -> float:
	return _rng.randf_range(from, to)


func chance(probability: float) -> bool:
	return _rng.randf() < probability


func pick(values: Array):
	if values.is_empty():
		return null
	return values[_rng.randi_range(0, values.size() - 1)]


func shuffle(values: Array) -> void:
	for i in range(values.size() - 1, 0, -1):
		var j := _rng.randi_range(0, i)
		var tmp = values[i]
		values[i] = values[j]
		values[j] = tmp


## Returns an independent stream derived from this one's seed and an id.
func derive(stream_id: int) -> WWRng:
	return WWRng.new(_mix32(_rng.seed, stream_id))


func get_state() -> Dictionary:
	# Store 64-bit values as strings: JSON numbers round-trip through doubles
	# and would silently lose precision above 2^53.
	return {"seed": str(_rng.seed), "state": str(_rng.state)}


func set_state(state: Dictionary) -> void:
	_rng.seed = int(state.get("seed", 0))
	_rng.state = int(state.get("state", str(_rng.seed)))


func _mix32(seed_value: int, stream_id: int) -> int:
	var x := (seed_value ^ stream_id) & 0xFFFFFFFF
	x = (x ^ (x >> 16)) * 0x7FEB352D
	x &= 0xFFFFFFFF
	x = (x ^ (x >> 15)) * 0x846CA68B
	x &= 0xFFFFFFFF
	x = x ^ (x >> 16)
	return x & 0x7FFFFFFF
