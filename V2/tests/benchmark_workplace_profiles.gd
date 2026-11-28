extends Node

## V2 technical 1k/10k workplace profiles for `SettlementRuntime`.
##
## This is a technical load measurement only, not an M2 or M3 acceptance run and
## not a general performance claim. Both profiles use the identical runtime
## configuration for North+South from the V2 settlement data; only `agent_count`
## differs (1,000 vs 10,000).
##
## Fixed deterministic load per profile:
## - seed = SEED (same for both profiles)
## - North and South from `V2/data/settlements`, two settlements, two accounts,
##   one explicit workplace per settlement
## - explicit test-local config mirroring `test_workplace_settlement_runtime`:
##   decision interval, first-due span, ticks per tile, hunger/energy rates,
##   sleep recovery, max energy and start-need ranges
## - one `BusinessLedger` per account with a test-local mapping that books one
##   produced unit and one wage unit per tick of a delivered contribution
##   interval (never used by production code)
##
## Time budget: TOTAL_TICKS = 600 ticks. The first WARMUP_TICKS = 50 ticks are
## not measured; the remaining 550 ticks are the measured window. Each tick is
## measured separately via `runtime.advance_to(tick)`.
##
## Percentiles use nearest-rank on the sorted measured per-tick samples:
## rank = ceil(p/100 * n), index = clamp(rank - 1, 0, n - 1).
##
## No RNG, clock, UI or camera side state is introduced; the runtime only
## advances its planned events. The 1k profile is run a second time (not
## reported) to confirm reproducible domain values. No M2/M3 claim is made.

const SettlementRuntimeScript = preload("res://src/runtime/settlement_runtime.gd")
const SettlementCatalogScript = preload("res://src/data/settlement_catalog.gd")
const BusinessLedgerScript = preload("res://src/economy/business_ledger.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")

const NORTH_PATH: String = "res://data/settlements/north.json"
const SOUTH_PATH: String = "res://data/settlements/south.json"
const NORTH_ID: String = "north"
const SOUTH_ID: String = "south"

const SEED: int = 20261108
const POPULATIONS = [1000, 10000]

const WORLD_SIZE: int = 64
const TOTAL_TICKS: int = 600
const WARMUP_TICKS: int = 50

const DECISION_INTERVAL: int = 20
const ACCOUNTING_STAGGER_TICKS: int = 0
const AGENT_OFFSET_SPAN: int = 10
const FIRST_DUE_SPAN: int = 20
const TICKS_PER_TILE: int = 2
const HUNGER_RATE: float = 1.0
const ENERGY_RATE: float = 0.5
const SLEEP_RECOVERY: float = 50.0
const MAX_ENERGY: float = 100.0
const START_HUNGER_BASE: float = 60.0
const START_HUNGER_SPAN: int = 40
const START_ENERGY_BASE: float = 60.0
const START_ENERGY_SPAN: int = 40

const NORTH_ACCOUNT_ID: int = 1
const SOUTH_ACCOUNT_ID: int = 2
const NORTH_ACCOUNT_RESOURCE_ID: int = 1
const SOUTH_ACCOUNT_RESOURCE_ID: int = 2
const ACCOUNT_CAPACITY: int = 1000000
const ACCOUNT_CASH: int = 1000000
const UNITS_PER_TICK: int = 1

const NORTH_WORKPLACE_ID: String = "north_workplace"
const SOUTH_WORKPLACE_ID: String = "south_workplace"

const ACCOUNT_IDS = [NORTH_ACCOUNT_ID, SOUTH_ACCOUNT_ID]
const ACCOUNT_COUNT: int = 2
const MAX_REASONABLE_EVENTS: int = 50000000
const PROFILE_EVENTS: bool = false
const USE_TEST_LEDGER: bool = true

## Every kernel event kind the settlement/agent/accounting runtime may schedule.
const ALLOWED_SCHEDULER_KINDS: Array[String] = [
	"settlement_due",
	"settlement_due_batch",
	"settlement_arrival",
	"settlement_arrival_batch",
	"settlement_work_arrival",
	"settlement_work_arrival_batch",
	"agent_due",
	"agent_travel_position",
	"accounting_term",
	"accounting_delivery",
	"settlement_food_batch",
	"settlement_season_batch",
	"settlement_livestock_day",
	"external_wakeup",
]

var _failures: Array[String] = []
var _providers: Array = []
var _settlements: Array = []
var _accounts: Array = []
var _workplaces: Array = []
var _centers: Dictionary = {}
var _workplaces_by_settlement: Dictionary = {}


func _ready() -> void:
	print((
		"V2_WORKPLACE_PROFILES_BENCH "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM percentile=nearest-rank "
		+ "percentile_formula=ceil(p*n/100) index=rank-1 "
		+ "seed=%d total_ticks=%d warmup_ticks=%d measured_ticks=%d"
	) % [
			SEED,
			TOTAL_TICKS,
			WARMUP_TICKS,
			TOTAL_TICKS - WARMUP_TICKS,
		]
	)
	_load_settlements()
	var first_1k: Dictionary = _run_profile(1000, true)
	var profile_10k: Dictionary = _run_profile(10000, true)
	var repeat_1k: Dictionary = _run_profile(1000, false)
	_verify_reproducible(first_1k, repeat_1k)

	if _failures.is_empty():
		print("V2_WORKPLACE_PROFILES_BENCH_OK")
		get_tree().quit(0)
	else:
		for failure in _failures:
			printerr("V2_WORKPLACE_PROFILES_BENCH_FAILED: " + failure)
		print("V2_WORKPLACE_PROFILES_BENCH_FAILED")
		get_tree().quit(1)


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _check_eq(actual: Variant, expected: Variant, message: String) -> void:
	if str(actual) != str(expected):
		_failures.append(
			"%s (actual=%s expected=%s)" % [message, str(actual), str(expected)]
		)


func _load_settlements() -> void:
	var catalog = SettlementCatalogScript.new()
	_check(
		catalog.load_from_paths([NORTH_PATH, SOUTH_PATH]),
		"north and south settlement data load"
	)
	_check(catalog.is_valid(), "north and south settlement data are valid")
	var north: Dictionary = catalog.get_settlement(NORTH_ID)
	var south: Dictionary = catalog.get_settlement(SOUTH_ID)
	_check(not north.is_empty(), "north settlement exists in V2 data")
	_check(not south.is_empty(), "south settlement exists in V2 data")
	_centers[NORTH_ID] = _tile_from_value(north.get("center", []))
	_centers[SOUTH_ID] = _tile_from_value(south.get("center", []))
	_check_eq(
		_centers[NORTH_ID], Vector2i(12, 12), "north center comes from V2 data"
	)
	_check_eq(
		_centers[SOUTH_ID], Vector2i(20, 20), "south center comes from V2 data"
	)

	_providers = catalog.providers()
	_check_eq(_providers.size(), 2, "catalog declares one provider per settlement")

	_settlements = [
		{
			"id": NORTH_ID,
			"center": _centers[NORTH_ID],
			"account_id": NORTH_ACCOUNT_ID,
		},
		{
			"id": SOUTH_ID,
			"center": _centers[SOUTH_ID],
			"account_id": SOUTH_ACCOUNT_ID,
		},
	]
	_accounts = [
		{
			"id": NORTH_ACCOUNT_ID,
			"resource_id": NORTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
		{
			"id": SOUTH_ACCOUNT_ID,
			"resource_id": SOUTH_ACCOUNT_RESOURCE_ID,
			"capacity": ACCOUNT_CAPACITY,
			"cash": ACCOUNT_CASH,
		},
	]
	_workplaces = [
		{
			"id": NORTH_WORKPLACE_ID,
			"settlement_id": NORTH_ID,
			"tile": Vector2i(13, 12),
		},
		{
			"id": SOUTH_WORKPLACE_ID,
			"settlement_id": SOUTH_ID,
			"tile": Vector2i(19, 19),
		},
	]
	for raw in _workplaces:
		var record: Dictionary = raw
		var sid: String = String(record["settlement_id"])
		if not _workplaces_by_settlement.has(sid):
			_workplaces_by_settlement[sid] = []
		var bucket: Array = _workplaces_by_settlement[sid]
		bucket.append(record)
		_workplaces_by_settlement[sid] = bucket


func _label(population: int) -> String:
	if population % 1000 == 0:
		return "%dk" % (population / 1000)
	return str(population)


## Identical runtime config for both profiles except `agent_count`.
func _base_config(population: int) -> Dictionary:
	return {
		"seed": SEED,
		"agent_count": population,
		"world_size": WORLD_SIZE,
		"terrain_world": false,
		"total_ticks": TOTAL_TICKS,
		"settlements": _settlements.duplicate(true),
		"accounts": _accounts.duplicate(true),
		"providers": _providers.duplicate(true),
		"workplaces": _workplaces.duplicate(true),
		"delivery_callback": Callable(),
		"decision_interval": DECISION_INTERVAL,
		"first_due_span": FIRST_DUE_SPAN,
		"ticks_per_tile": TICKS_PER_TILE,
		"hunger_rate": HUNGER_RATE,
		"energy_rate": ENERGY_RATE,
		"sleep_recovery": SLEEP_RECOVERY,
		"max_energy": MAX_ENERGY,
		"start_hunger_base": START_HUNGER_BASE,
		"start_hunger_span": START_HUNGER_SPAN,
		"start_energy_base": START_ENERGY_BASE,
		"start_energy_span": START_ENERGY_SPAN,
		"accounting_stagger_ticks": ACCOUNTING_STAGGER_TICKS,
		"accounting_delivery_chunk_size": 0,
		"agent_offset_span": AGENT_OFFSET_SPAN,
	}


func _make_run(population: int) -> Dictionary:
	var ledgers: Dictionary = {
		NORTH_ACCOUNT_ID: BusinessLedgerScript.new([
			{
				"id": NORTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
		], ACCOUNT_CASH),
		SOUTH_ACCOUNT_ID: BusinessLedgerScript.new([
			{
				"id": SOUTH_ACCOUNT_RESOURCE_ID,
				"capacity": ACCOUNT_CAPACITY,
				"initial": 0,
			},
		], ACCOUNT_CASH),
	}
	var resource_by_account: Dictionary = {
		NORTH_ACCOUNT_ID: NORTH_ACCOUNT_RESOURCE_ID,
		SOUTH_ACCOUNT_ID: SOUTH_ACCOUNT_RESOURCE_ID,
	}
	var state: Dictionary = {
		"bookings": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"booked_ticks": {NORTH_ACCOUNT_ID: 0, SOUTH_ACCOUNT_ID: 0},
		"duplicate_bookings": 0,
		"keys": {},
		"failures": [],
	}
	var callback = func(id, start, end, account_id):
		var key: String = "%d|%d|%d|%d" % [account_id, id, start, end]
		var count: int = int(state["keys"].get(key, 0)) + 1
		state["keys"][key] = count
		if count > 1:
			state["duplicate_bookings"] = int(state["duplicate_bookings"]) + 1
		var duration: int = int(end) - int(start)
		if duration <= 0:
			state["failures"].append(
				"non-positive accounting contribution interval"
			)
			return
		if not ledgers.has(account_id):
			state["failures"].append("delivery for unknown account")
			return
		var resource_id: int = int(resource_by_account.get(account_id, -1))
		ledgers[account_id].settle_claims([
			{
				"produce": [
					{
						"resource_id": resource_id,
						"amount": duration * UNITS_PER_TICK,
					},
				],
				"consume": [],
				"wage": duration * UNITS_PER_TICK,
			},
		])
		state["bookings"][account_id] = int(
			state["bookings"][account_id]
		) + 1
		state["booked_ticks"][account_id] = int(
			state["booked_ticks"][account_id]
		) + duration
	var config: Dictionary = _base_config(population)
	if USE_TEST_LEDGER:
		config["delivery_callback"] = callback
	else:
		config["delivery_callback"] = Callable(self, "_noop_delivery")
	return {"config": config, "state": state, "ledgers": ledgers}


func _noop_delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass


func _run_profile(population: int, report: bool) -> Dictionary:
	var label: String = _label(population)
	var run: Dictionary = _make_run(population)
	var runtime = SettlementRuntimeScript.new()
	var setup_started: int = Time.get_ticks_usec()
	var configured: bool = runtime.configure(run["config"])
	var setup_us: int = Time.get_ticks_usec() - setup_started
	_check(configured, "%s runtime configuration succeeds" % label)
	_check(runtime.is_configured(), "%s runtime reports configured" % label)
	if not configured:
		return {}

	var rng_before: String = str(runtime.kernel().rng_streams().get_state())
	var samples: Array = []
	var slow_ticks: Array = []
	var total_events: int = 0
	if PROFILE_EVENTS:
		runtime.kernel().set_profile_enabled(true)
		runtime.kernel().reset_profile()
	for tick in range(1, TOTAL_TICKS + 1):
		var started: int = Time.get_ticks_usec()
		var processed: int = runtime.advance_to(tick)
		var elapsed: int = Time.get_ticks_usec() - started
		total_events += processed
		if tick > WARMUP_TICKS:
			samples.append(elapsed)
			if PROFILE_EVENTS and elapsed >= 5000:
				var kinds: Dictionary = runtime.kernel().profile_snapshot()["last_tick"]
				slow_ticks.append({"tick": tick, "us": elapsed, "kinds": kinds})
	var event_profile: Dictionary = {}
	if PROFILE_EVENTS:
		event_profile = runtime.kernel().profile_snapshot()
		runtime.kernel().set_profile_enabled(false)
		slow_ticks.sort_custom(func(a, b) -> bool: return int(a["us"]) > int(b["us"]))
		if slow_ticks.size() > 10:
			slow_ticks.resize(10)
	var rng_after: String = str(runtime.kernel().rng_streams().get_state())

	var scheduler_kinds: Dictionary = {}
	for ev in runtime.kernel().scheduler().get_state()["events"]:
		var kind: String = String(ev["kind"])
		scheduler_kinds[kind] = int(scheduler_kinds.get(kind, 0)) + 1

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

	var counters: Dictionary = runtime.counters()
	var account_counters: Dictionary = counters["accounts"]
	var state: Dictionary = run["state"]
	var bookings: Dictionary = {}
	var booked_ticks: Dictionary = {}
	var total_bookings: int = 0
	var total_booked_ticks: int = 0
	for aid in ACCOUNT_IDS:
		bookings[aid] = int(state["bookings"][aid])
		booked_ticks[aid] = int(state["booked_ticks"][aid])
		total_bookings += int(bookings[aid])
		total_booked_ticks += int(booked_ticks[aid])

	var result: Dictionary = {
		"label": label,
		"population": population,
		"seed": SEED,
		"setup_us": setup_us,
		"measured_ticks": samples.size(),
		"total_us": total_us,
		"p50_us": _percentile(sorted_samples, 50),
		"p95_us": _percentile(sorted_samples, 95),
		"p99_us": _percentile(sorted_samples, 99),
		"max_us": max_us,
		"events": int(counters["run_events"]),
		"advanced_events": total_events,
		"counters": counters,
		"account_counters": account_counters,
		"bookings": bookings,
		"booked_ticks": booked_ticks,
		"total_bookings": total_bookings,
		"total_booked_ticks": total_booked_ticks,
		"deliveries": runtime.accounting_runtime().delivery_count(),
		"scheduler_remaining": runtime.kernel().scheduler().size(),
		"scheduler_kinds": scheduler_kinds,
		"static_memory_bytes": int(OS.get_static_memory_usage()),
		"alive": runtime.store().count_alive(),
		"tick": runtime.kernel().tick_index(),
		"settlements": runtime.settlements().size(),
		"accounts": runtime.accounts().size(),
		"workplaces": runtime.workplaces().size(),
		"duplicate_bookings": int(state["duplicate_bookings"]),
		"callback_failures": state["failures"].duplicate(),
		"rng_before": rng_before,
		"rng_after": rng_after,
		"event_profile": event_profile,
		"slow_ticks": slow_ticks,
	}
	if report:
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
	var counters: Dictionary = result["counters"]
	print((
		"V2_WORKPLACE_PROFILES_BENCH_RAW profile=%s "
		+ "note=NOT_M2_M3_NOT_A_PERFORMANCE_CLAIM population=%d seed=%d "
		+ "setup_us=%d measured_ticks=%d total_us=%d p50_us=%d p95_us=%d "
		+ "p99_us=%d max_us=%d events=%d due_events=%d due_batches=%d "
		+ "arrival_events=%d "
		+ "provider_arrivals=%d work_travel_starts=%d work_arrivals=%d "
		+ "work_entries=%d work_exits=%d bookings=%d booked_ticks=%d "
		+ "deliveries=%d scheduler_remaining=%d static_memory_bytes=%d "
		+ "negative_needs=%d out_of_bounds=%d "
		+ "due_batch_max=%d arrival_batch_max=%d work_batch_max=%d "
		+ "stale_due=%d stale_arrival=%d stale_work=%d"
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
			int(counters["due_events"]),
			int(counters["due_batches"]),
			int(counters["arrival_events"]),
			int(counters["provider_arrivals"]),
			int(counters["work_travel_starts"]),
			int(counters["work_arrivals"]),
			int(counters["work_entries"]),
			int(counters["work_exits"]),
			int(result["total_bookings"]),
			int(result["total_booked_ticks"]),
			int(result["deliveries"]),
			int(result["scheduler_remaining"]),
			int(result["static_memory_bytes"]),
			int(counters["negative_needs"]),
			int(counters["out_of_bounds"]),
			int(counters["due_batch_max"]),
			int(counters["arrival_batch_max"]),
			int(counters["work_batch_max"]),
			int(counters["stale_due_entries"]),
			int(counters["stale_arrival_entries"]),
			int(counters["stale_work_entries"]),
		]
	)
	print((
		"V2_WORKPLACE_PROFILES_BENCH_KINDS profile=%s kinds=%s"
	) % [label, str(result["scheduler_kinds"])])
	if PROFILE_EVENTS:
		var event_profile: Dictionary = result["event_profile"]
		print((
			"V2_WORKPLACE_PROFILES_BENCH_EVENT_PROFILE profile=%s counts=%s us=%s"
		) % [
			label,
			str(event_profile.get("counts", {})),
			str(event_profile.get("us", {})),
		])
		for row in result["slow_ticks"]:
			print((
				"V2_WORKPLACE_PROFILES_BENCH_SLOW_TICK profile=%s tick=%d us=%d kinds=%s"
			) % [label, int(row["tick"]), int(row["us"]), str(row["kinds"])])


func _verify(label: String, result: Dictionary) -> void:
	if not USE_TEST_LEDGER:
		return
	var population: int = int(result["population"])
	var counters: Dictionary = result["counters"]
	var account_counters: Dictionary = result["account_counters"]
	var settlement_counters: Dictionary = counters["settlements"]

	_check_eq(int(result["tick"]), TOTAL_TICKS, "%s clock reaches horizon" % label)
	_check_eq(int(result["alive"]), population, "%s all agents stay alive" % label)
	_check_eq(int(result["settlements"]), 2, "%s two settlements" % label)
	_check_eq(int(result["accounts"]), ACCOUNT_COUNT, "%s two accounts" % label)
	_check_eq(int(result["workplaces"]), 2, "%s two workplaces" % label)
	_check_eq(
		int(result["measured_ticks"]),
		TOTAL_TICKS - WARMUP_TICKS,
		"%s measured ticks" % label
	)
	_check_eq(
		int(result["events"]),
		int(result["advanced_events"]),
		"%s event count equals advanced events" % label
	)
	_check(
		int(result["events"]) >= 0 and int(result["events"]) < MAX_REASONABLE_EVENTS,
		"%s event count stays bounded" % label
	)

	for sid in [NORTH_ID, SOUTH_ID]:
		var c: Dictionary = settlement_counters[sid]
		_check(
			int(c["work_travel_starts"]) > 0,
			"%s settlement %s starts work commutes" % [label, sid]
		)
		_check(
			int(c["work_arrivals"]) > 0,
			"%s settlement %s reaches its workplaces" % [label, sid]
		)
		_check(
			int(c["work_entries"]) > 0,
			"%s settlement %s enters work" % [label, sid]
		)
		_check(
			int(c["provider_arrivals"]) > 0,
			"%s settlement %s reaches its provider" % [label, sid]
		)
		_check_eq(
			int(c["negative_needs"]),
			0,
			"%s settlement %s negative_needs" % [label, sid]
		)
		_check_eq(
			int(c["out_of_bounds"]),
			0,
			"%s settlement %s out_of_bounds" % [label, sid]
		)

	_check_eq(
		int(counters["negative_needs"]),
		0,
		"%s negative_needs is zero" % label
	)
	_check_eq(
		int(counters["out_of_bounds"]),
		0,
		"%s out_of_bounds is zero" % label
	)
	_check(
		int(counters["work_travel_starts"]) >= int(counters["provider_arrivals"]),
		"%s work_travel_starts >= provider_arrivals" % label
	)
	_check(
		int(counters["work_entries"]) <= int(counters["work_arrivals"]),
		"%s work_entries <= work_arrivals" % label
	)

	for aid in ACCOUNT_IDS:
		var c: Dictionary = account_counters[aid]
		var bookings: int = int(result["bookings"][aid])
		var booked_ticks: int = int(result["booked_ticks"][aid])
		_check(bookings > 0, "%s account %d books contributions" % [label, aid])
		_check(booked_ticks > 0, "%s account %d books worked ticks" % [label, aid])
		_check(
			int(c["work_entries"]) > 0 and int(c["work_arrivals"]) > 0,
			"%s account %d is active" % [label, aid]
		)
		_check_eq(
			int(c["deliveries"]),
			bookings,
			"%s account %d delivery count equals callback count" % [label, aid]
		)
		_check_eq(
			int(c["delivered_ticks"]),
			booked_ticks,
			"%s account %d delivered ticks equal booked ticks" % [label, aid]
		)
		_check_eq(
			int(c["work_entries"]) - int(c["work_exits"]),
			int(c["active_count"]),
			"%s account %d entries minus exits equal active count" % [label, aid]
		)

	_check_eq(
		int(result["duplicate_bookings"]),
		0,
		"%s no contribution interval is booked twice" % label
	)
	_check(
		(result["callback_failures"] as Array).is_empty(),
		"%s callback reports no invalid interval" % label
	)
	_check_eq(
		int(result["deliveries"]),
		int(result["total_bookings"]),
		"%s total deliveries equal callback count" % label
	)

	_check_eq(
		str(result["rng_after"]),
		str(result["rng_before"]),
		"%s runtime consumes no RNG" % label
	)
	var unknown_kinds: Array = []
	for kind in (result["scheduler_kinds"] as Dictionary).keys():
		if not ALLOWED_SCHEDULER_KINDS.has(String(kind)):
			unknown_kinds.append(String(kind))
	_check(
		unknown_kinds.is_empty(),
		"%s scheduler holds only planned event kinds (unknown=%s)"
		% [label, str(unknown_kinds)]
	)
	_check(
		int(result["scheduler_remaining"]) >= 0
		and int(result["scheduler_remaining"]) <= 4 * population + ACCOUNT_COUNT + 8,
		"%s scheduler has no unbounded pending backlog" % label
	)

	var p50: int = int(result["p50_us"])
	var p95: int = int(result["p95_us"])
	var p99: int = int(result["p99_us"])
	var max_us: int = int(result["max_us"])
	_check(p50 >= 0, "%s p50 present" % label)
	_check(p95 >= 0, "%s p95 present" % label)
	_check(p99 >= 0, "%s p99 present" % label)
	_check(
		p50 <= p95 and p95 <= p99 and p99 <= max_us,
		"%s percentiles ordered" % label
	)


func _domain_signature(result: Dictionary) -> Dictionary:
	return {
		"population": int(result["population"]),
		"seed": int(result["seed"]),
		"tick": int(result["tick"]),
		"alive": int(result["alive"]),
		"counters": result["counters"],
		"bookings": result["bookings"],
		"booked_ticks": result["booked_ticks"],
		"total_bookings": int(result["total_bookings"]),
		"total_booked_ticks": int(result["total_booked_ticks"]),
		"deliveries": int(result["deliveries"]),
		"scheduler_remaining": int(result["scheduler_remaining"]),
		"duplicate_bookings": int(result["duplicate_bookings"]),
		"events": int(result["events"]),
	}


func _verify_reproducible(first: Dictionary, second: Dictionary) -> void:
	if first.is_empty() or second.is_empty():
		_check(false, "1k reproducibility runs are both configured")
		return
	_check_eq(
		_domain_signature(second),
		_domain_signature(first),
		"a second 1k run yields identical domain values"
	)


func _tile_from_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		return value
	if value is Array and value.size() == 2:
		return Vector2i(int(value[0]), int(value[1]))
	return Vector2i(-1, -1)
