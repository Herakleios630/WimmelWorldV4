extends RefCounted

## In-memory replay contract for the agent-slice runtime (V2-603).
##
## A `ReplayLog` stores exactly four things:
##
## - a version number (`REPLAY_VERSION`),
## - the initial runtime state captured via `AgentSliceRuntime.get_state()`,
## - the `final_tick`,
## - an ordered list of external inputs with a monotonically non-decreasing
##   tick.
##
## Callback and listener registrations are deliberately NOT part of the log.
## Accounting callbacks are passed again at replay time through
## `callbacks_by_account`; wake-up listeners are not replayed by this contract.
##
## Replay algorithm (contract):
##
## 1. The caller builds a fresh runtime with the same optional `WorldMap` and
##    `RoadGraph` components.
## 2. The stored initial state is restored onto that runtime.
## 3. The accounting callbacks from `callbacks_by_account` are registered again.
## 4. For every entry in order, the runtime is advanced to the entry tick first,
##    then the external input is applied.
## 5. After the last entry the runtime is advanced to `final_tick`.
##
## Replay never creates RNG, clock or scheduler state of its own. Randomness comes
## exclusively from the restored kernel snapshot. Invalid logs are rejected by
## `validate()` before the runtime is touched, so structurally invalid input
## leaves a caller-supplied runtime unchanged.
##
## Supported external inputs:
##
## - `set_deadline`
## - `start_travel`
## - `start_travel_to`
## - `start_travel_via_graph`
## - `announce_wakeup`
## - `account_enter`
## - `account_exit`
## - `account_remove`
##
## Account inputs operate on accounts that already exist in the restored initial
## accounting state. Registering new accounts is intentionally not an input of
## this contract.
##
## This is only the replay contract. It makes no M2/M3 or performance claim.

const REPLAY_VERSION: int = 1

const KIND_SET_DEADLINE: String = "set_deadline"
const KIND_START_TRAVEL: String = "start_travel"
const KIND_START_TRAVEL_TO: String = "start_travel_to"
const KIND_START_TRAVEL_VIA_GRAPH: String = "start_travel_via_graph"
const KIND_ANNOUNCE_WAKEUP: String = "announce_wakeup"
const KIND_ACCOUNT_ENTER: String = "account_enter"
const KIND_ACCOUNT_EXIT: String = "account_exit"
const KIND_ACCOUNT_REMOVE: String = "account_remove"

const KNOWN_KINDS: Array[String] = [
	KIND_SET_DEADLINE,
	KIND_START_TRAVEL,
	KIND_START_TRAVEL_TO,
	KIND_START_TRAVEL_VIA_GRAPH,
	KIND_ANNOUNCE_WAKEUP,
	KIND_ACCOUNT_ENTER,
	KIND_ACCOUNT_EXIT,
	KIND_ACCOUNT_REMOVE,
]

var _version: int = REPLAY_VERSION
var _initial_state: Dictionary = {}
var _initial_tick: int = -1
var _final_tick: int = -1
var _entries: Array = []


## Optionally captures the initial state immediately. Without a runtime the log
## starts empty and can be filled through `set_state`.
func _init(runtime = null, final_tick: int = -1) -> void:
	if runtime != null:
		capture_initial(runtime, final_tick)


## Captures the current state of `runtime` and resets all entries. The captured
## state is deep-copied, so later runtime changes do not alter the log.
func capture_initial(runtime, final_tick: int) -> bool:
	if runtime == null:
		push_error("ReplayLog.capture_initial: runtime is null")
		return false
	if typeof(final_tick) != TYPE_INT or final_tick < 0:
		push_error("ReplayLog.capture_initial: final_tick must be a non-negative int")
		return false
	var state = runtime.get_state()
	if not (state is Dictionary) or state.is_empty():
		push_error("ReplayLog.capture_initial: runtime state is not a dictionary")
		return false
	var tick: int = _state_tick(state)
	if tick < 0:
		push_error("ReplayLog.capture_initial: runtime state has no valid clock tick")
		return false
	if final_tick < tick:
		push_error(
			"ReplayLog.capture_initial: final_tick %d is before initial tick %d"
			% [final_tick, tick]
		)
		return false
	_version = REPLAY_VERSION
	_initial_state = state.duplicate(true)
	_initial_tick = tick
	_final_tick = final_tick
	_entries.clear()
	return true


func version() -> int:
	return _version


func initial_tick() -> int:
	return _initial_tick


func final_tick() -> int:
	return _final_tick


func has_initial_state() -> bool:
	return not _initial_state.is_empty()


func initial_state() -> Dictionary:
	return _initial_state.duplicate(true)


func entry_count() -> int:
	return _entries.size()


## Returns a deep copy of all entries. The returned payloads can be mutated
## without changing the log.
func get_entries() -> Array:
	return _entries.duplicate(true)


## Appends one external input. `payload` is deep-copied. Rejects unknown kinds,
## ticks before the initial tick, ticks that break non-decreasing order,
## structurally invalid payloads and exact duplicate entries.
func append(kind: String, tick: int, payload: Dictionary) -> bool:
	if _initial_state.is_empty():
		push_error("ReplayLog.append: no initial state captured")
		return false
	if not KNOWN_KINDS.has(kind):
		push_error("ReplayLog.append: unknown kind '%s'" % kind)
		return false
	if typeof(tick) != TYPE_INT:
		push_error("ReplayLog.append: tick must be an int")
		return false
	if tick < _initial_tick:
		push_error(
			"ReplayLog.append: tick %d is before initial tick %d"
			% [tick, _initial_tick]
		)
		return false
	if not _entries.is_empty() and tick < int(_entries[_entries.size() - 1]["tick"]):
		push_error("ReplayLog.append: tick %d breaks non-decreasing order" % tick)
		return false
	if not (payload is Dictionary):
		push_error("ReplayLog.append: payload must be a dictionary")
		return false
	if not _is_plain_data(payload):
		push_error("ReplayLog.append: payload contains non-serializable values")
		return false
	if not _validate_payload(kind, payload):
		return false
	var copied: Dictionary = {
		"kind": kind,
		"tick": tick,
		"payload": payload.duplicate(true),
	}
	for existing in _entries:
		if _entry_equal(existing, copied):
			push_error("ReplayLog.append: duplicate entry rejected")
			return false
	_entries.append(copied)
	return true


func record_set_deadline(
	tick: int,
	id: int,
	time: int,
	activity_code: int
) -> bool:
	return append(KIND_SET_DEADLINE, tick, {
		"id": id,
		"time": time,
		"activity_code": activity_code,
	})


func record_start_travel(
	tick: int,
	id: int,
	points: Array,
	durations: Array,
	start_time: int,
	arrival_activity: int
) -> bool:
	return append(KIND_START_TRAVEL, tick, {
		"id": id,
		"points": points.duplicate(true),
		"durations": durations.duplicate(true),
		"start_time": start_time,
		"arrival_activity": arrival_activity,
	})


func record_start_travel_to(
	tick: int,
	id: int,
	start_tile: Vector2i,
	goal_tile: Vector2i,
	start_time: int,
	ticks_per_tile: int,
	arrival_activity: int
) -> bool:
	return append(KIND_START_TRAVEL_TO, tick, {
		"id": id,
		"start_tile": start_tile,
		"goal_tile": goal_tile,
		"start_time": start_time,
		"ticks_per_tile": ticks_per_tile,
		"arrival_activity": arrival_activity,
	})


func record_start_travel_via_graph(
	tick: int,
	id: int,
	from_node: int,
	to_node: int,
	start_time: int,
	ticks_per_tile: int,
	arrival_activity: int
) -> bool:
	return append(KIND_START_TRAVEL_VIA_GRAPH, tick, {
		"id": id,
		"from_node": from_node,
		"to_node": to_node,
		"start_time": start_time,
		"ticks_per_tile": ticks_per_tile,
		"arrival_activity": arrival_activity,
	})


func record_announce_wakeup(
	tick: int,
	id: int,
	source: String,
	reason: String,
	time: int
) -> bool:
	return append(KIND_ANNOUNCE_WAKEUP, tick, {
		"id": id,
		"source": source,
		"reason": reason,
		"time": time,
	})


func record_account_enter(
	tick: int,
	account_id: int,
	id: int,
	time: int
) -> bool:
	return append(KIND_ACCOUNT_ENTER, tick, {
		"account_id": account_id,
		"id": id,
		"time": time,
	})


func record_account_exit(
	tick: int,
	account_id: int,
	id: int,
	time: int
) -> bool:
	return append(KIND_ACCOUNT_EXIT, tick, {
		"account_id": account_id,
		"id": id,
		"time": time,
	})


func record_account_remove(
	tick: int,
	account_id: int,
	id: int,
	time: int
) -> bool:
	return append(KIND_ACCOUNT_REMOVE, tick, {
		"account_id": account_id,
		"id": id,
		"time": time,
	})


## Structural check of the whole log. It does not touch any runtime. Rejects
## unsupported versions, a missing initial state, bad tick order, unknown kinds,
## invalid payloads, exact duplicates and a `final_tick` before the last entry.
func validate() -> bool:
	if _version != REPLAY_VERSION:
		return false
	if _initial_state.is_empty():
		return false
	if _initial_tick < 0:
		return false
	if typeof(_final_tick) != TYPE_INT or _final_tick < _initial_tick:
		return false
	var previous_tick: int = _initial_tick
	for entry in _entries:
		if not (entry is Dictionary):
			return false
		if not entry.has("kind") or typeof(entry["kind"]) != TYPE_STRING:
			return false
		var kind: String = String(entry["kind"])
		if not KNOWN_KINDS.has(kind):
			return false
		if not entry.has("tick") or typeof(entry["tick"]) != TYPE_INT:
			return false
		var tick: int = int(entry["tick"])
		if tick < previous_tick:
			return false
		previous_tick = tick
		if not entry.has("payload") or not (entry["payload"] is Dictionary):
			return false
		if not _is_plain_data(entry["payload"]):
			return false
		if not _validate_payload(kind, entry["payload"]):
			return false
	for i in range(_entries.size()):
		for j in range(i):
			if _entry_equal(_entries[i], _entries[j]):
				return false
	if previous_tick > _final_tick:
		return false
	return true


## Versioned serialization of the initial state, final tick and entries.
##
## Only plain data is emitted. Callbacks and listeners are never part of the
## state because they are never stored in the log.
func get_state() -> Dictionary:
	return {
		"version": REPLAY_VERSION,
		"initial_state": _initial_state.duplicate(true),
		"final_tick": _final_tick,
		"entries": _entries.duplicate(true),
	}


## Loads a state produced by `get_state`. The version, initial state container,
## final tick and entry containers are checked. Known kinds, payload shapes and
## tick order are checked later by `validate()` so a malformed log can still be
## inspected and is rejected before replay touches a runtime.
func set_state(state: Dictionary) -> bool:
	if not (state is Dictionary):
		push_error("ReplayLog.set_state: state must be a dictionary")
		return false
	if int(state.get("version", -1)) != REPLAY_VERSION:
		push_error("ReplayLog.set_state: unsupported state version")
		return false
	var initial = state.get("initial_state", null)
	var entries_data = state.get("entries", null)
	var final_value = state.get("final_tick", null)
	if not (initial is Dictionary) or initial.is_empty():
		push_error("ReplayLog.set_state: initial_state must be a non-empty dictionary")
		return false
	if not _is_plain_data(initial):
		push_error("ReplayLog.set_state: initial_state contains non-serializable values")
		return false
	if not (entries_data is Array):
		push_error("ReplayLog.set_state: entries must be an array")
		return false
	if typeof(final_value) != TYPE_INT:
		push_error("ReplayLog.set_state: final_tick must be an int")
		return false
	var initial_tick: int = _state_tick(initial)
	if initial_tick < 0:
		push_error("ReplayLog.set_state: initial_state has no valid clock tick")
		return false
	var final_tick: int = int(final_value)
	if final_tick < initial_tick:
		push_error("ReplayLog.set_state: final_tick is before initial tick")
		return false
	var entries: Array = []
	for raw in entries_data:
		if not (raw is Dictionary):
			push_error("ReplayLog.set_state: entry is not a dictionary")
			return false
		if not raw.has("kind") or typeof(raw["kind"]) != TYPE_STRING:
			push_error("ReplayLog.set_state: entry kind is not a string")
			return false
		if not raw.has("tick") or typeof(raw["tick"]) != TYPE_INT:
			push_error("ReplayLog.set_state: entry tick is not an int")
			return false
		if not raw.has("payload") or not (raw["payload"] is Dictionary):
			push_error("ReplayLog.set_state: entry payload is not a dictionary")
			return false
		if not _is_plain_data(raw["payload"]):
			push_error("ReplayLog.set_state: entry payload contains non-serializable values")
			return false
		if int(raw["tick"]) < initial_tick:
			push_error("ReplayLog.set_state: entry tick is before initial tick")
			return false
		entries.append({
			"kind": String(raw["kind"]),
			"tick": int(raw["tick"]),
			"payload": raw["payload"].duplicate(true),
		})
	_version = REPLAY_VERSION
	_initial_state = initial.duplicate(true)
	_initial_tick = initial_tick
	_final_tick = final_tick
	_entries = entries
	return true


## Replays this log onto `runtime`.
##
## `runtime` must be a fresh `AgentSliceRuntime` with the same optional
## `WorldMap`/`RoadGraph` components that were present when the initial state was
## captured. `callbacks_by_account` maps an account id to one `Callable` or an
## array of `Callable`s; these are registered again after the initial state has
## been restored (accounting callbacks are never serialized).
##
## Returns `false` without touching the runtime when the log fails `validate()`
## or the callback mapping is malformed. On `true` the runtime has been advanced
## to `final_tick`.
func replay(runtime, callbacks_by_account: Dictionary = {}) -> bool:
	if runtime == null:
		push_error("ReplayLog.replay: runtime is null")
		return false
	if not (callbacks_by_account is Dictionary):
		push_error("ReplayLog.replay: callbacks_by_account must be a dictionary")
		return false
	if not validate():
		push_error("ReplayLog.replay: invalid replay log")
		return false
	if not _callbacks_are_valid(callbacks_by_account):
		return false
	if not runtime.restore_state(_initial_state.duplicate(true)):
		push_error("ReplayLog.replay: initial state restore failed")
		return false
	if not _register_callbacks(runtime, callbacks_by_account):
		return false
	for entry in _entries:
		var tick: int = int(entry["tick"])
		runtime.advance_to(tick)
		if not _apply_entry(runtime, String(entry["kind"]), entry["payload"]):
			push_error(
				"ReplayLog.replay: entry '%s' at tick %d failed"
				% [String(entry["kind"]), tick]
			)
			return false
	runtime.advance_to(_final_tick)
	return true


func _apply_entry(runtime, kind: String, payload: Dictionary) -> bool:
	match kind:
		KIND_SET_DEADLINE:
			var token = runtime.set_deadline(
				int(payload["id"]),
				int(payload["time"]),
				int(payload["activity_code"])
			)
			return typeof(token) == TYPE_INT and int(token) >= 1
		KIND_START_TRAVEL:
			return bool(runtime.start_travel(
				int(payload["id"]),
				_copy_array(payload["points"]),
				_copy_array(payload["durations"]),
				int(payload["start_time"]),
				int(payload["arrival_activity"])
			))
		KIND_START_TRAVEL_TO:
			return bool(runtime.start_travel_to(
				int(payload["id"]),
				payload["start_tile"],
				payload["goal_tile"],
				int(payload["start_time"]),
				int(payload["ticks_per_tile"]),
				int(payload["arrival_activity"])
			))
		KIND_START_TRAVEL_VIA_GRAPH:
			return bool(runtime.start_travel_via_graph(
				int(payload["id"]),
				int(payload["from_node"]),
				int(payload["to_node"]),
				int(payload["start_time"]),
				int(payload["ticks_per_tile"]),
				int(payload["arrival_activity"])
			))
		KIND_ANNOUNCE_WAKEUP:
			var record = runtime.announce_wakeup(
				int(payload["id"]),
				String(payload["source"]),
				String(payload["reason"]),
				int(payload["time"])
			)
			return record != null
		KIND_ACCOUNT_ENTER:
			return _apply_account(runtime, "enter", payload)
		KIND_ACCOUNT_EXIT:
			return _apply_account(runtime, "exit", payload)
		KIND_ACCOUNT_REMOVE:
			return _apply_account(runtime, "remove", payload)
	return false


func _apply_account(runtime, method: String, payload: Dictionary) -> bool:
	var accounting = runtime.accounting_runtime()
	if accounting == null:
		return false
	var account = accounting.get_account(int(payload["account_id"]))
	if account == null:
		return false
	if method == "enter":
		return bool(account.enter(int(payload["id"]), int(payload["time"])))
	if method == "exit":
		return bool(account.exit(int(payload["id"]), int(payload["time"])))
	if method == "remove":
		return bool(account.remove(int(payload["id"]), int(payload["time"])))
	return false


func _callbacks_are_valid(callbacks_by_account: Dictionary) -> bool:
	var known: Dictionary = _initial_account_ids()
	for key in callbacks_by_account:
		if typeof(key) != TYPE_INT:
			push_error("ReplayLog.replay: callback account id must be an int")
			return false
		if not known.has(int(key)):
			push_error(
				"ReplayLog.replay: callback for unknown account %d" % int(key)
			)
			return false
		var value = callbacks_by_account[key]
		var callbacks: Array = value if value is Array else [value]
		if callbacks.is_empty():
			push_error("ReplayLog.replay: callback list is empty")
			return false
		for callback in callbacks:
			if not (callback is Callable) or not callback.is_valid():
				push_error("ReplayLog.replay: invalid account callback")
				return false
	return true


func _register_callbacks(runtime, callbacks_by_account: Dictionary) -> bool:
	var accounting = runtime.accounting_runtime()
	if accounting == null:
		return false
	for key in callbacks_by_account:
		var account_id: int = int(key)
		var value = callbacks_by_account[key]
		var callbacks: Array = value if value is Array else [value]
		for callback in callbacks:
			if not accounting.add_callback(account_id, callback):
				return false
	return true


func _initial_account_ids() -> Dictionary:
	var ids: Dictionary = {}
	var accounting = _initial_state.get("accounting", null)
	if not (accounting is Dictionary):
		return ids
	var order = accounting.get("account_order", null)
	if not (order is Array):
		return ids
	for raw in order:
		if typeof(raw) == TYPE_INT:
			ids[int(raw)] = true
	return ids


func _state_tick(state: Dictionary) -> int:
	var kernel = state.get("kernel", null)
	if not (kernel is Dictionary):
		return -1
	var clock = kernel.get("clock", null)
	if not (clock is Dictionary):
		return -1
	var value = clock.get("tick_index", null)
	if typeof(value) != TYPE_INT:
		return -1
	return int(value)


func _validate_payload(kind: String, payload: Dictionary) -> bool:
	match kind:
		KIND_SET_DEADLINE:
			return (
				_has_int(payload, "id")
				and _has_int(payload, "time")
				and _has_int(payload, "activity_code")
			)
		KIND_START_TRAVEL:
			return (
				_has_int(payload, "id")
				and _is_points(payload.get("points", null))
				and _is_durations(payload.get("durations", null))
				and _durations_match_points(
					payload.get("points", []), payload.get("durations", [])
				)
				and _has_int(payload, "start_time")
				and _has_int(payload, "arrival_activity")
			)
		KIND_START_TRAVEL_TO:
			return (
				_has_int(payload, "id")
				and _is_tile(payload.get("start_tile", null))
				and _is_tile(payload.get("goal_tile", null))
				and _has_int(payload, "start_time")
				and _has_positive_int(payload, "ticks_per_tile")
				and _has_int(payload, "arrival_activity")
			)
		KIND_START_TRAVEL_VIA_GRAPH:
			return (
				_has_int(payload, "id")
				and _has_int(payload, "from_node")
				and _has_int(payload, "to_node")
				and _has_int(payload, "start_time")
				and _has_positive_int(payload, "ticks_per_tile")
				and _has_int(payload, "arrival_activity")
			)
		KIND_ANNOUNCE_WAKEUP:
			return (
				_has_int(payload, "id")
				and _has_string(payload, "source")
				and _has_string(payload, "reason")
				and _has_int(payload, "time")
			)
		KIND_ACCOUNT_ENTER, KIND_ACCOUNT_EXIT, KIND_ACCOUNT_REMOVE:
			return (
				_has_int(payload, "account_id")
				and _has_int(payload, "id")
				and _has_int(payload, "time")
			)
	return false


func _has_int(payload: Dictionary, key: String) -> bool:
	return payload.has(key) and typeof(payload[key]) == TYPE_INT


func _has_positive_int(payload: Dictionary, key: String) -> bool:
	return _has_int(payload, key) and int(payload[key]) >= 1


func _has_string(payload: Dictionary, key: String) -> bool:
	return payload.has(key) and typeof(payload[key]) == TYPE_STRING


func _is_tile(value) -> bool:
	return value is Vector2i


func _is_points(value) -> bool:
	if not (value is Array) or value.is_empty():
		return false
	for point in value:
		if not (point is Vector2):
			return false
	return true


func _is_durations(value) -> bool:
	if not (value is Array):
		return false
	for duration in value:
		if typeof(duration) != TYPE_INT or int(duration) <= 0:
			return false
	return true


func _durations_match_points(points: Array, durations: Array) -> bool:
	return durations.size() == points.size() - 1


func _copy_array(value: Array) -> Array:
	return value.duplicate()


func _is_plain_data(value) -> bool:
	var value_type: int = typeof(value)
	if (
		value_type == TYPE_CALLABLE
		or value_type == TYPE_OBJECT
		or value_type == TYPE_SIGNAL
		or value_type == TYPE_RID
	):
		return false
	if value is Array:
		for item in value:
			if not _is_plain_data(item):
				return false
		return true
	if value is Dictionary:
		for key in value:
			if not _is_plain_data(key):
				return false
			if not _is_plain_data(value[key]):
				return false
		return true
	return true


func _entry_equal(left, right) -> bool:
	if typeof(left) != typeof(right):
		return false
	if left is Dictionary:
		if left.size() != right.size():
			return false
		for key in left:
			if not right.has(key):
				return false
			if not _entry_equal(left[key], right[key]):
				return false
		return true
	if left is Array:
		if left.size() != right.size():
			return false
		for index in range(left.size()):
			if not _entry_equal(left[index], right[index]):
				return false
		return true
	return left == right
