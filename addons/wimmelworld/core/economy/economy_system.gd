class_name WWEconomySystem
extends WWSystem

## Village economy.
##
## Money is a closed loop with a treasury:
## - beings start with STARTING_BEING_MONEY
## - the treasury starts with STARTING_TREASURY
## - wages flow from the treasury to workers
## - market sales and taxes flow from beings to the treasury
## - the treasury may mint a limited amount per day when it cannot pay wages
##
## Prices adjust daily from the money supply per capita. Minting therefore
## creates inflation, while taxes drain hoarded money back to the treasury.

const STARTING_BEING_MONEY := 8
const STARTING_TREASURY := 50
const BASE_FOOD_PRICE := 2
const WAGE_PER_HOUR := 1
const TAX_PER_DAY := 1
const MINT_LIMIT_PER_DAY := 10
const TARGET_MONEY_PER_CAPITA := 10.0
const PRICE_SMOOTHING := 0.1

## Weak reference to avoid a RefCounted cycle (BeingSystem owns the economy).
var _being_system_ref: WeakRef
var treasury: int = STARTING_TREASURY
var price_index: float = 1.0
var food_price: int = BASE_FOOD_PRICE
var minted_today: int = 0
var food_shortage: float = 0.0
var sales_today: int = 0
var taxes_today: int = 0
var wages_today: int = 0

var _last_day: int = -1

const EVENT_DAY := &"economy_day"


func _init(p_being_system) -> void:
	_being_system_ref = weakref(p_being_system)


func on_start(world: WWWorldSim) -> void:
	_last_day = world.clock.get_day()
	world.schedule_event(
		(world.clock.get_day() + 1) * WWClock.SECONDS_PER_DAY, EVENT_DAY, {}
	)


func handled_event_kinds() -> Array:
	return [EVENT_DAY]


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	if event["kind"] != EVENT_DAY:
		return
	_on_new_day()
	_last_day = world.clock.get_day()
	world.schedule_event(world.clock.tick_index + WWClock.SECONDS_PER_DAY, EVENT_DAY, {})


func tick(world: WWWorldSim) -> void:
	var day := world.clock.get_day()
	if _last_day < 0:
		_last_day = day
		return
	if day != _last_day:
		_last_day = day
		_on_new_day()


func _on_new_day() -> void:
	minted_today = 0
	sales_today = 0
	wages_today = 0
	collect_taxes()
	update_prices()


func starting_money() -> int:
	return STARTING_BEING_MONEY


## Pays a wage from the treasury. If the treasury is short, it may mint up to
## the daily mint limit; otherwise the wage is paid partially.
func pay_wage(being: WWBeing, amount: int = 1) -> void:
	if amount <= 0:
		return

	var paid := mini(amount, treasury)
	if paid < amount and minted_today < MINT_LIMIT_PER_DAY:
		var mint := mini(amount - paid, MINT_LIMIT_PER_DAY - minted_today)
		if mint > 0:
			treasury += mint
			minted_today += mint
			paid += mint

	if paid <= 0:
		return

	treasury -= paid
	being.money += paid
	wages_today += paid


## Market income (a transfer from a being to the treasury).
func receive_payment(amount: int) -> void:
	if amount <= 0:
		return
	treasury += amount
	sales_today += amount


func collect_taxes() -> void:
	var total := 0
	for being in _beings():
		var due := mini(TAX_PER_DAY, being.money)
		if due > 0:
			being.money -= due
			total += due
	treasury += total
	taxes_today = total


func update_prices() -> void:
	var population := maxi(1, _beings().size())
	var target := float(population) * TARGET_MONEY_PER_CAPITA
	var ratio := clampf(float(money_supply()) / maxf(1.0, target), 0.25, 5.0)
	var food_need := maxi(1, population * 2)
	food_shortage = clampf(
		1.0 - float(_market_food_supply()) / float(food_need), 0.0, 1.0
	)
	price_index = clampf(
		price_index * (1.0 - PRICE_SMOOTHING) + ratio * PRICE_SMOOTHING,
		0.5,
		4.0
	)
	price_index = clampf(price_index * (1.0 + food_shortage * 0.35), 0.5, 4.0)
	food_price = maxi(1, int(round(BASE_FOOD_PRICE * price_index)))


func _market_food_supply() -> int:
	var system = _being_system_ref.get_ref()
	if system == null or system.map == null:
		return 0
	var total := 0
	for building in system.map.buildings:
		if building.type == &"market":
			total += building.get_stock(WWGoods.FOOD)
	return total


func money_supply() -> int:
	return treasury + total_being_money()


func total_being_money() -> int:
	var total := 0
	for being in _beings():
		total += being.money
	return total


func _beings() -> Array:
	var system = _being_system_ref.get_ref()
	if system == null:
		return []
	return system.beings


func get_state() -> Dictionary:
	return {
		"treasury": treasury,
		"price_index": price_index,
		"food_price": food_price,
		"minted_today": minted_today,
		"food_shortage": food_shortage,
		"sales_today": sales_today,
		"taxes_today": taxes_today,
		"wages_today": wages_today,
		"last_day": _last_day,
	}


func set_state(state: Dictionary) -> void:
	treasury = int(state.get("treasury", STARTING_TREASURY))
	price_index = float(state.get("price_index", 1.0))
	food_price = int(state.get("food_price", BASE_FOOD_PRICE))
	minted_today = int(state.get("minted_today", 0))
	food_shortage = float(state.get("food_shortage", 0.0))
	sales_today = int(state.get("sales_today", 0))
	taxes_today = int(state.get("taxes_today", 0))
	wages_today = int(state.get("wages_today", 0))
	_last_day = int(state.get("last_day", -1))
