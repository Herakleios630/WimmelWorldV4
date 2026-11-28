extends Node


const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_production_capacity()
	_test_consumption_stock()
	_test_wage_cash()
	_test_batch_order()
	_test_mixed_scarcity()
	_test_setup_rejects_without_change()
	_test_save_load()
	_test_no_rng_clock_scheduler_side_state()
	_test_resource_order_is_not_dictionary_order()

	if _failures.is_empty():
		print("V2_BUSINESS_LEDGER_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_BUSINESS_LEDGER_TESTS_FAILED: " + failure)
		print("V2_BUSINESS_LEDGER_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _produce_summary(results: Array) -> Array:
	var out: Array = []
	for result in results:
		out.append([
			int(result["resource_id"]),
			int(result["accepted"]),
			int(result["overflow"]),
		])
	return out


func _consume_summary(results: Array) -> Array:
	var out: Array = []
	for result in results:
		out.append([
			int(result["resource_id"]),
			int(result["accepted"]),
			int(result["unmet"]),
		])
	return out


func _balance_summary(balance: Dictionary) -> Array:
	var out: Array = []
	for entry in balance["resources"]:
		out.append([
			int(entry["id"]),
			int(entry["capacity"]),
			int(entry["stock"]),
		])
	return out


func _test_production_capacity() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 0},
	], 0)

	var first: Dictionary = ledger.produce(1, 30)
	_check_eq(int(first["accepted"]), 30, "produce uses free capacity")
	_check_eq(int(first["overflow"]), 0, "produce without overflow")
	_check_eq(ledger.get_stock(1), 30, "produce raises stock")

	var second: Dictionary = ledger.produce(1, 90)
	_check_eq(int(second["accepted"]), 70, "produce fills remaining capacity")
	_check_eq(int(second["overflow"]), 20, "produce reports overflow")
	_check_eq(ledger.get_stock(1), 100, "stock reaches capacity")

	var third: Dictionary = ledger.produce(1, 5)
	_check_eq(int(third["accepted"]), 0, "full storage accepts nothing")
	_check_eq(int(third["overflow"]), 5, "full storage overflows everything")
	_check_eq(ledger.get_stock(1), 100, "stock never exceeds capacity")
	_check(
		ledger.get_stock(1) <= ledger.get_capacity(1),
		"stock stays within capacity"
	)


func _test_consumption_stock() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 30},
	], 0)

	var first: Dictionary = ledger.consume(1, 10)
	_check_eq(int(first["accepted"]), 10, "consume takes from stock")
	_check_eq(int(first["unmet"]), 0, "consume without unmet")
	_check_eq(ledger.get_stock(1), 20, "consume lowers stock")

	var second: Dictionary = ledger.consume(1, 50)
	_check_eq(int(second["accepted"]), 20, "consume takes remaining stock")
	_check_eq(int(second["unmet"]), 30, "consume reports unmet")
	_check_eq(ledger.get_stock(1), 0, "stock reaches zero")

	var third: Dictionary = ledger.consume(1, 1)
	_check_eq(int(third["accepted"]), 0, "empty stock accepts nothing")
	_check_eq(int(third["unmet"]), 1, "empty stock reports unmet")
	_check_eq(ledger.get_stock(1), 0, "stock never drops below zero")

	var missing: Dictionary = ledger.consume(99, 5)
	_check(bool(missing.get("rejected", false)), "unknown resource is rejected")
	_check_eq(int(missing["accepted"]), 0, "unknown resource consumes nothing")
	_check_eq(ledger.get_stock(1), 0, "unknown resource leaves stock unchanged")


func _test_wage_cash() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 10, "initial": 0},
	], 100)

	var first: Dictionary = ledger.pay_wage(40)
	_check_eq(int(first["paid"]), 40, "wage pays when cash is sufficient")
	_check_eq(int(first["shortfall"]), 0, "sufficient wage has no shortfall")
	_check_eq(ledger.get_cash(), 60, "wage lowers cash")

	var second: Dictionary = ledger.pay_wage(100)
	_check_eq(int(second["paid"]), 60, "wage pays up to available cash")
	_check_eq(int(second["shortfall"]), 40, "wage reports shortfall")
	_check_eq(ledger.get_cash(), 0, "cash reaches zero")

	var third: Dictionary = ledger.pay_wage(10)
	_check_eq(int(third["paid"]), 0, "empty cash pays nothing")
	_check_eq(int(third["shortfall"]), 10, "empty cash reports shortfall")
	_check_eq(ledger.get_cash(), 0, "cash never drops below zero")

	var invalid: Dictionary = ledger.pay_wage(-5)
	_check(bool(invalid.get("rejected", false)), "negative wage is rejected")
	_check_eq(ledger.get_cash(), 0, "rejected wage leaves cash unchanged")


func _test_batch_order() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 0},
		{"id": 2, "capacity": 100, "initial": 50},
	], 100)
	var claims: Array = [
		{
			"produce": [{"resource_id": 1, "amount": 50}],
			"consume": [{"resource_id": 2, "amount": 10}],
			"wage": 20,
		},
		{
			"produce": [{"resource_id": 1, "amount": 80}],
			"consume": [{"resource_id": 2, "amount": 100}],
			"wage": 100,
		},
	]

	var results: Array = ledger.settle_claims(claims)
	_check_eq(results.size(), 2, "one result per claim")
	_check_eq(int(results[0]["index"]), 0, "first result keeps claim index")
	_check_eq(int(results[1]["index"]), 1, "second result keeps claim index")
	_check_eq(
		_produce_summary(results[0]["produce"]),
		[[1, 50, 0]],
		"first claim produces within capacity"
	)
	_check_eq(
		_consume_summary(results[0]["consume"]),
		[[2, 10, 0]],
		"first claim consumes available stock"
	)
	_check_eq(
		[int(results[0]["wage"]["paid"]), int(results[0]["wage"]["shortfall"])],
		[20, 0],
		"first claim pays wage"
	)
	_check_eq(
		_produce_summary(results[1]["produce"]),
		[[1, 50, 30]],
		"second claim overflows the filled storage"
	)
	_check_eq(
		_consume_summary(results[1]["consume"]),
		[[2, 40, 60]],
		"second claim reports unmet goods"
	)
	_check_eq(
		[int(results[1]["wage"]["paid"]), int(results[1]["wage"]["shortfall"])],
		[80, 20],
		"second claim reports wage shortfall"
	)
	_check_eq(ledger.get_cash(), 0, "batch drains cash exactly")
	_check_eq(
		_balance_summary(ledger.get_balance()),
		[[1, 100, 100], [2, 100, 0]],
		"batch leaves a deterministic balance"
	)

	var twin = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 0},
		{"id": 2, "capacity": 100, "initial": 50},
	], 100)
	var twin_results: Array = twin.settle_claims(claims)
	_check_eq(str(twin_results), str(results), "same claims give same results")
	_check_eq(
		str(twin.get_state()),
		str(ledger.get_state()),
		"same claims give same balance"
	)


func _test_mixed_scarcity() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 10, "initial": 10},
		{"id": 3, "capacity": 50, "initial": 0},
	], 5)
	var claim: Dictionary = {
		"produce": [{"resource_id": 1, "amount": 5}],
		"consume": [{"resource_id": 3, "amount": 10}],
		"wage": 20,
	}

	var results: Array = ledger.settle_claims([claim])
	_check_eq(results.size(), 1, "mixed batch yields one result")
	_check_eq(
		_produce_summary(results[0]["produce"]),
		[[1, 0, 5]],
		"full storage overflows in the mixed batch"
	)
	_check_eq(
		_consume_summary(results[0]["consume"]),
		[[3, 0, 10]],
		"missing stock is unmet in the mixed batch"
	)
	_check_eq(
		[int(results[0]["wage"]["paid"]), int(results[0]["wage"]["shortfall"])],
		[5, 15],
		"scarce cash reports shortfall in the mixed batch"
	)
	_check_eq(ledger.get_stock(1), 10, "full storage stays at capacity")
	_check_eq(ledger.get_stock(3), 0, "missing stock stays at zero")
	_check_eq(ledger.get_cash(), 0, "scarce cash stays at zero")


func _test_setup_rejects_without_change() -> void:
	var ledger = BusinessLedgerScript.new()
	_check(
		ledger.setup(
			[{"id": 1, "capacity": 10, "initial": 5}],
			50
		),
		"valid setup is accepted"
	)
	var before: String = str(ledger.get_state())

	var overflow: bool = ledger.setup(
		[{"id": 1, "capacity": 10, "initial": 11}],
		50
	)
	_check(not overflow, "initial over capacity is rejected")
	_check_eq(str(ledger.get_state()), before, "overflow setup keeps state")

	var negative_capacity: bool = ledger.setup(
		[{"id": 1, "capacity": -1, "initial": 0}],
		50
	)
	_check(not negative_capacity, "negative capacity is rejected")
	_check_eq(
		str(ledger.get_state()),
		before,
		"negative capacity keeps state"
	)

	var negative_initial: bool = ledger.setup(
		[{"id": 1, "capacity": 10, "initial": -1}],
		50
	)
	_check(not negative_initial, "negative initial is rejected")
	_check_eq(str(ledger.get_state()), before, "negative initial keeps state")

	var negative_id: bool = ledger.setup(
		[{"id": -1, "capacity": 10, "initial": 0}],
		50
	)
	_check(not negative_id, "negative id is rejected")
	_check_eq(str(ledger.get_state()), before, "negative id keeps state")

	var duplicate: bool = ledger.setup(
		[
			{"id": 1, "capacity": 10, "initial": 5},
			{"id": 1, "capacity": 10, "initial": 0},
		],
		50
	)
	_check(not duplicate, "duplicate id is rejected")
	_check_eq(str(ledger.get_state()), before, "duplicate id keeps state")

	var negative_cash: bool = ledger.setup([], -5)
	_check(not negative_cash, "negative cash is rejected")
	_check_eq(str(ledger.get_state()), before, "negative cash keeps state")

	_check_eq(ledger.get_stock(1), 5, "rejected setups keep stock")
	_check_eq(ledger.get_cash(), 50, "rejected setups keep cash")


func _test_save_load() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 30, "capacity": 100, "initial": 10},
		{"id": 10, "capacity": 50, "initial": 20},
		{"id": 20, "capacity": 80, "initial": 30},
	], 100)
	ledger.produce(30, 15)
	ledger.consume(20, 5)
	ledger.pay_wage(30)

	var state: Dictionary = ledger.get_state()
	_check_eq(state["version"], BusinessLedgerScript.VERSION, "state carries version")
	_check_eq(state["cash"], 70, "state keeps cash")
	_check_eq(
		state["resource_order"],
		[30, 10, 20],
		"state keeps resource order"
	)
	_check_eq(
		_balance_summary(ledger.get_balance()),
		[[30, 100, 25], [10, 50, 20], [20, 80, 25]],
		"balance keeps stocks and capacities"
	)

	var restored = BusinessLedgerScript.new()
	_check(restored.set_state(state), "state restore is accepted")
	_check_eq(str(restored.get_state()), str(state), "restored state round-trips")
	_check_eq(
		restored.get_resource_order(),
		[30, 10, 20],
		"restore keeps resource order"
	)
	_check_eq(restored.get_cash(), 70, "restore keeps cash")
	_check_eq(restored.get_stock(30), 25, "restore keeps stock")
	_check_eq(restored.get_capacity(30), 100, "restore keeps capacity")

	var original_continue: Dictionary = ledger.produce(30, 100)
	var restored_continue: Dictionary = restored.produce(30, 100)
	_check_eq(
		str(restored_continue),
		str(original_continue),
		"restore continues the same production"
	)
	_check_eq(
		str(restored.get_state()),
		str(ledger.get_state()),
		"restore continues the same state"
	)

	var rejected = state.duplicate(true)
	rejected["version"] = BusinessLedgerScript.VERSION + 1
	var snapshot: String = str(restored.get_state())
	_check(not restored.set_state(rejected), "wrong version is rejected")
	_check_eq(
		str(restored.get_state()),
		snapshot,
		"rejected restore keeps state"
	)


func _test_no_rng_clock_scheduler_side_state() -> void:
	var kernel = KernelScript.new(4242)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var tick_before: int = kernel.tick_index()
	var scheduled_before: int = kernel.scheduler().size()

	var ledger = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 20},
		{"id": 2, "capacity": 100, "initial": 20},
	], 80)
	ledger.settle_claims([
		{
			"produce": [{"resource_id": 1, "amount": 50}],
			"consume": [{"resource_id": 2, "amount": 30}],
			"wage": 40,
		},
		{
			"produce": [{"resource_id": 2, "amount": 50}],
			"consume": [{"resource_id": 1, "amount": 30}],
			"wage": 40,
		},
	])

	_check_eq(
		str(kernel.rng_streams().get_state()),
		rng_before,
		"ledger consumes no RNG"
	)
	_check_eq(kernel.tick_index(), tick_before, "ledger does not move the clock")
	_check_eq(
		kernel.scheduler().size(),
		scheduled_before,
		"ledger schedules no events"
	)

	var twin = BusinessLedgerScript.new([
		{"id": 1, "capacity": 100, "initial": 20},
		{"id": 2, "capacity": 100, "initial": 20},
	], 80)
	twin.settle_claims([
		{
			"produce": [{"resource_id": 1, "amount": 50}],
			"consume": [{"resource_id": 2, "amount": 30}],
			"wage": 40,
		},
		{
			"produce": [{"resource_id": 2, "amount": 50}],
			"consume": [{"resource_id": 1, "amount": 30}],
			"wage": 40,
		},
	])
	_check_eq(
		str(twin.get_state()),
		str(ledger.get_state()),
		"identical input gives identical state without side state"
	)


func _test_resource_order_is_not_dictionary_order() -> void:
	var ledger = BusinessLedgerScript.new([
		{"id": 30, "capacity": 100, "initial": 0},
		{"id": 10, "capacity": 100, "initial": 0},
		{"id": 20, "capacity": 100, "initial": 0},
	], 0)

	var balance: Dictionary = ledger.get_balance()
	var ids: Array = []
	for entry in balance["resources"]:
		ids.append(int(entry["id"]))
	_check_eq(ids, [30, 10, 20], "balance follows configuration order")
	_check(ids != [10, 20, 30], "balance is not sorted by id")
	_check_eq(
		ledger.get_state()["resource_order"],
		[30, 10, 20],
		"state keeps configuration order"
	)

	var results: Array = ledger.settle_claims([
		{
			"produce": [
				{"resource_id": 30, "amount": 1},
				{"resource_id": 10, "amount": 1},
				{"resource_id": 20, "amount": 1},
			],
			"consume": [
				{"resource_id": 20, "amount": 1},
				{"resource_id": 30, "amount": 1},
				{"resource_id": 10, "amount": 1},
			],
			"wage": 0,
		},
	])
	var produce_ids: Array = []
	for result in results[0]["produce"]:
		produce_ids.append(int(result["resource_id"]))
	var consume_ids: Array = []
	for result in results[0]["consume"]:
		consume_ids.append(int(result["resource_id"]))
	_check_eq(
		produce_ids,
		[30, 10, 20],
		"produce results keep provided order"
	)
	_check_eq(
		consume_ids,
		[20, 30, 10],
		"consume results keep provided order"
	)

	var restored = BusinessLedgerScript.new()
	restored.set_state(ledger.get_state())
	var restored_ids: Array = []
	for entry in restored.get_balance()["resources"]:
		restored_ids.append(int(entry["id"]))
	_check_eq(
		restored_ids,
		[30, 10, 20],
		"restored balance keeps configuration order"
	)
