extends RefCounted

## Pure work-account accounting core (V2-401/402/403).
##
## Owns one operating account: stable participant ground order, individual
## open work intervals, pending intervals of exited participants, term-local
## rotation and a save/load state. It never produces goods, pays wages, touches
## the clock, the scheduler, the RNG, the world or the UI. Callers decide what a
## materialized contribution means and pass the work times in explicitly.
##
## Semantics
## - A term is every `term_ticks` ticks (default 30): 30, 60, 90, ... (time 0 is
##   the start). The instance term length is pure scheduling configuration and
##   does not change rotation, pending, intervals or cursor semantics.
## - A contribution is a half-open interval [start, end) for one participant.
## - enter() opens an interval at the given time.
## - exit() closes the open interval and keeps [start, exit_time) as pending.
##   Pending is materialized exactly once at the next due term.
## - remove() closes any open interval to pending as well, then removes the
##   participant from the active rotation. Pending is still materialized.
## - materialize(term) and flush_until(time) emit only due contributions;
##   future intervals are never emitted. Repeated calls for the same term emit
##   nothing.
## - Within a term, pending contributions are emitted first in the order they
##   were secured. Active contributions follow in term-local rotation over the
##   stable order array. The cursor is a participant id and points at the first
##   participant of the next term's rotation, so no id or entry position keeps a
##   permanent advantage. No dictionary iteration defines result order.

const VERSION: int = 2
const MIN_STATE_VERSION: int = 1
const TERM_TICKS: int = 30

var _term_ticks: int = TERM_TICKS
var _order: Array = []
var _known: Dictionary = {}
var _cursor_id: int = -1
var _active: Dictionary = {}
var _pending: Array = []
var _last_term: int = 0
var _next_contribution_seq: int = 0


func _init(term_ticks: int = TERM_TICKS) -> void:
	if term_ticks < 1:
		push_error("WorkAccount._init: term_ticks must be >= 1")
		_term_ticks = TERM_TICKS
	else:
		_term_ticks = term_ticks


func get_term_ticks() -> int:
	return _term_ticks


func enter(id: int, time: int) -> bool:
	if time < 0 or time < _last_term:
		push_error(
			"WorkAccount.enter: time %d is before last term %d"
			% [time, _last_term]
		)
		return false
	if _active.has(id):
		push_error("WorkAccount.enter: participant %d is already active" % id)
		return false
	if not _known.has(id):
		_known[id] = true
		_order.append(id)
	_active[id] = time
	return true


func exit(id: int, time: int) -> bool:
	if time < 0 or time < _last_term:
		push_error(
			"WorkAccount.exit: time %d is before last term %d"
			% [time, _last_term]
		)
		return false
	if not _active.has(id):
		return false
	var start: int = int(_active[id])
	if time < start:
		push_error(
			"WorkAccount.exit: time %d is before open interval start %d"
			% [time, start]
		)
		return false
	if time > start:
		_secure_pending(id, start, time)
	_active.erase(id)
	return true


func remove(id: int, time: int) -> bool:
	if time < 0 or time < _last_term:
		push_error(
			"WorkAccount.remove: time %d is before last term %d"
			% [time, _last_term]
		)
		return false
	if not _known.has(id) and not _active.has(id):
		return false
	if _active.has(id):
		var start: int = int(_active[id])
		if time < start:
			push_error(
				"WorkAccount.remove: time %d is before open interval start %d"
				% [time, start]
			)
			return false
		if time > start:
			_secure_pending(id, start, time)
		_active.erase(id)
	var position: int = _order.find(id)
	if position != -1:
		_order.remove_at(position)
		if _cursor_id == id:
			if _order.is_empty():
				_cursor_id = -1
			else:
				_cursor_id = int(_order[position % _order.size()])
	_known.erase(id)
	return true


func materialize(term_time: int) -> Array:
	if term_time < 0 or (term_time % _term_ticks) != 0:
		push_error(
			"WorkAccount.materialize: %d is not a valid term" % term_time
		)
		return []
	if term_time < _last_term:
		push_error(
			"WorkAccount.materialize: term %d is before last term %d"
			% [term_time, _last_term]
		)
		return []
	var contributions: Array = []
	var term: int = _last_term + _term_ticks
	while term <= term_time:
		_materialize_term(term, contributions)
		_last_term = term
		term += _term_ticks
	return contributions


func flush_until(time: int) -> Array:
	if time < 0:
		return []
	var due_term: int = _floor_term(time)
	if due_term <= _last_term:
		return []
	return materialize(due_term)


func due_check(time: int) -> bool:
	if time < 0:
		return false
	return _floor_term(time) > _last_term


func next_term_time() -> int:
	return _last_term + _term_ticks


func get_order() -> Array:
	return _order.duplicate()


func get_cursor_id() -> int:
	return _cursor_id


func get_last_term() -> int:
	return _last_term


func get_pending_contributions() -> Array:
	return _pending.duplicate(true)


func is_active(id: int) -> bool:
	return _active.has(id)


func is_known(id: int) -> bool:
	return _known.has(id)


func open_start(id: int) -> int:
	return int(_active.get(id, -1))


func participant_count() -> int:
	return _order.size()


func active_count() -> int:
	return _active.size()


func get_state() -> Dictionary:
	var active_state: Array = []
	for id in _order:
		if _active.has(id):
			active_state.append([int(id), int(_active[id])])
	var pending_state: Array = []
	for entry in _pending:
		pending_state.append({
			"id": int(entry["id"]),
			"start": int(entry["start"]),
			"end": int(entry["end"]),
			"seq": int(entry["seq"]),
		})
	return {
		"version": VERSION,
		"term_ticks": _term_ticks,
		"order": _order.duplicate(),
		"cursor_id": _cursor_id,
		"active": active_state,
		"pending": pending_state,
		"last_term": _last_term,
		"next_contribution_seq": _next_contribution_seq,
	}


func set_state(state: Dictionary) -> bool:
	var state_version: int = int(state.get("version", -1))
	if state_version < MIN_STATE_VERSION or state_version > VERSION:
		push_error("WorkAccount.set_state: unsupported version")
		return false
	var term_value: Variant = state.get("term_ticks", TERM_TICKS)
	if typeof(term_value) != TYPE_INT:
		push_error("WorkAccount.set_state: term_ticks must be an int")
		return false
	var term_ticks: int = int(term_value)
	if term_ticks < 1:
		push_error("WorkAccount.set_state: term_ticks must be >= 1")
		return false
	_term_ticks = term_ticks
	_order.clear()
	_known.clear()
	_active.clear()
	_pending.clear()
	var order = state.get("order", [])
	if order is Array:
		for raw in order:
			var order_id: int = int(raw)
			_order.append(order_id)
			_known[order_id] = true
	_cursor_id = int(state.get("cursor_id", -1))
	var active_state = state.get("active", [])
	if active_state is Array:
		for pair in active_state:
			if pair is Array and pair.size() == 2:
				_active[int(pair[0])] = int(pair[1])
			elif pair is Dictionary and pair.has("id") and pair.has("start"):
				_active[int(pair["id"])] = int(pair["start"])
	var pending_state = state.get("pending", [])
	if pending_state is Array:
		for entry in pending_state:
			if entry is Dictionary:
				_pending.append({
					"id": int(entry.get("id", -1)),
					"start": int(entry.get("start", 0)),
					"end": int(entry.get("end", 0)),
					"seq": int(entry.get("seq", 0)),
				})
	_last_term = int(state.get("last_term", 0))
	_next_contribution_seq = int(
		state.get("next_contribution_seq", _pending.size())
	)
	return true


func _secure_pending(id: int, start: int, end: int) -> void:
	_pending.append({
		"id": id,
		"start": start,
		"end": end,
		"seq": _next_contribution_seq,
	})
	_next_contribution_seq += 1


func _materialize_term(term_time: int, out: Array) -> void:
	var remaining: Array = []
	for entry in _pending:
		if int(entry["end"]) <= term_time:
			out.append({
				"id": int(entry["id"]),
				"start": int(entry["start"]),
				"end": int(entry["end"]),
			})
		else:
			remaining.append(entry)
	_pending = remaining

	var due: Dictionary = {}
	for id in _order:
		if _active.has(id):
			if term_time > int(_active[id]):
				due[id] = true
	var rotated: Array = _rotated_due_ids(due)
	for id in rotated:
		var start: int = int(_active[id])
		out.append({"id": int(id), "start": start, "end": term_time})
		_active[id] = term_time
	if not rotated.is_empty():
		_cursor_id = _next_order_id(int(rotated[0]))


func _rotated_due_ids(due: Dictionary) -> Array:
	var rotated: Array = []
	var count: int = _order.size()
	if count == 0:
		return rotated
	var start_position: int = 0
	if _cursor_id != -1:
		var cursor_position: int = _order.find(_cursor_id)
		if cursor_position != -1:
			start_position = cursor_position
	for offset in range(count):
		var id: int = int(_order[(start_position + offset) % count])
		if due.has(id):
			rotated.append(id)
	return rotated


func _next_order_id(id: int) -> int:
	var position: int = _order.find(id)
	if position == -1 or _order.is_empty():
		return -1
	return int(_order[(position + 1) % _order.size()])


func _floor_term(time: int) -> int:
	return time - (time % _term_ticks)
