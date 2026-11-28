extends Node


const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const RuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")

const ACCOUNT_ID: int = 7
const RESOURCE_ID: int = 1

var _failures: Array[String] = []


func _ready() -> void:
	_test_full_horizon()
	_test_flush_before_event_books_once()

	if _failures.is_empty():
		print("V2_ACCOUNTING_INTEGRATION_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ACCOUNTING_INTEGRATION_TESTS_FAILED: " + failure)
		print("V2_ACCOUNTING_INTEGRATION_TESTS_FAILED")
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
		{"id": RESOURCE_ID, "capacity": 1000, "initial": 0},
	], 1000)


## Local test-only mapping: one produced unit and one wage unit per tick of the
## contribution interval. This rate exists only inside this test.
func _make_callback(ledger, log: Array) -> Callable:
	return func(id, start, end, account_id):
		log.append([account_id, id, start, end])
		var duration: int = end - start
		ledger.settle_claims([
			{
				"produce": [{"resource_id": RESOURCE_ID, "amount": duration}],
				"consume": [],
				"wage": duration,
			},
		])


func _event_kinds(kernel) -> Array:
	var kinds: Array = []
	for event in kernel.scheduler().get_state()["events"]:
		kinds.append(String(event["kind"]))
	return kinds


func _event_times(kernel) -> Array:
	var times: Array = []
	for event in kernel.scheduler().get_state()["events"]:
		times.append(int(event["time"]))
	return times


func _test_full_horizon() -> void:
	var kernel = KernelScript.new(2024)
	var runtime = RuntimeScript.new(kernel)
	var ledger = _new_ledger()
	var account = WorkAccountScript.new()
	_check(account.enter(10, 0), "participant 10 enters at 0")
	_check(account.enter(20, 0), "participant 20 enters at 0")
	var log: Array = []
	var callback: Callable = _make_callback(ledger, log)
	var rng_before: String = str(kernel.rng_streams().get_state())

	_check(
		runtime.register_account(ACCOUNT_ID, account, callback),
		"account 7 registers"
	)
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		30,
		"first term scheduled at 30"
	)
	_check_eq(
		_event_kinds(kernel),
		["accounting_term"],
		"registration schedules only the term event"
	)

	runtime.advance_to(30)
	_check_eq(
		log,
		[[ACCOUNT_ID, 10, 0, 30], [ACCOUNT_ID, 20, 0, 30]],
		"term 30 delivers contributions in ground order"
	)
	_check_eq(ledger.get_stock(RESOURCE_ID), 60, "term 30 ledger stock")
	_check_eq(ledger.get_cash(), 940, "term 30 ledger cash")
	_check_eq(runtime.delivery_count(), 2, "term 30 delivery count")
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		60,
		"term 30 schedules term 60"
	)

	runtime.advance_to(45)
	_check(account.exit(20, 45), "participant 20 exits at 45")
	runtime.advance_to(60)
	_check_eq(
		log,
		[
			[ACCOUNT_ID, 10, 0, 30],
			[ACCOUNT_ID, 20, 0, 30],
			[ACCOUNT_ID, 20, 30, 45],
			[ACCOUNT_ID, 10, 30, 60],
		],
		"term 60 delivers pending 20 before active 10"
	)
	var term60_ids: Array = [int(log[2][1]), int(log[3][1])]
	_check_eq(term60_ids, [20, 10], "term 60 order is not id order")
	_check_eq(ledger.get_stock(RESOURCE_ID), 105, "term 60 ledger stock")
	_check_eq(ledger.get_cash(), 895, "term 60 ledger cash")
	_check_eq(runtime.delivery_count(), 4, "term 60 delivery count")
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		90,
		"term 60 schedules term 90"
	)

	runtime.advance_to(75)
	_check(account.exit(10, 75), "participant 10 exits at 75")
	runtime.advance_to(90)
	_check_eq(
		log,
		[
			[ACCOUNT_ID, 10, 0, 30],
			[ACCOUNT_ID, 20, 0, 30],
			[ACCOUNT_ID, 20, 30, 45],
			[ACCOUNT_ID, 10, 30, 60],
			[ACCOUNT_ID, 10, 60, 75],
		],
		"term 90 delivers the final pending interval"
	)
	_check_eq(log.size(), 5, "five contributions in total")
	_check_eq(runtime.delivery_count(), 5, "five deliveries in total")
	_check_eq(ledger.get_stock(RESOURCE_ID), 120, "final ledger stock")
	_check_eq(ledger.get_cash(), 880, "final ledger cash")
	_check_eq(
		account.get_pending_contributions(),
		[],
		"no pending contribution remains"
	)
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		120,
		"term 90 schedules term 120"
	)
	_check_eq(kernel.scheduler().size(), 1, "one planned term event stays")
	_check_eq(_event_times(kernel), [120], "planned event is term 120")
	_check_eq(
		ledger.get_resource_order(),
		[RESOURCE_ID],
		"ledger resource order is unchanged"
	)

	var deliveries_before: int = runtime.delivery_count()
	var log_before: int = log.size()
	var ledger_before: String = str(ledger.get_state())
	runtime.advance_to(90)
	_check_eq(
		runtime.delivery_count(),
		deliveries_before,
		"repeated advance books no delivery"
	)
	_check_eq(log.size(), log_before, "repeated advance triggers no callback")
	_check_eq(
		str(ledger.get_state()),
		ledger_before,
		"repeated advance leaves the ledger unchanged"
	)

	_check_eq(
		str(kernel.rng_streams().get_state()),
		rng_before,
		"integration consumes no RNG"
	)
	_check_eq(kernel.tick_index(), 90, "clock advances only through the kernel")
	_check_eq(
		_event_kinds(kernel),
		["accounting_term"],
		"only planned term events remain scheduled"
	)


func _test_flush_before_event_books_once() -> void:
	var kernel = KernelScript.new(99)
	var runtime = RuntimeScript.new(kernel)
	var ledger = _new_ledger()
	var account = WorkAccountScript.new()
	_check(account.enter(10, 0), "flush case participant 10 enters at 0")
	var log: Array = []
	var callback: Callable = _make_callback(ledger, log)

	_check(
		runtime.register_account(ACCOUNT_ID, account, callback),
		"flush case account 7 registers"
	)

	var flushed: Array = runtime.flush_until(ACCOUNT_ID, 30)
	_check_eq(
		flushed.size(),
		1,
		"flush materializes exactly one interval"
	)
	_check_eq(
		[int(flushed[0]["id"]), int(flushed[0]["start"]), int(flushed[0]["end"])],
		[10, 0, 30],
		"flush interval is 10 [0,30]"
	)
	_check_eq(
		log,
		[[ACCOUNT_ID, 10, 0, 30]],
		"flush invokes the callback once"
	)
	_check_eq(runtime.delivery_count(), 1, "flush records one delivery")
	_check_eq(ledger.get_stock(RESOURCE_ID), 30, "flush books stock once")
	_check_eq(ledger.get_cash(), 970, "flush pays wage once")
	_check_eq(kernel.scheduler().size(), 1, "flush schedules no extra event")
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		30,
		"term event is still planned at 30"
	)

	runtime.advance_to(30)
	_check_eq(
		log,
		[[ACCOUNT_ID, 10, 0, 30]],
		"term event invokes no second callback"
	)
	_check_eq(
		runtime.delivery_count(),
		1,
		"term event does not double book the flushed interval"
	)
	_check_eq(ledger.get_stock(RESOURCE_ID), 30, "ledger stock stays booked once")
	_check_eq(ledger.get_cash(), 970, "ledger cash stays booked once")
	_check_eq(kernel.scheduler().size(), 1, "term event keeps one planned event")
	_check_eq(
		runtime.scheduled_term(ACCOUNT_ID),
		60,
		"term event schedules the next term"
	)
