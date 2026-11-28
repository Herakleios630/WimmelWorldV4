extends RefCounted

## Binds one or more WorkAccount instances to the V2 kernel (V2-401/402/403).
##
## Every registered account owns its own accounting-term events on the existing
## `(time, seq)` scheduler. Each event materializes only due contributions for
## that account and invokes the account's callbacks per interval. The runtime
## contains no production, wage, balance, world, path, UI, RNG or clock logic.
##
## Callback contract: callable(id, start, end, account_id). Production/wage
## code receives the interval and decides what to do with it outside this core.
##
## Flush contract: call flush_until(account_id, time) before any external access
## that depends on due contributions. The term events also materialize on their
## own. WorkAccount guarantees that neither path books the same interval twice.

const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")

const EVENT_KIND: String = "accounting_term"
const DELIVERY_EVENT_KIND: String = "accounting_delivery"
const TERM_TICKS: int = WorkAccountScript.TERM_TICKS
const SAVE_VERSION: int = 1

var _kernel
var _accounts: Dictionary = {}
var _callbacks: Dictionary = {}
var _account_order: Array = []
var _scheduled_term: Dictionary = {}
var _stagger_ticks: Dictionary = {}
var _deliveries: Array = []
var _delivery_total: int = 0
var _delivery_log_limit: int = -1
var _delivery_chunk_size: int = 0
var _delivery_queue: Array = []
var _delivery_event_scheduled: bool = false
var _horizon: int = -1


func _init(kernel = null) -> void:
	_kernel = kernel if kernel != null else KernelScript.new()
	_kernel.add_handler(EVENT_KIND, _on_accounting_term)
	_kernel.add_handler(DELIVERY_EVENT_KIND, _on_accounting_delivery)


func kernel():
	return _kernel


func register_account(
	account_id: int,
	account = null,
	callbacks = null,
	stagger_ticks: int = 0
) -> bool:
	if _accounts.has(account_id):
		push_error(
			"AccountingRuntime.register_account: duplicate account %d"
			% account_id
		)
		return false
	var instance = account if account != null else WorkAccountScript.new()
	_accounts[account_id] = instance
	_callbacks[account_id] = []
	_account_order.append(account_id)
	if callbacks != null:
		if callbacks is Array:
			for callback in callbacks:
				add_callback(account_id, callback)
		else:
			add_callback(account_id, callbacks)
	var now: int = _kernel.tick_index()
	var term_ticks: int = int(instance.get_term_ticks())
	_stagger_ticks[account_id] = clampi(stagger_ticks, 0, term_ticks - 1)
	var first_term: int = int(instance.get_last_term()) + term_ticks
	var first_event: int = first_term + int(_stagger_ticks[account_id])
	if first_event <= now:
		first_term = _next_term_after(now, term_ticks)
	_schedule_term(account_id, first_term)
	return true


func unregister_account(account_id: int) -> bool:
	if not _accounts.has(account_id):
		return false
	_accounts.erase(account_id)
	_callbacks.erase(account_id)
	_scheduled_term.erase(account_id)
	_stagger_ticks.erase(account_id)
	var position: int = _account_order.find(account_id)
	if position != -1:
		_account_order.remove_at(position)
	return true


func add_callback(account_id: int, callback: Callable) -> bool:
	if not _accounts.has(account_id):
		push_error(
			"AccountingRuntime.add_callback: unknown account %d" % account_id
		)
		return false
	if not callback.is_valid():
		push_error("AccountingRuntime.add_callback: invalid callable")
		return false
	_callbacks[account_id].append(callback)
	return true


func has_account(account_id: int) -> bool:
	return _accounts.has(account_id)


func get_account(account_id: int):
	return _accounts.get(account_id, null)


func get_account_order() -> Array:
	return _account_order.duplicate()


func scheduled_term(account_id: int) -> int:
	return int(_scheduled_term.get(account_id, -1))


func flush_until(account_id: int, time: int) -> Array:
	if not _accounts.has(account_id):
		return []
	var contributions: Array = _accounts[account_id].flush_until(time)
	if _delivery_chunk_size <= 0:
		_deliver(account_id, contributions)
	else:
		_enqueue_deliveries(account_id, contributions)
		_ensure_delivery_event(time + 1)
	return contributions


func due_check(account_id: int, time: int) -> bool:
	if not _accounts.has(account_id):
		return false
	return _accounts[account_id].due_check(time)


func set_horizon(horizon: int) -> bool:
	if horizon < -1:
		push_error("AccountingRuntime.set_horizon: horizon must be >= -1")
		return false
	_horizon = horizon
	return true


func horizon() -> int:
	return _horizon


func set_delivery_chunk_size(size: int) -> bool:
	if size < 0:
		push_error("AccountingRuntime.set_delivery_chunk_size: size must be >= 0")
		return false
	_delivery_chunk_size = size
	return true


func delivery_chunk_size() -> int:
	return _delivery_chunk_size


func get_deliveries() -> Array:
	return _deliveries.duplicate(true)


func delivery_count() -> int:
	return _delivery_total


## Limits the retained diagnostic delivery records. The callback and total
## delivery count are unaffected. A negative limit keeps all records; 0 keeps
## none. Existing records are trimmed when the limit is lowered.
func set_delivery_log_limit(limit: int) -> bool:
	if limit < -1:
		push_error("AccountingRuntime.set_delivery_log_limit: limit must be >= -1")
		return false
	_delivery_log_limit = limit
	if limit >= 0 and _deliveries.size() > limit:
		_deliveries.resize(limit)
	return true


func delivery_log_limit() -> int:
	return _delivery_log_limit


func clear_deliveries() -> void:
	_deliveries.clear()
	_delivery_total = 0


func advance_to(target_tick: int) -> int:
	return _kernel.advance_to(target_tick)


func advance_ticks(ticks: int) -> int:
	return _kernel.advance_ticks(ticks)


## Serializes account states, account order, scheduled terms and deliveries.
## Callbacks are deliberately not part of the state; the caller can register
## them again after a restore with `add_callback`.
func get_state() -> Dictionary:
	var accounts: Array = []
	for account_id in _account_order:
		accounts.append({
			"id": int(account_id),
			"state": _accounts[account_id].get_state(),
		})
	return {
		"version": SAVE_VERSION,
		"accounts": accounts,
		"account_order": _account_order.duplicate(),
		"scheduled_term": _scheduled_term.duplicate(),
		"stagger_ticks": _stagger_ticks.duplicate(),
		"delivery_chunk_size": _delivery_chunk_size,
		"delivery_queue": _delivery_queue.duplicate(true),
		"delivery_event_scheduled": _delivery_event_scheduled,
		"horizon": _horizon,
		"deliveries": _deliveries.duplicate(true),
	}


## Replaces accounts, order, scheduled terms and deliveries on success.
## Callbacks are initialized empty so `add_callback` can be used afterwards. An
## unsupported version or malformed record rejects the call without mutation.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("AccountingRuntime.set_state: unsupported state version")
		return false
	var order_data = state.get("account_order", null)
	var accounts_data = state.get("accounts", null)
	var term_data = state.get("scheduled_term", null)
	var stagger_data = state.get("stagger_ticks", {})
	var chunk_value: Variant = state.get("delivery_chunk_size", 0)
	var queue_value: Variant = state.get("delivery_queue", [])
	var scheduled_value: Variant = state.get("delivery_event_scheduled", false)
	var horizon_value: Variant = state.get("horizon", -1)
	var deliveries_data = state.get("deliveries", null)
	if not (order_data is Array):
		push_error("AccountingRuntime.set_state: account_order must be an array")
		return false
	if not (accounts_data is Array):
		push_error("AccountingRuntime.set_state: accounts must be an array")
		return false
	if not (term_data is Dictionary):
		push_error("AccountingRuntime.set_state: scheduled_term must be a dictionary")
		return false
	if not (deliveries_data is Array):
		push_error("AccountingRuntime.set_state: deliveries must be an array")
		return false
	if not (stagger_data is Dictionary):
		push_error("AccountingRuntime.set_state: stagger_ticks must be a dictionary")
		return false
	if typeof(chunk_value) != TYPE_INT or int(chunk_value) < 0:
		push_error("AccountingRuntime.set_state: delivery_chunk_size must be an int >= 0")
		return false
	if not (queue_value is Array):
		push_error("AccountingRuntime.set_state: delivery_queue must be an array")
		return false
	if typeof(scheduled_value) != TYPE_BOOL:
		push_error("AccountingRuntime.set_state: delivery_event_scheduled must be a bool")
		return false
	if typeof(horizon_value) != TYPE_INT or int(horizon_value) < -1:
		push_error("AccountingRuntime.set_state: horizon must be an int >= -1")
		return false

	var account_order: Array = []
	var order_seen: Dictionary = {}
	for raw in order_data:
		if typeof(raw) != TYPE_INT:
			push_error("AccountingRuntime.set_state: account id is not an int")
			return false
		var account_id: int = int(raw)
		if account_id < 1:
			push_error("AccountingRuntime.set_state: account id is not positive")
			return false
		if order_seen.has(account_id):
			push_error("AccountingRuntime.set_state: duplicate account id %d" % account_id)
			return false
		order_seen[account_id] = true
		account_order.append(account_id)

	var accounts: Dictionary = {}
	for entry in accounts_data:
		if not (entry is Dictionary):
			push_error("AccountingRuntime.set_state: account entry is not a dictionary")
			return false
		var id_value = entry.get("id", null)
		var account_state = entry.get("state", null)
		if typeof(id_value) != TYPE_INT:
			push_error("AccountingRuntime.set_state: account entry id is not an int")
			return false
		if not (account_state is Dictionary):
			push_error("AccountingRuntime.set_state: account state is not a dictionary")
			return false
		var account_id: int = int(id_value)
		if not order_seen.has(account_id):
			push_error("AccountingRuntime.set_state: account %d is not in the order" % account_id)
			return false
		if accounts.has(account_id):
			push_error("AccountingRuntime.set_state: duplicate account %d" % account_id)
			return false
		var account = WorkAccountScript.new()
		if not account.set_state(account_state):
			push_error("AccountingRuntime.set_state: invalid state for account %d" % account_id)
			return false
		accounts[account_id] = account
	if accounts.size() != account_order.size():
		push_error("AccountingRuntime.set_state: account order and accounts differ")
		return false

	var scheduled_term: Dictionary = {}
	for key in term_data:
		var account_id: int = int(key)
		if not accounts.has(account_id):
			push_error("AccountingRuntime.set_state: term for unknown account %d" % account_id)
			return false
		if typeof(term_data[key]) != TYPE_INT:
			push_error("AccountingRuntime.set_state: scheduled term is not an int")
			return false
		var term_time: int = int(term_data[key])
		if term_time < -1:
			push_error("AccountingRuntime.set_state: scheduled term is invalid")
			return false
		if scheduled_term.has(account_id):
			push_error("AccountingRuntime.set_state: duplicate scheduled term %d" % account_id)
			return false
		scheduled_term[account_id] = term_time
	if scheduled_term.size() != account_order.size():
		push_error("AccountingRuntime.set_state: scheduled terms are incomplete")
		return false

	var deliveries: Array = []
	for entry in deliveries_data:
		if not (entry is Dictionary):
			push_error("AccountingRuntime.set_state: delivery entry is not a dictionary")
			return false
		for field in ["account_id", "id", "start", "end"]:
			if not entry.has(field) or typeof(entry[field]) != TYPE_INT:
				push_error("AccountingRuntime.set_state: delivery '%s' is not an int" % field)
				return false
		deliveries.append({
			"account_id": int(entry["account_id"]),
			"id": int(entry["id"]),
			"start": int(entry["start"]),
			"end": int(entry["end"]),
		})

	var callbacks: Dictionary = {}
	for account_id in account_order:
		callbacks[int(account_id)] = []

	_accounts = accounts
	_callbacks = callbacks
	_account_order = account_order
	_scheduled_term = scheduled_term
	_stagger_ticks = {}
	for key in stagger_data:
		_stagger_ticks[int(key)] = maxi(0, int(stagger_data[key]))
	_delivery_chunk_size = int(chunk_value)
	_delivery_queue = []
	for entry in queue_value:
		if not (entry is Dictionary):
			return false
		_delivery_queue.append({
			"account_id": int(entry.get("account_id", -1)),
			"id": int(entry.get("id", -1)),
			"start": int(entry.get("start", 0)),
			"end": int(entry.get("end", 0)),
		})
	_delivery_event_scheduled = bool(scheduled_value)
	_horizon = int(horizon_value)
	_deliveries = deliveries
	_delivery_total = deliveries.size()
	return true


func _on_accounting_term(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var account_id: int = int(data.get("account_id", -1))
	var term_time: int = int(data.get("term_time", event["time"]))
	if not _accounts.has(account_id):
		return
	var account = _accounts[account_id]
	var term_ticks: int = int(account.get_term_ticks())
	if term_time < 0 or (term_time % term_ticks) != 0:
		return
	_scheduled_term.erase(account_id)
	flush_until(account_id, term_time)
	var next_term: int = term_time + term_ticks
	var last_term: int = int(account.get_last_term())
	if last_term >= next_term:
		next_term = last_term + term_ticks
	if next_term + int(_stagger_ticks.get(account_id, 0)) < _kernel.tick_index():
		next_term = _next_term_after(_kernel.tick_index(), term_ticks)
	_schedule_term(account_id, next_term)


func _schedule_term(account_id: int, term_time: int) -> void:
	if _horizon >= 0 and term_time > _horizon:
		_scheduled_term[account_id] = -1
		return
	var offset: int = int(_stagger_ticks.get(account_id, 0))
	var event_time: int = term_time + offset
	if _horizon >= 0:
		event_time = mini(event_time, _horizon)
	_scheduled_term[account_id] = event_time
	_kernel.schedule_event(
		event_time,
		EVENT_KIND,
		{"account_id": account_id, "term_time": term_time}
	)


func _deliver(account_id: int, contributions: Array) -> void:
	for contribution in contributions:
		_deliver_record({
			"account_id": account_id,
			"id": int(contribution["id"]),
			"start": int(contribution["start"]),
			"end": int(contribution["end"]),
		})


func _deliver_record(record: Dictionary) -> void:
	var account_id: int = int(record["account_id"])
	_delivery_total += 1
	if _delivery_log_limit < 0 or _deliveries.size() < _delivery_log_limit:
		_deliveries.append(record.duplicate(true))
	var callbacks: Array = _callbacks.get(account_id, [])
	for callback in callbacks:
		if callback.is_valid():
			callback.call(
				int(record["id"]),
				int(record["start"]),
				int(record["end"]),
				account_id
			)


func _enqueue_deliveries(account_id: int, contributions: Array) -> void:
	for contribution in contributions:
		_delivery_queue.append({
			"account_id": account_id,
			"id": int(contribution["id"]),
			"start": int(contribution["start"]),
			"end": int(contribution["end"]),
		})


func _ensure_delivery_event(at_time: int) -> void:
	if _delivery_event_scheduled or _delivery_queue.is_empty():
		return
	var event_time: int = maxi(at_time, _kernel.tick_index() + 1)
	_delivery_event_scheduled = true
	_kernel.schedule_event(event_time, DELIVERY_EVENT_KIND, {})


func _on_accounting_delivery(_event: Dictionary) -> void:
	_delivery_event_scheduled = false
	var count: int = mini(_delivery_chunk_size, _delivery_queue.size())
	for index in range(count):
		_deliver_record(_delivery_queue[index])
	if count > 0:
		_delivery_queue = _delivery_queue.slice(count)
	if not _delivery_queue.is_empty():
		_ensure_delivery_event(_kernel.tick_index() + 1)


func _next_term_after(time: int, term_ticks: int = TERM_TICKS) -> int:
	var safe_time: int = time if time > 0 else 0
	return _floor_term(safe_time, term_ticks) + term_ticks


func _floor_term(time: int, term_ticks: int = TERM_TICKS) -> int:
	return time - (time % term_ticks)
