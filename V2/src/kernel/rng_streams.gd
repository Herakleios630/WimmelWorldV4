extends RefCounted


const STREAM_NAMES = ["world", "agents", "economy"]

var _streams: Dictionary = {}
var _base_seed: int = 0


func _init() -> void:
	for stream_name in STREAM_NAMES:
		_streams[stream_name] = RandomNumberGenerator.new()
	set_seed(0)


func set_seed(base_seed: int) -> void:
	_base_seed = base_seed
	var mixer: RandomNumberGenerator = RandomNumberGenerator.new()
	mixer.seed = base_seed
	for stream_name in STREAM_NAMES:
		var rng: RandomNumberGenerator = _streams[stream_name]
		rng.seed = mixer.randi()


func base_seed() -> int:
	return _base_seed


func has_stream(stream_name: String) -> bool:
	return _streams.has(stream_name)


func get_stream(stream_name: String) -> RandomNumberGenerator:
	if not _streams.has(stream_name):
		push_error("RNGStreams: unknown stream '%s'" % stream_name)
		return null
	return _streams[stream_name]


func get_state() -> Dictionary:
	var streams: Dictionary = {}
	for stream_name in STREAM_NAMES:
		var rng: RandomNumberGenerator = _streams[stream_name]
		streams[stream_name] = rng.state
	return {"base_seed": _base_seed, "streams": streams}


func set_state(state: Dictionary) -> void:
	_base_seed = int(state.get("base_seed", 0))
	var streams: Dictionary = state.get("streams", {})
	for stream_name in STREAM_NAMES:
		if streams.has(stream_name):
			var rng: RandomNumberGenerator = _streams[stream_name]
			rng.state = int(streams[stream_name])
