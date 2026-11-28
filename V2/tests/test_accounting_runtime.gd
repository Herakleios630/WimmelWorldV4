extends Node


const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const RuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_accounts_own_events()
	_test_batch_equivalence()
	_test_no_hidden_side_state()
	_test_no_callback_without_due_contributions()
	_test_flush_before_event_books_once()
	_test_custom_term_ticks()
	_test_staggered_horizon()

	if _failures.is_empty():
		print("V2_ACCOUNTING_RUNTIME_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ACCOUNTING_RUNTIME_TESTS_FAILED: " + failure)
		print("V2_ACCOUNTING_RUNTIME_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _summary(contributions: Array) -> Array:
	var out: Array = []
	for contribution in contributions:
		out.append([
			int(contribution["id"]),
			int(contribution["start"]),
			int(contribution["end"]),
		])
	return out


func _build_batch_runtime(log: Array):
	var kernel = KernelScript.new(4242)
	var runtime = RuntimeScript.new(kernel)
	var first = WorkAccountScript.new()
	first.enter(1, 0)
	first.enter(2, 0)
	first.exit(2, 20)
	var second = WorkAccountScript.new()
	second.enter(7, 5)
	second.enter(9, 10)
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	runtime.register_account(100, first, callback)
	runtime.register_account(200, second, callback)
	return runtime


func _test_accounts_own_events() -> void:
	var kernel = KernelScript.new(111)
	var runtime = RuntimeScript.new(kernel)
	var first = WorkAccountScript.new()
	first.enter(1, 0)
	var second = WorkAccountScript.new()
	second.enter(2, 0)
	var log: Array = []
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	runtime.register_account(10, first, callback)
	runtime.register_account(20, second, callback)

	_check_eq(kernel.scheduler().size(), 2, "one term event per account")
	_check_eq(runtime.scheduled_term(10), 30, "account 10 first term at 30")
	_check_eq(runtime.scheduled_term(20), 30, "account 20 first term at 30")
	var events: Array = kernel.scheduler().get_state()["events"]
	var account_ids: Array = []
	for event in events:
		account_ids.append(int(event["data"]["account_id"]))
	account_ids.sort()
	_check_eq(account_ids, [10, 20], "both accounts own their event")

	runtime.advance_to(30)
	_check_eq(
		log,
		[[10, 1, 0, 30], [20, 2, 0, 30]],
		"callbacks fire in account registration order"
	)
	_check_eq(runtime.delivery_count(), 2, "two deliveries recorded")
	_check_eq(kernel.scheduler().size(), 2, "each account scheduled its next term")
	_check_eq(runtime.scheduled_term(10), 60, "account 10 next term at 60")
	_check_eq(runtime.scheduled_term(20), 60, "account 20 next term at 60")


func _test_batch_equivalence() -> void:
	var single_log: Array = []
	var single = _build_batch_runtime(single_log)
	single.advance_to(120)

	var per_tick_log: Array = []
	var per_tick = _build_batch_runtime(per_tick_log)
	for i in range(120):
		per_tick.advance_ticks(1)

	var split_log: Array = []
	var split = _build_batch_runtime(split_log)
	split.advance_to(30)
	split.advance_to(75)
	split.advance_to(120)

	_check(single_log.size() > 0, "batch single delivers contributions")
	_check_eq(per_tick_log, single_log, "per-tick batch keeps contribution order")
	_check_eq(split_log, single_log, "split batch keeps contribution order")
	_check_eq(
		single.delivery_count(),
		per_tick.delivery_count(),
		"per-tick batch keeps delivery count"
	)
	_check_eq(
		single.delivery_count(),
		split.delivery_count(),
		"split batch keeps delivery count"
	)
	_check_eq(
		str(single.get_account(100).get_state()),
		str(per_tick.get_account(100).get_state()),
		"per-tick batch keeps first account state"
	)
	_check_eq(
		str(single.get_account(200).get_state()),
		str(split.get_account(200).get_state()),
		"split batch keeps second account state"
	)


func _test_no_hidden_side_state() -> void:
	var kernel = KernelScript.new(777)
	var rng_before: String = str(kernel.rng_streams().get_state())
	var runtime = RuntimeScript.new(kernel)
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	var log: Array = []
	runtime.register_account(1, account, func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	)

	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "registration consumes no RNG")
	_check_eq(kernel.tick_index(), 0, "registration does not move the clock")
	_check_eq(kernel.scheduler().size(), 1, "registration schedules only the term event")

	runtime.advance_to(90)
	_check_eq(str(kernel.rng_streams().get_state()), rng_before, "processing consumes no RNG")
	_check_eq(kernel.tick_index(), 90, "clock advances through the kernel")
	_check_eq(kernel.scheduler().size(), 1, "only one planned term stays scheduled")
	_check_eq(runtime.scheduled_term(1), 120, "next term follows the processed term")
	_check_eq(log.size(), 3, "three terms delivered up to 90")


func _test_no_callback_without_due_contributions() -> void:
	var kernel = KernelScript.new(1)
	var runtime = RuntimeScript.new(kernel)
	var account = WorkAccountScript.new()
	var log: Array = []
	runtime.register_account(1, account, func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	)

	_check(not runtime.due_check(1, 15), "no term due before 30")
	_check_eq(runtime.flush_until(1, 15), [], "flush before 30 returns nothing")
	runtime.advance_to(30)
	_check_eq(log, [], "no callback without active intervals")
	_check_eq(runtime.delivery_count(), 0, "no delivery without due contributions")
	_check_eq(account.get_last_term(), 30, "empty term still advances last term")

	account.enter(5, 40)
	_check(not runtime.due_check(1, 59), "no term due at 59")
	_check_eq(runtime.flush_until(1, 59), [], "flush at 59 returns nothing")
	runtime.advance_to(60)
	_check_eq(log, [[1, 5, 40, 60]], "callback fires for the first real interval")


func _test_flush_before_event_books_once() -> void:
	var kernel = KernelScript.new(99)
	var runtime = RuntimeScript.new(kernel)
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	var log: Array = []
	runtime.register_account(1, account, func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	)

	var flushed: Array = runtime.flush_until(1, 30)
	_check_eq(
		_summary(flushed),
		[[1, 0, 30]],
		"flush materializes the due interval"
	)
	_check_eq(runtime.delivery_count(), 1, "flush delivers once")
	_check_eq(log, [[1, 1, 0, 30]], "flush invokes the callback once")
	_check(not runtime.due_check(1, 30), "nothing left due after flush")
	_check_eq(kernel.scheduler().size(), 1, "flush schedules no extra event")

	runtime.advance_to(30)
	_check_eq(runtime.delivery_count(), 1, "term event does not book the flushed interval again")
	_check_eq(log.size(), 1, "term event invokes no duplicate callback")
	_check_eq(runtime.scheduled_term(1), 60, "term event schedules the next term")


func _test_staggered_horizon() -> void:
	var kernel = KernelScript.new(5151)
	var runtime = RuntimeScript.new(kernel)
	runtime.set_horizon(60)
	var account = WorkAccountScript.new()
	account.enter(1, 0)
	var log: Array = []
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	runtime.register_account(10, account, callback, 15)
	_check_eq(runtime.scheduled_term(10), 45, "staggered first event is offset")
	runtime.advance_to(60)
	_check_eq(
		log,
		[[10, 1, 0, 30], [10, 1, 30, 60]],
		"staggered horizon delivers both terms"
	)
	_check_eq(runtime.scheduled_term(10), -1, "no term is scheduled past the horizon")


func _test_custom_term_ticks() -> void:
	var kernel = KernelScript.new(5150)
	var runtime = RuntimeScript.new(kernel)
	var slow = WorkAccountScript.new(3600)
	slow.enter(1, 0)
	var fast = WorkAccountScript.new()
	fast.enter(2, 0)
	var log: Array = []
	var callback = func(id, start, end, account_id):
		log.append([account_id, id, start, end])
	runtime.register_account(10, slow, callback)
	runtime.register_account(20, fast, callback)

	_check_eq(
		runtime.scheduled_term(10),
		3600,
		"custom account plans its own first term"
	)
	_check_eq(
		runtime.scheduled_term(20),
		30,
		"default account keeps the 30-tick term"
	)

	runtime.advance_to(3600)
	var slow_deliveries: Array = []
	for entry in log:
		if int(entry[0]) == 10:
			slow_deliveries.append(entry)
	_check_eq(
		slow_deliveries,
		[[10, 1, 0, 3600]],
		"custom account validates and delivers only its own terms"
	)
	_check_eq(
		int(slow.get_last_term()),
		3600,
		"custom account advances to its term"
	)
	_check_eq(
		runtime.scheduled_term(10),
		7200,
		"custom account plans the next 3600-tick term"
	)
	_check_eq(
		runtime.scheduled_term(20),
		3630,
		"default account plans independently in 30-tick steps"
	)
