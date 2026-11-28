extends Node

## V2-801 technical 1k/10k agent profiles.
##
## This is a technical load measurement only, not an M2 or M3 acceptance run and
## not a general performance claim. Both profiles use identical logic; only the
## population differs. No RNG is consumed, no world/UI/camera logic is involved
## and no kernel, agent or accounting semantics are changed.
##
## Fixed deterministic load per profile:
## - seed = SEED_BASE + population
## - AgentStateStore + AgentRuntime, one agent term per agent at
##   AGENT_TERM_OFFSET + (id % AGENT_TERM_SPAN), i.e. ticks 10..59
## - each agent gets a deterministic position, hunger and energy value
## - WorkAccount with every agent entered at tick 0
## - one AccountingRuntime account with one callback; the callback books one
##   produced unit and one wage unit per tick of a contribution interval
##   (benchmark-local mapping, never used by production code)
## - one BusinessLedger resource with sufficient capacity and sufficient cash
## - one fixed resource (RESOURCE_ID), initial stock 0
##
## Time budget: TOTAL_TICKS = 60 ticks. The first WARMUP_TICKS = 5 ticks are not
## measured; the remaining 55 ticks are the measured window. This differs from
## the illustrative "45 measured ticks" in the task note and is documented here
## explicitly, because 60 total ticks with 5 warm-up ticks leaves 55 measured
## ticks. Each tick is measured separately with advance_ticks(1).
##
## Accounting terms are every 30 ticks (30 and 60), so each agent contributes
## twice: [0,30) and [30,60). Expected contributions = population * 2, expected
## stock = population * 2 * 30, expected cash = INITIAL_CASH - stock. The
## accounting term event at 90 stays scheduled, so scheduler_remaining is 1.
##
## Percentiles use nearest-rank on the sorted measured per-tick samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).

const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentRuntimeScript = preload("res://src/agents/agent_runtime.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const AccountingRuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const SEED_BASE: int = 20260808
const POPULATIONS = [1000, 10000]

const TOTAL_TICKS: int = 60
const WARMUP_TICKS: int = 5
const ACCOUNTING_TERMS: int = 2
const TERM_TICKS: int = 30

const AGENT_TERM_OFFSET: int = 10
const AGENT_TERM_SPAN: int = 50
const WORK_ACTIVITY_CODE: int = 1

const ACCOUNT_ID: int = 1
const RESOURCE_ID: int = 1
const CAPACITY: int = 10000000
const INITIAL_STOCK: int = 0
const INITIAL_CASH: int = 10000000

## Benchmark-local mapping only: one unit per tick of a contribution interval.
const UNITS_PER_TICK: int = 1

const POSITION_COLUMNS: int = 128
const POSITION_COLUMN_SHIFT: int = 7

var _failures: Array[String] = []


func _ready() -> void:
	print((
		"V2_PROFILES_BENCH percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1 "
		+ "total_ticks=%d warmup_ticks=%d measured_ticks=%d "
		+ "terms=%d,%d contributions_per_agent=%d"
	) % [
			TOTAL_TICKS,
			WARMUP_TICKS,
			TOTAL_TICKS - WARMUP_TICKS,
			TERM_TICKS,
			TERM_TICKS * ACCOUNTING_TERMS,
			ACCOUNTING_TERMS,
		]
	)
	for population in POPULATIONS:
		_run_profile(int(population))
	if _failures.is_empty():
		print("V2_PROFILES_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_PROFILES_BENCH_FAILED: " + failure)
		print("V2_PROFILES_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _claim(amount: int) -> Dictionary:
	return {
		"produce": [{"resource_id": RESOURCE_ID, "amount": amount}],
		"consume": [],
		"wage": amount,
	}


func _label(population: int) -> String:
	if population % 1000 == 0:
		return "%dk" % (population / 1000)
	return str(population)


func _expected_position(index: int) -> Vector2:
	return Vector2(
		float(index % POSITION_COLUMNS),
		float(index >> POSITION_COLUMN_SHIFT)
	)


func _run_profile(population: int) -> Dictionary:
	var label: String = _label(population)
	var seed: int = SEED_BASE + population

	var setup_started: int = Time.get_ticks_usec()
	var kernel = KernelScript.new(seed)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var store = StoreScript.new()
	var agent_runtime = AgentRuntimeScript.new(kernel, store)
	var account = WorkAccountScript.new()
	var ledger = BusinessLedgerScript.new([
		{"id": RESOURCE_ID, "capacity": CAPACITY, "initial": INITIAL_STOCK},
	], INITIAL_CASH)
	var accounting_runtime = AccountingRuntimeScript.new(kernel)
	var bookings: Array = [0]
	var callback: Callable = func(_id, start, end, _account_id):
		var duration: int = int(end) - int(start)
		ledger.settle_claims([_claim(duration * UNITS_PER_TICK)])
		bookings[0] += 1

	for index in range(population):
		var id: int = agent_runtime.create_agent()
		store.set_position(id, _expected_position(index))
		store.set_hunger(id, float(index % 100))
		store.set_energy(id, float(100 - (index % 100)))
		if not account.enter(id, 0):
			_failures.append("%s: agent %d enters account at 0" % [label, id])
		var term_time: int = AGENT_TERM_OFFSET + (id % AGENT_TERM_SPAN)
		if agent_runtime.set_deadline(id, term_time, WORK_ACTIVITY_CODE) < 0:
			_failures.append(
				"%s: agent %d gets a term at %d" % [label, id, term_time]
			)
	if not accounting_runtime.register_account(ACCOUNT_ID, account, callback):
		_failures.append("%s: account %d registers" % [label, ACCOUNT_ID])
	var setup_us: int = Time.get_ticks_usec() - setup_started

	var samples: Array = []
	var total_events: int = 0
	for tick in range(1, TOTAL_TICKS + 1):
		var started: int = Time.get_ticks_usec()
		var processed: int = kernel.advance_ticks(1)
		var elapsed: int = Time.get_ticks_usec() - started
		total_events += processed
		if tick > WARMUP_TICKS:
			samples.append(elapsed)

	var rng_after: String = str(kernel.rng_streams().get_state())
	var sorted_samples: Array = samples.duplicate()
	sorted_samples.sort()
	var total_us: int = 0
	for sample in samples:
		total_us += int(sample)
	var max_us: int = (
		int(sorted_samples[sorted_samples.size() - 1])
		if not sorted_samples.is_empty()
		else -1
	)

	var result: Dictionary = {
		"population": population,
		"seed": seed,
		"setup_us": setup_us,
		"measured_ticks": samples.size(),
		"total_us": total_us,
		"p50_us": _percentile(sorted_samples, 50),
		"p95_us": _percentile(sorted_samples, 95),
		"p99_us": _percentile(sorted_samples, 99),
		"max_us": max_us,
		"events": total_events,
		"agent_events": agent_runtime.processed_count(),
		"accounting_deliveries": accounting_runtime.delivery_count(),
		"contributions": int(bookings[0]),
		"scheduler_remaining": kernel.scheduler().size(),
		"stock": ledger.get_stock(RESOURCE_ID),
		"cash": ledger.get_cash(),
		"static_memory_bytes": int(OS.get_static_memory_usage()),
		"rng_before": rng_before,
		"rng_after": rng_after,
		"store": store,
		"agent_runtime": agent_runtime,
		"ledger": ledger,
	}
	_report(label, result)
	_verify(label, result)
	return result


func _percentile(sorted_samples: Array, percentile: int) -> int:
	var count: int = sorted_samples.size()
	if count == 0:
		return -1
	var rank: int = int(ceil(float(percentile) * float(count) / 100.0))
	if rank < 1:
		rank = 1
	elif rank > count:
		rank = count
	return int(sorted_samples[rank - 1])


func _report(label: String, result: Dictionary) -> void:
	print((
		"V2_PROFILES_BENCH profile=%s population=%d seed=%d setup_us=%d "
		+ "measured_ticks=%d total_us=%d p50_us=%d p95_us=%d p99_us=%d "
		+ "max_us=%d events=%d agent_events=%d accounting_deliveries=%d "
		+ "contributions=%d scheduler_remaining=%d stock=%d cash=%d "
		+ "static_memory_bytes=%d"
	) % [
			label,
			int(result["population"]),
			int(result["seed"]),
			int(result["setup_us"]),
			int(result["measured_ticks"]),
			int(result["total_us"]),
			int(result["p50_us"]),
			int(result["p95_us"]),
			int(result["p99_us"]),
			int(result["max_us"]),
			int(result["events"]),
			int(result["agent_events"]),
			int(result["accounting_deliveries"]),
			int(result["contributions"]),
			int(result["scheduler_remaining"]),
			int(result["stock"]),
			int(result["cash"]),
			int(result["static_memory_bytes"]),
		]
	)


func _verify(label: String, result: Dictionary) -> void:
	var population: int = int(result["population"])
	var store = result["store"]
	var agent_runtime = result["agent_runtime"]

	var expected_contributions: int = population * ACCOUNTING_TERMS
	var expected_stock: int = expected_contributions * TERM_TICKS
	var expected_cash: int = INITIAL_CASH - expected_stock
	var expected_events: int = population + ACCOUNTING_TERMS

	_check_eq(
		int(result["contributions"]),
		expected_contributions,
		"%s contributions" % label
	)
	_check_eq(
		int(result["accounting_deliveries"]),
		expected_contributions,
		"%s accounting deliveries" % label
	)
	_check_eq(int(result["stock"]), expected_stock, "%s stock" % label)
	_check_eq(int(result["cash"]), expected_cash, "%s cash" % label)
	_check_eq(int(result["events"]), expected_events, "%s events" % label)
	_check_eq(
		int(result["agent_events"]),
		population,
		"%s agent events" % label
	)
	_check_eq(
		int(result["scheduler_remaining"]),
		1,
		"%s scheduler remaining" % label
	)
	_check_eq(
		int(result["measured_ticks"]),
		TOTAL_TICKS - WARMUP_TICKS,
		"%s measured ticks" % label
	)
	_check_eq(
		agent_runtime.processed_count(),
		population,
		"%s processed agent log size" % label
	)

	var p50: int = int(result["p50_us"])
	var p95: int = int(result["p95_us"])
	var p99: int = int(result["p99_us"])
	_check(p50 >= 0, "%s p50 present" % label)
	_check(p95 >= 0, "%s p95 present" % label)
	_check(p99 >= 0, "%s p99 present" % label)
	_check(
		p50 <= p95 and p95 <= p99,
		"%s percentiles ordered" % label
	)

	_check(
		str(result["rng_after"]) == str(result["rng_before"]),
		"%s benchmark does not consume kernel RNG" % label
	)

	var log: Array = agent_runtime.get_processed_log()
	var seen_ids: Dictionary = {}
	var duplicate_ids: int = 0
	var time_mismatches: int = 0
	for entry in log:
		var id: int = int(entry["id"])
		var time: int = int(entry["time"])
		if seen_ids.has(id):
			duplicate_ids += 1
		seen_ids[id] = true
		if time != AGENT_TERM_OFFSET + (id % AGENT_TERM_SPAN):
			time_mismatches += 1
	_check_eq(duplicate_ids, 0, "%s no duplicate agent events" % label)
	_check_eq(time_mismatches, 0, "%s agent event times match terms" % label)
	_check_eq(
		seen_ids.size(),
		population,
		"%s every agent event processed once" % label
	)

	var activity_mismatches: int = 0
	var deadline_mismatches: int = 0
	var position_mismatches: int = 0
	var hunger_mismatches: int = 0
	var energy_mismatches: int = 0
	for index in range(population):
		var id: int = index + 1
		if store.get_activity(id) != WORK_ACTIVITY_CODE:
			activity_mismatches += 1
		if store.get_next_deadline(id) != -1:
			deadline_mismatches += 1
		if store.get_position(id) != _expected_position(index):
			position_mismatches += 1
		if store.get_hunger(id) != float(index % 100):
			hunger_mismatches += 1
		if store.get_energy(id) != float(100 - (index % 100)):
			energy_mismatches += 1
	_check_eq(
		activity_mismatches,
		0,
		"%s every agent reaches work activity" % label
	)
	_check_eq(
		deadline_mismatches,
		0,
		"%s every agent deadline is cleared" % label
	)
	_check_eq(position_mismatches, 0, "%s positions preserved" % label)
	_check_eq(hunger_mismatches, 0, "%s hunger preserved" % label)
	_check_eq(energy_mismatches, 0, "%s energy preserved" % label)
