extends Node

const AccountScript = preload("res://addons/wimmelworld/core/economy/wood_work_account.gd")

const SEED := 823
const WORKERS := 100
const BUSINESSES := 2
const WINDOW := 600

func _ready() -> void:
	var accounts := []
	for business in BUSINESSES:
		accounts.append(AccountScript.new(business))
	for i in WORKERS:
		var account = accounts[i % BUSINESSES]
		account.enter(i + 1, 0)
	var started := Time.get_ticks_usec()
	var terms := 0
	var contributions := 0
	for term in range(AccountScript.TERM_TICKS, WINDOW + 1, AccountScript.TERM_TICKS):
		for account in accounts:
			var due: Array = account.materialize(term)
			terms += 1
			for entry in due:
				contributions += entry["intervals"].size()
	var elapsed := Time.get_ticks_usec() - started
	print("WW13_ACCOUNT_REF seed=", SEED, " workers=", WORKERS, " businesses=", BUSINESSES, " window=", WINDOW, " terms=", terms, " contributions=", contributions, " wall_us=", elapsed)
	get_tree().quit()