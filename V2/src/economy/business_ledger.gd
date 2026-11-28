extends RefCounted

## Pure scarcity/balance core for goods and cash (V2-404).
##
## Owns explicitly configured resources (id, capacity, initial stock) and an
## explicit cash amount. It never invents production, wage, capacity or balance
## values, never touches clocks, schedulers, RNG, the world, paths, UI or the
## camera, and never creates negative stocks or silent debt. Callers pass every
## amount and every claim in explicitly.
##
## Semantics
## - produce(resource_id, amount): accepted up to free capacity, the rest is
##   overflow. Stock never exceeds capacity.
## - consume(resource_id, amount): accepted up to the current stock, the rest is
##   unmet. Stock never drops below zero.
## - pay_wage(amount): paid up to the current cash, the rest is shortfall. Cash
##   never drops below zero.
## - settle_claims(claims): applies every claim strictly in the given order and
##   returns one result per claim in the same order. Within one claim the
##   produce entries are applied first (in array order), then the consume
##   entries (in array order), then the wage. A malformed claim is rejected as a
##   whole without changing state.
## - Resource result order always follows the configured resource order, never
##   dictionary iteration order.
##
## Claim form
## {
##   "produce": [{"resource_id": int, "amount": int}, ...],
##   "consume": [{"resource_id": int, "amount": int}, ...],
##   "wage": int,
## }
## Missing lists default to empty, a missing wage defaults to 0.

const VERSION: int = 1

var _resource_order: Array = []
var _resources: Dictionary = {}
var _cash: int = 0


func _init(resources: Array = [], cash: int = 0) -> void:
	if not resources.is_empty() or cash != 0:
		setup(resources, cash)


## Configures all resources and the cash atomically. On any invalid input the
## previous state is kept unchanged and false is returned.
func setup(resources: Array, cash: int) -> bool:
	if cash < 0:
		push_error("BusinessLedger.setup: negative cash %d" % cash)
		return false
	var new_order: Array = []
	var new_resources: Dictionary = {}
	for entry in resources:
		if not (entry is Dictionary):
			push_error("BusinessLedger.setup: resource entry is not a dictionary")
			return false
		if not (
			entry.has("id")
			and entry.has("capacity")
			and entry.has("initial")
		):
			push_error(
				"BusinessLedger.setup: resource entry needs id, capacity, initial"
			)
			return false
		var id: int = int(entry["id"])
		var capacity: int = int(entry["capacity"])
		var initial: int = int(entry["initial"])
		if id < 0:
			push_error("BusinessLedger.setup: invalid resource id %d" % id)
			return false
		if new_resources.has(id):
			push_error(
				"BusinessLedger.setup: duplicate resource id %d" % id
			)
			return false
		if capacity < 0:
			push_error(
				"BusinessLedger.setup: negative capacity for resource %d" % id
			)
			return false
		if initial < 0:
			push_error(
				"BusinessLedger.setup: negative initial for resource %d" % id
			)
			return false
		if initial > capacity:
			push_error(
				"BusinessLedger.setup: initial %d over capacity %d for resource %d"
				% [initial, capacity, id]
			)
			return false
		new_order.append(id)
		new_resources[id] = {"capacity": capacity, "stock": initial}
	_resource_order = new_order
	_resources = new_resources
	_cash = cash
	return true


## Adds up to the free capacity of the resource. Returns
## {resource_id, requested, accepted, overflow}. Invalid input changes nothing.
func produce(resource_id: int, amount: int) -> Dictionary:
	if amount < 0:
		push_error("BusinessLedger.produce: negative amount %d" % amount)
		return _rejected_produce(resource_id, amount)
	if not _resources.has(resource_id):
		push_error(
			"BusinessLedger.produce: unknown resource %d" % resource_id
		)
		return _rejected_produce(resource_id, amount)
	var data: Dictionary = _resources[resource_id]
	var capacity: int = int(data["capacity"])
	var stock: int = int(data["stock"])
	var free: int = capacity - stock
	var accepted: int = amount if amount <= free else free
	var overflow: int = amount - accepted
	data["stock"] = stock + accepted
	return {
		"resource_id": resource_id,
		"requested": amount,
		"accepted": accepted,
		"overflow": overflow,
	}


## Removes up to the current stock of the resource. Returns
## {resource_id, requested, accepted, unmet}. Invalid input changes nothing.
func consume(resource_id: int, amount: int) -> Dictionary:
	if amount < 0:
		push_error("BusinessLedger.consume: negative amount %d" % amount)
		return _rejected_consume(resource_id, amount)
	if not _resources.has(resource_id):
		push_error(
			"BusinessLedger.consume: unknown resource %d" % resource_id
		)
		return _rejected_consume(resource_id, amount)
	var data: Dictionary = _resources[resource_id]
	var stock: int = int(data["stock"])
	var accepted: int = amount if amount <= stock else stock
	var unmet: int = amount - accepted
	data["stock"] = stock - accepted
	return {
		"resource_id": resource_id,
		"requested": amount,
		"accepted": accepted,
		"unmet": unmet,
	}


## Pays up to the current cash. Returns {requested, paid, shortfall}.
## Invalid input changes nothing.
func pay_wage(amount: int) -> Dictionary:
	if amount < 0:
		push_error("BusinessLedger.pay_wage: negative amount %d" % amount)
		return {"requested": amount, "paid": 0, "shortfall": 0, "rejected": true}
	var paid: int = amount if amount <= _cash else _cash
	var shortfall: int = amount - paid
	_cash -= paid
	return {"requested": amount, "paid": paid, "shortfall": shortfall}


## Applies claims strictly in the given order. Returns one result per claim:
## {
##   "index": int,
##   "produce": [produce results...],
##   "consume": [consume results...],
##   "wage": pay_wage result,
## }
## A malformed claim returns {"index", "rejected": true, ...} and applies nothing.
func settle_claims(claims: Array) -> Array:
	var results: Array = []
	var index: int = 0
	for claim in claims:
		results.append(_settle_claim(index, claim))
		index += 1
	return results


## Balance with the configured resource order preserved.
func get_balance() -> Dictionary:
	var resources: Array = []
	for id in _resource_order:
		var data: Dictionary = _resources[id]
		resources.append({
			"id": int(id),
			"capacity": int(data["capacity"]),
			"stock": int(data["stock"]),
		})
	return {"cash": _cash, "resources": resources}


func get_state() -> Dictionary:
	var balance: Dictionary = get_balance()
	return {
		"version": VERSION,
		"cash": balance["cash"],
		"resource_order": _resource_order.duplicate(),
		"resources": balance["resources"],
	}


## Restores cash, capacities, stocks and the resource order. Invalid state is
## rejected without changing the current state.
func set_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != VERSION:
		push_error("BusinessLedger.set_state: unsupported version")
		return false
	var cash: int = int(state.get("cash", 0))
	if cash < 0:
		push_error("BusinessLedger.set_state: negative cash %d" % cash)
		return false
	var order = state.get("resource_order", [])
	var resources = state.get("resources", [])
	if not (order is Array) or not (resources is Array):
		push_error("BusinessLedger.set_state: invalid resource payload")
		return false
	var new_resources: Dictionary = {}
	for entry in resources:
		if not (
			entry is Dictionary
			and entry.has("id")
			and entry.has("capacity")
			and entry.has("stock")
		):
			push_error("BusinessLedger.set_state: invalid resource entry")
			return false
		var id: int = int(entry["id"])
		var capacity: int = int(entry["capacity"])
		var stock: int = int(entry["stock"])
		if id < 0 or capacity < 0 or stock < 0 or stock > capacity:
			push_error("BusinessLedger.set_state: invalid resource values")
			return false
		if new_resources.has(id):
			push_error("BusinessLedger.set_state: duplicate resource id %d" % id)
			return false
		new_resources[id] = {"capacity": capacity, "stock": stock}
	var new_order: Array = []
	for raw in order:
		var id: int = int(raw)
		if id < 0 or not new_resources.has(id):
			push_error("BusinessLedger.set_state: order has unknown id %d" % id)
			return false
		if new_order.has(id):
			push_error("BusinessLedger.set_state: order has duplicate id %d" % id)
			return false
		new_order.append(id)
	if new_order.size() != new_resources.size():
		push_error("BusinessLedger.set_state: order does not cover resources")
		return false
	_resource_order = new_order
	_resources = new_resources
	_cash = cash
	return true


func get_cash() -> int:
	return _cash


func get_resource_order() -> Array:
	return _resource_order.duplicate()


func has_resource(resource_id: int) -> bool:
	return _resources.has(resource_id)


func get_stock(resource_id: int) -> int:
	if not _resources.has(resource_id):
		return -1
	return int(_resources[resource_id]["stock"])


func get_capacity(resource_id: int) -> int:
	if not _resources.has(resource_id):
		return -1
	return int(_resources[resource_id]["capacity"])


func _settle_claim(index: int, claim: Variant) -> Dictionary:
	if not (claim is Dictionary):
		push_error(
			"BusinessLedger.settle_claims: claim %d is not a dictionary" % index
		)
		return _rejected_claim(index)
	var produce_entries = claim.get("produce", [])
	var consume_entries = claim.get("consume", [])
	if not (produce_entries is Array) or not (consume_entries is Array):
		push_error(
			"BusinessLedger.settle_claims: claim %d has invalid lists" % index
		)
		return _rejected_claim(index)
	if not _valid_entries(produce_entries, index, "produce"):
		return _rejected_claim(index)
	if not _valid_entries(consume_entries, index, "consume"):
		return _rejected_claim(index)
	var wage = claim.get("wage", 0)
	if not (wage is int) or int(wage) < 0:
		push_error(
			"BusinessLedger.settle_claims: claim %d has invalid wage" % index
		)
		return _rejected_claim(index)

	var produce_results: Array = []
	for entry in produce_entries:
		produce_results.append(
			produce(int(entry["resource_id"]), int(entry["amount"]))
		)
	var consume_results: Array = []
	for entry in consume_entries:
		consume_results.append(
			consume(int(entry["resource_id"]), int(entry["amount"]))
		)
	return {
		"index": index,
		"produce": produce_results,
		"consume": consume_results,
		"wage": pay_wage(int(wage)),
	}


func _valid_entries(entries: Array, index: int, kind: String) -> bool:
	for entry in entries:
		if not (entry is Dictionary):
			push_error(
				"BusinessLedger.settle_claims: claim %d %s entry is not a dictionary"
				% [index, kind]
			)
			return false
		if not (entry.has("resource_id") and entry.has("amount")):
			push_error(
				"BusinessLedger.settle_claims: claim %d %s entry needs resource_id, amount"
				% [index, kind]
			)
			return false
		var resource_id: int = int(entry["resource_id"])
		var amount: int = int(entry["amount"])
		if resource_id < 0 or not _resources.has(resource_id):
			push_error(
				"BusinessLedger.settle_claims: claim %d %s has unknown resource %d"
				% [index, kind, resource_id]
			)
			return false
		if amount < 0:
			push_error(
				"BusinessLedger.settle_claims: claim %d %s has negative amount"
				% [index, kind]
			)
			return false
	return true


func _rejected_produce(resource_id: int, amount: int) -> Dictionary:
	return {
		"resource_id": resource_id,
		"requested": amount,
		"accepted": 0,
		"overflow": 0,
		"rejected": true,
	}


func _rejected_consume(resource_id: int, amount: int) -> Dictionary:
	return {
		"resource_id": resource_id,
		"requested": amount,
		"accepted": 0,
		"unmet": 0,
		"rejected": true,
	}


func _rejected_claim(index: int) -> Dictionary:
	return {
		"index": index,
		"rejected": true,
		"produce": [],
		"consume": [],
		"wage": {"requested": 0, "paid": 0, "shortfall": 0},
	}
