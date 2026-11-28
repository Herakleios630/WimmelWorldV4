extends Node


const ModelScript = preload("res://src/decisions/activity_model.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_danger_overrides_all()
	_test_acute_hunger_beats_work_and_sleep()
	_test_acute_exhaustion_and_night_beat_work()
	_test_normal_hunger_does_not_interrupt_work()
	_test_work_offer_does_not_displace_acute_supply()
	_test_same_inputs_are_stable()
	_test_no_rng_consumption()
	_test_order_independence()
	_test_continuation_activities()

	if _failures.is_empty():
		print("V2_ACTIVITY_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ACTIVITY_TESTS_FAILED: " + failure)
		print("V2_ACTIVITY_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _decide(overrides: Dictionary) -> int:
	return ModelScript.new().decide(_inputs(overrides))


func _inputs(overrides: Dictionary) -> Dictionary:
	var inputs: Dictionary = {
		"danger": false,
		"hunger": 0,
		"energy": 100,
		"work_available": false,
		"night": false,
		"current_activity": ModelScript.ACTIVITY_IDLE,
	}
	for key in overrides:
		inputs[key] = overrides[key]
	return inputs


func _all_activities() -> Array:
	return [
		ModelScript.ACTIVITY_IDLE,
		ModelScript.ACTIVITY_WORK,
		ModelScript.ACTIVITY_SEEK_FOOD,
		ModelScript.ACTIVITY_EAT,
		ModelScript.ACTIVITY_SLEEP,
		ModelScript.ACTIVITY_TRAVEL,
		ModelScript.ACTIVITY_DANGER,
	]


func _test_danger_overrides_all() -> void:
	for activity in _all_activities():
		var result: int = _decide({
			"danger": true,
			"hunger": 100,
			"energy": 0,
			"work_available": true,
			"night": true,
			"current_activity": activity,
		})
		_check_eq(result, ModelScript.ACTIVITY_DANGER, "danger overrides activity %d" % activity)


func _test_acute_hunger_beats_work_and_sleep() -> void:
	_check_eq(
		_decide({
			"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		}),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"acute hunger beats work"
	)
	_check_eq(
		_decide({
			"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
			"energy": 0,
			"work_available": true,
			"night": true,
			"current_activity": ModelScript.ACTIVITY_SLEEP,
		}),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"acute hunger beats sleep"
	)
	_check_eq(
		_decide({"hunger": 100, "current_activity": ModelScript.ACTIVITY_IDLE}),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"maximum hunger seeks food"
	)


func _test_acute_exhaustion_and_night_beat_work() -> void:
	_check_eq(
		_decide({
			"energy": ModelScript.ENERGY_ACUTE_THRESHOLD,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		}),
		ModelScript.ACTIVITY_SLEEP,
		"acute exhaustion beats work"
	)
	_check_eq(
		_decide({
			"night": true,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		}),
		ModelScript.ACTIVITY_SLEEP,
		"night beats work"
	)
	_check_eq(
		_decide({
			"energy": ModelScript.ENERGY_ACUTE_THRESHOLD + 1,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		}),
		ModelScript.ACTIVITY_WORK,
		"energy above threshold keeps work"
	)


func _test_normal_hunger_does_not_interrupt_work() -> void:
	_check_eq(
		_decide({
			"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD - 1,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		}),
		ModelScript.ACTIVITY_WORK,
		"normal hunger keeps work"
	)
	_check_eq(
		_decide({
			"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD - 1,
			"energy": ModelScript.ENERGY_ACUTE_THRESHOLD + 1,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_IDLE,
		}),
		ModelScript.ACTIVITY_WORK,
		"work starts with normal hunger"
	)


func _test_work_offer_does_not_displace_acute_supply() -> void:
	_check_eq(
		_decide({
			"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
		}),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"work offer keeps active seek food"
	)
	_check_eq(
		_decide({
			"energy": ModelScript.ENERGY_ACUTE_THRESHOLD,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_SLEEP,
		}),
		ModelScript.ACTIVITY_SLEEP,
		"work offer keeps active sleep"
	)
	_check_eq(
		_decide({
			"night": true,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_SLEEP,
		}),
		ModelScript.ACTIVITY_SLEEP,
		"work offer does not end nightly sleep"
	)


func _test_same_inputs_are_stable() -> void:
	var scenarios: Array = [
		{
			"danger": true,
			"hunger": 100,
			"energy": 0,
			"work_available": true,
			"night": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"hunger": 100,
			"energy": 0,
			"work_available": true,
			"night": true,
			"current_activity": ModelScript.ACTIVITY_SLEEP,
		},
		{
			"energy": 10,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"night": true,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"hunger": 10,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_WORK,
		},
		{
			"hunger": 10,
			"current_activity": ModelScript.ACTIVITY_EAT,
		},
		{
			"current_activity": ModelScript.ACTIVITY_TRAVEL,
		},
		{
			"current_activity": ModelScript.ACTIVITY_IDLE,
		},
	]
	var model = ModelScript.new()
	for scenario in scenarios:
		var first: int = model.decide(scenario)
		var second: int = model.decide(scenario)
		_check_eq(second, first, "same inputs yield same activity")
		var continued: Dictionary = scenario.duplicate(true)
		continued["current_activity"] = first
		_check_eq(model.decide(continued), first, "activity is idempotent for unchanged inputs")


func _test_no_rng_consumption() -> void:
	var kernel = KernelScript.new(20261108)
	var before: Dictionary = kernel.get_snapshot()
	var model = ModelScript.new()
	for i in range(200):
		model.decide({
			"danger": i % 7 == 0,
			"hunger": i % 101,
			"energy": (i * 3) % 101,
			"work_available": i % 2 == 0,
			"night": i % 5 == 0,
			"current_activity": _all_activities()[i % _all_activities().size()],
		})
	var after: Dictionary = kernel.get_snapshot()
	_check_eq(str(after), str(before), "kernel state unchanged by decisions")
	_check_eq(kernel.tick_index(), 0, "kernel tick unchanged")
	_check_eq(kernel.scheduler().size(), 0, "kernel scheduler unchanged")


func _test_order_independence() -> void:
	var cases: Array = [
		{"danger": true, "hunger": 100, "energy": 0, "work_available": true},
		{"hunger": 100, "work_available": true, "current_activity": ModelScript.ACTIVITY_WORK},
		{"energy": 5, "work_available": true, "current_activity": ModelScript.ACTIVITY_WORK},
		{"night": true, "work_available": true, "current_activity": ModelScript.ACTIVITY_WORK},
		{"hunger": 10, "work_available": true, "current_activity": ModelScript.ACTIVITY_WORK},
		{"current_activity": ModelScript.ACTIVITY_EAT},
		{"current_activity": ModelScript.ACTIVITY_TRAVEL},
		{"current_activity": ModelScript.ACTIVITY_IDLE},
	]
	var snapshot: String = str(cases)

	var model_forward = ModelScript.new()
	var forward: Array = []
	for case in cases:
		forward.append(model_forward.decide(case))

	var model_backward = ModelScript.new()
	var backward: Array = []
	for i in range(cases.size() - 1, -1, -1):
		backward.append(model_backward.decide(cases[i]))
	backward.reverse()

	var model_interleaved = ModelScript.new()
	var interleaved: Array = []
	for i in range(cases.size()):
		model_interleaved.decide(cases[(i + 1) % cases.size()])
		interleaved.append(model_interleaved.decide(cases[i]))

	_check_eq(str(forward), str(backward), "reversed order yields same result per case")
	_check_eq(str(forward), str(interleaved), "interleaved order yields same result per case")
	_check_eq(str(cases), snapshot, "decision inputs are not mutated")


func _test_continuation_activities() -> void:
	_check_eq(
		_decide({
			"hunger": 10,
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_EAT,
		}),
		ModelScript.ACTIVITY_EAT,
		"eating continues despite work offer"
	)
	_check_eq(
		_decide({
			"work_available": true,
			"current_activity": ModelScript.ACTIVITY_TRAVEL,
		}),
		ModelScript.ACTIVITY_TRAVEL,
		"travel continues despite work offer"
	)
	_check_eq(
		_decide({
			"hunger": 100,
			"current_activity": ModelScript.ACTIVITY_EAT,
		}),
		ModelScript.ACTIVITY_SEEK_FOOD,
		"acute hunger interrupts eating"
	)
	_check_eq(
		_decide({
			"night": true,
			"current_activity": ModelScript.ACTIVITY_TRAVEL,
		}),
		ModelScript.ACTIVITY_SLEEP,
		"night interrupts travel"
	)
