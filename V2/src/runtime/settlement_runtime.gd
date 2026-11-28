extends RefCounted

## Configurable, deterministic settlement runtime for V2.
##
## `SettlementRuntime` is the reusable V2 composition for settlement activity.
## It wires an injected configuration into `AgentSliceRuntime` (kernel, agent
## store, agent runtime, wake-up and accounting runtime), a `WorldMap`,
## `ActivityModel`, `ProviderSearch` and `WorkAccount`, creates agents and
## schedules their logical settlement deadlines.
##
## There are no hidden defaults: every rate, interval, amount, identifier,
## world size, starting need and the delivery callback must be supplied by the
## caller through the configuration dictionary. Validation is atomic. If any
## required field is missing or invalid, `configure`/`_init` returns false and
## no component is created.
##
## The runtime owns no production or wage mapping. Accounting contributions are
## delivered to the caller's `delivery_callback(id, start, end, account_id)`;
## what a materialized interval means is decided by the caller.
##
## Agent wakes are driven by actual need thresholds, arrivals, work transitions
## and accounting terms. Due appointments, provider arrivals and work arrivals
## are each grouped into exactly one batch kernel event per settlement and tick
## (`settlement_due_batch`, `settlement_arrival_batch`,
## `settlement_work_arrival_batch`); within a batch agents are processed in
## planned insertion order and each entry is validated by its per-agent token and
## pending time. An agent is never processed twice in the same tick. The runtime
## contains no RNG, clock, UI, camera or file I/O.
##
## Multi-settlement mode is enabled when the config contains `settlements` or
## `accounts`. It expects `settlements` (`{id, center, account_id}`), `accounts`
## (`{id, resource_id, capacity, cash}`) and `providers` (catalog-shaped records
## with `settlement_id`). Agents are assigned to settlements deterministically
## via `index % settlements.size()`, start at their settlement center and use
## their settlement's account. Every settlement must reference its own account,
## and each settlement's providers must share one `resource_id`; that resource is
## what the settlement's agents seek. All providers are passed to ProviderSearch,
## which still prefers the agent's home settlement. Without `settlements`/
## `accounts` the original single-settlement fields are unchanged.
##
## Workplaces are optional (`workplaces`: `{id, settlement_id, tile}` records).
## When present, every agent is deterministically bound to a workplace of its
## home settlement (`index % workplaces_in_settlement.size()`), starts at the
## settlement center and reaches work only through `start_travel_to`. The work
## account is entered on a separate work-arrival event, never during the
## commute, and is left on hunger, sleep and food travel. Without explicit
## `workplaces`, the settlement center is used as the workplace and the
## single-settlement behavior is preserved. Workplaces never introduce RNG,
## clock or file I/O, and all tiles come from the configuration.
##
## A workplace may carry an optional `job_id` (non-empty string). It is pure
## metadata: it is validated, bound to the agent through `job_for`, and exposed
## through `workplaces()`/`summary()`. It never selects work, changes the work
## policy or adds production/wage values. Workplaces without `job_id` keep the
## previous behavior exactly.
##
## An optional daily schedule can be declared with the five fields
## `ticks_per_day`, `night_start_tick`, `night_end_tick`, `work_start_tick` and
## `work_end_tick`. They must be supplied together; a partial declaration is
## rejected. Without them the runtime behaves exactly as before. In daily mode
## the current tick is reduced to a tick of day and `night` / `work_available`
## are derived from the half-open night and work windows and passed to
## `ActivityModel`. Work outside the work window is never started and an open
## work account is closed; the agent idles until the next work window or need
## threshold. A nightly sleep wakes at the next `night_end_tick` instead of a
## fixed interval. Need thresholds remain the primary wakes; the window edges
## are additional genuine appointments. No daily defaults, RNG, clock mutation
## or new event kinds are introduced.

const SliceRuntimeScript = preload("res://src/runtime/agent_slice_runtime.gd")
const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const ModelScript = preload("res://src/decisions/activity_model.gd")
const ProviderSearchScript = preload("res://src/decisions/provider_search.gd")
const WorkAccountScript = preload("res://src/economy/work_account.gd")
const WorldMapScript = preload("res://src/world/world_map.gd")
const TerrainWorldMapScript = preload("res://src/world/terrain_world_map.gd")
const SaveFileScript = preload("res://src/persistence/save_file.gd")
const FarmingRuntimeScript = preload("res://src/world/farming_runtime.gd")
const LivestockRuntimeScript = preload("res://src/world/livestock_runtime.gd")
const ResourceStateScript = preload("res://src/world/resource_state.gd")
const ResourceFieldScript = preload("res://src/world/procedural_resource_field.gd")
const SimClockScript = preload("res://src/kernel/sim_clock.gd")
const BalanceProfileScript = preload("res://src/kernel/balance_profile.gd")
const SimCalendarScript = preload("res://src/kernel/sim_calendar.gd")

const SAVE_VERSION: int = 1
const SAVE_KIND: String = "settlement_runtime"
const SEED_RESERVE_RATIO: float = BalanceProfileScript.SEED_RESERVE_RATIO
const DUE_KIND: String = "settlement_due"
const DUE_BATCH_KIND: String = "settlement_due_batch"
const SEASON_BATCH_KIND: String = "settlement_season_batch"
const FOOD_BATCH_KIND: String = "settlement_food_batch"
const LIVESTOCK_DAY_KIND: String = "settlement_livestock_day"
const ARRIVAL_KIND: String = "settlement_arrival"
const ARRIVAL_BATCH_KIND: String = "settlement_arrival_batch"
const WORK_ARRIVAL_KIND: String = "settlement_work_arrival"
const WORK_ARRIVAL_BATCH_KIND: String = "settlement_work_arrival_batch"

const REQUIRED_FIELDS: Array[String] = [
	"seed",
	"agent_count",
	"world_size",
	"total_ticks",
	"settlement_id",
	"settlement_center",
	"provider_resource_id",
	"provider_records",
	"account_id",
	"account_resource_id",
	"account_capacity",
	"account_cash",
	"delivery_callback",
	"decision_interval",
	"first_due_span",
	"ticks_per_tile",
	"hunger_rate",
	"energy_rate",
	"sleep_recovery",
	"max_energy",
	"start_hunger_base",
	"start_hunger_span",
	"start_energy_base",
	"start_energy_span",
]

const DAILY_FIELDS: Array[String] = [
	"ticks_per_day",
	"night_start_tick",
	"night_end_tick",
	"work_start_tick",
	"work_end_tick",
]

const MULTI_REQUIRED_FIELDS: Array[String] = [
	"seed",
	"agent_count",
	"world_size",
	"total_ticks",
	"settlements",
	"accounts",
	"providers",
	"delivery_callback",
	"decision_interval",
	"first_due_span",
	"ticks_per_tile",
	"hunger_rate",
	"energy_rate",
	"sleep_recovery",
	"max_energy",
	"start_hunger_base",
	"start_hunger_span",
	"start_energy_base",
	"start_energy_span",
]

var _configured: bool = false
var _config_error: String = ""
var _config: Dictionary = {}

var _kernel
var _store
var _slice
var _model
var _account
var _world
var _injected_world
var _world_content: Dictionary = {}
var _farming
var _livestock
var _resource_state

var _multi_mode: bool = false
var _settlements: Array = []
var _accounts: Array = []
var _providers: Array = []
var _settlement_ids: Array[String] = []
var _settlement_centers: Dictionary = {}
var _settlement_accounts: Dictionary = {}
var _settlement_resources: Dictionary = {}
var _account_instances: Dictionary = {}
var _agent_settlement: Dictionary = {}
var _agent_account: Dictionary = {}
var _settlement_counters: Dictionary = {}
var _account_counters: Dictionary = {}

var _workplace_mode: bool = false
var _explicit_workplaces: bool = false
var _workplaces: Array = []
var _workplaces_by_settlement: Dictionary = {}
var _agent_workplace: Dictionary = {}
var _at_work: Dictionary = {}
var _field_seed_stock: Dictionary = {}
var _field_grain_stock: Dictionary = {}
var _field_sow_count: int = 0
var _field_harvest_count: int = 0
var _field_seed_reserved: int = 0
var _household_food_per_agent_day: float = BalanceProfileScript.HOUSEHOLD_FOOD_PER_PERSON_DAY
var _food_next_day: int = 1
var _food_consumed: int = 0
var _food_shortage_events: int = 0
var _livestock_product_stock: Dictionary = {}
var _livestock_meat_stock: Dictionary = {}
var _livestock_feed_consumed: int = 0
var _livestock_produced: int = 0
var _livestock_shortages: int = 0
var _livestock_deaths: int = 0
var _livestock_births: int = 0
var _livestock_slaughtered: int = 0
var _livestock_cares: int = 0
var _livestock_next_day: int = 1
var _grain_ledger: Dictionary = {}
var _grain_history: Dictionary = {}
var _grain_ledger_year: int = 1
var _work_arrival_log: Dictionary = {}
var _work_entry_log: Dictionary = {}

var _daily_mode: bool = false
var _ticks_per_day: int = 0
var _night_start_tick: int = 0
var _night_end_tick: int = 0
var _work_start_tick: int = 0
var _work_end_tick: int = 0
var _sleep_wake_log: Dictionary = {}

var _accounting_term_ticks: int = WorkAccountScript.TERM_TICKS
var _accounting_stagger_ticks: int = 0

var _settlement_id: String = ""
var _provider_resource_id: String = ""
var _provider_records: Array = []
var _settlement_center: Vector2i = Vector2i.ZERO
var _account_id: int = 0
var _agent_count: int = 0
var _agent_offset_span: int = 10
var _agent_phase: Dictionary = {}
var _world_size: int = 0
var _total_ticks: int = 0
var _start_tick: int = 0
var _decision_interval: int = 0
var _first_due_span: int = 0
var _ticks_per_tile: int = 0
var _hunger_rate: float = 0.0
var _energy_rate: float = 0.0
var _sleep_recovery: float = 0.0
var _max_energy: float = 0.0

var _agent_ids: Array[int] = []
var _last_update: Dictionary = {}
var _due_token: Dictionary = {}
var _traveling: Dictionary = {}
var _travel_goal: Dictionary = {}
var _travel_provider_settlement: Dictionary = {}
var _pending_time: Dictionary = {}
var _next_token: int = 1
var _batch_entries: Dictionary = {}
var _batch_event_keys: Dictionary = {}
var _agent_batch_key: Dictionary = {}
var _arrival_entries: Dictionary = {}
var _arrival_event_keys: Dictionary = {}
var _agent_arrival_key: Dictionary = {}
var _work_arrival_entries: Dictionary = {}
var _work_arrival_event_keys: Dictionary = {}
var _agent_work_arrival_key: Dictionary = {}
var _processed_tick: Dictionary = {}

var _provider_arrivals: int = 0
var _hunger_resets: int = 0
var _work_entries: int = 0
var _work_exits: int = 0
var _work_arrivals: int = 0
var _work_travel_starts: int = 0
var _sleep_decisions: int = 0
var _seek_decisions: int = 0
var _work_decisions: int = 0
var _idle_decisions: int = 0
var _night_sleeps: int = 0
var _work_window_exits: int = 0
var _negative_needs_events: int = 0
var _out_of_bounds_events: int = 0
var _due_events_processed: int = 0
var _due_batches_processed: int = 0
var _due_batch_max: int = 0
var _stale_due_entries: int = 0
var _arrival_batch_max: int = 0
var _stale_arrival_entries: int = 0
var _work_batch_max: int = 0
var _stale_work_entries: int = 0
var _arrival_events_processed: int = 0
var _run_events: int = 0
var _season_events_processed: int = 0
var _next_season_day: int = 1


func _init(config: Dictionary = {}, injected_world = null) -> void:
	if not config.is_empty():
		configure(config, injected_world)


## Validates `config` and, only when every field is valid, builds the runtime.
## On any error the runtime stays unconfigured and no component is created.
func configure(config: Dictionary, injected_world = null) -> bool:
	_reset_fields()
	_injected_world = injected_world
	_config_error = ""
	var normalized: Dictionary = {}
	if not _normalize_config(config, normalized):
		return false
	if not _build(normalized):
		_reset_fields()
		return false
	_config = normalized
	_configured = true
	return true


func is_configured() -> bool:
	return _configured


func config_error() -> String:
	return _config_error


func config() -> Dictionary:
	return _config.duplicate(true)


func runtime():
	return _slice


func store():
	return _store


func kernel():
	return _kernel


func account():
	return _account


## Normalized settlement records in configuration order.
func settlements() -> Array:
	return _settlements.duplicate(true)


## Normalized account records in configuration order.
func accounts() -> Array:
	return _accounts.duplicate(true)


## Settlement id of `agent_id`, or an empty string for unknown agents.
func settlement_for(agent_id: int) -> String:
	return String(_agent_settlement.get(agent_id, ""))


## Account id of `agent_id`, or -1 for unknown agents.
func account_for(agent_id: int) -> int:
	return int(_agent_account.get(agent_id, -1))


## Normalized workplace records in configuration order. Records keep their
## optional `job_id` when the config declared one. Without an explicit
## `workplaces` config this contains one synthesized `{id, settlement_id, tile}`
## record per settlement whose `tile` is the settlement center.
func workplaces() -> Array:
	return _workplaces.duplicate(true)


## Workplace record bound to `agent_id`, or an empty dictionary for unknown
## agents.
func workplace_for(agent_id: int) -> Dictionary:
	var record: Variant = _agent_workplace.get(agent_id, {})
	if not (record is Dictionary):
		return {}
	return (record as Dictionary).duplicate(true)


## Job id carried by the agent's bound workplace, or an empty string for
## unknown agents and workplaces that declare no `job_id`. This is metadata
## only and never drives work selection.
func job_for(agent_id: int) -> String:
	var record: Variant = _agent_workplace.get(agent_id, {})
	if not (record is Dictionary):
		return ""
	return String((record as Dictionary).get("job_id", ""))


## True while the agent's work account is open, i.e. from the work arrival until
## the next hunger/sleep/food-travel interruption.
func is_at_work(id: int) -> bool:
	return bool(_at_work.get(id, false))


## Arrival ticks logged for `agent_id` in event order. Empty for unknown agents
## or agents that never reached a workplace.
func work_arrival_ticks(agent_id: int) -> Array[int]:
	return _ticks_of(_work_arrival_log, agent_id)


## Work-account entry ticks logged for `agent_id` in event order. Every entry
## tick is also a work-arrival tick.
func work_entry_ticks(agent_id: int) -> Array[int]:
	return _ticks_of(_work_entry_log, agent_id)


## True when the configuration declared an explicit daily schedule.
func is_daily_schedule() -> bool:
	return _daily_mode


## Normalized daily schedule, or an empty dictionary when none was configured.
func daily_schedule() -> Dictionary:
	if not _daily_mode:
		return {}
	return {
		"ticks_per_day": _ticks_per_day,
		"night_start_tick": _night_start_tick,
		"night_end_tick": _night_end_tick,
		"work_start_tick": _work_start_tick,
		"work_end_tick": _work_end_tick,
	}


## Tick-of-day values at which a nightly sleep wakes, in event order. Empty
## without a daily schedule or for agents that never slept at night.
func sleep_wake_ticks(agent_id: int) -> Array[int]:
	return _ticks_of(_sleep_wake_log, agent_id)


## Accounting term length used for every WorkAccount created by this runtime.
func absolute_day() -> int:
	return _absolute_day_at(_kernel.tick_index()) if _kernel != null else 0


func ticks_per_day() -> int:
	return _ticks_per_day if _ticks_per_day > 0 else SimClockScript.TICKS_PER_DAY


func accounting_term_ticks() -> int:
	return _accounting_term_ticks


func world():
	return _world


func farming():
	return _farming


func livestock():
	return _livestock


func livestock_product_stock() -> Dictionary:
	return _livestock_product_stock.duplicate(true)


func livestock_meat_stock() -> Dictionary:
	return _livestock_meat_stock.duplicate(true)


func resource_state():
	return _resource_state


func world_content() -> Dictionary:
	return _world_content.duplicate(true)


## Explicit farming bridge. Callers should invoke this from a batched seasonal
## event, not once per tick.
func advance_farming_to_absolute_day(absolute_day: int) -> Dictionary:
	if _farming == null:
		return {}
	return _farming.advance_to_absolute_day(absolute_day)


func sow_field(field_id: String, absolute_day: int) -> bool:
	return false if _farming == null else _farming.sow(field_id, absolute_day)


func harvest_field(field_id: String, absolute_day: int) -> Dictionary:
	if _farming == null:
		return {"ok": false, "reason": "no_farming", "grain": 0}
	return _farming.harvest(field_id, absolute_day)


func consume_resource(tile: Vector2i, amount: int) -> int:
	if _resource_state == null:
		return 0
	return _resource_state.consume(
		_world_size, _world_size, _seed_for_world(), tile, amount
	)


func advance_resources_hours(hours: float) -> int:
	if _resource_state == null:
		return 0
	return _resource_state.advance_hours(hours)


func _seed_for_world() -> int:
	return int(_config.get("seed", 0))


## Serializes config, world/slice state, agent batches, accounts and counters.
## The delivery callback is not serialized; pass it to `restore_state`.
func get_state() -> Dictionary:
	var serial_config: Dictionary = _config.duplicate(true)
	serial_config.erase("delivery_callback")
	return {
		"state_version": SAVE_VERSION,
		"config": serial_config,
		"slice": _slice.get_state(),
		"agent_ids": _agent_ids.duplicate(),
		"agent_settlement": _agent_settlement.duplicate(true),
		"agent_account": _agent_account.duplicate(true),
		"agent_workplace": _agent_workplace.duplicate(true),
		"at_work": _at_work.duplicate(true),
		"last_update": _last_update.duplicate(true),
		"due_token": _due_token.duplicate(true),
		"traveling": _traveling.duplicate(true),
		"travel_goal": _travel_goal.duplicate(true),
		"travel_provider_settlement": _travel_provider_settlement.duplicate(true),
		"pending_time": _pending_time.duplicate(true),
		"next_token": _next_token,
		"batch_entries": _batch_entries.duplicate(true),
		"batch_event_keys": _batch_event_keys.duplicate(true),
		"agent_batch_key": _agent_batch_key.duplicate(true),
		"arrival_entries": _arrival_entries.duplicate(true),
		"arrival_event_keys": _arrival_event_keys.duplicate(true),
		"agent_arrival_key": _agent_arrival_key.duplicate(true),
		"work_arrival_entries": _work_arrival_entries.duplicate(true),
		"work_arrival_event_keys": _work_arrival_event_keys.duplicate(true),
		"agent_work_arrival_key": _agent_work_arrival_key.duplicate(true),
		"processed_tick": _processed_tick.duplicate(true),
		"settlement_counters": _settlement_counters.duplicate(true),
		"account_counters": _account_counters.duplicate(true),
		"work_arrival_log": _work_arrival_log.duplicate(true),
		"work_entry_log": _work_entry_log.duplicate(true),
		"sleep_wake_log": _sleep_wake_log.duplicate(true),
		"provider_arrivals": _provider_arrivals,
		"hunger_resets": _hunger_resets,
		"work_entries": _work_entries,
		"work_exits": _work_exits,
		"work_arrivals": _work_arrivals,
		"work_travel_starts": _work_travel_starts,
		"sleep_decisions": _sleep_decisions,
		"seek_decisions": _seek_decisions,
		"work_decisions": _work_decisions,
		"idle_decisions": _idle_decisions,
		"night_sleeps": _night_sleeps,
		"work_window_exits": _work_window_exits,
		"negative_needs_events": _negative_needs_events,
		"out_of_bounds_events": _out_of_bounds_events,
		"due_events_processed": _due_events_processed,
		"due_batches_processed": _due_batches_processed,
		"due_batch_max": _due_batch_max,
		"stale_due_entries": _stale_due_entries,
		"arrival_batch_max": _arrival_batch_max,
		"stale_arrival_entries": _stale_arrival_entries,
		"work_batch_max": _work_batch_max,
		"stale_work_entries": _stale_work_entries,
		"arrival_events_processed": _arrival_events_processed,
		"run_events": _run_events,
		"season_events": _season_events_processed,
		"next_season_day": _next_season_day,
		"farming": _farming.get_state() if _farming != null else {},
		"livestock": _livestock.get_state() if _livestock != null else {},
		"resource_state": (
			_resource_state.get_state() if _resource_state != null else {}
		),
		"field_seed_stock": _field_seed_stock.duplicate(true),
		"field_grain_stock": _field_grain_stock.duplicate(true),
		"field_sow_count": _field_sow_count,
		"field_harvest_count": _field_harvest_count,
		"field_seed_reserved": _field_seed_reserved,
		"food_consumed": _food_consumed,
		"food_shortage_events": _food_shortage_events,
		"food_next_day": _food_next_day,
		"grain_ledger": _grain_ledger.duplicate(true),
		"grain_history": _grain_history.duplicate(true),
		"grain_ledger_year": _grain_ledger_year,
		"livestock_product_stock": _livestock_product_stock.duplicate(true),
		"livestock_meat_stock": _livestock_meat_stock.duplicate(true),
		"livestock_feed_consumed": _livestock_feed_consumed,
		"livestock_produced": _livestock_produced,
		"livestock_shortages": _livestock_shortages,
		"livestock_deaths": _livestock_deaths,
		"livestock_births": _livestock_births,
		"livestock_slaughtered": _livestock_slaughtered,
		"livestock_cares": _livestock_cares,
		"livestock_next_day": _livestock_next_day,
	}


## Restores a state from `get_state`. The caller supplies the non-serializable
## delivery callback again. Returns false and resets the runtime on invalid
## or inconsistent state.
func save_to_file(path: String) -> bool:
	return SaveFileScript.save_to_file(path, get_state(), SAVE_KIND)


func load_from_file(path: String, delivery_callback: Callable = Callable()) -> bool:
	var loaded: Dictionary = SaveFileScript.load_from_file(path, SAVE_KIND)
	if not bool(loaded.get("ok", false)):
		return false
	return restore_state(loaded["state"], delivery_callback)


func restore_state(state: Dictionary, delivery_callback: Callable = Callable()) -> bool:
	if int(state.get("state_version", -1)) != SAVE_VERSION:
		return false
	var config_value = state.get("config", null)
	var slice_value = state.get("slice", null)
	if not (config_value is Dictionary) or not (slice_value is Dictionary):
		return false
	var config: Dictionary = (config_value as Dictionary).duplicate(true)
	var callback: Callable = delivery_callback
	if not callback.is_valid():
		callback = Callable(self, "_noop_delivery")
	config["delivery_callback"] = callback
	if not configure(config):
		return false
	if not _slice.restore_state(slice_value):
		_reset_fields()
		return false

	# AccountingRuntime.set_state replaces account instances. Rebind the
	# SettlementRuntime references and reattach callbacks.
	var accounting = _slice.accounting_runtime()
	for raw_aid in _account_instances.keys():
		var aid: int = int(raw_aid)
		var instance = accounting.get_account(aid)
		if instance == null:
			_reset_fields()
			return false
		_account_instances[aid] = instance
		if callback.is_valid():
			accounting.add_callback(aid, callback)
	_account = _account_instances.get(_account_id, null)
	var farming_value = state.get("farming", {})
	if not (farming_value is Dictionary):
		_reset_fields()
		return false
	if not (farming_value as Dictionary).is_empty():
		if _farming == null or not _farming.set_state(farming_value):
			_reset_fields()
			return false
	var livestock_value = state.get("livestock", {})
	if not (livestock_value is Dictionary):
		_reset_fields()
		return false
	if not (livestock_value as Dictionary).is_empty():
		if _livestock == null or not _livestock.set_state(livestock_value):
			_reset_fields()
			return false
	var resource_value = state.get("resource_state", {})
	if not (resource_value is Dictionary):
		_reset_fields()
		return false
	if not (resource_value as Dictionary).is_empty():
		if _resource_state == null or not _resource_state.set_state(resource_value):
			_reset_fields()
			return false

	var array_value = state.get("agent_ids", [])
	if not (array_value is Array):
		_reset_fields()
		return false
	_agent_ids.clear()
	for raw_id in array_value:
		_agent_ids.append(int(raw_id))
	var dict_fields: Dictionary = {
		"agent_settlement": _agent_settlement,
		"agent_account": _agent_account,
		"agent_workplace": _agent_workplace,
		"at_work": _at_work,
		"last_update": _last_update,
		"due_token": _due_token,
		"traveling": _traveling,
		"travel_goal": _travel_goal,
		"travel_provider_settlement": _travel_provider_settlement,
		"pending_time": _pending_time,
		"batch_entries": _batch_entries,
		"batch_event_keys": _batch_event_keys,
		"agent_batch_key": _agent_batch_key,
		"arrival_entries": _arrival_entries,
		"arrival_event_keys": _arrival_event_keys,
		"agent_arrival_key": _agent_arrival_key,
		"work_arrival_entries": _work_arrival_entries,
		"work_arrival_event_keys": _work_arrival_event_keys,
		"agent_work_arrival_key": _agent_work_arrival_key,
		"processed_tick": _processed_tick,
		"settlement_counters": _settlement_counters,
		"account_counters": _account_counters,
		"work_arrival_log": _work_arrival_log,
		"work_entry_log": _work_entry_log,
		"sleep_wake_log": _sleep_wake_log,
	}
	for state_key in dict_fields.keys():
		var target: Dictionary = dict_fields[state_key]
		var value = state.get(state_key, {})
		if not (value is Dictionary):
			_reset_fields()
			return false
		target.clear()
		for key in (value as Dictionary).keys():
			target[key] = (value as Dictionary)[key]
	_next_token = int(state.get("next_token", _next_token))
	_provider_arrivals = int(state.get("provider_arrivals", 0))
	_hunger_resets = int(state.get("hunger_resets", 0))
	_work_entries = int(state.get("work_entries", 0))
	_work_exits = int(state.get("work_exits", 0))
	_work_arrivals = int(state.get("work_arrivals", 0))
	_work_travel_starts = int(state.get("work_travel_starts", 0))
	_sleep_decisions = int(state.get("sleep_decisions", 0))
	_seek_decisions = int(state.get("seek_decisions", 0))
	_work_decisions = int(state.get("work_decisions", 0))
	_idle_decisions = int(state.get("idle_decisions", 0))
	_night_sleeps = int(state.get("night_sleeps", 0))
	_work_window_exits = int(state.get("work_window_exits", 0))
	_negative_needs_events = int(state.get("negative_needs_events", 0))
	_out_of_bounds_events = int(state.get("out_of_bounds_events", 0))
	_due_events_processed = int(state.get("due_events_processed", 0))
	_due_batches_processed = int(state.get("due_batches_processed", 0))
	_due_batch_max = int(state.get("due_batch_max", 0))
	_stale_due_entries = int(state.get("stale_due_entries", 0))
	_arrival_batch_max = int(state.get("arrival_batch_max", 0))
	_stale_arrival_entries = int(state.get("stale_arrival_entries", 0))
	_work_batch_max = int(state.get("work_batch_max", 0))
	_stale_work_entries = int(state.get("stale_work_entries", 0))
	_arrival_events_processed = int(state.get("arrival_events_processed", 0))
	_run_events = int(state.get("run_events", 0))
	_season_events_processed = int(state.get("season_events", 0))
	_next_season_day = int(state.get("next_season_day", 1))
	_field_seed_stock = (state.get("field_seed_stock", {}) as Dictionary).duplicate(true)
	_field_grain_stock = (state.get("field_grain_stock", {}) as Dictionary).duplicate(true)
	_field_sow_count = int(state.get("field_sow_count", 0))
	_field_harvest_count = int(state.get("field_harvest_count", 0))
	_field_seed_reserved = int(state.get("field_seed_reserved", 0))
	_food_consumed = int(state.get("food_consumed", 0))
	_food_shortage_events = int(state.get("food_shortage_events", 0))
	_food_next_day = int(state.get("food_next_day", 1))
	_grain_ledger = (
		(state.get("grain_ledger", {}) as Dictionary).duplicate(true)
	)
	_grain_history = (
		(state.get("grain_history", {}) as Dictionary).duplicate(true)
	)
	_grain_ledger_year = int(state.get("grain_ledger_year", 1))
	_livestock_product_stock = (
		(state.get("livestock_product_stock", {}) as Dictionary).duplicate(true)
	)
	_livestock_meat_stock = (
		(state.get("livestock_meat_stock", {}) as Dictionary).duplicate(true)
	)
	_livestock_feed_consumed = int(state.get("livestock_feed_consumed", 0))
	_livestock_produced = int(state.get("livestock_produced", 0))
	_livestock_shortages = int(state.get("livestock_shortages", 0))
	_livestock_deaths = int(state.get("livestock_deaths", 0))
	_livestock_births = int(state.get("livestock_births", 0))
	_livestock_slaughtered = int(state.get("livestock_slaughtered", 0))
	_livestock_cares = int(state.get("livestock_cares", 0))
	_livestock_next_day = int(state.get("livestock_next_day", 1))
	return true


func _noop_delivery(_id: int, _start: int, _end: int, _account_id: int) -> void:
	pass


func _sum_int_values(values: Variant) -> int:
	if not (values is Dictionary):
		return 0
	var total: int = 0
	for key in (values as Dictionary).keys():
		total += int(values[key])
	return total


func accounting_runtime():
	if _slice == null:
		return null
	return _slice.accounting_runtime()


func agent_ids() -> Array[int]:
	return _agent_ids.duplicate()


func pending_count() -> int:
	return _pending_time.size()


func pending_time(id: int) -> int:
	return int(_pending_time.get(id, -1))


func is_traveling(id: int) -> bool:
	return bool(_traveling.get(id, false))


func counters() -> Dictionary:
	var result: Dictionary = {
		"due_events": _due_events_processed,
		"due_batches": _due_batches_processed,
		"due_batch_max": _due_batch_max,
		"stale_due_entries": _stale_due_entries,
		"arrival_batch_max": _arrival_batch_max,
		"stale_arrival_entries": _stale_arrival_entries,
		"work_batch_max": _work_batch_max,
		"stale_work_entries": _stale_work_entries,
		"arrival_events": _arrival_events_processed,
		"provider_arrivals": _provider_arrivals,
		"hunger_resets": _hunger_resets,
		"work_entries": _work_entries,
		"work_exits": _work_exits,
		"work_arrivals": _work_arrivals,
		"work_travel_starts": _work_travel_starts,
		"sleep_decisions": _sleep_decisions,
		"seek_decisions": _seek_decisions,
		"work_decisions": _work_decisions,
		"idle_decisions": _idle_decisions,
		"night_sleeps": _night_sleeps,
		"work_window_exits": _work_window_exits,
		"negative_needs": _negative_needs_events,
		"out_of_bounds": _out_of_bounds_events,
		"run_events": _run_events,
		"season_events": _season_events_processed,
		"field_sows": _field_sow_count,
		"field_harvests": _field_harvest_count,
		"field_seed_reserved": _field_seed_reserved,
		"food_consumed": _food_consumed,
		"food_shortage_events": _food_shortage_events,
		"livestock_feed_consumed": _livestock_feed_consumed,
		"livestock_produced": _livestock_produced,
		"livestock_shortages": _livestock_shortages,
		"livestock_deaths": _livestock_deaths,
		"livestock_births": _livestock_births,
		"livestock_slaughtered": _livestock_slaughtered,
		"livestock_cares": _livestock_cares,
		"settlements": _settlement_counters_state(),
		"accounts": _account_counters_state(),
	}
	return result


func summary() -> Dictionary:
	var delivery_count: int = -1
	if _slice != null:
		delivery_count = _slice.accounting_runtime().delivery_count()
	return {
		"configured": _configured,
		"mode": "multi" if _multi_mode else "single",
		"settlement_id": _settlement_id,
		"provider_resource_id": _provider_resource_id,
		"account_id": _account_id,
		"agent_count": _agent_count,
		"total_ticks": _total_ticks,
		"settlements": _settlements.duplicate(true),
		"accounts": _accounts.duplicate(true),
		"workplaces": _workplaces.duplicate(true),
		"daily_schedule": daily_schedule(),
		"accounting_term_ticks": _accounting_term_ticks,
		"tick": _kernel.tick_index() if _kernel != null else -1,
		"alive": _store.count_alive() if _store != null else -1,
		"delivery_count": delivery_count,
		"scheduler_remaining": _kernel.scheduler().size() if _kernel != null else -1,
		"pending_appointments": _pending_time.size(),
		"counters": counters(),
		"agent_ids": _agent_ids.duplicate(),
	}


## True once the runtime was built. `start` does not advance the clock; callers
## drive time explicitly with `advance_to` or `run`.
func start() -> bool:
	return _configured


## Advances to the configured `total_ticks` and returns the processed event
## count (or -1 when the runtime is not configured).
func run() -> int:
	if not _configured:
		push_error("SettlementRuntime.run: runtime is not configured")
		return -1
	return advance_to(_total_ticks)


func advance_to(target_tick: int) -> int:
	if not _configured:
		push_error("SettlementRuntime.advance_to: runtime is not configured")
		return -1
	var processed: int = _slice.advance_to(target_tick)
	_run_events += processed
	return processed


func _build(cfg: Dictionary) -> bool:
	_multi_mode = cfg.has("settlements") or cfg.has("accounts")
	_agent_count = int(cfg["agent_count"])
	_agent_offset_span = int(cfg.get("agent_offset_span", 0))
	_world_size = int(cfg["world_size"])
	_total_ticks = int(cfg["total_ticks"])
	_start_tick = int(cfg.get("start_tick", 0))
	_decision_interval = int(cfg["decision_interval"])
	_first_due_span = int(cfg["first_due_span"])
	_ticks_per_tile = int(cfg["ticks_per_tile"])
	_hunger_rate = float(cfg["hunger_rate"])
	_energy_rate = float(cfg["energy_rate"])
	_sleep_recovery = float(cfg["sleep_recovery"])
	_max_energy = float(cfg["max_energy"])

	_daily_mode = cfg.has("ticks_per_day")
	_ticks_per_day = int(cfg.get("ticks_per_day", 0))
	_night_start_tick = int(cfg.get("night_start_tick", 0))
	_night_end_tick = int(cfg.get("night_end_tick", 0))
	_work_start_tick = int(cfg.get("work_start_tick", 0))
	_work_end_tick = int(cfg.get("work_end_tick", 0))
	_sleep_wake_log.clear()
	_accounting_term_ticks = int(
		cfg.get("accounting_term_ticks", WorkAccountScript.TERM_TICKS)
	)
	_accounting_stagger_ticks = int(cfg.get("accounting_stagger_ticks", 0))

	_settlement_ids.clear()
	_settlement_centers.clear()
	_settlement_accounts.clear()
	_settlement_resources.clear()
	_account_instances.clear()
	_agent_settlement.clear()
	_agent_account.clear()
	_agent_phase.clear()
	_settlement_counters.clear()
	_account_counters.clear()
	_workplace_mode = false
	_explicit_workplaces = false
	_workplaces.clear()
	_workplaces_by_settlement.clear()
	_agent_workplace.clear()
	_at_work.clear()
	_field_seed_stock.clear()
	_field_grain_stock.clear()
	_field_sow_count = 0
	_field_harvest_count = 0
	_field_seed_reserved = 0
	_food_consumed = 0
	_food_shortage_events = 0
	_food_next_day = 1
	_grain_ledger.clear()
	_grain_history.clear()
	_grain_ledger_year = 1
	_livestock_product_stock.clear()
	_livestock_meat_stock.clear()
	_livestock_feed_consumed = 0
	_livestock_produced = 0
	_livestock_shortages = 0
	_livestock_deaths = 0
	_livestock_births = 0
	_livestock_slaughtered = 0
	_livestock_cares = 0
	_livestock_next_day = 1
	_work_arrival_log.clear()
	_work_entry_log.clear()

	if _multi_mode:
		_settlements = (cfg["settlements"] as Array).duplicate(true)
		_accounts = (cfg["accounts"] as Array).duplicate(true)
		_providers = (cfg["providers"] as Array).duplicate(true)
		for raw in _settlements:
			var record: Dictionary = raw
			var sid: String = String(record["id"])
			_settlement_ids.append(sid)
			_settlement_centers[sid] = record["center"]
			_settlement_accounts[sid] = int(record["account_id"])
		for raw in _providers:
			var provider: Dictionary = raw
			var sid: String = String(provider["settlement_id"])
			if not _settlement_resources.has(sid):
				_settlement_resources[sid] = String(provider["resource_id"])
		_settlement_id = _settlement_ids[0]
		_settlement_center = _settlement_centers[_settlement_id]
		_account_id = int(_settlement_accounts[_settlement_id])
		_provider_resource_id = String(
			_settlement_resources.get(_settlement_id, "")
		)
		_provider_records = _providers.duplicate(true)
	else:
		_settlement_id = String(cfg["settlement_id"])
		_provider_resource_id = String(cfg["provider_resource_id"])
		_provider_records = (cfg["provider_records"] as Array).duplicate(true)
		_providers = _provider_records.duplicate(true)
		_settlement_center = cfg["settlement_center"]
		_account_id = int(cfg["account_id"])
		_settlements = [{
			"id": _settlement_id,
			"center": _settlement_center,
			"account_id": _account_id,
		}]
		_accounts = [{
			"id": _account_id,
			"resource_id": int(cfg["account_resource_id"]),
			"capacity": int(cfg["account_capacity"]),
			"cash": int(cfg["account_cash"]),
		}]
		_settlement_ids.append(_settlement_id)
		_settlement_centers[_settlement_id] = _settlement_center
		_settlement_accounts[_settlement_id] = _account_id
		_settlement_resources[_settlement_id] = _provider_resource_id

	_resolve_workplaces(cfg)

	if _injected_world != null:
		if (
			int(_injected_world.width()) != _world_size
			or int(_injected_world.height()) != _world_size
		):
			return _config_fail("injected world size does not match world_size")
		_world = _injected_world
	elif bool(cfg.get("terrain_world", true)):
		_world = TerrainWorldMapScript.new(
			_world_size, _world_size, int(cfg["seed"])
		)
	else:
		_world = WorldMapScript.new(_world_size, _world_size, true)
	if _world.has_method("content_applied") and not bool(_world.content_applied()):
		if (
			not _world.has_method("apply_procedural_content")
			or not bool(_world.apply_procedural_content(
				int(cfg["seed"]), _world_size, _world_size
			))
		):
			return _config_fail("world content snapshot could not be applied")
	if _world.has_method("content_snapshot"):
		_world_content = _world.content_snapshot()
	else:
		_world_content = {}
	_farming = FarmingRuntimeScript.new()
	if not _world_content.is_empty():
		_farming.load_fields(_world_content.get("buildings", []))
	_append_field_workplaces()
	_livestock = LivestockRuntimeScript.new()
	if not _world_content.is_empty():
		_livestock.load_world(_world_content, _settlements)
	_append_livestock_workplaces()
	_bootstrap_livestock_feed()
	_resource_state = ResourceStateScript.new(ResourceFieldScript.new())
	_kernel = KernelScript.new(int(cfg["seed"]))
	_kernel.clock().set_tick(_start_tick)
	_store = StateStoreScript.new()
	_slice = SliceRuntimeScript.new(_kernel, _store, _world)
	_slice.accounting_runtime().set_horizon(_total_ticks)
	_model = ModelScript.new()

	var callback: Callable = cfg["delivery_callback"]
	if _multi_mode:
		var account_index: int = 0
		for raw in _accounts:
			var record: Dictionary = raw
			var aid: int = int(record["id"])
			var instance = WorkAccountScript.new(_accounting_term_ticks)
			var offset: int = 0
			if _accounting_term_ticks > 0:
				offset = (_accounting_stagger_ticks * account_index) % _accounting_term_ticks
			if not _slice.register_account(aid, instance, callback, offset):
				_config_error = (
					"account registration failed for account %d" % aid
				)
				return false
			_account_instances[aid] = instance
			if _account == null:
				_account = instance
			account_index += 1
	else:
		_account = WorkAccountScript.new(_accounting_term_ticks)
		if not _slice.register_account(_account_id, _account, callback, 0):
			_config_error = "account registration failed"
			return false
		_account_instances[_account_id] = _account

	var delivery_limit: Variant = cfg.get("delivery_log_limit", -1)
	if typeof(delivery_limit) != TYPE_INT or int(delivery_limit) < -1:
		_config_error = "'delivery_log_limit' must be an int >= -1"
		return false
	_slice.accounting_runtime().set_delivery_log_limit(int(delivery_limit))
	_slice.accounting_runtime().set_delivery_chunk_size(
		int(cfg.get("accounting_delivery_chunk_size", 0))
	)

	_kernel.add_handler(
		DUE_BATCH_KIND, Callable(self, "_on_settlement_due_batch")
	)
	_kernel.add_handler(
		ARRIVAL_BATCH_KIND, Callable(self, "_on_settlement_arrival_batch")
	)
	_kernel.add_handler(
		WORK_ARRIVAL_BATCH_KIND, Callable(self, "_on_work_arrival_batch")
	)
	_kernel.add_handler(
		SEASON_BATCH_KIND, Callable(self, "_on_season_batch")
	)
	_kernel.add_handler(
		FOOD_BATCH_KIND, Callable(self, "_on_food_batch")
	)
	_kernel.add_handler(
		LIVESTOCK_DAY_KIND, Callable(self, "_on_livestock_day")
	)

	for sid in _settlement_ids:
		_settlement_counters[sid] = _empty_settlement_counters()
	for raw in _accounts:
		var record: Dictionary = raw
		_account_counters[int(record["id"])] = {
			"work_entries": 0,
			"work_exits": 0,
			"work_arrivals": 0,
			"work_travel_starts": 0,
		}

	var start_hunger_base: float = float(cfg["start_hunger_base"])
	var start_hunger_span: int = int(cfg["start_hunger_span"])
	var start_energy_base: float = float(cfg["start_energy_base"])
	var start_energy_span: int = int(cfg["start_energy_span"])
	for index in range(_agent_count):
		var id: int = _slice.create_agent({"role": "settler"})
		_agent_ids.append(id)
		var sid: String = _settlement_ids[index % _settlement_ids.size()]
		var aid: int = int(_settlement_accounts[sid])
		var center: Vector2i = _settlement_centers[sid]
		var candidates: Array = _workplaces_by_settlement.get(sid, [])
		var workplace: Dictionary = {}
		if not candidates.is_empty():
			var candidate: Variant = candidates[index % candidates.size()]
			if candidate is Dictionary:
				workplace = (candidate as Dictionary).duplicate(true)
		_agent_settlement[id] = sid
		_agent_account[id] = aid
		_agent_workplace[id] = workplace
		_at_work[id] = false
		_store.set_position(
			id,
			_spawn_position(center, index, int(cfg.get("spawn_radius", 0)))
		)
		_store.set_hunger(
			id, start_hunger_base + float(index % start_hunger_span)
		)
		_store.set_energy(
			id, start_energy_base + float(index % start_energy_span)
		)
		_last_update[id] = 0
		_traveling[id] = false
		var phase: int = (
			index % _agent_offset_span if _agent_offset_span > 0 else 0
		)
		_agent_phase[id] = phase
		_schedule_due(
			id, _start_tick + 1 + phase + (index % _first_due_span)
		)
	_next_season_day = (
		1 if _start_tick <= 0 else _absolute_day_at(_start_tick) + 1
	)
	_schedule_next_season_event()
	_household_food_per_agent_day = float(
		cfg.get(
			"household_food_per_agent_day",
			BalanceProfileScript.HOUSEHOLD_FOOD_PER_PERSON_DAY
		)
	)
	_livestock_next_day = (
		1 if _start_tick <= 0 else _absolute_day_at(_start_tick) + 1
	)
	if _livestock != null and _livestock.herd_count() > 0:
		_schedule_next_livestock_event()
	_food_next_day = (
		1 if _start_tick <= 0 else _absolute_day_at(_start_tick) + 1
	)
	if _household_food_per_agent_day > 0.0:
		_schedule_next_food_event()
	return true


func _schedule_next_season_event() -> void:
	if _kernel == null:
		return
	var ticks_per_day: int = (
		_ticks_per_day if _ticks_per_day > 0 else SimClockScript.TICKS_PER_DAY
	)
	var event_tick: int = (_next_season_day - 1) * ticks_per_day
	event_tick = maxi(event_tick, _kernel.tick_index())
	_kernel.schedule_event(
		event_tick,
		SEASON_BATCH_KIND,
		{"absolute_day": _next_season_day}
	)


## One settlement/season batch event. Farming updates all fields in one call;
## sowing/harvest labour is deliberately not invented here.
func _on_season_batch(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var absolute_day: int = int(data.get("absolute_day", 0))
	if absolute_day <= 0:
		return
	_close_grain_year(absolute_day)
	if _farming != null:
		_farming.advance_to_absolute_day(absolute_day)
	_season_events_processed += 1
	_next_season_day = _next_season_day_after(absolute_day)
	_schedule_next_season_event()


func _close_grain_year(absolute_day: int) -> void:
	var year: int = SimCalendarScript.year_for_day(absolute_day)
	if year <= _grain_ledger_year:
		return
	while _grain_ledger_year < year:
		var archived: Dictionary = _grain_ledger.duplicate(true)
		for sid in archived.keys():
			archived[sid]["stock_end"] = int(_field_grain_stock.get(String(sid), 0))
		_grain_history[_grain_ledger_year] = archived
		_grain_ledger = {}
		_grain_ledger_year += 1


func _schedule_next_livestock_event() -> void:
	if _kernel == null:
		return
	var ticks_per_day: int = (
		_ticks_per_day if _ticks_per_day > 0 else SimClockScript.TICKS_PER_DAY
	)
	var event_tick: int = (_livestock_next_day - 1) * ticks_per_day
	event_tick = maxi(event_tick, _kernel.tick_index())
	_kernel.schedule_event(
		event_tick,
		LIVESTOCK_DAY_KIND,
		{"absolute_day": _livestock_next_day}
	)


func _on_livestock_day(event: Dictionary) -> void:
	if _livestock == null:
		return
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var absolute_day: int = int(data.get("absolute_day", 0))
	if absolute_day <= 0:
		return
	var feed_stock: Dictionary = _field_grain_stock.duplicate(true)
	var result: Dictionary = _livestock.advance_to_day(absolute_day, feed_stock)
	_field_grain_stock = feed_stock
	var feed_by_sid: Dictionary = result.get("feed_consumed", {})
	for sid in feed_by_sid.keys():
		_ledger_add(String(sid), "feed", int(feed_by_sid[sid]))
	_livestock_feed_consumed += _sum_int_values(feed_by_sid)
	_livestock_shortages += int(result.get("shortages", 0))
	var shortages_by_sid: Dictionary = result.get("shortages_by_settlement", {})
	for sid in shortages_by_sid.keys():
		_ledger_add(String(sid), "feed_shortage", int(shortages_by_sid[sid]))
	_livestock_deaths += int(result.get("deaths", 0))
	_livestock_births += int(result.get("births", 0))
	_livestock_slaughtered += int(result.get("slaughtered", 0))
	var production: Dictionary = result.get("production", {})
	for sid in production.keys():
		var amount: int = int(production[sid])
		_livestock_product_stock[String(sid)] = (
			int(_livestock_product_stock.get(String(sid), 0)) + amount
		)
		_livestock_produced += amount
	var meat: Dictionary = result.get("meat", {})
	for sid in meat.keys():
		var amount: int = int(meat[sid])
		_livestock_meat_stock[String(sid)] = (
			int(_livestock_meat_stock.get(String(sid), 0)) + amount
		)
	_livestock_next_day = absolute_day + 1
	_schedule_next_livestock_event()


func _schedule_next_food_event() -> void:
	if _kernel == null:
		return
	var ticks_per_day: int = (
		_ticks_per_day if _ticks_per_day > 0 else SimClockScript.TICKS_PER_DAY
	)
	var event_tick: int = (_food_next_day - 1) * ticks_per_day
	event_tick = maxi(event_tick, _kernel.tick_index())
	_kernel.schedule_event(
		event_tick,
		FOOD_BATCH_KIND,
		{"absolute_day": _food_next_day}
	)


## One daily batch for all settlements. No event per agent; shortage is tracked
## against the local field-grain stock. Hunger coupling is deliberately not
## invented here yet.
func _on_food_batch(_event: Dictionary) -> void:
	var counts: Dictionary = {}
	for id in _agent_ids:
		var sid: String = String(_agent_settlement.get(id, ""))
		if sid.is_empty():
			continue
		counts[sid] = int(counts.get(sid, 0)) + 1
	for sid in counts.keys():
		var demand: int = int(ceil(
			float(int(counts[sid])) * _household_food_per_agent_day
		))
		var available: int = int(_field_grain_stock.get(String(sid), 0))
		var consumed: int = mini(available, demand)
		if consumed > 0:
			_field_grain_stock[String(sid)] = available - consumed
			_food_consumed += consumed
			_ledger_add(String(sid), "household", consumed)
		if consumed < demand:
			_food_shortage_events += 1
			_ledger_add(String(sid), "household_shortage", 1)
	_food_next_day += 1
	_schedule_next_food_event()


func _next_season_day_after(absolute_day: int) -> int:
	var year: int = SimCalendarScript.year_for_day(absolute_day)
	var candidates: Array = [
		year * SimCalendarScript.DAYS_PER_YEAR + 1,
		year * SimCalendarScript.DAYS_PER_YEAR + SimCalendarScript.HARVEST_START,
		year * SimCalendarScript.DAYS_PER_YEAR + SimCalendarScript.HARVEST_END,
	]
	for candidate in candidates:
		if int(candidate) > absolute_day:
			return int(candidate)
	return (year + 1) * SimCalendarScript.DAYS_PER_YEAR + 1


## Deterministic spawn spread. No RNG: golden-angle ring from the settlement
## center, then a walkable fallback around the center.
func _spawn_position(center: Vector2i, index: int, radius: int) -> Vector2:
	if radius <= 0:
		return Vector2(center.x, center.y)
	var angle: float = float(index) * 2.399963229728653
	var fraction: float = float((index * 37 + 11) % 100) / 100.0
	var distance: float = float(radius) * sqrt(fraction)
	var tile := Vector2i(
		roundi(float(center.x) + cos(angle) * distance),
		roundi(float(center.y) + sin(angle) * distance)
	)
	if _world.is_walkable(tile.x, tile.y):
		return Vector2(tile.x, tile.y)
	for step in range(1, radius + 3):
		for offset in [
			Vector2i(step, 0), Vector2i(-step, 0),
			Vector2i(0, step), Vector2i(0, -step),
		]:
			var candidate: Vector2i = center + offset
			if _world.is_walkable(candidate.x, candidate.y):
				return Vector2(candidate.x, candidate.y)
	return Vector2(center.x, center.y)


## Adds fields from the authoritative snapshot as farmer workplaces. Explicit
## config workplaces keep precedence. Seed stock starts at one unit per field as
## a provisional bootstrap; harvest output is tracked by settlement.
func _append_field_workplaces() -> void:
	if _workplace_mode or _world_content.is_empty() or _farming == null:
		return
	var fields_by_settlement: Dictionary = {}
	for raw_building in _world_content.get("buildings", []):
		if not (raw_building is Dictionary):
			continue
		var building: Dictionary = raw_building
		if String(building.get("kind", "")) != "field":
			continue
		var sid: String = String(building.get("settlement_id", ""))
		if not _settlement_centers.has(sid):
			continue
		var entrance_value = building.get("entrance", null)
		if not (entrance_value is Vector2i):
			continue
		var field_id: String = String(building.get("id", ""))
		if field_id.is_empty():
			continue
		var workplace: Dictionary = {
			"id": "field_work_%s" % field_id,
			"settlement_id": sid,
			"tile": entrance_value,
			"job_id": "farmer",
			"field_id": field_id,
		}
		_workplaces.append(workplace)
		if not _workplaces_by_settlement.has(sid):
			_workplaces_by_settlement[sid] = []
		var bucket: Array = _workplaces_by_settlement[sid]
		bucket.append(workplace)
		_workplaces_by_settlement[sid] = bucket
		fields_by_settlement[sid] = int(fields_by_settlement.get(sid, 0)) + 1
	for sid in _settlement_ids:
		_field_seed_stock[sid] = int(fields_by_settlement.get(sid, 0))
		_field_grain_stock[sid] = 0
	if not fields_by_settlement.is_empty():
		_workplace_mode = true


func _bootstrap_livestock_feed() -> void:
	if _livestock == null:
		return
	var starting: Dictionary = _livestock.starting_feed_by_settlement()
	for sid in starting.keys():
		_field_grain_stock[String(sid)] = (
			int(_field_grain_stock.get(String(sid), 0)) + int(starting[sid])
		)
		_ledger_add(String(sid), "bootstrap", int(starting[sid]))


func _append_livestock_workplaces() -> void:
	if _explicit_workplaces or _world_content.is_empty() or _livestock == null:
		return
	for raw_building in _world_content.get("buildings", []):
		if not (raw_building is Dictionary):
			continue
		var building: Dictionary = raw_building
		if String(building.get("kind", "")) != "farm":
			continue
		var sid: String = String(building.get("settlement_id", ""))
		if not _settlement_centers.has(sid):
			continue
		var entrance_value = building.get("entrance", null)
		if not (entrance_value is Vector2i):
			continue
		var herd_id: String = "herd_%s" % String(building.get("id", ""))
		if _livestock.get_herd(herd_id).is_empty():
			continue
		var workplace: Dictionary = {
			"id": "herd_work_%s" % herd_id,
			"settlement_id": sid,
			"tile": entrance_value,
			"job_id": "farmer",
			"herd_id": herd_id,
		}
		_workplaces.append(workplace)
		if not _workplaces_by_settlement.has(sid):
			_workplaces_by_settlement[sid] = []
		var bucket: Array = _workplaces_by_settlement[sid]
		bucket.append(workplace)
		_workplaces_by_settlement[sid] = bucket
	if not _world_content.is_empty():
		_workplace_mode = true


func _perform_livestock_work(id: int, now: int) -> void:
	if _livestock == null:
		return
	var workplace: Dictionary = _agent_workplace.get(id, {})
	var herd_id: String = String(workplace.get("herd_id", ""))
	if herd_id.is_empty():
		return
	var slaughter: Dictionary = _livestock.mark_slaughter(herd_id)
	if bool(slaughter.get("completed", false)):
		var sid: String = String(slaughter.get("settlement_id", ""))
		var meat: int = int(slaughter.get("meat", 0))
		_livestock_slaughtered += int(slaughter.get("slaughtered", 0))
		if not sid.is_empty() and meat > 0:
			_livestock_meat_stock[sid] = (
				int(_livestock_meat_stock.get(sid, 0)) + meat
			)
		return
	if _livestock.mark_care(herd_id, _absolute_day_at(now)):
		_livestock_cares += 1


func _absolute_day_at(now: int) -> int:
	var ticks_per_day: int = (
		_ticks_per_day if _ticks_per_day > 0 else SimClockScript.TICKS_PER_DAY
	)
	return int(now / ticks_per_day) + 1


## Called from the existing work-arrival batch. It never creates an event per
## field; one arriving worker performs one field operation.
func _perform_field_work(id: int, now: int) -> void:
	if _farming == null:
		return
	var workplace: Dictionary = _agent_workplace.get(id, {})
	var field_id: String = String(workplace.get("field_id", ""))
	if field_id.is_empty():
		return
	var sid: String = String(workplace.get("settlement_id", ""))
	var absolute_day: int = _absolute_day_at(now)
	var field: Dictionary = _farming.get_field(field_id)
	if field.is_empty():
		return
	var state: String = String(field.get("crop_state", ""))
	if (
		state == FarmingRuntimeScript.STATE_GROWING
		and not bool(field.get("maintenance_done", false))
	):
		_farming.apply_maintenance_work(field_id, 1)
		return
	if SimCalendarScript.is_sowing_day(absolute_day):
		if state == FarmingRuntimeScript.STATE_FALLOW:
			_farming.begin_plowing(field_id, absolute_day)
			_farming.apply_plow_work(field_id, 1)
			return
		if state == FarmingRuntimeScript.STATE_PLOWING:
			var plowed: bool = _farming.apply_plow_work(field_id, 1)
			if not plowed:
				return
			state = FarmingRuntimeScript.STATE_PLOWED
		if state == FarmingRuntimeScript.STATE_PLOWED:
			if int(_field_seed_stock.get(sid, 0)) <= 0:
				return
			if _farming.begin_sowing(field_id, absolute_day):
				_field_seed_stock[sid] = int(_field_seed_stock.get(sid, 0)) - 1
				_farming.apply_sow_work(field_id, 1)
			return
		if state == FarmingRuntimeScript.STATE_SOWING:
			if _farming.apply_sow_work(field_id, 1):
				_field_sow_count += 1
	elif SimCalendarScript.is_harvest_day(absolute_day):
		if state == FarmingRuntimeScript.STATE_RIPE:
			_farming.begin_harvest(field_id, absolute_day)
			_farming.apply_harvest_work(field_id, 1, absolute_day)
			return
		if state == FarmingRuntimeScript.STATE_HARVESTING:
			var result: Dictionary = _farming.apply_harvest_work(
				field_id, 1, absolute_day
			)
			if bool(result.get("completed", false)):
				_collect_field_harvest(sid, int(result.get("grain", 0)))


func _collect_field_harvest(sid: String, grain: int) -> void:
	if grain <= 0:
		return
	var reserved: int = mini(
		grain, maxi(1, int(ceil(float(grain) * SEED_RESERVE_RATIO)))
	)
	_field_seed_stock[sid] = int(_field_seed_stock.get(sid, 0)) + reserved
	_field_seed_reserved += reserved
	_field_grain_stock[sid] = int(_field_grain_stock.get(sid, 0)) + grain - reserved
	_ledger_add(sid, "produced", grain)
	_ledger_add(sid, "seed_reserved", reserved)
	_field_harvest_count += 1


## Per-settlement grain account for the current run. `stock` is read from the
## authoritative field-grain stock; the other counters are cumulative and are
## saved with the runtime. Seed reserve is reported separately because it is
## removed before the grain reaches the local stock.
## Returns the current year ledger or an archived year (1-based). The
## archived year records the stock at the year boundary; the current year
## reads the live authoritative stock.
func grain_balance(year: int = 0) -> Dictionary:
	var source: Dictionary = _grain_ledger
	var archived: bool = year > 0 and year != _grain_ledger_year
	if archived:
		source = _grain_history.get(year, {})
	var result: Dictionary = {}
	for sid in _settlement_ids:
		var key: String = String(sid)
		var row: Dictionary = source.get(key, {}).duplicate(true)
		row["stock"] = (
			int(row.get("stock_end", 0))
			if archived else int(_field_grain_stock.get(key, 0))
		)
		row["seed_reserved"] = int(row.get("seed_reserved", 0))
		row["produced"] = int(row.get("produced", 0))
		row["feed"] = int(row.get("feed", 0))
		row["household"] = int(row.get("household", 0))
		row["household_shortage"] = int(row.get("household_shortage", 0))
		row["feed_shortage"] = int(row.get("feed_shortage", 0))
		row["bootstrap"] = int(row.get("bootstrap", 0))
		row["year"] = year if archived else _grain_ledger_year
		result[key] = row
	return result


func _ledger_add(sid: String, key: String, amount: int) -> void:
	if sid.is_empty() or amount <= 0:
		return
	var row: Dictionary = _grain_ledger.get(sid, {})
	row[key] = int(row.get(key, 0)) + amount
	_grain_ledger[sid] = row


func field_counts_by_settlement() -> Dictionary:
	var result: Dictionary = {}
	for raw in _world_content.get("buildings", []):
		if not (raw is Dictionary):
			continue
		var building: Dictionary = raw
		if String(building.get("kind", "")) != "field":
			continue
		var sid: String = String(building.get("settlement_id", ""))
		result[sid] = int(result.get(sid, 0)) + 1
	return result


func herd_counts_by_settlement() -> Dictionary:
	var result: Dictionary = {}
	if _livestock == null:
		return result
	for sid in _settlement_ids:
		var total: int = 0
		for herd in _livestock.herds_for_settlement(String(sid)):
			total += int(herd.get("count", 0))
		result[String(sid)] = total
	return result


func set_field_grain_stock(stock: Dictionary) -> void:
	_field_grain_stock = stock.duplicate(true)


func field_seed_stock() -> Dictionary:
	return _field_seed_stock.duplicate(true)


func field_grain_stock() -> Dictionary:
	return _field_grain_stock.duplicate(true)


## Resolves explicit or fallback workplaces into `_workplaces` and a per
## settlement index. Explicit workplaces were already validated atomically; the
## fallback synthesizes one center-tile workplace per settlement.
func _resolve_workplaces(cfg: Dictionary) -> void:
	_workplaces = []
	_workplaces_by_settlement.clear()
	_explicit_workplaces = cfg.has("workplaces")
	if _explicit_workplaces:
		_workplace_mode = true
		_workplaces = (cfg["workplaces"] as Array).duplicate(true)
	else:
		_workplace_mode = false
		for raw in _settlements:
			var settlement: Dictionary = raw
			var sid: String = String(settlement["id"])
			var center: Vector2i = settlement["center"]
			_workplaces.append({
				"id": "%s_center" % sid,
				"settlement_id": sid,
				"tile": center,
			})
	for raw in _workplaces:
		var record: Dictionary = raw
		var sid: String = String(record["settlement_id"])
		if not _workplaces_by_settlement.has(sid):
			_workplaces_by_settlement[sid] = []
		var bucket: Array = _workplaces_by_settlement[sid]
		bucket.append(record)
		_workplaces_by_settlement[sid] = bucket


func _schedule_due(id: int, time: int) -> void:
	var processed: int = int(_processed_tick.get(id, -1))
	if time <= processed:
		time = processed + 1
	_clear_agent_pending(id)
	var token: int = _next_token
	_next_token += 1
	_due_token[id] = token
	_pending_time[id] = time
	var sid: String = _settlement_of(id)
	var key: String = "%s|%d" % [sid, time]
	var bucket: Array = _batch_entries.get(key, [])
	bucket.append([id, token])
	_batch_entries[key] = bucket
	_agent_batch_key[id] = key
	if not _batch_event_keys.has(key):
		_batch_event_keys[key] = true
		_kernel.schedule_event(
			time,
			DUE_BATCH_KIND,
			{"key": key, "settlement_id": sid, "time": time}
		)


## Removes the agent's current due batch entry, if any. The matching kernel batch
## event may stay scheduled; it then simply processes the remaining entries.
func _clear_agent_batch(id: int) -> void:
	_remove_agent_from_bucket(_batch_entries, _agent_batch_key, id)


## Removes the agent from every pending batch bucket (due, arrival, work
## arrival). Called before any reschedule so stale entries never grow or fire.
func _clear_agent_pending(id: int) -> void:
	_clear_agent_batch(id)
	_remove_agent_from_bucket(_arrival_entries, _agent_arrival_key, id)
	_remove_agent_from_bucket(
		_work_arrival_entries, _agent_work_arrival_key, id
	)


func _remove_agent_from_bucket(
	entries: Dictionary, agent_keys: Dictionary, id: int
) -> void:
	var key_value: Variant = agent_keys.get(id, null)
	if key_value == null:
		return
	agent_keys.erase(id)
	var key: String = String(key_value)
	if not entries.has(key):
		return
	var bucket: Array = entries[key]
	for index in range(bucket.size() - 1, -1, -1):
		var entry: Variant = bucket[index]
		if entry is Array and entry.size() >= 1 and int(entry[0]) == id:
			bucket.remove_at(index)
			break
	if bucket.is_empty():
		entries.erase(key)


func _schedule_arrival(id: int, time: int) -> void:
	_clear_agent_pending(id)
	var token: int = _next_token
	_next_token += 1
	_due_token[id] = token
	_pending_time[id] = time
	var sid: String = _settlement_of(id)
	var key: String = "%s|%d" % [sid, time]
	var bucket: Array = _arrival_entries.get(key, [])
	bucket.append([id, token])
	_arrival_entries[key] = bucket
	_agent_arrival_key[id] = key
	if not _arrival_event_keys.has(key):
		_arrival_event_keys[key] = true
		_kernel.schedule_event(
			time,
			ARRIVAL_BATCH_KIND,
			{"key": key, "settlement_id": sid, "time": time}
		)


func _schedule_work_arrival(id: int, time: int) -> void:
	_clear_agent_pending(id)
	var token: int = _next_token
	_next_token += 1
	_due_token[id] = token
	_pending_time[id] = time
	var sid: String = _settlement_of(id)
	var key: String = "%s|%d" % [sid, time]
	var bucket: Array = _work_arrival_entries.get(key, [])
	bucket.append([id, token])
	_work_arrival_entries[key] = bucket
	_agent_work_arrival_key[id] = key
	if not _work_arrival_event_keys.has(key):
		_work_arrival_event_keys[key] = true
		_kernel.schedule_event(
			time,
			WORK_ARRIVAL_BATCH_KIND,
			{"key": key, "settlement_id": sid, "time": time}
		)


## Schedules the next genuine need transition, never a fixed polling wake.
## The configured decision interval is only a safety fallback when neither
## hunger nor energy has a future threshold.
func _schedule_next_need(id: int, now: int) -> void:
	_schedule_due(id, _next_need_wake(id, now))


func _next_need_wake(id: int, now: int) -> int:
	var hunger: float = _store.get_hunger(id)
	var energy: float = _store.get_energy(id)
	if hunger >= float(ModelScript.HUNGER_ACUTE_THRESHOLD):
		return now
	if energy <= float(ModelScript.ENERGY_ACUTE_THRESHOLD):
		return now
	var next: int = now + _decision_interval
	var found: bool = false
	if _hunger_rate > 0.0 and hunger < float(ModelScript.HUNGER_ACUTE_THRESHOLD):
		var hunger_ticks: int = int(ceil(
			(float(ModelScript.HUNGER_ACUTE_THRESHOLD) - hunger) / _hunger_rate
		))
		var hunger_wake: int = now + max(1, hunger_ticks)
		if not found or hunger_wake < next:
			next = hunger_wake
			found = true
	if _energy_rate > 0.0 and energy > float(ModelScript.ENERGY_ACUTE_THRESHOLD):
		var energy_ticks: int = int(ceil(
			(energy - float(ModelScript.ENERGY_ACUTE_THRESHOLD)) / _energy_rate
		))
		var energy_wake: int = now + max(1, energy_ticks)
		if not found or energy_wake < next:
			next = energy_wake
			found = true
	if _daily_mode:
		var boundary: int = _next_day_boundary(now)
		if boundary > now and (not found or boundary < next):
			next = boundary
			found = true
	var phase: int = int(_agent_phase.get(id, 0))
	if phase > 0:
		next += phase
	return next


## Processes one settlement/tick batch event. The bucket is detached before
## iteration so entries rescheduled during processing (including the same agent)
## are not processed twice in this pass. Each entry is validated by its token and
## pending time; stale or removed entries are ignored.
func _on_settlement_due_batch(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var key: String = String(data.get("key", ""))
	if key.is_empty():
		return
	var now: int = int(event["time"])
	_batch_event_keys.erase(key)
	if not _batch_entries.has(key):
		return
	var bucket: Array = _batch_entries[key]
	_batch_entries.erase(key)
	_due_batches_processed += 1
	_due_batch_max = maxi(_due_batch_max, bucket.size())
	for entry in bucket:
		if not (entry is Array) or entry.size() < 2:
			continue
		var id: int = int(entry[0])
		var token: int = int(entry[1])
		if int(_due_token.get(id, -1)) != token:
			_stale_due_entries += 1
			continue
		if int(_pending_time.get(id, -1)) != now:
			_stale_due_entries += 1
			continue
		if not _store.is_alive(id):
			_stale_due_entries += 1
			continue
		if String(_agent_batch_key.get(id, "")) == key:
			_agent_batch_key.erase(id)
		_process_due_agent(id, now)


## The per-agent due logic (needs, decision, travel/work/sleep). Runs at most
## once per agent and tick because `_schedule_due` never schedules an agent onto
## an already processed tick.
func _process_due_agent(id: int, now: int) -> void:
	_processed_tick[id] = now
	_due_token.erase(id)
	_pending_time.erase(id)
	_due_events_processed += 1
	_bump_settlement(_settlement_of(id), "due_events")
	_note_position(id)
	_apply_needs(id, now)

	if _daily_mode and not _work_available_at(now):
		if bool(_at_work.get(id, false)):
			_work_window_exits += 1
			_bump_settlement(_settlement_of(id), "work_window_exits")
		_exit_work_if_active(id, now)
		if _store.get_activity(id) == ModelScript.ACTIVITY_WORK:
			_store.set_activity(id, ModelScript.ACTIVITY_IDLE)

	if bool(_traveling.get(id, false)):
		return

	var hunger: float = _store.get_hunger(id)
	var energy: float = _store.get_energy(id)
	var night: bool = _daily_mode and _is_night_at(now)
	var work_available: bool = not _daily_mode or _work_available_at(now)
	var decision: int = _model.decide({
		"danger": false,
		"hunger": int(hunger),
		"energy": int(energy),
		"work_available": work_available,
		"night": night,
		"current_activity": _store.get_activity(id),
	})
	if decision == ModelScript.ACTIVITY_SEEK_FOOD:
		_seek_food(id, now)
	elif decision == ModelScript.ACTIVITY_SLEEP:
		_sleep(id, now)
	elif decision == ModelScript.ACTIVITY_WORK:
		_work(id, now)
	elif _daily_mode:
		_idle(id, now)
	else:
		_work(id, now)


## Processes one settlement/tick provider-arrival batch. The bucket is detached
## before iteration so entries rescheduled during processing are not processed
## twice. Each entry is validated by its token and pending time; stale or removed
## entries are ignored.
func _on_settlement_arrival_batch(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var key: String = String(data.get("key", ""))
	if key.is_empty():
		return
	var now: int = int(event["time"])
	_arrival_event_keys.erase(key)
	if not _arrival_entries.has(key):
		return
	var bucket: Array = _arrival_entries[key]
	_arrival_entries.erase(key)
	_arrival_batch_max = maxi(_arrival_batch_max, bucket.size())
	for entry in bucket:
		if not (entry is Array) or entry.size() < 2:
			continue
		var id: int = int(entry[0])
		var token: int = int(entry[1])
		if int(_due_token.get(id, -1)) != token:
			_stale_arrival_entries += 1
			continue
		if int(_pending_time.get(id, -1)) != now:
			_stale_arrival_entries += 1
			continue
		if not _store.is_alive(id):
			_stale_arrival_entries += 1
			continue
		if String(_agent_arrival_key.get(id, "")) == key:
			_agent_arrival_key.erase(id)
		_process_agent_arrival(id, now)


func _process_agent_arrival(id: int, now: int) -> void:
	var sid: String = _settlement_of(id)
	_due_token.erase(id)
	_pending_time.erase(id)
	_arrival_events_processed += 1
	_bump_settlement(sid, "arrival_events")
	_apply_needs(id, now)
	_note_position(id)

	_store.set_hunger(id, 0.0)
	var energy: float = _store.get_energy(id)
	if energy < 0.0:
		_note_negative_needs(id)
		energy = 0.0
	_store.set_energy(id, energy)
	_store.set_activity(id, ModelScript.ACTIVITY_EAT)
	_traveling[id] = false
	_at_work[id] = false
	_hunger_resets += 1
	_bump_settlement(sid, "hunger_resets")
	var goal: Vector2i = _travel_goal.get(id, Vector2i(-1, -1))
	var provider_sid: String = String(
		_travel_provider_settlement.get(id, sid)
	)
	if _position_at(id, now) == Vector2(goal.x, goal.y):
		_provider_arrivals += 1
		_bump_settlement(provider_sid, "provider_arrivals")
	_travel_provider_settlement.erase(id)
	if _daily_mode:
		_resume_after_food(id, now)
		return
	if _workplace_mode:
		_start_work_travel(id, now)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	var account = _work_account_for(id)
	if account != null and not account.is_active(id):
		if account.enter(id, now):
			_note_work_entry(id)
	_at_work[id] = true
	_schedule_next_need(id, now)


## After a food arrival in daily mode the agent never starts work outside the
## work window. At night it sleeps until the next `night_end_tick`; otherwise it
## idles until the next work-window edge or need threshold.
func _resume_after_food(id: int, now: int) -> void:
	if _is_night_at(now):
		_sleep(id, now)
		return
	if not _work_available_at(now):
		_idle(id, now)
		return
	if _workplace_mode:
		_start_work_travel(id, now)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	var account = _work_account_for(id)
	if account != null and not account.is_active(id):
		if account.enter(id, now):
			_note_work_entry(id)
	_at_work[id] = true
	_schedule_next_need(id, now)


## Processes one settlement/tick work-arrival batch with the same detach,
## insertion-order and token/pending-time validation as the other batches.
func _on_work_arrival_batch(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var key: String = String(data.get("key", ""))
	if key.is_empty():
		return
	var now: int = int(event["time"])
	_work_arrival_event_keys.erase(key)
	if not _work_arrival_entries.has(key):
		return
	var bucket: Array = _work_arrival_entries[key]
	_work_arrival_entries.erase(key)
	_work_batch_max = maxi(_work_batch_max, bucket.size())
	for entry in bucket:
		if not (entry is Array) or entry.size() < 2:
			continue
		var id: int = int(entry[0])
		var token: int = int(entry[1])
		if int(_due_token.get(id, -1)) != token:
			_stale_work_entries += 1
			continue
		if int(_pending_time.get(id, -1)) != now:
			_stale_work_entries += 1
			continue
		if not _store.is_alive(id):
			_stale_work_entries += 1
			continue
		if String(_agent_work_arrival_key.get(id, "")) == key:
			_agent_work_arrival_key.erase(id)
		_process_agent_work_arrival(id, now)


func _process_agent_work_arrival(id: int, now: int) -> void:
	_due_token.erase(id)
	_pending_time.erase(id)
	_apply_needs(id, now)
	_note_position(id)
	_arrive_at_work(id, now)
	_schedule_next_need(id, now)


func _seek_food(id: int, now: int) -> void:
	_seek_decisions += 1
	var sid: String = _settlement_of(id)
	_bump_settlement(sid, "seek_decisions")
	_exit_work_if_active(id, now)
	var origin: Vector2i = _tile_of(_store.get_position(id))
	var resource_id: String = String(
		_settlement_resources.get(sid, _provider_resource_id)
	)
	var selection: Dictionary = ProviderSearchScript.select_provider(
		origin,
		sid,
		resource_id,
		_providers,
		Callable(self, "_manhattan_tiles"),
		Callable(self, "_always_available")
	)
	if not bool(selection.get("found", false)):
		_schedule_due(id, now + _decision_interval)
		return
	var goal: Vector2i = selection["tile"]
	if origin == goal:
		_store.set_hunger(id, 0.0)
		_store.set_activity(id, ModelScript.ACTIVITY_EAT)
		_traveling[id] = false
		_at_work[id] = false
		_hunger_resets += 1
		_bump_settlement(sid, "hunger_resets")
		_resume_after_food(id, now)
		return
	if not _slice.start_travel_to(
		id, origin, goal, now, _ticks_per_tile, ModelScript.ACTIVITY_EAT
	):
		_schedule_due(id, now + _decision_interval)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_SEEK_FOOD)
	_traveling[id] = true
	_travel_goal[id] = goal
	_travel_provider_settlement[id] = String(
		selection.get("settlement_id", sid)
	)
	_schedule_arrival(id, _slice.motion_end(id))


func _sleep(id: int, now: int) -> void:
	_sleep_decisions += 1
	_bump_settlement(_settlement_of(id), "sleep_decisions")
	_exit_work_if_active(id, now)
	_store.set_activity(id, ModelScript.ACTIVITY_SLEEP)
	var energy: float = _store.get_energy(id) + _sleep_recovery
	if energy > _max_energy:
		energy = _max_energy
	if energy < 0.0:
		energy = 0.0
	_store.set_energy(id, energy)
	if _daily_mode and _is_night_at(now):
		_night_sleeps += 1
		_bump_settlement(_settlement_of(id), "night_sleeps")
		var wake: int = _next_occurrence(now, _night_end_tick)
		_log_tick(_sleep_wake_log, id, wake)
		_schedule_due(id, wake)
		return
	_schedule_next_need(id, now)


## Sets the agent idle outside any work window and schedules the next genuine
## need threshold or day-window edge. No work travel or account entry happens.
func _idle(id: int, now: int) -> void:
	_idle_decisions += 1
	_bump_settlement(_settlement_of(id), "idle_decisions")
	_store.set_activity(id, ModelScript.ACTIVITY_IDLE)
	_schedule_next_need(id, now)


## Calendar helpers. All are pure and use the configured `ticks_per_day`.
func _tick_of_day(at_tick: int) -> int:
	return _kernel.clock().tick_of_day(at_tick, _ticks_per_day)


func _in_window(tick_of_day: int, start: int, end: int) -> bool:
	if start < end:
		return tick_of_day >= start and tick_of_day < end
	return tick_of_day >= start or tick_of_day < end


func _is_night_at(at_tick: int) -> bool:
	return _in_window(
		_tick_of_day(at_tick), _night_start_tick, _night_end_tick
	)


func _work_available_at(at_tick: int) -> bool:
	return _in_window(
		_tick_of_day(at_tick), _work_start_tick, _work_end_tick
	)


## Next tick strictly after `now` whose tick-of-day equals `target_tick`.
func _next_occurrence(now: int, target_tick: int) -> int:
	var delta: int = target_tick - _tick_of_day(now)
	if delta <= 0:
		delta += _ticks_per_day
	return now + delta


## Earliest future edge of the night/work windows. Used only in daily mode.
func _next_day_boundary(now: int) -> int:
	var targets: Array[int] = [
		_night_start_tick,
		_night_end_tick,
		_work_start_tick,
		_work_end_tick,
	]
	var best: int = -1
	for target in targets:
		var candidate: int = _next_occurrence(now, target)
		if best < 0 or candidate < best:
			best = candidate
	return best


func _work(id: int, now: int) -> void:
	_work_decisions += 1
	_bump_settlement(_settlement_of(id), "work_decisions")
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	if _workplace_mode:
		_start_work_travel(id, now)
		return
	var account = _work_account_for(id)
	if account != null and not account.is_active(id):
		if account.enter(id, now):
			_note_work_entry(id)
	_at_work[id] = true
	_schedule_next_need(id, now)


## Starts the commute to the agent's bound workplace through `start_travel_to`.
## If the agent already stands on the workplace tile the work arrival happens
## immediately. The work account is never touched before the arrival.
func _start_work_travel(id: int, now: int) -> void:
	if _daily_mode and (
		_is_night_at(now) or not _work_available_at(now)
	):
		_idle(id, now)
		return
	var workplace: Dictionary = _agent_workplace.get(id, {})
	if workplace.is_empty():
		_schedule_due(id, now + _decision_interval)
		return
	var goal: Vector2i = workplace["tile"]
	var origin: Vector2i = _tile_of(_position_at(id, now))
	if origin == goal:
		if not bool(_at_work.get(id, false)):
			_arrive_at_work(id, now)
		else:
			_enter_work(id, now)
		_schedule_next_need(id, now)
		return
	if not _slice.start_travel_to(
		id, origin, goal, now, _ticks_per_tile, ModelScript.ACTIVITY_WORK
	):
		_schedule_due(id, now + _decision_interval)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	_traveling[id] = true
	_travel_goal[id] = goal
	_at_work[id] = false
	_work_travel_starts += 1
	_bump_settlement(_settlement_of(id), "work_travel_starts")
	_bump_account(_account_of(id), "work_travel_starts")
	_schedule_work_arrival(id, _slice.motion_end(id))


func _arrive_at_work(id: int, now: int) -> void:
	_traveling[id] = false
	if _daily_mode and (
		_is_night_at(now) or not _work_available_at(now)
	):
		_at_work[id] = false
		_store.set_activity(id, ModelScript.ACTIVITY_IDLE)
		return
	_store.set_activity(id, ModelScript.ACTIVITY_WORK)
	_log_tick(_work_arrival_log, id, now)
	_work_arrivals += 1
	_bump_settlement(_settlement_of(id), "work_arrivals")
	_bump_account(_account_of(id), "work_arrivals")
	_enter_work(id, now)


func _enter_work(id: int, now: int) -> void:
	var account = _work_account_for(id)
	if account != null and not account.is_active(id):
		if account.enter(id, now):
			_note_work_entry(id)
			_log_tick(_work_entry_log, id, now)
	_at_work[id] = true
	_perform_field_work(id, now)
	_perform_livestock_work(id, now)


func _exit_work_if_active(id: int, now: int) -> void:
	var account = _work_account_for(id)
	if account != null and account.is_active(id):
		if account.exit(id, now):
			_note_work_exit(id)
	_at_work[id] = false


func _apply_needs(id: int, now: int) -> void:
	var last: int = int(_last_update.get(id, now))
	var elapsed: int = now - last
	if elapsed <= 0:
		_last_update[id] = now
		return
	var hunger: float = max(
		0.0, _store.get_hunger(id) + _hunger_rate * float(elapsed)
	)
	var energy: float = max(
		0.0, _store.get_energy(id) - _energy_rate * float(elapsed)
	)
	_store.set_hunger(id, hunger)
	_store.set_energy(id, energy)
	_last_update[id] = now


func _note_position(id: int) -> void:
	if not _in_bounds(_store.get_position(id)):
		_note_out_of_bounds(id)


func _settlement_of(id: int) -> String:
	return String(_agent_settlement.get(id, _settlement_id))


func _account_of(id: int) -> int:
	return int(_agent_account.get(id, _account_id))


func _work_account_for(id: int):
	return _account_instances.get(_account_of(id), null)


func _log_tick(log: Dictionary, id: int, time: int) -> void:
	if not log.has(id):
		log[id] = []
	var ticks: Array = log[id]
	ticks.append(time)
	log[id] = ticks


func _ticks_of(log: Dictionary, id: int) -> Array[int]:
	var result: Array[int] = []
	var raw: Variant = log.get(id, [])
	if raw is Array:
		for value in raw:
			result.append(int(value))
	return result


func _empty_settlement_counters() -> Dictionary:
	return {
		"due_events": 0,
		"arrival_events": 0,
		"provider_arrivals": 0,
		"hunger_resets": 0,
		"work_entries": 0,
		"work_exits": 0,
		"work_arrivals": 0,
		"work_travel_starts": 0,
		"sleep_decisions": 0,
		"seek_decisions": 0,
		"work_decisions": 0,
		"idle_decisions": 0,
		"night_sleeps": 0,
		"work_window_exits": 0,
		"negative_needs": 0,
		"out_of_bounds": 0,
	}


func _bump_settlement(sid: String, key: String) -> void:
	if not _settlement_counters.has(sid):
		return
	var counters: Dictionary = _settlement_counters[sid]
	counters[key] = int(counters.get(key, 0)) + 1


func _bump_account(aid: int, key: String) -> void:
	if not _account_counters.has(aid):
		return
	var counters: Dictionary = _account_counters[aid]
	counters[key] = int(counters.get(key, 0)) + 1


func _note_work_entry(id: int) -> void:
	_work_entries += 1
	_bump_settlement(_settlement_of(id), "work_entries")
	_bump_account(_account_of(id), "work_entries")


func _note_work_exit(id: int) -> void:
	_work_exits += 1
	_bump_settlement(_settlement_of(id), "work_exits")
	_bump_account(_account_of(id), "work_exits")


func _note_negative_needs(id: int) -> void:
	_negative_needs_events += 1
	_bump_settlement(_settlement_of(id), "negative_needs")


func _note_out_of_bounds(id: int) -> void:
	_out_of_bounds_events += 1
	_bump_settlement(_settlement_of(id), "out_of_bounds")


func _settlement_counters_state() -> Dictionary:
	var result: Dictionary = {}
	for sid in _settlement_ids:
		result[sid] = (
			(_settlement_counters.get(sid, {}) as Dictionary).duplicate(true)
		)
	return result


func _account_counters_state() -> Dictionary:
	var deliveries_by_account: Dictionary = {}
	var ticks_by_account: Dictionary = {}
	if _slice != null:
		for delivery in _slice.accounting_runtime().get_deliveries():
			var aid: int = int(delivery["account_id"])
			deliveries_by_account[aid] = int(
				deliveries_by_account.get(aid, 0)
			) + 1
			ticks_by_account[aid] = int(ticks_by_account.get(aid, 0)) + (
				int(delivery["end"]) - int(delivery["start"])
			)
	var result: Dictionary = {}
	for raw in _accounts:
		var record: Dictionary = raw
		var aid: int = int(record["id"])
		var instance = _account_instances.get(aid, null)
		var counters: Dictionary = _account_counters.get(aid, {})
		result[aid] = {
			"resource_id": int(record.get("resource_id", -1)),
			"work_entries": int(counters.get("work_entries", 0)),
			"work_exits": int(counters.get("work_exits", 0)),
			"work_arrivals": int(counters.get("work_arrivals", 0)),
			"work_travel_starts": int(
				counters.get("work_travel_starts", 0)
			),
			"deliveries": int(deliveries_by_account.get(aid, 0)),
			"delivered_ticks": int(ticks_by_account.get(aid, 0)),
			"participant_count": (
				instance.participant_count() if instance != null else -1
			),
			"active_count": (
				instance.active_count() if instance != null else -1
			),
		}
	return result


func _tile_of(position: Vector2) -> Vector2i:
	return Vector2i(int(round(position.x)), int(round(position.y)))


## Logical position at `now`, taken from the agent's registered motion. A batched
## arrival may be dispatched before the same-tick motion-end event; this returns
## the position the motion resolves to at `now`, exactly as the store will hold
## after that event, so arrival/work logic sees the correct tile.
func _position_at(id: int, now: int) -> Vector2:
	return _slice.position_at(id, now)


func _in_bounds(position: Vector2) -> bool:
	var size: float = float(_world_size)
	return (
		position.x >= 0.0
		and position.y >= 0.0
		and position.x < size
		and position.y < size
	)


func _manhattan_tiles(origin: Vector2i, tile: Vector2i) -> int:
	return abs(origin.x - tile.x) + abs(origin.y - tile.y)


func _always_available(_provider: Dictionary) -> bool:
	return true


func _normalize_config(config: Dictionary, out: Dictionary) -> bool:
	var ok: bool = (
		_normalize_multi(config, out)
		if config.has("settlements") or config.has("accounts")
		else _normalize_single(config, out)
	)
	if not ok:
		return false
	var radius_value = config.get("spawn_radius", 0)
	if typeof(radius_value) != TYPE_INT or int(radius_value) < 0:
		return _config_fail("'spawn_radius' must be an int >= 0")
	out["spawn_radius"] = int(radius_value)
	var food_value = config.get(
		"household_food_per_agent_day",
		BalanceProfileScript.HOUSEHOLD_FOOD_PER_PERSON_DAY
	)
	if not _is_number(food_value) or float(food_value) < 0.0:
		return _config_fail(
			"'household_food_per_agent_day' must be a number >= 0"
		)
	out["household_food_per_agent_day"] = float(food_value)
	return true


func _normalize_single(config: Dictionary, out: Dictionary) -> bool:
	for field in REQUIRED_FIELDS:
		if not config.has(field):
			return _config_fail("missing required field '%s'" % field)

	if typeof(config["seed"]) != TYPE_INT:
		return _config_fail("'seed' must be an int")
	out["seed"] = int(config["seed"])

	if typeof(config["agent_count"]) != TYPE_INT or int(config["agent_count"]) < 1:
		return _config_fail("'agent_count' must be an int >= 1")
	out["agent_count"] = int(config["agent_count"])
	var offset_span: Variant = config.get("agent_offset_span", 10)
	if typeof(offset_span) != TYPE_INT or int(offset_span) < 0:
		return _config_fail("'agent_offset_span' must be an int >= 0")
	out["agent_offset_span"] = int(offset_span)

	if typeof(config["world_size"]) != TYPE_INT or int(config["world_size"]) < 1:
		return _config_fail("'world_size' must be an int >= 1")
	out["world_size"] = int(config["world_size"])
	if not _normalize_terrain_world(config, out):
		return false

	if typeof(config["total_ticks"]) != TYPE_INT or int(config["total_ticks"]) < 1:
		return _config_fail("'total_ticks' must be an int >= 1")
	out["total_ticks"] = int(config["total_ticks"])
	var start_value: Variant = config.get("start_tick", 0)
	if typeof(start_value) != TYPE_INT or int(start_value) < 0:
		return _config_fail("'start_tick' must be an int >= 0")
	out["start_tick"] = int(start_value)

	if (
		typeof(config["settlement_id"]) != TYPE_STRING
		or String(config["settlement_id"]).is_empty()
	):
		return _config_fail("'settlement_id' must be a non-empty string")
	out["settlement_id"] = String(config["settlement_id"])

	if typeof(config["settlement_center"]) != TYPE_VECTOR2I:
		return _config_fail("'settlement_center' must be a Vector2i")
	var center: Vector2i = config["settlement_center"]
	var world_size: int = int(out["world_size"])
	if (
		center.x < 0
		or center.y < 0
		or center.x >= world_size
		or center.y >= world_size
	):
		return _config_fail("'settlement_center' must be inside the world")
	out["settlement_center"] = center

	if (
		typeof(config["provider_resource_id"]) != TYPE_STRING
		or String(config["provider_resource_id"]).is_empty()
	):
		return _config_fail("'provider_resource_id' must be a non-empty string")
	out["provider_resource_id"] = String(config["provider_resource_id"])

	if typeof(config["provider_records"]) != TYPE_ARRAY:
		return _config_fail("'provider_records' must be an array")
	for entry in config["provider_records"]:
		if typeof(entry) != TYPE_DICTIONARY:
			return _config_fail("'provider_records' entries must be dictionaries")
	out["provider_records"] = (config["provider_records"] as Array).duplicate(true)

	if typeof(config["account_id"]) != TYPE_INT or int(config["account_id"]) < 1:
		return _config_fail("'account_id' must be an int >= 1")
	out["account_id"] = int(config["account_id"])

	if (
		typeof(config["account_resource_id"]) != TYPE_INT
		or int(config["account_resource_id"]) < 0
	):
		return _config_fail("'account_resource_id' must be an int >= 0")
	out["account_resource_id"] = int(config["account_resource_id"])

	if (
		typeof(config["account_capacity"]) != TYPE_INT
		or int(config["account_capacity"]) < 0
	):
		return _config_fail("'account_capacity' must be an int >= 0")
	out["account_capacity"] = int(config["account_capacity"])

	if typeof(config["account_cash"]) != TYPE_INT or int(config["account_cash"]) < 0:
		return _config_fail("'account_cash' must be an int >= 0")
	out["account_cash"] = int(config["account_cash"])

	if (
		typeof(config["delivery_callback"]) != TYPE_CALLABLE
		or not (config["delivery_callback"] as Callable).is_valid()
	):
		return _config_fail("'delivery_callback' must be a valid Callable")
	out["delivery_callback"] = config["delivery_callback"]

	if (
		typeof(config["decision_interval"]) != TYPE_INT
		or int(config["decision_interval"]) < 1
	):
		return _config_fail("'decision_interval' must be an int >= 1")
	out["decision_interval"] = int(config["decision_interval"])

	if (
		typeof(config["first_due_span"]) != TYPE_INT
		or int(config["first_due_span"]) < 1
	):
		return _config_fail("'first_due_span' must be an int >= 1")
	out["first_due_span"] = int(config["first_due_span"])

	if (
		typeof(config["ticks_per_tile"]) != TYPE_INT
		or int(config["ticks_per_tile"]) < 1
	):
		return _config_fail("'ticks_per_tile' must be an int >= 1")
	out["ticks_per_tile"] = int(config["ticks_per_tile"])

	if not _is_number(config["hunger_rate"]) or float(config["hunger_rate"]) < 0.0:
		return _config_fail("'hunger_rate' must be a number >= 0")
	out["hunger_rate"] = float(config["hunger_rate"])

	if not _is_number(config["energy_rate"]) or float(config["energy_rate"]) < 0.0:
		return _config_fail("'energy_rate' must be a number >= 0")
	out["energy_rate"] = float(config["energy_rate"])

	if (
		not _is_number(config["sleep_recovery"])
		or float(config["sleep_recovery"]) < 0.0
	):
		return _config_fail("'sleep_recovery' must be a number >= 0")
	out["sleep_recovery"] = float(config["sleep_recovery"])

	if not _is_number(config["max_energy"]) or float(config["max_energy"]) < 0.0:
		return _config_fail("'max_energy' must be a number >= 0")
	out["max_energy"] = float(config["max_energy"])

	if (
		not _is_number(config["start_hunger_base"])
		or float(config["start_hunger_base"]) < 0.0
	):
		return _config_fail("'start_hunger_base' must be a number >= 0")
	out["start_hunger_base"] = float(config["start_hunger_base"])

	if (
		typeof(config["start_hunger_span"]) != TYPE_INT
		or int(config["start_hunger_span"]) < 1
	):
		return _config_fail("'start_hunger_span' must be an int >= 1")
	out["start_hunger_span"] = int(config["start_hunger_span"])

	if (
		not _is_number(config["start_energy_base"])
		or float(config["start_energy_base"]) < 0.0
	):
		return _config_fail("'start_energy_base' must be a number >= 0")
	out["start_energy_base"] = float(config["start_energy_base"])

	if (
		typeof(config["start_energy_span"]) != TYPE_INT
		or int(config["start_energy_span"]) < 1
	):
		return _config_fail("'start_energy_span' must be an int >= 1")
	out["start_energy_span"] = int(config["start_energy_span"])

	var settlement_ids: Array = [String(out["settlement_id"])]
	if not _normalize_accounting_term(config, out):
		return false
	if not _normalize_workplaces(
		config, out, settlement_ids, int(out["world_size"])
	):
		return false
	if not _normalize_daily(config, out):
		return false

	return true


func _normalize_multi(config: Dictionary, out: Dictionary) -> bool:
	for field in MULTI_REQUIRED_FIELDS:
		if not config.has(field):
			return _config_fail("missing required field '%s'" % field)
	if not _normalize_common(config, out):
		return false

	var world_size: int = int(out["world_size"])

	var settlements_value: Variant = config["settlements"]
	if (
		typeof(settlements_value) != TYPE_ARRAY
		or (settlements_value as Array).is_empty()
	):
		return _config_fail("'settlements' must be a non-empty array")
	var settlements: Array = []
	var seen_settlements: Dictionary = {}
	var seen_settlement_accounts: Dictionary = {}
	for raw in settlements_value:
		if typeof(raw) != TYPE_DICTIONARY:
			return _config_fail("'settlements' entries must be dictionaries")
		var record: Dictionary = raw
		if not _is_non_empty_string(record.get("id", null)):
			return _config_fail("settlement 'id' must be a non-empty string")
		var sid: String = String(record["id"])
		if seen_settlements.has(sid):
			return _config_fail("duplicate settlement id '%s'" % sid)
		seen_settlements[sid] = true
		if not record.has("center"):
			return _config_fail("settlement '%s' is missing 'center'" % sid)
		var center: Vector2i = _normalize_tile_value(record["center"])
		if (
			center.x < 0
			or center.y < 0
			or center.x >= world_size
			or center.y >= world_size
		):
			return _config_fail(
				"settlement '%s' 'center' must be inside the world" % sid
			)
		var account_value: Variant = record.get("account_id", null)
		if typeof(account_value) != TYPE_INT or int(account_value) < 1:
			return _config_fail(
				"settlement '%s' 'account_id' must be an int >= 1" % sid
			)
		var settlement_account: int = int(account_value)
		if seen_settlement_accounts.has(settlement_account):
			return _config_fail(
				"settlements must not share account id %d"
				% settlement_account
			)
		seen_settlement_accounts[settlement_account] = true
		settlements.append({
			"id": sid,
			"center": center,
			"account_id": settlement_account,
		})
	out["settlements"] = settlements

	var accounts_value: Variant = config["accounts"]
	if (
		typeof(accounts_value) != TYPE_ARRAY
		or (accounts_value as Array).is_empty()
	):
		return _config_fail("'accounts' must be a non-empty array")
	var accounts: Array = []
	var seen_accounts: Dictionary = {}
	for raw in accounts_value:
		if typeof(raw) != TYPE_DICTIONARY:
			return _config_fail("'accounts' entries must be dictionaries")
		var record: Dictionary = raw
		var id_value: Variant = record.get("id", null)
		if typeof(id_value) != TYPE_INT or int(id_value) < 1:
			return _config_fail("account 'id' must be an int >= 1")
		var aid: int = int(id_value)
		if seen_accounts.has(aid):
			return _config_fail("duplicate account id %d" % aid)
		seen_accounts[aid] = true
		var resource_value: Variant = record.get("resource_id", null)
		if typeof(resource_value) != TYPE_INT or int(resource_value) < 0:
			return _config_fail(
				"account %d 'resource_id' must be an int >= 0" % aid
			)
		var capacity_value: Variant = record.get("capacity", null)
		if typeof(capacity_value) != TYPE_INT or int(capacity_value) < 0:
			return _config_fail(
				"account %d 'capacity' must be an int >= 0" % aid
			)
		var cash_value: Variant = record.get("cash", null)
		if typeof(cash_value) != TYPE_INT or int(cash_value) < 0:
			return _config_fail(
				"account %d 'cash' must be an int >= 0" % aid
			)
		accounts.append({
			"id": aid,
			"resource_id": int(resource_value),
			"capacity": int(capacity_value),
			"cash": int(cash_value),
		})
	out["accounts"] = accounts

	for record in settlements:
		if not seen_accounts.has(int(record["account_id"])):
			return _config_fail(
				"settlement '%s' references unknown account %d"
				% [String(record["id"]), int(record["account_id"])]
			)

	var providers_value: Variant = config["providers"]
	if (
		typeof(providers_value) != TYPE_ARRAY
		or (providers_value as Array).is_empty()
	):
		return _config_fail("'providers' must be a non-empty array")
	var providers: Array = []
	var seen_providers: Dictionary = {}
	var settlement_has_provider: Dictionary = {}
	var settlement_resources: Dictionary = {}
	for raw in providers_value:
		if typeof(raw) != TYPE_DICTIONARY:
			return _config_fail("'providers' entries must be dictionaries")
		var record: Dictionary = raw
		if not _is_non_empty_string(record.get("id", null)):
			return _config_fail("provider 'id' must be a non-empty string")
		var pid: String = String(record["id"])
		if seen_providers.has(pid):
			return _config_fail("duplicate provider id '%s'" % pid)
		seen_providers[pid] = true
		if not _is_non_empty_string(record.get("settlement_id", null)):
			return _config_fail(
				"provider '%s' 'settlement_id' must be a non-empty string"
				% pid
			)
		var sid: String = String(record["settlement_id"])
		if not seen_settlements.has(sid):
			return _config_fail(
				"provider '%s' references unknown settlement '%s'"
				% [pid, sid]
			)
		if not _is_non_empty_string(record.get("resource_id", null)):
			return _config_fail(
				"provider '%s' 'resource_id' must be a non-empty string" % pid
			)
		var resource_id: String = String(record["resource_id"])
		if not record.has("tile"):
			return _config_fail("provider '%s' is missing 'tile'" % pid)
		var tile: Vector2i = _normalize_tile_value(record["tile"])
		if (
			tile.x < 0
			or tile.y < 0
			or tile.x >= world_size
			or tile.y >= world_size
		):
			return _config_fail(
				"provider '%s' 'tile' must be inside the world" % pid
			)
		if (
			settlement_resources.has(sid)
			and String(settlement_resources[sid]) != resource_id
		):
			return _config_fail(
				"settlement '%s' providers must share one 'resource_id'"
				% sid
			)
		settlement_resources[sid] = resource_id
		settlement_has_provider[sid] = true
		providers.append({
			"id": pid,
			"settlement_id": sid,
			"resource_id": resource_id,
			"tile": tile,
		})
	for sid in seen_settlements.keys():
		if not settlement_has_provider.has(sid):
			return _config_fail(
				"settlement '%s' must declare at least one provider"
				% String(sid)
			)
	out["providers"] = providers
	var settlement_ids: Array = []
	for record in settlements:
		settlement_ids.append(String(record["id"]))
	if not _normalize_workplaces(config, out, settlement_ids, world_size):
		return false
	return true


## Validates the optional `workplaces` array against the known settlements and
## world bounds. Absence is valid (fallback to the settlement center). When
## present the array must be non-empty, workplace ids unique, every
## `settlement_id` known, every tile inside the world, and every settlement must
## own at least one workplace. An optional `job_id`, when present, must be a
## non-empty string and is kept as metadata. Anything invalid rejects the whole
## config.
func _normalize_workplaces(
	config: Dictionary,
	out: Dictionary,
	settlement_ids: Array,
	world_size: int
) -> bool:
	if not config.has("workplaces"):
		return true
	var value: Variant = config["workplaces"]
	if typeof(value) != TYPE_ARRAY or (value as Array).is_empty():
		return _config_fail("'workplaces' must be a non-empty array")
	var workplaces: Array = []
	var seen_ids: Dictionary = {}
	var per_settlement: Dictionary = {}
	for raw in value:
		if typeof(raw) != TYPE_DICTIONARY:
			return _config_fail("'workplaces' entries must be dictionaries")
		var record: Dictionary = raw
		if not _is_non_empty_string(record.get("id", null)):
			return _config_fail("workplace 'id' must be a non-empty string")
		var wid: String = String(record["id"])
		if seen_ids.has(wid):
			return _config_fail("duplicate workplace id '%s'" % wid)
		seen_ids[wid] = true
		if not _is_non_empty_string(record.get("settlement_id", null)):
			return _config_fail(
				"workplace '%s' 'settlement_id' must be a non-empty string"
				% wid
			)
		var sid: String = String(record["settlement_id"])
		if not settlement_ids.has(sid):
			return _config_fail(
				"workplace '%s' references unknown settlement '%s'"
				% [wid, sid]
			)
		if not record.has("tile"):
			return _config_fail("workplace '%s' is missing 'tile'" % wid)
		var tile: Vector2i = _normalize_tile_value(record["tile"])
		if (
			tile.x < 0
			or tile.y < 0
			or tile.x >= world_size
			or tile.y >= world_size
		):
			return _config_fail(
				"workplace '%s' 'tile' must be inside the world" % wid
			)
		var normalized_workplace: Dictionary = {
			"id": wid,
			"settlement_id": sid,
			"tile": tile,
		}
		if record.has("job_id"):
			if not _is_non_empty_string(record["job_id"]):
				return _config_fail(
					"workplace '%s' 'job_id' must be a non-empty string" % wid
				)
			normalized_workplace["job_id"] = String(record["job_id"])
		workplaces.append(normalized_workplace)
		if not per_settlement.has(sid):
			per_settlement[sid] = 0
		per_settlement[sid] = int(per_settlement[sid]) + 1
	for sid in settlement_ids:
		if not per_settlement.has(String(sid)):
			return _config_fail(
				"settlement '%s' must declare at least one workplace"
				% String(sid)
			)
	out["workplaces"] = workplaces
	return true


func _normalize_terrain_world(config: Dictionary, out: Dictionary) -> bool:
	var value = config.get("terrain_world", true)
	if typeof(value) != TYPE_BOOL:
		return _config_fail("'terrain_world' must be a bool")
	out["terrain_world"] = bool(value)
	return true


func _normalize_common(config: Dictionary, out: Dictionary) -> bool:
	if typeof(config["seed"]) != TYPE_INT:
		return _config_fail("'seed' must be an int")
	out["seed"] = int(config["seed"])

	if typeof(config["agent_count"]) != TYPE_INT or int(config["agent_count"]) < 1:
		return _config_fail("'agent_count' must be an int >= 1")
	out["agent_count"] = int(config["agent_count"])
	var offset_span: Variant = config.get("agent_offset_span", 10)
	if typeof(offset_span) != TYPE_INT or int(offset_span) < 0:
		return _config_fail("'agent_offset_span' must be an int >= 0")
	out["agent_offset_span"] = int(offset_span)

	if typeof(config["world_size"]) != TYPE_INT or int(config["world_size"]) < 1:
		return _config_fail("'world_size' must be an int >= 1")
	out["world_size"] = int(config["world_size"])
	if not _normalize_terrain_world(config, out):
		return false

	if typeof(config["total_ticks"]) != TYPE_INT or int(config["total_ticks"]) < 1:
		return _config_fail("'total_ticks' must be an int >= 1")
	out["total_ticks"] = int(config["total_ticks"])
	var start_value: Variant = config.get("start_tick", 0)
	if typeof(start_value) != TYPE_INT or int(start_value) < 0:
		return _config_fail("'start_tick' must be an int >= 0")
	out["start_tick"] = int(start_value)

	if (
		typeof(config["delivery_callback"]) != TYPE_CALLABLE
		or not (config["delivery_callback"] as Callable).is_valid()
	):
		return _config_fail("'delivery_callback' must be a valid Callable")
	out["delivery_callback"] = config["delivery_callback"]

	if (
		typeof(config["decision_interval"]) != TYPE_INT
		or int(config["decision_interval"]) < 1
	):
		return _config_fail("'decision_interval' must be an int >= 1")
	out["decision_interval"] = int(config["decision_interval"])

	if (
		typeof(config["first_due_span"]) != TYPE_INT
		or int(config["first_due_span"]) < 1
	):
		return _config_fail("'first_due_span' must be an int >= 1")
	out["first_due_span"] = int(config["first_due_span"])

	if (
		typeof(config["ticks_per_tile"]) != TYPE_INT
		or int(config["ticks_per_tile"]) < 1
	):
		return _config_fail("'ticks_per_tile' must be an int >= 1")
	out["ticks_per_tile"] = int(config["ticks_per_tile"])

	if not _is_number(config["hunger_rate"]) or float(config["hunger_rate"]) < 0.0:
		return _config_fail("'hunger_rate' must be a number >= 0")
	out["hunger_rate"] = float(config["hunger_rate"])

	if not _is_number(config["energy_rate"]) or float(config["energy_rate"]) < 0.0:
		return _config_fail("'energy_rate' must be a number >= 0")
	out["energy_rate"] = float(config["energy_rate"])

	if (
		not _is_number(config["sleep_recovery"])
		or float(config["sleep_recovery"]) < 0.0
	):
		return _config_fail("'sleep_recovery' must be a number >= 0")
	out["sleep_recovery"] = float(config["sleep_recovery"])

	if not _is_number(config["max_energy"]) or float(config["max_energy"]) < 0.0:
		return _config_fail("'max_energy' must be a number >= 0")
	out["max_energy"] = float(config["max_energy"])

	if (
		not _is_number(config["start_hunger_base"])
		or float(config["start_hunger_base"]) < 0.0
	):
		return _config_fail("'start_hunger_base' must be a number >= 0")
	out["start_hunger_base"] = float(config["start_hunger_base"])

	if (
		typeof(config["start_hunger_span"]) != TYPE_INT
		or int(config["start_hunger_span"]) < 1
	):
		return _config_fail("'start_hunger_span' must be an int >= 1")
	out["start_hunger_span"] = int(config["start_hunger_span"])

	if (
		not _is_number(config["start_energy_base"])
		or float(config["start_energy_base"]) < 0.0
	):
		return _config_fail("'start_energy_base' must be a number >= 0")
	out["start_energy_base"] = float(config["start_energy_base"])

	if (
		typeof(config["start_energy_span"]) != TYPE_INT
		or int(config["start_energy_span"]) < 1
	):
		return _config_fail("'start_energy_span' must be an int >= 1")
	out["start_energy_span"] = int(config["start_energy_span"])

	if not _normalize_accounting_term(config, out):
		return false

	if not _normalize_daily(config, out):
		return false

	return true


## Validates the optional `accounting_term_ticks` scheduling field. Absence is
## valid and keeps the WorkAccount default of 30. Any non-integer or value below
## 1 rejects the whole configuration.
func _normalize_accounting_term(config: Dictionary, out: Dictionary) -> bool:
	var term_ticks: int = WorkAccountScript.TERM_TICKS
	if config.has("accounting_term_ticks"):
		var value: Variant = config["accounting_term_ticks"]
		if typeof(value) != TYPE_INT or int(value) < 1:
			return _config_fail("'accounting_term_ticks' must be an int >= 1")
		term_ticks = int(value)
	out["accounting_term_ticks"] = term_ticks
	var stagger: int = 0
	if config.has("accounting_stagger_ticks"):
		var stagger_value: Variant = config["accounting_stagger_ticks"]
		if typeof(stagger_value) != TYPE_INT or int(stagger_value) < 0:
			return _config_fail("'accounting_stagger_ticks' must be an int >= 0")
		stagger = int(stagger_value)
		if stagger >= term_ticks:
			return _config_fail("'accounting_stagger_ticks' must be < accounting_term_ticks")
	out["accounting_stagger_ticks"] = stagger
	var chunk: int = 0
	if config.has("accounting_delivery_chunk_size"):
		var chunk_value: Variant = config["accounting_delivery_chunk_size"]
		if typeof(chunk_value) != TYPE_INT or int(chunk_value) < 0:
			return _config_fail(
				"'accounting_delivery_chunk_size' must be an int >= 0"
			)
		chunk = int(chunk_value)
	out["accounting_delivery_chunk_size"] = chunk
	return true


## Validates the optional daily schedule. Absence of all five fields is valid and
## leaves the previous behavior unchanged. A partial declaration or any invalid
## tick (negative, outside `ticks_per_day`, or an empty night/work window)
## rejects the whole configuration.
func _normalize_daily(config: Dictionary, out: Dictionary) -> bool:
	var present: int = 0
	for field in DAILY_FIELDS:
		if config.has(field):
			present += 1
	if present == 0:
		return true
	if present != DAILY_FIELDS.size():
		for field in DAILY_FIELDS:
			if not config.has(field):
				return _config_fail(
					"daily schedule requires '%s' together with the other daily fields"
					% field
				)
	var ticks_per_day_value: Variant = config["ticks_per_day"]
	if (
		typeof(ticks_per_day_value) != TYPE_INT
		or int(ticks_per_day_value) < 1
	):
		return _config_fail("'ticks_per_day' must be an int >= 1")
	var ticks_per_day: int = int(ticks_per_day_value)
	for field in [
		"night_start_tick",
		"night_end_tick",
		"work_start_tick",
		"work_end_tick",
	]:
		var value: Variant = config[field]
		if typeof(value) != TYPE_INT:
			return _config_fail("'%s' must be an int" % field)
		var tick: int = int(value)
		if tick < 0 or tick >= ticks_per_day:
			return _config_fail(
				"'%s' must be >= 0 and < ticks_per_day" % field
			)
		out[field] = tick
	if int(out["night_start_tick"]) == int(out["night_end_tick"]):
		return _config_fail("'night_start_tick' and 'night_end_tick' must differ")
	if int(out["work_start_tick"]) == int(out["work_end_tick"]):
		return _config_fail("'work_start_tick' and 'work_end_tick' must differ")
	out["ticks_per_day"] = ticks_per_day
	return true


func _config_fail(message: String) -> bool:
	_config_error = message
	return false


func _is_number(value: Variant) -> bool:
	return typeof(value) == TYPE_INT or typeof(value) == TYPE_FLOAT


func _is_non_empty_string(value: Variant) -> bool:
	return typeof(value) == TYPE_STRING and not String(value).is_empty()


func _is_integral_number(value: Variant) -> bool:
	if typeof(value) == TYPE_INT:
		return true
	if typeof(value) == TYPE_FLOAT:
		var number: float = value
		return is_equal_approx(number, round(number))
	return false


func _normalize_tile_value(value: Variant) -> Vector2i:
	if value is Vector2i:
		var tile: Vector2i = value
		if tile.x < 0 or tile.y < 0:
			return Vector2i(-1, -1)
		return tile
	if typeof(value) != TYPE_ARRAY:
		return Vector2i(-1, -1)
	var array: Array = value
	if (
		array.size() != 2
		or not _is_integral_number(array[0])
		or not _is_integral_number(array[1])
	):
		return Vector2i(-1, -1)
	var x: int = int(round(float(array[0])))
	var y: int = int(round(float(array[1])))
	if x < 0 or y < 0:
		return Vector2i(-1, -1)
	return Vector2i(x, y)


func _reset_fields() -> void:
	_configured = false
	_config = {}
	_kernel = null
	_store = null
	_slice = null
	_model = null
	_account = null
	_world = null
	_injected_world = null
	_world_content = {}
	_farming = null
	_resource_state = null
	_multi_mode = false
	_settlements.clear()
	_accounts.clear()
	_providers.clear()
	_settlement_ids.clear()
	_settlement_centers.clear()
	_settlement_accounts.clear()
	_settlement_resources.clear()
	_account_instances.clear()
	_agent_settlement.clear()
	_agent_account.clear()
	_agent_phase.clear()
	_settlement_counters.clear()
	_account_counters.clear()
	_workplace_mode = false
	_explicit_workplaces = false
	_workplaces.clear()
	_workplaces_by_settlement.clear()
	_agent_workplace.clear()
	_at_work.clear()
	_field_seed_stock.clear()
	_field_grain_stock.clear()
	_field_sow_count = 0
	_field_harvest_count = 0
	_field_seed_reserved = 0
	_food_consumed = 0
	_food_shortage_events = 0
	_food_next_day = 1
	_grain_ledger.clear()
	_grain_history.clear()
	_grain_ledger_year = 1
	_livestock_product_stock.clear()
	_livestock_meat_stock.clear()
	_livestock_feed_consumed = 0
	_livestock_produced = 0
	_livestock_shortages = 0
	_livestock_deaths = 0
	_livestock_births = 0
	_livestock_slaughtered = 0
	_livestock_cares = 0
	_livestock_next_day = 1
	_work_arrival_log.clear()
	_work_entry_log.clear()
	_daily_mode = false
	_ticks_per_day = 0
	_night_start_tick = 0
	_night_end_tick = 0
	_work_start_tick = 0
	_work_end_tick = 0
	_sleep_wake_log.clear()
	_accounting_term_ticks = WorkAccountScript.TERM_TICKS
	_settlement_id = ""
	_provider_resource_id = ""
	_provider_records = []
	_settlement_center = Vector2i.ZERO
	_account_id = 0
	_agent_count = 0
	_agent_offset_span = 0
	_agent_phase.clear()
	_world_size = 0
	_total_ticks = 0
	_start_tick = 0
	_decision_interval = 0
	_first_due_span = 0
	_ticks_per_tile = 0
	_hunger_rate = 0.0
	_energy_rate = 0.0
	_sleep_recovery = 0.0
	_max_energy = 0.0
	_agent_ids.clear()
	_last_update.clear()
	_due_token.clear()
	_traveling.clear()
	_travel_goal.clear()
	_travel_provider_settlement.clear()
	_pending_time.clear()
	_batch_entries.clear()
	_batch_event_keys.clear()
	_agent_batch_key.clear()
	_arrival_entries.clear()
	_arrival_event_keys.clear()
	_agent_arrival_key.clear()
	_work_arrival_entries.clear()
	_work_arrival_event_keys.clear()
	_agent_work_arrival_key.clear()
	_processed_tick.clear()
	_next_token = 1
	_provider_arrivals = 0
	_hunger_resets = 0
	_work_entries = 0
	_work_exits = 0
	_work_arrivals = 0
	_work_travel_starts = 0
	_sleep_decisions = 0
	_seek_decisions = 0
	_work_decisions = 0
	_idle_decisions = 0
	_night_sleeps = 0
	_work_window_exits = 0
	_negative_needs_events = 0
	_out_of_bounds_events = 0
	_due_events_processed = 0
	_due_batches_processed = 0
	_due_batch_max = 0
	_stale_due_entries = 0
	_arrival_batch_max = 0
	_stale_arrival_entries = 0
	_work_batch_max = 0
	_stale_work_entries = 0
	_season_events_processed = 0
	_next_season_day = 1
	_arrival_events_processed = 0
	_run_events = 0
