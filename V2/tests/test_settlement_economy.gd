extends Node

## Unit tests for the external V2 `SettlementEconomy`.
##
## Covers production/wage over multiple delivery intervals, capacity and cash
## saturation, separated accounts with separated ledgers (no cross booking),
## consumption (sufficient/partial/empty), strictly sequential per-agent
## consumption, atomic rejection of invalid configs and unknown accounts, and
## deterministic repetition without RNG/clock side state.
##
## Every rate, capacity and amount is test-local. No M2/M3 or performance claim
## is made.

const SettlementEconomyScript = preload(
	"res://src/economy/settlement_economy.gd"
)
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_single_account_production_and_wage()
	_test_two_accounts_no_cross_booking()
	_test_consumption_scarcity()
	_test_consume_for_agents_exactly_once()
	_test_invalid_configs_are_atomic()
	_test_unknown_account_operations_are_atomic()
	_test_reconfigure_rollback()
	_test_no_rng_clock_and_determinism()
	_test_save_load()

	if _failures.is_empty():
		print("V2_SETTLEMENT_ECONOMY_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_SETTLEMENT_ECONOMY_TESTS_FAILED: " + failure)
		print("V2_SETTLEMENT_ECONOMY_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _account(
	id: int,
	resource_id: int,
	capacity: int,
	initial_stock: int,
	initial_cash: int,
	production_per_tick: int,
	wage_per_tick: int
) -> Dictionary:
	return {
		"id": id,
		"resource_id": resource_id,
		"capacity": capacity,
		"initial_stock": initial_stock,
		"initial_cash": initial_cash,
		"production_per_tick": production_per_tick,
		"wage_per_tick": wage_per_tick,
	}


func _economy(accounts: Array):
	return SettlementEconomyScript.new({"accounts": accounts})


func _test_single_account_production_and_wage() -> void:
	var economy = _economy([
		_account(1, 7, 100, 0, 50, 2, 3),
	])
	_check(economy.is_configured(), "single account configures")
	_check(
		economy.config_errors().is_empty(),
		"single account config has no errors"
	)
	_check(economy.ledger(1) != null, "single account owns a ledger")

	var first: Dictionary = economy.delivery_callback(10, 0, 10, 1)
	_check_eq(int(first["duration"]), 10, "delivery reports its duration")
	_check_eq(int(first["amount"]), 20, "delivery produces duration times rate")
	_check_eq(int(first["wage"]), 30, "delivery owes duration times wage rate")
	_check_eq(
		int(first["result"]["produce"][0]["accepted"]),
		20,
		"first delivery books production"
	)
	_check_eq(
		int(first["result"]["wage"]["paid"]),
		30,
		"first delivery pays its wage"
	)
	_check_eq(economy.stock(1, 7), 20, "stock rises by production")
	_check_eq(economy.cash(1), 20, "cash falls by the paid wage")

	var second: Dictionary = economy.delivery_callback(10, 10, 20, 1)
	_check_eq(economy.stock(1, 7), 40, "second delivery raises stock")
	_check_eq(
		int(second["result"]["wage"]["paid"]),
		20,
		"second wage pays up to available cash"
	)
	_check_eq(
		int(second["result"]["wage"]["shortfall"]),
		10,
		"second wage reports the cash shortfall"
	)
	_check_eq(economy.cash(1), 0, "cash stops at zero")

	var third: Dictionary = economy.delivery_callback(10, 20, 100, 1)
	_check_eq(
		int(third["result"]["produce"][0]["accepted"]),
		60,
		"production fills the remaining capacity"
	)
	_check_eq(
		int(third["result"]["produce"][0]["overflow"]),
		100,
		"production reports overflow above capacity"
	)
	_check_eq(
		int(third["result"]["wage"]["paid"]),
		0,
		"wage pays nothing from empty cash"
	)
	_check_eq(
		int(third["result"]["wage"]["shortfall"]),
		240,
		"wage reports the full shortfall"
	)
	_check_eq(economy.stock(1, 7), 100, "stock saturates at capacity")
	_check(economy.stock(1, 7) <= 100, "stock never exceeds capacity")
	_check_eq(economy.cash(1), 0, "cash never becomes negative")

	var before: String = str(economy.get_state())
	var zero: Dictionary = economy.delivery_callback(10, 5, 5, 1)
	_check(bool(zero.get("rejected", false)), "zero duration is rejected")
	var negative: Dictionary = economy.delivery_callback(10, 9, 4, 1)
	_check(
		bool(negative.get("rejected", false)),
		"negative duration is rejected"
	)
	_check_eq(
		str(economy.get_state()),
		before,
		"rejected deliveries change no state"
	)


func _test_two_accounts_no_cross_booking() -> void:
	var economy = _economy([
		_account(1, 1, 100, 0, 100, 1, 1),
		_account(2, 2, 100, 5, 200, 2, 1),
	])
	_check(economy.is_configured(), "two accounts configure")
	_check_eq(
		economy.accounts().size(),
		2,
		"economy exposes both account records"
	)
	_check(
		economy.ledger(1) != economy.ledger(2),
		"each account owns its own ledger"
	)

	economy.delivery_callback(10, 0, 10, 1)
	economy.delivery_callback(11, 0, 10, 2)

	_check_eq(economy.stock(1, 1), 10, "account one stocks its own resource")
	_check_eq(
		economy.stock(1, 2),
		-1,
		"account one ledger does not know the other resource"
	)
	_check_eq(economy.stock(2, 2), 25, "account two stocks initial plus produce")
	_check_eq(
		economy.stock(2, 1),
		-1,
		"account two ledger does not know the other resource"
	)
	_check_eq(economy.cash(1), 90, "account one cash is separate")
	_check_eq(economy.cash(2), 190, "account two cash is separate")

	economy.consume(2, 2, 5)
	_check_eq(economy.stock(2, 2), 20, "consumption touches only account two")
	_check_eq(economy.stock(1, 1), 10, "account one stock is unaffected")


func _test_consumption_scarcity() -> void:
	var economy = _economy([
		_account(1, 3, 100, 10, 0, 0, 0),
	])

	var enough: Dictionary = economy.consume(1, 3, 4)
	_check_eq(int(enough["accepted"]), 4, "sufficient consumption is met")
	_check_eq(int(enough["unmet"]), 0, "sufficient consumption is unmet-free")
	_check_eq(economy.stock(1, 3), 6, "sufficient consumption lowers stock")

	var partial: Dictionary = economy.consume(1, 3, 10)
	_check_eq(int(partial["accepted"]), 6, "partial consumption takes the rest")
	_check_eq(int(partial["unmet"]), 4, "partial consumption reports unmet")
	_check_eq(economy.stock(1, 3), 0, "partial consumption reaches zero")

	var empty: Dictionary = economy.consume(1, 3, 1)
	_check_eq(int(empty["accepted"]), 0, "empty stock accepts nothing")
	_check_eq(int(empty["unmet"]), 1, "empty stock reports unmet")
	_check_eq(economy.stock(1, 3), 0, "stock never becomes negative")

	var before: String = str(economy.get_state())
	var negative: Dictionary = economy.consume(1, 3, -1)
	_check(bool(negative.get("rejected", false)), "negative consume is rejected")
	_check_eq(str(economy.get_state()), before, "negative consume keeps state")

	var wrong_resource: Dictionary = economy.consume(1, 9, 1)
	_check(
		bool(wrong_resource.get("rejected", false)),
		"consume of a foreign resource is rejected"
	)
	_check_eq(
		str(economy.get_state()),
		before,
		"foreign resource consume keeps state"
	)


func _test_consume_for_agents_exactly_once() -> void:
	var economy = _economy([
		_account(1, 4, 100, 5, 0, 0, 0),
	])
	var result: Dictionary = economy.consume_for_agents(1, 4, 2, 4)
	_check_eq(int(result["agents_processed"]), 4, "each agent is processed once")
	_check_eq(int(result["requested"]), 8, "four agents request two units each")
	_check_eq(int(result["consumed"]), 5, "consumption stops at the stock")
	_check_eq(int(result["unmet"]), 3, "the rest is unmet")
	_check_eq(
		int(result["consumed"]),
		5,
		"consumption is not double counted"
	)
	_check_eq(int(result["agents_fully_served"]), 2, "two agents are fully served")
	_check_eq(int(result["agents_served"]), 3, "three agents receive something")
	_check_eq(int(result["agents_unserved"]), 1, "the last agent is unserved")
	_check_eq(economy.stock(1, 4), 0, "per-agent consumption empties the stock")

	var before: String = str(economy.get_state())
	var negative: Dictionary = economy.consume_for_agents(1, 4, -1, 3)
	_check(
		bool(negative.get("rejected", false)),
		"negative per-agent consumption is rejected"
	)
	_check_eq(
		str(economy.get_state()),
		before,
		"rejected per-agent consumption keeps state"
	)


func _test_invalid_configs_are_atomic() -> void:
	_expect_invalid("duplicate ids", [
		_account(1, 1, 10, 0, 0, 1, 1),
		_account(1, 2, 10, 0, 0, 1, 1),
	])
	_expect_invalid("zero id", [_account(0, 1, 10, 0, 0, 1, 1)])
	_expect_invalid("negative resource id", [_account(1, -1, 10, 0, 0, 1, 1)])
	_expect_invalid("negative capacity", [_account(1, 1, -1, 0, 0, 1, 1)])
	_expect_invalid("negative initial stock", [_account(1, 1, 10, -1, 0, 1, 1)])
	_expect_invalid(
		"initial stock over capacity",
		[_account(1, 1, 10, 11, 0, 1, 1)]
	)
	_expect_invalid("negative initial cash", [_account(1, 1, 10, 0, -1, 1, 1)])
	_expect_invalid(
		"negative production rate",
		[_account(1, 1, 10, 0, 0, -1, 1)]
	)
	_expect_invalid("negative wage rate", [_account(1, 1, 10, 0, 0, 1, -1)])

	var missing_field: Dictionary = _account(1, 1, 10, 0, 0, 1, 1)
	missing_field.erase("wage_per_tick")
	_expect_invalid("missing field", [missing_field])

	var non_int: Dictionary = _account(1, 1, 10, 0, 0, 1, 1)
	non_int["capacity"] = 10.0
	_expect_invalid("non-int field", [non_int])

	var fresh = SettlementEconomyScript.new({"accounts": []})
	_check(not fresh.is_configured(), "empty accounts are rejected")
	_check(
		not fresh.config_errors().is_empty(),
		"empty accounts report a config error"
	)
	_check(fresh.ledger(1) == null, "empty accounts create no ledger")

	var missing_accounts = SettlementEconomyScript.new({"other": 1})
	_check(not missing_accounts.is_configured(), "missing accounts is rejected")
	_check(
		not missing_accounts.config_errors().is_empty(),
		"missing accounts reports a config error"
	)


func _expect_invalid(label: String, accounts: Array) -> void:
	var economy = _economy(accounts)
	_check(not economy.is_configured(), "%s is rejected atomically" % label)
	_check(
		not economy.config_errors().is_empty(),
		"%s reports a config error" % label
	)
	_check(
		economy.accounts().is_empty(),
		"%s leaves no account record" % label
	)
	_check(economy.ledger(1) == null, "%s creates no ledger" % label)
	_check(economy.cash(1) == -1, "%s has no account cash" % label)
	_check(economy.stock(1, 1) == -1, "%s has no account stock" % label)


func _test_unknown_account_operations_are_atomic() -> void:
	var economy = _economy([
		_account(1, 1, 100, 0, 100, 1, 1),
	])
	var before: String = str(economy.get_state())

	var delivery: Dictionary = economy.delivery_callback(10, 0, 10, 99)
	_check(
		bool(delivery.get("rejected", false)),
		"delivery for an unknown account is rejected"
	)
	var direct: Dictionary = economy.consume(99, 1, 1)
	_check(
		bool(direct.get("rejected", false)),
		"consume on an unknown account is rejected"
	)
	var per_agent: Dictionary = economy.consume_for_agents(99, 1, 1, 1)
	_check(
		bool(per_agent.get("rejected", false)),
		"per-agent consume on an unknown account is rejected"
	)
	_check_eq(economy.cash(99), -1, "unknown account cash is -1")
	_check_eq(economy.stock(99, 1), -1, "unknown account stock is -1")
	_check(economy.ledger(99) == null, "unknown account has no ledger")
	_check_eq(
		str(economy.get_state()),
		before,
		"unknown account operations change no state"
	)


func _test_reconfigure_rollback() -> void:
	var economy = _economy([
		_account(1, 1, 100, 10, 100, 1, 1),
	])
	_check(economy.is_configured(), "rollback baseline configures")
	var before: String = str(economy.get_state())
	var accepted: bool = economy.configure({
		"accounts": [_account(1, 1, 100, 0, 0, -1, 1)],
	})
	_check(not accepted, "invalid reconfigure is rejected")
	_check(
		not economy.config_errors().is_empty(),
		"invalid reconfigure reports errors"
	)
	_check(
		economy.is_configured(),
		"invalid reconfigure keeps the previous economy"
	)
	_check_eq(
		str(economy.get_state()),
		before,
		"invalid reconfigure keeps the previous state"
	)


func _test_no_rng_clock_and_determinism() -> void:
	var kernel = KernelScript.new(777)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var tick_before: int = kernel.tick_index()
	var scheduled_before: int = kernel.scheduler().size()

	var first = _economy([
		_account(1, 1, 50, 5, 40, 2, 3),
		_account(2, 2, 30, 0, 20, 1, 1),
	])
	first.delivery_callback(10, 0, 10, 1)
	first.delivery_callback(11, 0, 5, 2)
	first.consume(1, 1, 7)
	first.consume_for_agents(1, 1, 1, 4)

	_check_eq(
		str(kernel.rng_streams().get_state()),
		rng_before,
		"the economy consumes no RNG"
	)
	_check_eq(
		kernel.tick_index(),
		tick_before,
		"the economy does not move the clock"
	)
	_check_eq(
		kernel.scheduler().size(),
		scheduled_before,
		"the economy schedules no events"
	)

	var second = _economy([
		_account(1, 1, 50, 5, 40, 2, 3),
		_account(2, 2, 30, 0, 20, 1, 1),
	])
	second.delivery_callback(10, 0, 10, 1)
	second.delivery_callback(11, 0, 5, 2)
	second.consume(1, 1, 7)
	second.consume_for_agents(1, 1, 1, 4)

	_check_eq(
		str(second.get_state()),
		str(first.get_state()),
		"identical operations yield identical state"
	)


func _test_save_load() -> void:
	var economy = _economy([
		_account(30, 3, 100, 10, 100, 2, 1),
		_account(10, 1, 50, 20, 50, 1, 2),
	])
	economy.delivery_callback(10, 0, 10, 30)
	economy.consume(10, 1, 5)

	var state: Dictionary = economy.get_state()
	_check_eq(
		int(state["version"]),
		SettlementEconomyScript.VERSION,
		"economy state carries its version"
	)
	_check_eq(
		economy.account_ids(),
		[30, 10],
		"account order follows configuration order"
	)

	var restored = SettlementEconomyScript.new()
	_check(restored.set_state(state), "economy state restore is accepted")
	_check_eq(
		str(restored.get_state()),
		str(state),
		"restored economy state round-trips"
	)
	_check_eq(restored.stock(30, 3), economy.stock(30, 3), "restore keeps stock")
	_check_eq(restored.cash(30), economy.cash(30), "restore keeps cash")

	var next_original: Dictionary = economy.delivery_callback(10, 10, 15, 30)
	var next_restored: Dictionary = restored.delivery_callback(10, 10, 15, 30)
	_check_eq(
		int(next_original["amount"]),
		int(next_restored["amount"]),
		"restore continues identical production"
	)
	_check_eq(
		str(restored.get_state()),
		str(economy.get_state()),
		"restore continues the same state"
	)

	var rejected: Dictionary = state.duplicate(true)
	rejected["version"] = SettlementEconomyScript.VERSION + 1
	var snapshot: String = str(restored.get_state())
	_check(
		not restored.set_state(rejected),
		"wrong economy state version is rejected"
	)
	_check_eq(
		str(restored.get_state()),
		snapshot,
		"rejected economy restore keeps state"
	)
