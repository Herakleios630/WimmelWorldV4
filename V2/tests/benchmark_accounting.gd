extends Node

## V2-405 technical accounting benchmark (old/new comparison).
##
## This is a technical accounting measurement only, not an M2 or M3 acceptance
## run. "old" is a local direct-settlement reference built from the same V2
## ledger; it is not a V1 import. "new" uses WorkAccount + AccountingRuntime +
## BusinessLedger driven by kernel term events.
##
## Identical load for both modes:
## - 100 participants active from tick 0, no exits
## - 22 accounting terms of 30 ticks (660 ticks total)
## - 2 warm-up terms, 20 measured terms
## - same benchmark-local duration -> amount/wage mapping (1 unit per tick)
## - same seed; neither mode consumes RNG
##
## Percentiles use nearest-rank on the sorted measured term samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).

const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const RuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const SEED: int = 20261108
const PARTICIPANTS: int = 100
const TOTAL_TERMS: int = 22
const WARMUP_TERMS: int = 2
const MEASURED_TERMS: int = TOTAL_TERMS - WARMUP_TERMS
const TERM_TICKS: int = 30
const ACCOUNT_ID: int = 1
const RESOURCE_ID: int = 1
const CAPACITY: int = 1000000
const INITIAL_STOCK: int = 0
const INITIAL_CASH: int = 1000000

## Benchmark-local mapping only: one produced unit and one wage unit per tick
## of a contribution interval. Production code never uses this rate.
const UNITS_PER_TICK: int = 1

var _failures: Array[String] = []


func _ready() -> void:
	print(
		"V2_ACCOUNTING_BENCH percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1"
	)
	var old_result: Dictionary = _run_old()
	var new_result: Dictionary = _run_new()
	_report("old", old_result)
	_report("new", new_result)
	_verify(old_result, new_result)

	if _failures.is_empty():
		print("V2_ACCOUNTING_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ACCOUNTING_BENCH_FAILED: " + failure)
		print("V2_ACCOUNTING_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _new_ledger():
	return BusinessLedgerScript.new([
		{"id": RESOURCE_ID, "capacity": CAPACITY, "initial": INITIAL_STOCK},
	], INITIAL_CASH)


func _claim(duration: int) -> Dictionary:
	var amount: int = duration * UNITS_PER_TICK
	return {
		"produce": [{"resource_id": RESOURCE_ID, "amount": amount}],
		"consume": [],
		"wage": amount,
	}


## Old reference: per 30-tick term book every active participant directly and
## in stable entry order, without kernel term events.
func _run_old() -> Dictionary:
	var ledger = _new_ledger()
	var participants: Array = []
	for id in range(PARTICIPANTS):
		participants.append(id)
	var samples: Array = []
	var contributions: int = 0
	for term in range(1, TOTAL_TERMS + 1):
		var started: int = Time.get_ticks_usec()
		for _id in participants:
			ledger.settle_claims([_claim(TERM_TICKS)])
			contributions += 1
		var elapsed: int = Time.get_ticks_usec() - started
		if term > WARMUP_TERMS:
			samples.append(elapsed)
	return _make_result(ledger, samples, contributions, 0)


## New: WorkAccount + AccountingRuntime + BusinessLedger driven by one kernel
## accounting-term event per 30 ticks.
func _run_new() -> Dictionary:
	var kernel = KernelScript.new(SEED)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var runtime = RuntimeScript.new(kernel)
	var ledger = _new_ledger()
	var account = WorkAccountScript.new()
	var callback: Callable = func(_id, start, end, _account_id):
		var duration: int = end - start
		ledger.settle_claims([_claim(duration)])
	for id in range(PARTICIPANTS):
		if not account.enter(id, 0):
			_failures.append("participant %d enters at 0" % id)
	if not runtime.register_account(ACCOUNT_ID, account, callback):
		_failures.append("account %d registers" % ACCOUNT_ID)
	var samples: Array = []
	var term_events: int = 0
	for term in range(1, TOTAL_TERMS + 1):
		var started: int = Time.get_ticks_usec()
		term_events += kernel.advance_to(term * TERM_TICKS)
		var elapsed: int = Time.get_ticks_usec() - started
		if term > WARMUP_TERMS:
			samples.append(elapsed)
	var rng_after: String = str(kernel.rng_streams().get_state())
	if rng_before != rng_after:
		_failures.append("new mode consumed kernel RNG")
	var contributions: int = runtime.delivery_count()
	return _make_result(ledger, samples, contributions, term_events)


func _make_result(
	ledger,
	samples: Array,
	contributions: int,
	term_events: int
) -> Dictionary:
	var sorted_samples: Array = samples.duplicate()
	sorted_samples.sort()
	return {
		"samples": sorted_samples,
		"contributions": contributions,
		"term_events": term_events,
		"stock": ledger.get_stock(RESOURCE_ID),
		"cash": ledger.get_cash(),
	}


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


func _report(mode: String, result: Dictionary) -> void:
	var samples: Array = result["samples"]
	var total_us: int = 0
	for sample in samples:
		total_us += int(sample)
	var max_us: int = int(samples[samples.size() - 1]) if not samples.is_empty() else -1
	print((
		"V2_ACCOUNTING_BENCH mode=%s seed=%d participants=%d total_terms=%d "
		+ "warmup_terms=%d measured_terms=%d total_us=%d p50_us=%d p95_us=%d "
		+ "p99_us=%d max_us=%d contributions=%d term_events=%d stock=%d cash=%d"
	) % [
			mode,
			SEED,
			PARTICIPANTS,
			TOTAL_TERMS,
			WARMUP_TERMS,
			MEASURED_TERMS,
			total_us,
			_percentile(samples, 50),
			_percentile(samples, 95),
			_percentile(samples, 99),
			max_us,
			int(result["contributions"]),
			int(result["term_events"]),
			int(result["stock"]),
			int(result["cash"]),
		]
	)


func _verify(old_result: Dictionary, new_result: Dictionary) -> void:
	var expected_contributions: int = PARTICIPANTS * TOTAL_TERMS
	var expected_stock: int = PARTICIPANTS * TERM_TICKS * TOTAL_TERMS
	var expected_cash: int = INITIAL_CASH - expected_stock

	_check_eq(
		int(old_result["contributions"]),
		expected_contributions,
		"old contributions"
	)
	_check_eq(
		int(new_result["contributions"]),
		expected_contributions,
		"new contributions"
	)
	_check_eq(int(old_result["stock"]), expected_stock, "old stock")
	_check_eq(int(new_result["stock"]), expected_stock, "new stock")
	_check_eq(int(old_result["cash"]), expected_cash, "old cash")
	_check_eq(int(new_result["cash"]), expected_cash, "new cash")
	_check_eq(
		int(old_result["contributions"]),
		int(new_result["contributions"]),
		"old and new contributions identical"
	)
	_check_eq(
		int(old_result["stock"]),
		int(new_result["stock"]),
		"old and new stock identical"
	)
	_check_eq(
		int(old_result["cash"]),
		int(new_result["cash"]),
		"old and new cash identical"
	)
	_check_eq(
		int(old_result["term_events"]),
		0,
		"old mode uses no kernel term events"
	)
	_check_eq(
		int(new_result["term_events"]),
		TOTAL_TERMS,
		"new mode processes one term event per term"
	)

	var old_samples: Array = old_result["samples"]
	var new_samples: Array = new_result["samples"]
	_check_eq(
		old_samples.size(),
		MEASURED_TERMS,
		"old measured sample count"
	)
	_check_eq(
		new_samples.size(),
		MEASURED_TERMS,
		"new measured sample count"
	)
	var old_p50: int = _percentile(old_samples, 50)
	var old_p95: int = _percentile(old_samples, 95)
	var old_p99: int = _percentile(old_samples, 99)
	var new_p50: int = _percentile(new_samples, 50)
	var new_p95: int = _percentile(new_samples, 95)
	var new_p99: int = _percentile(new_samples, 99)
	_check(old_p50 >= 0, "old p50 present")
	_check(old_p95 >= 0, "old p95 present")
	_check(old_p99 >= 0, "old p99 present")
	_check(new_p50 >= 0, "new p50 present")
	_check(new_p95 >= 0, "new p95 present")
	_check(new_p99 >= 0, "new p99 present")
	_check(old_p50 <= old_p95 and old_p95 <= old_p99, "old percentiles ordered")
	_check(new_p50 <= new_p95 and new_p95 <= new_p99, "new percentiles ordered")
