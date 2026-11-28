extends Node


const ContextScript = preload("res://src/decisions/activity_context.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")

var _failures: Array[String] = []


func _ready() -> void:
	_test_resume_after_acute_supply()
	_test_resume_after_sleep()
	_test_danger_interrupts_and_resumes()
	_test_invalid_context_blocks_resume()
	_test_no_oscillation_loop()
	_test_no_resume_without_prior_work()
	_test_no_rng_scheduler_clock_mutation()
	_test_inputs_and_context_are_not_mutated()

	if _failures.is_empty():
		print("V2_ACTIVITY_CONTEXT_TESTS_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_ACTIVITY_CONTEXT_TESTS_FAILED: " + failure)
		print("V2_ACTIVITY_CONTEXT_TESTS_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append("%s (actual=%s expected=%s)" % [message, str(actual), str(expected)])


func _inputs(overrides: Dictionary = {}) -> Dictionary:
	var inputs: Dictionary = {
		"danger": false,
		"hunger": 0,
		"energy": 100,
		"work_available": true,
		"night": false,
		"current_activity": ModelScript.ACTIVITY_WORK,
		"target_id": 7,
		"building_id": 3,
		"job_id": 9,
	}
	for key in overrides:
		inputs[key] = overrides[key]
	return inputs


func _interrupt_work(overrides: Dictionary) -> Dictionary:
	return ContextScript.decide_with_context(_inputs(overrides), ContextScript.make_context())


func _test_resume_after_acute_supply() -> void:
	var hunger: int = ModelScript.HUNGER_ACUTE_THRESHOLD
	var interrupted: Dictionary = _interrupt_work({
		"hunger": hunger,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	_check_eq(interrupted["activity"], ModelScript.ACTIVITY_SEEK_FOOD, "acute hunger interrupts work")
	_check_eq(interrupted["resumed"], false, "acute supply is not a resume")
	_check_eq(
		interrupted["context"]["resume_activity"],
		ModelScript.ACTIVITY_WORK,
		"interruption records pending work"
	)

	var resumed: Dictionary = ContextScript.decide_with_context(
		_inputs({"current_activity": ModelScript.ACTIVITY_SEEK_FOOD}),
		interrupted["context"]
	)
	_check_eq(resumed["activity"], ModelScript.ACTIVITY_WORK, "work resumes after acute supply")
	_check_eq(resumed["resumed"], true, "valid work resume is reported")
	_check_eq(resumed["validity"], ContextScript.VALIDITY_VALID, "valid target/building/job")

	var exhaustion: Dictionary = _interrupt_work({
		"energy": ModelScript.ENERGY_ACUTE_THRESHOLD,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	_check_eq(exhaustion["activity"], ModelScript.ACTIVITY_SLEEP, "acute exhaustion interrupts work")
	_check_eq(
		ContextScript.decide_with_context(
			_inputs({"current_activity": ModelScript.ACTIVITY_SLEEP}),
			exhaustion["context"]
		)["activity"],
		ModelScript.ACTIVITY_WORK,
		"work resumes after acute exhaustion"
	)


func _test_resume_after_sleep() -> void:
	var interrupted: Dictionary = _interrupt_work({
		"night": true,
		"energy": ModelScript.ENERGY_ACUTE_THRESHOLD + 1,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	_check_eq(interrupted["activity"], ModelScript.ACTIVITY_SLEEP, "night interrupts work")

	var resumed: Dictionary = ContextScript.decide_with_context(
		_inputs({"current_activity": ModelScript.ACTIVITY_SLEEP}),
		interrupted["context"]
	)
	_check_eq(resumed["activity"], ModelScript.ACTIVITY_WORK, "work resumes after night")
	_check_eq(resumed["resumed"], true, "night resume is reported")


func _test_danger_interrupts_and_resumes() -> void:
	var interrupted: Dictionary = _interrupt_work({
		"danger": true,
		"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
		"night": true,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	_check_eq(interrupted["activity"], ModelScript.ACTIVITY_DANGER, "danger interrupts work")
	_check_eq(interrupted["resumed"], false, "danger is not a resume")

	var resumed: Dictionary = ContextScript.decide_with_context(
		_inputs({"current_activity": ModelScript.ACTIVITY_DANGER}),
		interrupted["context"]
	)
	_check_eq(resumed["activity"], ModelScript.ACTIVITY_WORK, "work resumes after danger")
	_check_eq(resumed["resumed"], true, "danger resume is reported")


func _test_invalid_context_blocks_resume() -> void:
	var interrupted: Dictionary = _interrupt_work({
		"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	var context: Dictionary = interrupted["context"]

	var target_miss: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
			"target_id": 8,
		}),
		context
	)
	_check_eq(target_miss["activity"], ModelScript.ACTIVITY_IDLE, "invalid target blocks work")
	_check_eq(target_miss["resumed"], false, "invalid target is not resumed")
	_check_eq(
		target_miss["validity"],
		ContextScript.VALIDITY_INVALID_TARGET,
		"invalid target is reported"
	)

	var building_miss: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
			"building_id": 4,
		}),
		context
	)
	_check_eq(building_miss["activity"], ModelScript.ACTIVITY_IDLE, "invalid building blocks work")
	_check_eq(
		building_miss["validity"],
		ContextScript.VALIDITY_INVALID_BUILDING,
		"invalid building is reported"
	)

	var job_miss: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
			"job_id": 10,
		}),
		context
	)
	_check_eq(job_miss["activity"], ModelScript.ACTIVITY_IDLE, "invalid job blocks work")
	_check_eq(
		job_miss["validity"],
		ContextScript.VALIDITY_INVALID_JOB,
		"invalid job is reported"
	)

	var explicit_false: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
			"target_valid": false,
			"building_valid": false,
			"job_valid": false,
		}),
		context
	)
	_check_eq(explicit_false["activity"], ModelScript.ACTIVITY_IDLE, "explicit invalid flags block work")
	_check_eq(explicit_false["resumed"], false, "explicit invalid flags do not resume")

	var explicit_true: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
			"target_valid": true,
			"building_valid": true,
			"job_valid": true,
		}),
		context
	)
	_check_eq(explicit_true["activity"], ModelScript.ACTIVITY_WORK, "explicit valid flags resume work")
	_check_eq(explicit_true["resumed"], true, "explicit valid flags are reported")


func _test_no_oscillation_loop() -> void:
	var interrupted: Dictionary = _interrupt_work({
		"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	var context: Dictionary = interrupted["context"]

	var valid_inputs: Dictionary = _inputs({"current_activity": ModelScript.ACTIVITY_SEEK_FOOD})
	var first_valid: Dictionary = ContextScript.decide_with_context(valid_inputs, context)
	var expected_context: String = str(first_valid["context"])
	for i in range(25):
		var result: Dictionary = ContextScript.decide_with_context(valid_inputs, first_valid["context"])
		_check_eq(result["activity"], ModelScript.ACTIVITY_WORK, "valid resume stays stable")
		_check_eq(result["resumed"], true, "valid resume remains reported")
		_check_eq(str(result["context"]), expected_context, "valid resume context stays stable")

	var invalid_inputs: Dictionary = _inputs({
		"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
		"work_available": false,
		"target_id": 8,
	})
	var first_invalid: Dictionary = ContextScript.decide_with_context(invalid_inputs, context)
	var expected_invalid_context: String = str(first_invalid["context"])
	for i in range(25):
		var result: Dictionary = ContextScript.decide_with_context(
			invalid_inputs, first_invalid["context"]
		)
		_check_eq(result["activity"], ModelScript.ACTIVITY_IDLE, "invalid resume stays idle")
		_check_eq(result["resumed"], false, "invalid resume never becomes valid")
		_check_eq(
			str(result["context"]), expected_invalid_context, "invalid resume context stays stable"
		)

	var acute_inputs: Dictionary = _inputs({
		"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	for i in range(25):
		var result: Dictionary = ContextScript.decide_with_context(acute_inputs, context)
		_check_eq(result["activity"], ModelScript.ACTIVITY_SEEK_FOOD, "acute condition stays acute")


func _test_no_resume_without_prior_work() -> void:
	var fresh: Dictionary = ContextScript.make_context()

	var idle: Dictionary = ContextScript.decide_with_context(
		_inputs({"current_activity": ModelScript.ACTIVITY_IDLE, "work_available": false}),
		fresh
	)
	_check_eq(idle["activity"], ModelScript.ACTIVITY_IDLE, "no work without offer or context")
	_check_eq(idle["resumed"], false, "fresh context cannot resume")

	var offered: Dictionary = ContextScript.decide_with_context(
		_inputs({"current_activity": ModelScript.ACTIVITY_IDLE, "work_available": true}),
		fresh
	)
	_check_eq(offered["activity"], ModelScript.ACTIVITY_WORK, "fresh work offer starts work")
	_check_eq(offered["resumed"], false, "fresh work offer is not a resume")
	_check_eq(offered["validity"], ContextScript.VALIDITY_NONE, "fresh context has no resume")

	var after_supply: Dictionary = ContextScript.decide_with_context(
		_inputs({
			"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
			"work_available": false,
		}),
		fresh
	)
	_check_eq(after_supply["activity"], ModelScript.ACTIVITY_IDLE, "no prior work means no resume")
	_check_eq(after_supply["resumed"], false, "supply without prior work is not a resume")


func _test_no_rng_scheduler_clock_mutation() -> void:
	var kernel = KernelScript.new(20261108)
	var before: Dictionary = kernel.get_snapshot()
	var context: Dictionary = ContextScript.make_context()

	for i in range(200):
		var inputs: Dictionary = _inputs({
			"danger": i % 11 == 0,
			"hunger": i % 101,
			"energy": (i * 3) % 101,
			"work_available": i % 2 == 0,
			"night": i % 5 == 0,
			"current_activity": ModelScript.ACTIVITY_WORK if i % 3 == 0 else ModelScript.ACTIVITY_IDLE,
			"target_id": 7 if i % 4 != 0 else 8,
		})
		var result: Dictionary = ContextScript.decide_with_context(inputs, context)
		context = result["context"]

	var after: Dictionary = kernel.get_snapshot()
	_check_eq(str(after), str(before), "kernel snapshot unchanged by context decisions")
	_check_eq(kernel.tick_index(), 0, "kernel tick unchanged")
	_check_eq(kernel.scheduler().size(), 0, "kernel scheduler unchanged")


func _test_inputs_and_context_are_not_mutated() -> void:
	var interrupted: Dictionary = _interrupt_work({
		"hunger": ModelScript.HUNGER_ACUTE_THRESHOLD,
		"current_activity": ModelScript.ACTIVITY_WORK,
	})
	var context: Dictionary = interrupted["context"]
	var inputs: Dictionary = _inputs({
		"current_activity": ModelScript.ACTIVITY_SEEK_FOOD,
		"target_id": 8,
	})
	var inputs_before: String = str(inputs)
	var context_before: String = str(context)
	ContextScript.decide_with_context(inputs, context)
	_check_eq(str(inputs), inputs_before, "decision inputs are not mutated")
	_check_eq(str(context), context_before, "passed context is not mutated")
