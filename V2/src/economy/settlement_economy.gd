extends RefCounted

## External V2 settlement economy.
##
## `SettlementEconomy` maps explicitly configured accounts to their own
## `BusinessLedger` and turns the generic accounting delivery callback
## `(id, start, end, account_id)` into bookings. Every rate is configured; the
## economy invents no production, wage, capacity or balance value. It owns no
## RNG, clock, UI, camera or file I/O and keeps no shadow stock: all stock and
## cash lives in the per-account `BusinessLedger`.
##
## Account config form (all fields required, no defaults):
## {
##   "id": int >= 1, unique,
##   "resource_id": int >= 0,
##   "capacity": int >= 0,
##   "initial_stock": int >= 0 and <= capacity,
##   "initial_cash": int >= 0,
##   "production_per_tick": int >= 0,
##   "wage_per_tick": int >= 0,
## }
##
## `configure` validates the whole account list first and only then builds the
## ledgers. On any error the economy stays unconfigured, exposes the collected
## errors through `config_errors()` and creates no partial ledger. A ledger is
## an all-or-nothing unit: it never receives a default resource or cash.
##
## `delivery_callback(id, start, end, account_id)` computes
## `duration = end - start`, `amount = duration * production_per_tick` and
## `wage = duration * wage_per_tick` and books them through
## `BusinessLedger.settle_claims`. A non-positive duration or unknown account is
## rejected without touching any ledger state.
##
## `consume(account_id, resource_id, amount)` delegates to the account ledger.
## `consume_for_agents(account_id, resource_id, per_agent, agent_count)` consumes
## strictly once per agent in sequence. Negative inputs are rejected without
## mutation, and no stock ever becomes negative.
##
## `get_state()`/`set_state()` are versioned and carry the account config plus
## every ledger state; restore is atomic and deterministic.

const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const VERSION: int = 1

const ACCOUNT_FIELDS: Array[String] = [
	"id",
	"resource_id",
	"capacity",
	"initial_stock",
	"initial_cash",
	"production_per_tick",
	"wage_per_tick",
]

var _configured: bool = false
var _config_errors: Array[String] = []
var _accounts: Array = []
var _order: Array = []
var _by_id: Dictionary = {}
var _ledgers: Dictionary = {}


func _init(config: Dictionary = {}) -> void:
	if not config.is_empty():
		configure(config)


## Validates `config` atomically and builds one ledger per account on success.
## On failure the previous state (if any) is kept unchanged and no partial ledger
## is created; a fresh economy stays unconfigured.
func configure(config: Dictionary) -> bool:
	if not config.has("accounts"):
		_config_errors.clear()
		_config_errors.append("config is missing 'accounts'")
		return false
	var accounts_value: Variant = config["accounts"]
	if not (accounts_value is Array):
		_config_errors.clear()
		_config_errors.append("'accounts' must be an array")
		return false
	var built: Dictionary = _build_accounts(accounts_value)
	if not bool(built["ok"]):
		_config_errors.clear()
		for error_value in built["errors"]:
			_config_errors.append(String(error_value))
		return false
	var new_ledgers: Dictionary = {}
	for record in built["records"]:
		var aid: int = int(record["id"])
		var ledger = BusinessLedgerScript.new([
			{
				"id": int(record["resource_id"]),
				"capacity": int(record["capacity"]),
				"initial": int(record["initial_stock"]),
			},
		], int(record["initial_cash"]))
		new_ledgers[aid] = ledger
	_accounts = (built["records"] as Array)
	_order = (built["order"] as Array)
	_by_id = (built["by_id"] as Dictionary)
	_ledgers = new_ledgers
	_config_errors.clear()
	_configured = true
	return true


func is_configured() -> bool:
	return _configured


## Validation errors of the last `configure`/`set_state` call. Empty on success.
func config_errors() -> Array[String]:
	return _config_errors.duplicate()


## Normalized account records in configuration order.
func accounts() -> Array:
	return _accounts.duplicate(true)


func account_ids() -> Array:
	return _order.duplicate()


func ledger(account_id: int):
	return _ledgers.get(account_id, null)


## Stock of `resource_id` in the account ledger, or -1 for an unknown account or
## an unknown resource.
func stock(account_id: int, resource_id: int) -> int:
	if not _ledgers.has(account_id):
		return -1
	return _ledgers[account_id].get_stock(resource_id)


## Cash of the account ledger, or -1 for an unknown account.
func cash(account_id: int) -> int:
	if not _ledgers.has(account_id):
		return -1
	return _ledgers[account_id].get_cash()


## Accounting delivery callback. Books production and wage for one interval
## through the account's ledger. Non-positive durations and unknown accounts are
## rejected without changing any ledger state.
func delivery_callback(
	id: int, start: int, end: int, account_id: int
) -> Dictionary:
	var duration: int = end - start
	if duration <= 0:
		push_error(
			"SettlementEconomy.delivery_callback: non-positive interval [%d, %d) for account %d"
			% [start, end, account_id]
		)
		return {
			"id": id,
			"account_id": account_id,
			"start": start,
			"end": end,
			"duration": duration,
			"rejected": true,
			"reason": "non_positive_duration",
		}
	if not _ledgers.has(account_id):
		push_error(
			"SettlementEconomy.delivery_callback: unknown account %d" % account_id
		)
		return {
			"id": id,
			"account_id": account_id,
			"start": start,
			"end": end,
			"duration": duration,
			"rejected": true,
			"reason": "unknown_account",
		}
	var record: Dictionary = _by_id[account_id]
	var amount: int = duration * int(record["production_per_tick"])
	var wage: int = duration * int(record["wage_per_tick"])
	var results: Array = _ledgers[account_id].settle_claims([
		{
			"produce": [
				{
					"resource_id": int(record["resource_id"]),
					"amount": amount,
				},
			],
			"consume": [],
			"wage": wage,
		},
	])
	return {
		"id": id,
		"account_id": account_id,
		"start": start,
		"end": end,
		"duration": duration,
		"amount": amount,
		"wage": wage,
		"result": results[0] if results.size() > 0 else {},
	}


## Consumes `amount` of `resource_id` from the account ledger. Negative amounts
## and unknown accounts/resources are rejected without mutation.
func consume(account_id: int, resource_id: int, amount: int) -> Dictionary:
	if amount < 0:
		push_error(
			"SettlementEconomy.consume: negative amount %d" % amount
		)
		return _rejected_consume(
			account_id, resource_id, amount, "negative_amount"
		)
	if not _ledgers.has(account_id):
		push_error(
			"SettlementEconomy.consume: unknown account %d" % account_id
		)
		return _rejected_consume(
			account_id, resource_id, amount, "unknown_account"
		)
	if int(_by_id[account_id]["resource_id"]) != resource_id:
		push_error(
			"SettlementEconomy.consume: account %d does not hold resource %d"
			% [account_id, resource_id]
		)
		return _rejected_consume(
			account_id, resource_id, amount, "unknown_resource"
		)
	return _ledgers[account_id].consume(resource_id, amount)


## Consumes `per_agent` units once per agent, strictly in sequence. Negative
## inputs are rejected without mutation; partial consumption leaves the remainder
## as unmet and never a negative stock.
func consume_for_agents(
	account_id: int, resource_id: int, per_agent: int, agent_count: int
) -> Dictionary:
	if per_agent < 0 or agent_count < 0:
		push_error(
			"SettlementEconomy.consume_for_agents: negative input per_agent=%d agent_count=%d"
			% [per_agent, agent_count]
		)
		return {
			"account_id": account_id,
			"resource_id": resource_id,
			"per_agent": per_agent,
			"agent_count": agent_count,
			"requested": 0,
			"consumed": 0,
			"unmet": 0,
			"agents_processed": 0,
			"agents_served": 0,
			"agents_fully_served": 0,
			"agents_unserved": 0,
			"rejected": true,
			"reason": "negative_input",
		}
	if not _ledgers.has(account_id):
		push_error(
			"SettlementEconomy.consume_for_agents: unknown account %d"
			% account_id
		)
		return {
			"account_id": account_id,
			"resource_id": resource_id,
			"per_agent": per_agent,
			"agent_count": agent_count,
			"requested": 0,
			"consumed": 0,
			"unmet": 0,
			"agents_processed": 0,
			"agents_served": 0,
			"agents_fully_served": 0,
			"agents_unserved": 0,
			"rejected": true,
			"reason": "unknown_account",
		}
	if int(_by_id[account_id]["resource_id"]) != resource_id:
		push_error(
			"SettlementEconomy.consume_for_agents: account %d does not hold resource %d"
			% [account_id, resource_id]
		)
		return {
			"account_id": account_id,
			"resource_id": resource_id,
			"per_agent": per_agent,
			"agent_count": agent_count,
			"requested": 0,
			"consumed": 0,
			"unmet": 0,
			"agents_processed": 0,
			"agents_served": 0,
			"agents_fully_served": 0,
			"agents_unserved": 0,
			"rejected": true,
			"reason": "unknown_resource",
		}
	var requested: int = 0
	var consumed: int = 0
	var unmet: int = 0
	var served: int = 0
	var fully_served: int = 0
	var unserved: int = 0
	for _index in range(agent_count):
		var result: Dictionary = consume(account_id, resource_id, per_agent)
		var accepted: int = int(result["accepted"])
		requested += int(result["requested"])
		consumed += accepted
		unmet += int(result["unmet"])
		if accepted > 0:
			served += 1
		else:
			unserved += 1
		if accepted == per_agent:
			fully_served += 1
	return {
		"account_id": account_id,
		"resource_id": resource_id,
		"per_agent": per_agent,
		"agent_count": agent_count,
		"requested": requested,
		"consumed": consumed,
		"unmet": unmet,
		"agents_processed": agent_count,
		"agents_served": served,
		"agents_fully_served": fully_served,
		"agents_unserved": unserved,
	}


func get_state() -> Dictionary:
	var ledger_states: Dictionary = {}
	for aid in _order:
		ledger_states[aid] = _ledgers[aid].get_state()
	return {
		"version": VERSION,
		"accounts": _accounts.duplicate(true),
		"ledgers": ledger_states,
	}


## Restores the account config and every ledger state atomically. Invalid state
## is rejected without changing the current state.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != VERSION:
		push_error("SettlementEconomy.set_state: unsupported version")
		return false
	var accounts_value: Variant = state.get("accounts", null)
	if not (accounts_value is Array):
		push_error("SettlementEconomy.set_state: invalid accounts payload")
		return false
	var built: Dictionary = _build_accounts(accounts_value)
	if not bool(built["ok"]):
		push_error("SettlementEconomy.set_state: invalid accounts")
		return false
	var raw_ledgers: Variant = state.get("ledgers", null)
	if not (raw_ledgers is Dictionary):
		push_error("SettlementEconomy.set_state: invalid ledgers payload")
		return false
	var new_ledgers: Dictionary = {}
	for record in built["records"]:
		var aid: int = int(record["id"])
		var ledger_state: Variant = _ledger_state_for(raw_ledgers, aid)
		if ledger_state == null or not (ledger_state is Dictionary):
			push_error(
				"SettlementEconomy.set_state: missing ledger state for account %d"
				% aid
			)
			return false
		var resource_id: int = int(record["resource_id"])
		var ledger = BusinessLedgerScript.new()
		if not ledger.set_state(ledger_state):
			push_error(
				"SettlementEconomy.set_state: invalid ledger state for account %d"
				% aid
			)
			return false
		if (
			str(ledger.get_resource_order()) != str([resource_id])
			or ledger.get_capacity(resource_id) != int(record["capacity"])
		):
			push_error(
				"SettlementEconomy.set_state: ledger state does not match account %d"
				% aid
			)
			return false
		new_ledgers[aid] = ledger
	_accounts = (built["records"] as Array)
	_order = (built["order"] as Array)
	_by_id = (built["by_id"] as Dictionary)
	_ledgers = new_ledgers
	_config_errors.clear()
	_configured = true
	return true


func _build_accounts(accounts: Array) -> Dictionary:
	var errors: Array[String] = []
	var records: Array = []
	var order: Array = []
	var by_id: Dictionary = {}
	if accounts.is_empty():
		errors.append("accounts must be a non-empty array")
		return _build_result(errors, records, order, by_id)
	for index in range(accounts.size()):
		var entry: Variant = accounts[index]
		var prefix: String = "account %d" % index
		if not (entry is Dictionary):
			errors.append("%s is not a dictionary" % prefix)
			continue
		var record: Dictionary = entry
		var valid: bool = true
		for field in ACCOUNT_FIELDS:
			if not record.has(field):
				errors.append("%s is missing '%s'" % [prefix, field])
				valid = false
		if not valid:
			continue
		for field in ACCOUNT_FIELDS:
			if typeof(record[field]) != TYPE_INT:
				errors.append("%s field '%s' must be an int" % [prefix, field])
				valid = false
		if not valid:
			continue
		var id: int = int(record["id"])
		var resource_id: int = int(record["resource_id"])
		var capacity: int = int(record["capacity"])
		var initial_stock: int = int(record["initial_stock"])
		var initial_cash: int = int(record["initial_cash"])
		var production_per_tick: int = int(record["production_per_tick"])
		var wage_per_tick: int = int(record["wage_per_tick"])
		if id < 1:
			errors.append("%s id must be >= 1" % prefix)
			valid = false
		elif by_id.has(id):
			errors.append("%s has duplicate id %d" % [prefix, id])
			valid = false
		if resource_id < 0:
			errors.append("%s resource_id must be >= 0" % prefix)
			valid = false
		if capacity < 0:
			errors.append("%s capacity must be >= 0" % prefix)
			valid = false
		if initial_stock < 0:
			errors.append("%s initial_stock must be >= 0" % prefix)
			valid = false
		if initial_stock > capacity:
			errors.append(
				"%s initial_stock %d exceeds capacity %d"
				% [prefix, initial_stock, capacity]
			)
			valid = false
		if initial_cash < 0:
			errors.append("%s initial_cash must be >= 0" % prefix)
			valid = false
		if production_per_tick < 0:
			errors.append("%s production_per_tick must be >= 0" % prefix)
			valid = false
		if wage_per_tick < 0:
			errors.append("%s wage_per_tick must be >= 0" % prefix)
			valid = false
		if not valid:
			continue
		var normalized: Dictionary = {
			"id": id,
			"resource_id": resource_id,
			"capacity": capacity,
			"initial_stock": initial_stock,
			"initial_cash": initial_cash,
			"production_per_tick": production_per_tick,
			"wage_per_tick": wage_per_tick,
		}
		by_id[id] = normalized
		order.append(id)
		records.append(normalized)
	return _build_result(errors, records, order, by_id)


func _build_result(
	errors: Array[String],
	records: Array,
	order: Array,
	by_id: Dictionary
) -> Dictionary:
	return {
		"ok": errors.is_empty(),
		"errors": errors,
		"records": records,
		"order": order,
		"by_id": by_id,
	}


func _rejected_consume(
	account_id: int, resource_id: int, amount: int, reason: String
) -> Dictionary:
	return {
		"account_id": account_id,
		"resource_id": resource_id,
		"requested": amount,
		"accepted": 0,
		"unmet": 0,
		"rejected": true,
		"reason": reason,
	}


func _ledger_state_for(raw_ledgers: Dictionary, aid: int) -> Variant:
	if raw_ledgers.has(aid):
		return raw_ledgers[aid]
	var key: String = str(aid)
	if raw_ledgers.has(key):
		return raw_ledgers[key]
	return null
