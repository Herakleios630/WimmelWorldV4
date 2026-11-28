extends RefCounted

const ACTIVITY_IDLE: int = 0
const ACTIVITY_WORK: int = 1
const ACTIVITY_SEEK_FOOD: int = 2
const ACTIVITY_EAT: int = 3
const ACTIVITY_SLEEP: int = 4
const ACTIVITY_TRAVEL: int = 5
const ACTIVITY_DANGER: int = 6

const HUNGER_ACUTE_THRESHOLD: int = 75
const ENERGY_ACUTE_THRESHOLD: int = 20


func decide(inputs: Dictionary) -> int:
	var danger: bool = bool(inputs.get("danger", false))
	var hunger: int = int(inputs.get("hunger", 0))
	var energy: int = int(inputs.get("energy", 100))
	var work_available: bool = bool(inputs.get("work_available", false))
	var night: bool = bool(inputs.get("night", false))
	var current: int = int(inputs.get("current_activity", ACTIVITY_IDLE))

	if danger:
		return ACTIVITY_DANGER
	if hunger >= HUNGER_ACUTE_THRESHOLD:
		return ACTIVITY_SEEK_FOOD
	if energy <= ENERGY_ACUTE_THRESHOLD or night:
		return ACTIVITY_SLEEP
	if current == ACTIVITY_EAT or current == ACTIVITY_TRAVEL:
		return current
	if work_available:
		return ACTIVITY_WORK
	return ACTIVITY_IDLE


func is_acute_supply(activity: int) -> bool:
	return activity == ACTIVITY_SEEK_FOOD or activity == ACTIVITY_SLEEP
