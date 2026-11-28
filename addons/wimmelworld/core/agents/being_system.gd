class_name WWBeingSystem
extends WWSystem

## M3a: needs, daily schedule, jobs, production, shop purchases and carriers.
##
## Workers produce goods at their workplace. Carriers move goods from
## producers to storage/market. Hungry beings buy food at the market; if they
## cannot afford it they forage (or beg if they are beggars).

var map: WWWorldMap
var pathfinder: WWPathfinder
var road_graph: WWRoadGraph
var economy = null
var animal_system = null
var faction_system = null
var necromancer_system = null
var beings: Array = []
var home_food: Dictionary = {}
var food_sources: Array = []
var food_sources_by_settlement: Dictionary = {}
const FOOD_CELL_SIZE := 16
var _food_buckets_by_settlement: Dictionary = {}
var _food_buckets_global: Dictionary = {}
var reserved: Dictionary = {}
var market_food_cap: int = MARKET_FOOD_CAP
var harvest_yield_multiplier: float = 1.0

const HUNGER_PER_TICK := 1.0 / (6.0 * 3600.0)
const ENERGY_PER_TICK := 1.0 / (16.0 * 3600.0)
const SLEEP_RECOVERY_PER_TICK := 1.0 / (8.0 * 3600.0)
const HUNGER_URGENT := 0.7
const ENERGY_TIRED := 0.25
const WORK_START_HOUR := 7
const WORK_END_HOUR := 17
const HOME_FOOD_START := 6

const WORK_BATCH_TICKS := 30
const WORK_BATCH_AMOUNT := 4
const WAGE_INTERVAL := 3600
const SEGMENT_COST_CACHE_LIMIT := 65536
const CROP_HARVEST_FOOD := 12
const CARRIER_CAPACITY := 10
const CARRIER_COUNT := 2
const BUILDER_COUNT := 1
const FOOD_PRICE := 2
const BUY_AMOUNT := 3
const MARKET_FOOD_CAP := 80
const STORAGE_CAP := 200
const WORKPLACE_STOCK_CAP := 60
const MIN_TRANSPORT_LOAD := 4
const GATHER_RADIUS := 40.0
const COTTAGE_SIZE := Vector2i(3, 2)
const COTTAGE_CAPACITY := 4
const COTTAGE_WOOD := 12
const COTTAGE_STONE := 6
const DOUBLE_HOUSE_SIZE := Vector2i(4, 3)
const DOUBLE_HOUSE_CAPACITY := 8
const DOUBLE_HOUSE_WOOD := 20
const DOUBLE_HOUSE_STONE := 10
const HOUSE_BUILD_TICKS := 240
const PLANNER_INTERVAL := 60

const EVENT_BEING := &"being"
const EVENT_PHASE := &"phase"
const EVENT_PLANNER := &"planner"
const EVENT_LIFE := &"life"
const EVENT_FAST := &"fast"
const EVENT_WOOD_ACCOUNT := &"wood_account"
const WoodAccountScript = preload("res://addons/wimmelworld/core/economy/wood_work_account.gd")
const PLANNER_EVENT_INTERVAL := 300
const PHASE_SPREAD_SECONDS := 1

var performance_mode := false
var default_fastpath_enabled := true
var stable_work_enabled := false
var wood_accounting_enabled := false
var _wood_accounts: Dictionary = {}
var _wood_account_by_being: Dictionary = {}
var debug_wood_account_terms := 0
var debug_wood_account_contributions := 0
var food_spatial_index_enabled := true
var transport_source_filter_enabled := true
var transport_candidate_index_enabled := true
var market_index_enabled := true
var _market_by_settlement: Dictionary = {}
var _market_global_index := -1
var _market_index_version := -1
var _transport_candidates_by_settlement: Dictionary = {}
var _transport_candidates_version := -1
var default_fastpath_calls := 0
var _next_id := 1
var _planner_accum := 0
var _by_id: Dictionary = {}
var debug_event_calls := 0
var debug_event_usec := 0
var debug_reason_calls: Dictionary = {}
var debug_reason_usec: Dictionary = {}
var debug_settle_usec := 0
var debug_reevaluate_usec := 0
var debug_schedule_usec := 0
var debug_desired_usec := 0
var debug_sync_usec := 0
var debug_at_target_usec := 0
var debug_perform_usec := 0
var debug_assign_usec := 0
var debug_path_assign_calls := 0
var debug_path_target_unchanged := 0
var debug_path_active_skips := 0
var debug_path_target_clears := 0
var debug_path_search_calls := 0
var debug_path_road_calls := 0
var debug_path_empty := 0
var debug_path_cache_hits := 0
var debug_path_direct := 0
var debug_path_search_usec := 0
var debug_path_copy_usec := 0
var debug_path_duration_usec := 0
var debug_path_set_usec := 0
var segment_cost_cache_enabled := true
var _segment_costs: Dictionary = {}
var _segment_cost_version := -1
var _segment_cost_road_version := -1
var _segment_cost_path_version := -1
var debug_path_segments := 0
var debug_path_terrain_queries := 0
var debug_path_segment_hits := 0
var debug_path_segment_misses := 0
var debug_path_segment_repeats := 0
var debug_path_pairs: Dictionary = {}
var debug_path_pair_repeats := 0
var debug_step_path_calls := 0
var debug_step_path_search_usec := 0
var debug_step_path_copy_usec := 0
var debug_step_path_duration_usec := 0
var debug_step_path_set_usec := 0
var debug_unreachable_work_beings: Dictionary = {}
var debug_unreachable_work_places: Dictionary = {}
var debug_unreachable_same_component := 0
var debug_unreachable_different_component := 0
var debug_unreachable_target_blocked := 0
var debug_unreachable_same_settlement := 0
var debug_unreachable_different_settlement := 0
var debug_unreachable_by_workplace: Dictionary = {}
var debug_unreachable_examples: Array = []
var debug_produced_amount := 0
var debug_production_batches := 0
var debug_jobs_rejected_unreachable := 0
var debug_trace_events := false
var debug_step_reasons: Dictionary = {}
var debug_step_reason_usec: Dictionary = {}
var debug_step_ids: Dictionary = {}
var debug_step_new_events: Dictionary = {}
var debug_trace_sources := false
var debug_source_counts: Dictionary = {}
var debug_processed_source_counts: Dictionary = {}
var debug_source_usec: Dictionary = {}
var debug_step_sources: Dictionary = {}
var debug_step_source_planned: Dictionary = {}


var debug_food_scan_calls := 0
var debug_food_scan_candidates := 0
var debug_food_scan_hits := 0
var debug_food_scan_usec := 0
var debug_food_arrival_calls := 0
var debug_food_arrival_candidates := 0
var debug_food_arrival_hits := 0
var debug_food_arrival_usec := 0
var debug_market_calls := 0
var debug_market_checks := 0
var debug_market_usec := 0
var debug_market_arrival_calls := 0
var debug_market_arrival_checks := 0
var debug_market_arrival_usec := 0
var debug_can_buy_calls := 0
var debug_can_buy_usec := 0
var debug_can_buy_arrival_calls := 0
var debug_can_buy_arrival_usec := 0
var debug_home_food_calls := 0
var debug_home_food_usec := 0
var debug_home_food_arrival_calls := 0
var debug_home_food_arrival_usec := 0
var debug_travel_calls := 0
var debug_travel_usec := 0
var debug_travel_arrival_calls := 0
var debug_travel_arrival_usec := 0

var debug_carrier_calls := 0
var debug_carrier_usec := 0
var debug_carrier_arrival_calls := 0
var debug_carrier_arrival_usec := 0
var debug_builder_calls := 0
var debug_builder_usec := 0
var debug_builder_arrival_calls := 0
var debug_builder_arrival_usec := 0
var debug_transport_calls := 0
var debug_transport_usec := 0
var debug_transport_arrival_calls := 0
var debug_transport_arrival_usec := 0
var debug_source_good_calls := 0
var debug_source_good_checks := 0
var debug_source_good_usec := 0
var debug_source_good_arrival_usec := 0

var debug_default_sched_prefix_usec := 0
var debug_default_sched_needs_usec := 0
var debug_default_sched_phase_usec := 0
var debug_default_sched_post_usec := 0
var debug_default_sched_event_usec := 0
var debug_source_good_available_checks := 0
var debug_source_good_skip_empty := 0
var debug_source_good_skip_settlement := 0
var debug_source_good_found := 0
var debug_stale_being_events := 0
var debug_construction_calls := 0
var debug_construction_usec := 0
var debug_construction_arrival_usec := 0
var debug_default_calls := 0
var debug_default_fastpath := 0
var debug_default_activity_changed := 0
var debug_default_target_changed := 0
var debug_default_path_assigned := 0
var debug_default_random_target := 0
var debug_default_at_target := 0
var debug_default_performed := 0
var debug_default_noop := 0
var debug_default_new_events := 0
var debug_default_activity_result: Dictionary = {}
var debug_default_sync_usec := 0
var debug_default_settle_usec := 0
var debug_default_desired_usec := 0
var debug_default_at_target_usec := 0
var debug_default_assign_usec := 0
var debug_default_perform_usec := 0
var debug_default_schedule_usec := 0
var debug_arrival_calls := 0
var debug_arrival_activity_changed := 0
var debug_arrival_target_changed := 0
var debug_arrival_path_assigned := 0
var debug_arrival_random_target := 0
var debug_arrival_at_target := 0
var debug_arrival_performed := 0
var debug_arrival_noop := 0
var debug_arrival_new_events := 0
var debug_arrival_activity_result: Dictionary = {}
var debug_arrival_handler_usec := 0
var debug_arrival_sync_usec := 0
var debug_arrival_settle_usec := 0
var debug_arrival_desired_usec := 0
var debug_arrival_at_target_usec := 0
var debug_arrival_assign_usec := 0
var debug_arrival_perform_usec := 0
var debug_arrival_schedule_usec := 0
var _active_source: StringName = &"other"
var debug_settle_calls := 0
var debug_settle_wages_usec := 0
var debug_settle_production_usec := 0
var debug_settle_harvest_usec := 0
var debug_settle_hunt_usec := 0
var debug_settle_slaughter_usec := 0
var debug_settle_build_usec := 0
var debug_resource_scan_calls := 0
var debug_resource_scan_usec := 0
var debug_resource_scan_tiles := 0
const RESOURCE_CELL_SIZE := 16
var _resource_buckets: Dictionary = {}
var _resource_index_version := -1
var _jobs_dirty := false
var births_total := 0
var deaths_total := 0


func reset_debug_stats() -> void:
	debug_event_calls = 0
	debug_event_usec = 0
	debug_reason_calls.clear()
	debug_reason_usec.clear()
	debug_settle_usec = 0
	debug_reevaluate_usec = 0
	debug_desired_usec = 0
	debug_schedule_usec = 0
	debug_sync_usec = 0
	debug_at_target_usec = 0
	debug_perform_usec = 0
	debug_assign_usec = 0
	debug_path_assign_calls = 0
	debug_path_target_unchanged = 0
	debug_path_active_skips = 0
	debug_path_target_clears = 0
	debug_path_search_calls = 0
	debug_path_road_calls = 0
	debug_path_empty = 0
	debug_path_cache_hits = 0
	debug_path_direct = 0
	debug_path_search_usec = 0
	debug_path_copy_usec = 0
	debug_path_duration_usec = 0
	debug_path_set_usec = 0
	debug_path_segments = 0
	debug_path_terrain_queries = 0
	debug_path_segment_hits = 0
	debug_path_segment_misses = 0
	debug_path_segment_repeats = 0
	debug_path_pairs.clear()
	debug_path_pair_repeats = 0
	debug_unreachable_work_beings.clear()
	debug_unreachable_work_places.clear()
	debug_unreachable_same_component = 0
	debug_unreachable_different_component = 0
	debug_unreachable_target_blocked = 0
	debug_unreachable_same_settlement = 0
	debug_unreachable_different_settlement = 0
	debug_unreachable_by_workplace.clear()
	debug_unreachable_examples.clear()
	debug_produced_amount = 0
	debug_production_batches = 0
	debug_jobs_rejected_unreachable = 0
	debug_step_reasons.clear()
	debug_step_reason_usec.clear()
	debug_step_ids.clear()
	debug_step_new_events.clear()
	debug_step_sources.clear()
	debug_step_source_planned.clear()
	debug_source_counts.clear()
	debug_processed_source_counts.clear()
	debug_source_usec.clear()
	debug_food_scan_calls = 0
	debug_food_scan_candidates = 0
	debug_food_scan_hits = 0
	debug_food_scan_usec = 0
	debug_food_arrival_calls = 0
	debug_food_arrival_candidates = 0
	debug_food_arrival_hits = 0
	debug_food_arrival_usec = 0
	debug_market_calls = 0
	debug_market_checks = 0
	debug_market_usec = 0
	debug_market_arrival_calls = 0
	debug_market_arrival_checks = 0
	debug_market_arrival_usec = 0
	debug_can_buy_calls = 0
	debug_can_buy_usec = 0
	debug_can_buy_arrival_calls = 0
	debug_can_buy_arrival_usec = 0
	debug_home_food_calls = 0
	debug_home_food_usec = 0
	debug_home_food_arrival_calls = 0
	debug_home_food_arrival_usec = 0
	debug_travel_calls = 0
	debug_travel_usec = 0
	debug_travel_arrival_calls = 0
	debug_travel_arrival_usec = 0
	debug_carrier_calls = 0
	debug_carrier_usec = 0
	debug_carrier_arrival_calls = 0
	debug_carrier_arrival_usec = 0
	debug_builder_calls = 0
	debug_builder_usec = 0
	debug_builder_arrival_calls = 0
	debug_builder_arrival_usec = 0
	debug_transport_calls = 0
	debug_transport_usec = 0
	debug_transport_arrival_calls = 0
	debug_transport_arrival_usec = 0
	debug_source_good_calls = 0
	debug_source_good_checks = 0
	debug_source_good_usec = 0
	debug_source_good_arrival_usec = 0
	debug_default_sched_prefix_usec = 0
	debug_default_sched_needs_usec = 0
	debug_default_sched_phase_usec = 0
	debug_default_sched_post_usec = 0
	debug_default_sched_event_usec = 0
	debug_source_good_available_checks = 0
	debug_source_good_skip_empty = 0
	debug_source_good_skip_settlement = 0
	debug_source_good_found = 0
	debug_stale_being_events = 0
	debug_construction_calls = 0
	debug_construction_usec = 0
	debug_construction_arrival_usec = 0
	debug_default_calls = 0
	debug_default_activity_changed = 0
	debug_default_target_changed = 0
	debug_default_path_assigned = 0
	debug_default_random_target = 0
	debug_default_at_target = 0
	debug_default_performed = 0
	debug_default_noop = 0
	debug_default_new_events = 0
	debug_default_activity_result.clear()
	debug_default_sync_usec = 0
	debug_default_settle_usec = 0
	debug_default_desired_usec = 0
	debug_default_at_target_usec = 0
	debug_default_assign_usec = 0
	debug_default_perform_usec = 0
	debug_default_schedule_usec = 0
	debug_arrival_calls = 0
	debug_arrival_activity_changed = 0
	debug_arrival_target_changed = 0
	debug_arrival_path_assigned = 0
	debug_arrival_random_target = 0
	debug_arrival_at_target = 0
	debug_arrival_performed = 0
	debug_arrival_noop = 0
	debug_arrival_new_events = 0
	debug_arrival_activity_result.clear()
	debug_arrival_handler_usec = 0
	debug_arrival_sync_usec = 0
	debug_arrival_settle_usec = 0
	debug_arrival_desired_usec = 0
	debug_arrival_at_target_usec = 0
	debug_arrival_assign_usec = 0
	debug_arrival_perform_usec = 0
	debug_arrival_schedule_usec = 0
	debug_settle_calls = 0
	debug_settle_wages_usec = 0
	debug_settle_production_usec = 0
	debug_settle_harvest_usec = 0
	debug_settle_hunt_usec = 0
	debug_settle_slaughter_usec = 0
	debug_settle_build_usec = 0
	debug_resource_scan_calls = 0
	debug_resource_scan_usec = 0
	debug_resource_scan_tiles = 0



func debug_profile_snapshot() -> Dictionary:
	return {
		"default_calls": debug_default_calls,
		"default_fastpath": debug_default_fastpath,
		"default_activity_changed": debug_default_activity_changed,
		"default_target_changed": debug_default_target_changed,
		"default_path_assigned": debug_default_path_assigned,
		"default_random_target": debug_default_random_target,
		"default_at_target": debug_default_at_target,
		"default_performed": debug_default_performed,
		"default_noop": debug_default_noop,
		"default_new_events": debug_default_new_events,
		"default_sync_usec": debug_default_sync_usec,
		"default_settle_usec": debug_default_settle_usec,
		"default_desired_usec": debug_default_desired_usec,
		"default_at_target_usec": debug_default_at_target_usec,
		"default_assign_usec": debug_default_assign_usec,
		"default_perform_usec": debug_default_perform_usec,
		"default_schedule_usec": debug_default_schedule_usec,
		"arrival_calls": debug_arrival_calls,
		"arrival_activity_changed": debug_arrival_activity_changed,
		"arrival_target_changed": debug_arrival_target_changed,
		"arrival_path_assigned": debug_arrival_path_assigned,
		"arrival_random_target": debug_arrival_random_target,
		"arrival_at_target": debug_arrival_at_target,
		"arrival_performed": debug_arrival_performed,
		"arrival_noop": debug_arrival_noop,
		"arrival_new_events": debug_arrival_new_events,
		"arrival_handler_usec": debug_arrival_handler_usec,
		"arrival_sync_usec": debug_arrival_sync_usec,
		"arrival_settle_usec": debug_arrival_settle_usec,
		"arrival_desired_usec": debug_arrival_desired_usec,
		"arrival_at_target_usec": debug_arrival_at_target_usec,
		"arrival_assign_usec": debug_arrival_assign_usec,
		"arrival_perform_usec": debug_arrival_perform_usec,
		"arrival_schedule_usec": debug_arrival_schedule_usec,
		"food_scan_calls": debug_food_scan_calls,
		"food_scan_candidates": debug_food_scan_candidates,
		"food_scan_hits": debug_food_scan_hits,
		"food_scan_usec": debug_food_scan_usec,
		"food_arrival_calls": debug_food_arrival_calls,
		"food_arrival_candidates": debug_food_arrival_candidates,
		"food_arrival_hits": debug_food_arrival_hits,
		"food_arrival_usec": debug_food_arrival_usec,
		"market_calls": debug_market_calls,
		"market_checks": debug_market_checks,
		"market_usec": debug_market_usec,
		"market_arrival_calls": debug_market_arrival_calls,
		"market_arrival_checks": debug_market_arrival_checks,
		"market_arrival_usec": debug_market_arrival_usec,
		"can_buy_calls": debug_can_buy_calls,
		"can_buy_usec": debug_can_buy_usec,
		"can_buy_arrival_calls": debug_can_buy_arrival_calls,
		"can_buy_arrival_usec": debug_can_buy_arrival_usec,
		"home_food_calls": debug_home_food_calls,
		"home_food_usec": debug_home_food_usec,
		"home_food_arrival_calls": debug_home_food_arrival_calls,
		"home_food_arrival_usec": debug_home_food_arrival_usec,
		"travel_calls": debug_travel_calls,
		"travel_usec": debug_travel_usec,
		"travel_arrival_calls": debug_travel_arrival_calls,
		"travel_arrival_usec": debug_travel_arrival_usec,
		"carrier_calls": debug_carrier_calls,
		"carrier_usec": debug_carrier_usec,
		"carrier_arrival_calls": debug_carrier_arrival_calls,
		"carrier_arrival_usec": debug_carrier_arrival_usec,
		"builder_calls": debug_builder_calls,
		"builder_usec": debug_builder_usec,
		"builder_arrival_calls": debug_builder_arrival_calls,
		"builder_arrival_usec": debug_builder_arrival_usec,
		"transport_calls": debug_transport_calls,
		"transport_usec": debug_transport_usec,
		"transport_arrival_calls": debug_transport_arrival_calls,
		"transport_arrival_usec": debug_transport_arrival_usec,
		"source_good_calls": debug_source_good_calls,
		"source_good_checks": debug_source_good_checks,
		"source_good_usec": debug_source_good_usec,
		"source_good_arrival_usec": debug_source_good_arrival_usec,
		"default_sched_prefix_usec": debug_default_sched_prefix_usec,
		"default_sched_needs_usec": debug_default_sched_needs_usec,
		"default_sched_phase_usec": debug_default_sched_phase_usec,
		"default_sched_post_usec": debug_default_sched_post_usec,
		"default_sched_event_usec": debug_default_sched_event_usec,
		"source_good_available_checks": debug_source_good_available_checks,
		"source_good_skip_empty": debug_source_good_skip_empty,
		"source_good_skip_settlement": debug_source_good_skip_settlement,
		"source_good_found": debug_source_good_found,
		"path_assign_calls": debug_path_assign_calls,
		"path_target_unchanged": debug_path_target_unchanged,
		"path_active_skips": debug_path_active_skips,
		"path_target_clears": debug_path_target_clears,
		"path_search_calls": debug_path_search_calls,
		"path_road_calls": debug_path_road_calls,
		"path_empty": debug_path_empty,
		"path_cache_hits": debug_path_cache_hits,
		"path_direct": debug_path_direct,
		"path_search_usec": debug_path_search_usec,
		"path_copy_usec": debug_path_copy_usec,
		"path_duration_usec": debug_path_duration_usec,
		"path_set_usec": debug_path_set_usec,
		"path_pairs_unique": debug_path_pairs.size(),
		"path_pair_repeats": debug_path_pair_repeats,
		"path_segments": debug_path_segments,
		"path_terrain_queries": debug_path_terrain_queries,
		"path_segment_hits": debug_path_segment_hits,
		"path_segment_misses": debug_path_segment_misses,
		"path_segment_repeats": debug_path_segment_repeats,
		"construction_calls": debug_construction_calls,
		"construction_usec": debug_construction_usec,
		"construction_arrival_usec": debug_construction_arrival_usec,
	}

func _init(p_map: WWWorldMap, p_pathfinder: WWPathfinder) -> void:
	map = p_map
	pathfinder = p_pathfinder
	road_graph = WWRoadGraph.new(map)


func spawn_random(count: int, world: WWWorldSim) -> void:
	for _i in count:
		var tile := _random_spawn_tile(world.rng)
		if tile.x < 0:
			return
		var being := WWBeing.new()
		being.id = _next_id
		_next_id += 1
		being.position = map.tile_center(tile)
		being.prev_position = being.position
		being.speed = world.rng.randf_range(1.0, 1.5)
		being.color_seed = world.rng.randi_range(0, 1000000)
		being.home_tile = tile
		being.idle_ticks = world.rng.randi_range(0, 30)
		being.sex = &"male" if world.rng.chance(0.5) else &"female"
		being.age_days = world.rng.randi_range(18 * 365, 45 * 365)
		WWDataCatalog.apply_species(being, &"human")
		WWDataCatalog.apply_personal_traits(being, world.rng)
		beings.append(being)


func spawn_settlement_population(
	settlement_id: int,
	count: int,
	species_id: StringName,
	faction_id: int,
	world: WWWorldSim
) -> int:
	var settlement := map.get_settlement(settlement_id)
	if settlement == null:
		return 0
	var homes: Array = []
	for building in map.buildings:
		if building.type == &"house" and building.settlement_id == settlement_id:
			var entrance: Vector2i = building.entrance
			if entrance.x >= 0 and map.is_walkable_tile(entrance.x, entrance.y):
				for _slot in maxi(1, building.capacity):
					homes.append(entrance)
	var fallback := Vector2i(settlement.center)
	if not map.is_walkable_tile(fallback.x, fallback.y):
		for poi in settlement.poi_tiles:
			if map.is_walkable_tile(poi.x, poi.y):
				fallback = poi
				break
	var spawned := 0
	for i in count:
		var tile: Vector2i = homes[i % homes.size()] if not homes.is_empty() else fallback
		var being := WWBeing.new()
		being.id = _next_id
		_next_id += 1
		being.position = map.tile_center(tile)
		being.prev_position = being.position
		being.speed = world.rng.randf_range(1.0, 1.4)
		being.color_seed = world.rng.randi_range(0, 1000000)
		being.home_tile = tile
		being.homeless = false
		being.faction_id = faction_id
		being.settlement_id = settlement_id
		being.sex = &"male" if world.rng.chance(0.5) else &"female"
		being.age_days = world.rng.randi_range(10 * 365, 28 * 365)
		WWDataCatalog.apply_species(being, species_id)
		WWDataCatalog.apply_personal_traits(being, world.rng)
		being.job = &"unemployed"
		beings.append(being)
		home_food[_tile_key(tile)] = HOME_FOOD_START
		spawned += 1
	return spawned


## Assigns homes, workplaces and initial money after spawning.
func assign_life(world: WWWorldSim) -> void:
	var homes := _collect_home_tiles()
	var job_slots := _collect_job_slots()
	world.rng.shuffle(homes)
	world.rng.shuffle(job_slots)

	home_food.clear()
	for i in homes.size():
		var home: Vector2i = homes[i]
		home_food[_tile_key(home)] = HOME_FOOD_START

	for i in beings.size():
		var being: WWBeing = beings[i]
		being.inside = false
		being.money = economy.starting_money() if economy != null else 8
		being.build_site = -1
		_clear_haul(being)

		if i < homes.size():
			being.home_tile = homes[i]
			being.homeless = false
		else:
			being.home_tile = map.world_to_tile(being.position)
			being.homeless = true
		being.settlement_id = _settlement_id_for_tile(being.home_tile)
		if not being.homeless and being.home_tile.x >= 0:
			being.position = map.tile_center(being.home_tile)
			being.prev_position = being.position

		being.work_building = -1
		being.work_tile = Vector2i(-1, -1)
		being.job = &"unemployed"

	_assign_local_jobs(world, job_slots)

	reserved.clear()
	_rebuild_food_sources()


func _assign_local_jobs(world: WWWorldSim, job_slots: Array) -> void:
	var by_settlement := {}
	var generic := []
	for slot in job_slots:
		var settlement_id := int(slot.get("settlement_id", -1))
		if settlement_id < 0:
			generic.append(slot)
		else:
			if not by_settlement.has(settlement_id):
				by_settlement[settlement_id] = []
			by_settlement[settlement_id].append(slot)

	for being in beings:
		if not being.alive:
			continue
		if being.soldier_faction >= 0:
			being.job = &"soldier"
			being.work_tile = Vector2i(-1, -1)
			being.work_building = -1
			continue
		if not being.is_adult():
			being.job = &"unemployed"
			being.work_tile = Vector2i(-1, -1)
			being.work_building = -1
			continue
		var chosen: Dictionary = {}
		var local: Array = by_settlement.get(being.settlement_id, [])
		chosen = _take_reachable_job(being, local)
		if chosen.is_empty():
			chosen = _take_reachable_job(being, generic)
		if chosen.is_empty():
			for settlement_id in by_settlement:
				chosen = _take_reachable_job(being, by_settlement[settlement_id])
				if not chosen.is_empty():
					break
		if chosen.is_empty():
			being.work_building = -1
			being.work_tile = Vector2i(-1, -1)
			being.job = &"beggar" if world.rng.chance(0.35) else &"unemployed"
			continue
		being.job = StringName(chosen["job"])
		being.work_building = int(chosen["building"])
		being.work_tile = chosen["tile"]
		if being.settlement_id < 0 and int(chosen.get("settlement_id", -1)) >= 0:
			being.settlement_id = int(chosen["settlement_id"])
		if being.work_building >= 0:
			var workplace: WWBuilding = map.buildings[being.work_building]
			if being.settlement_id < 0:
				being.settlement_id = workplace.settlement_id






func _take_reachable_job(being: WWBeing, slots: Array) -> Dictionary:
	while not slots.is_empty():
		var slot: Dictionary = slots.pop_back()
		var tile: Vector2i = slot.get("tile", Vector2i(-1, -1))
		if tile.x < 0:
			return slot
		if being.home_tile.x >= 0 and pathfinder.are_connected(being.home_tile, tile):
			return slot
		debug_jobs_rejected_unreachable += 1
	return {}

func tick(world: WWWorldSim) -> void:
	_planner_accum += 1
	if _planner_accum >= PLANNER_INTERVAL:
		_planner_accum = 0
		_settlement_planner(world)

	for being in beings:
		if not being.alive:
			continue
		_update_needs(being)
		being.tick_position()

		if being.idle_ticks > 0:
			being.idle_ticks -= 1
			continue

		var desired := _desired_activity(being, world)
		_apply_activity(being, desired, world)

		if not being.is_path_done():
			var before_tile := map.world_to_tile(being.position)
			var speed_factor := map.get_speed_factor_at(being.position)
			being.move(1.0, speed_factor)
			var after_tile := map.world_to_tile(being.position)
			if after_tile != before_tile:
				_mark_usage(after_tile, world)
		else:
			_perform_activity(being, world)

		if being.job == &"carrier" and being.activity == &"haul":
			being.work_progress += 1
			if being.work_progress % WAGE_INTERVAL == 0:
				_pay_wage(being)


# --- Event-driven mode -------------------------------------------------------

func on_start(world: WWWorldSim) -> void:
	_by_id.clear()
	for being in beings:
		_by_id[being.id] = being
		being.needs_time = world.clock.tick_index
		being.sync_needs(world.clock.sim_seconds)
		being.hunger_rate = HUNGER_PER_TICK
		being.energy_rate = -ENERGY_PER_TICK
		being.last_work_time = -1
		being.last_build_time = -1
		being.work_seconds = 0.0
		being.wage_seconds = 0.0
		being.force_reevaluate = false
		_schedule_being_event(
			being,
			world,
			world.clock.tick_index + int(being.id) % PHASE_SPREAD_SECONDS,
			&"start",
			&"on_start"
		)
	_schedule_next_phase(world, world.clock.tick_index)
	if wood_accounting_enabled:
		_setup_wood_accounts(world)
	world.schedule_event(
		world.clock.tick_index + PLANNER_EVENT_INTERVAL, EVENT_PLANNER, {}
	)
	world.schedule_event(_next_day_start(world.clock.tick_index), EVENT_LIFE, {})


func handled_event_kinds() -> Array:
	return [EVENT_BEING, EVENT_PHASE, EVENT_PLANNER, EVENT_LIFE, EVENT_FAST, EVENT_WOOD_ACCOUNT]


func reset_step_trace() -> void:
	debug_step_path_calls = 0
	debug_step_path_search_usec = 0
	debug_step_path_copy_usec = 0
	debug_step_path_duration_usec = 0
	debug_step_path_set_usec = 0
	debug_step_reasons.clear()
	debug_step_reason_usec.clear()
	debug_step_ids.clear()
	debug_step_new_events.clear()
	debug_step_sources.clear()
	debug_step_source_planned.clear()


func handle_event(world: WWWorldSim, event: Dictionary) -> void:
	var event_started := Time.get_ticks_usec()
	var before_scheduled := world.scheduler.size() if (debug_trace_events or debug_trace_sources) else 0
	debug_event_calls += 1
	var kind: StringName = event["kind"]
	if kind == EVENT_BEING:
		var reason := StringName(event["data"].get("reason", "reevaluate"))
		var event_source: StringName = StringName(event["data"].get("source", "other"))
		_active_source = event_source
		var this_being: WWBeing = _by_id.get(int(event["data"].get("id", -1)))
		var previous_context: StringName = pathfinder.debug_context
		if this_being != null:
			pathfinder.debug_context = StringName(
				str(reason) + ":" + String(this_being.activity)
			)
		var reason_started := Time.get_ticks_usec()
		_handle_being_event(world, event)
		pathfinder.debug_context = previous_context
		var reason_elapsed := Time.get_ticks_usec() - reason_started
		if debug_trace_sources:
			debug_processed_source_counts[event_source] = int(debug_processed_source_counts.get(event_source, 0)) + 1
			debug_source_usec[event_source] = int(debug_source_usec.get(event_source, 0)) + reason_elapsed
			var generated := world.scheduler.size() - before_scheduled
			if event_source == &"default":
				debug_default_new_events += generated
			elif event_source == &"path":
				debug_arrival_new_events += generated
		debug_reason_calls[reason] = int(debug_reason_calls.get(reason, 0)) + 1
		debug_reason_usec[reason] = int(debug_reason_usec.get(reason, 0)) + reason_elapsed
		if debug_trace_events:
			debug_step_reasons[reason] = int(debug_step_reasons.get(reason, 0)) + 1
			debug_step_reason_usec[reason] = int(debug_step_reason_usec.get(reason, 0)) + reason_elapsed
			var event_id := int(event["data"].get("id", -1))
			if event_id >= 0:
				if not debug_step_ids.has(reason):
					debug_step_ids[reason] = {}
				var ids: Dictionary = debug_step_ids[reason]
				ids[event_id] = int(ids.get(event_id, 0)) + 1
			debug_step_new_events[reason] = int(debug_step_new_events.get(reason, 0)) + world.scheduler.size() - before_scheduled
			var source: StringName = StringName(event["data"].get("source", "other"))
			debug_step_sources[source] = int(debug_step_sources.get(source, 0)) + 1
		debug_event_usec += reason_elapsed
		_active_source = &"other"
		return
	if kind == EVENT_PHASE:
		_handle_phase(world, event)
	elif kind == EVENT_BEING:
		_handle_being_event(world, event)
	elif kind == EVENT_PLANNER:
		_settlement_planner(world)
		var interval := 86400 if world.fast_forward else PLANNER_EVENT_INTERVAL
		world.schedule_event(world.clock.tick_index + interval, EVENT_PLANNER, {})
	elif kind == EVENT_LIFE:
		_handle_life(world, event)
	elif kind == EVENT_WOOD_ACCOUNT:
		_handle_wood_account(world, event)
	debug_event_usec += Time.get_ticks_usec() - event_started


func on_advance(world: WWWorldSim, target: int) -> void:
	for being in beings:
		if not being.alive:
			continue
		if not being.path.is_empty():
			being.sync_position(target)



func prepare_snapshot(time: float) -> void:
	for being in beings:
		if being.alive:
			being.sync_needs(time)

func _handle_phase(world: WWWorldSim, event: Dictionary) -> void:
	var now := int(event["time"])
	for being in beings:
		_schedule_being_event(
			being,
			world,
			now + int(being.id) % PHASE_SPREAD_SECONDS,
			&"phase",
			&"phase"
		)
	_schedule_next_phase(world, now)


func _handle_being_event(world: WWWorldSim, event: Dictionary) -> void:
	var data: Dictionary = event["data"]
	var being: WWBeing = _by_id.get(int(data.get("id", -1)))
	if being == null or not being.alive:
		if debug_trace_sources:
			debug_stale_being_events += 1
		return
	if int(data.get("epoch", -1)) != being.event_epoch:
		if debug_trace_sources:
			debug_stale_being_events += 1
		return

	var now := int(event["time"])
	var reason: StringName = data.get("reason", &"reevaluate")

	if world.fast_forward and reason != EVENT_FAST:
		_schedule_being_event(being, world, _next_day_start(now), EVENT_FAST, &"fast")
		return
	if not world.fast_forward and reason == EVENT_FAST:
		_schedule_being_event(being, world, now, &"start", &"resume")
		return
	if reason == EVENT_FAST:
		_macro_day(being, world, now)
		_schedule_being_event(being, world, _next_day_start(now), EVENT_FAST, &"fast")
		return

	var sync_started := Time.get_ticks_usec()
	_sync_being(being, now)
	var sync_elapsed := Time.get_ticks_usec() - sync_started
	debug_sync_usec += sync_elapsed
	if debug_trace_sources:
		if _active_source == &"default":
			debug_default_sync_usec += sync_elapsed
		elif _active_source == &"path":
			debug_arrival_sync_usec += sync_elapsed
	var arrival_started := Time.get_ticks_usec()
	if reason == &"arrival":
		_handle_arrival(being, world, now)
	if debug_trace_sources and _active_source == &"path":
		debug_arrival_handler_usec += Time.get_ticks_usec() - arrival_started
	var wood_account_worker := wood_accounting_enabled and (_is_wood_worker(being) or _wood_account_by_being.has(being.id))
	var settle_started := Time.get_ticks_usec()
	if not wood_account_worker:
		_settle_activity(being, world, now)
	var settle_elapsed := Time.get_ticks_usec() - settle_started
	debug_settle_usec += settle_elapsed
	var fast_default := false
	if default_fastpath_enabled and (_active_source == &"default" or _active_source == &"stable_work" or _active_source == &"stable_account") and _can_default_work_fastpath(being, world):
		fast_default = true
		default_fastpath_calls += 1
		if debug_trace_sources:
			debug_default_fastpath += 1
		if being.last_work_time < 0:
			being.last_work_time = now
	var reevaluate_started := Time.get_ticks_usec()
	if not fast_default:
		_reevaluate_event(being, world, now)
	if wood_accounting_enabled:
		_sync_wood_presence(being, now)
	var reevaluate_elapsed := Time.get_ticks_usec() - reevaluate_started
	debug_reevaluate_usec += reevaluate_elapsed
	var schedule_started := Time.get_ticks_usec()
	if stable_work_enabled and _can_stable_work(being, world):
		being.last_work_time = now
		_schedule_stable_work(being, world, now)
	else:
		_schedule_next(being, world, now)
	var schedule_elapsed := Time.get_ticks_usec() - schedule_started
	debug_schedule_usec += schedule_elapsed
	if debug_trace_sources:
		if _active_source == &"default":
			debug_default_settle_usec += settle_elapsed
			debug_default_schedule_usec += schedule_elapsed
		elif _active_source == &"path":
			debug_arrival_settle_usec += settle_elapsed
			debug_arrival_schedule_usec += schedule_elapsed



func _is_wood_worker(being: WWBeing) -> bool:
	if being.job != &"woodcutter":
		return false
	if being.work_building < 0 or being.work_building >= map.buildings.size():
		return false
	return map.buildings[being.work_building].job_id == &"woodcutter"


func _wood_account_for(building_id: int):
	if not _wood_accounts.has(building_id):
		if building_id < 0 or building_id >= map.buildings.size():
			return null
		_wood_accounts[building_id] = WoodAccountScript.new(building_id)
	return _wood_accounts[building_id]


func _setup_wood_accounts(world: WWWorldSim) -> void:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.job_id != &"woodcutter" or not building.is_workplace():
			continue
		_wood_account_for(i)
		world.schedule_event(world.clock.tick_index + WoodAccountScript.TERM_TICKS, EVENT_WOOD_ACCOUNT, {"building": i})


func _handle_wood_account(world: WWWorldSim, event: Dictionary) -> void:
	var building_id := int(event.get("data", {}).get("building", -1))
	var account = _wood_account_for(building_id)
	if account == null:
		return
	var term := int(event.get("time", world.clock.tick_index))
	var due: Array = account.materialize(term)
	debug_wood_account_terms += 1
	debug_wood_account_contributions += due.size()
	for group in due:
		var being: WWBeing = _by_id.get(int(group["id"]), null)
		if being == null:
			continue
		for interval in group["intervals"]:
			_apply_wood_interval(being, int(interval[0]), int(interval[1]), account)
	world.schedule_event(term + WoodAccountScript.TERM_TICKS, EVENT_WOOD_ACCOUNT, {"building": building_id})


func _apply_wood_interval(being: WWBeing, start: int, end: int, account) -> void:
	if end <= start or being == null:
		return
	being.last_work_time = start
	_settle_work(being, null, end)
	if account != null and account.is_active(being.id):
		being.last_work_time = end
	else:
		being.last_work_time = -1


func _sync_wood_presence(being: WWBeing, now: int) -> void:
	if not wood_accounting_enabled:
		return
	var old_building := int(_wood_account_by_being.get(being.id, -1))
	var building_id := being.work_building if _is_wood_worker(being) else -1
	if old_building >= 0 and (building_id != old_building or not _is_wood_worker(being)):
		var old_account = _wood_accounts.get(old_building)
		if old_account != null:
			old_account.exit(being.id, now)
			var old_intervals: Array = old_account.take_pending(being.id)
			for interval in old_intervals:
				_apply_wood_interval(being, int(interval[0]), int(interval[1]), old_account)
		_wood_account_by_being.erase(being.id)
	if not _is_wood_worker(being):
		return
	var account = _wood_account_for(building_id)
	if account == null:
		return
	var working_now := (
		being.activity == &"work"
		and being.path.is_empty()
		and map.world_to_tile(being.position) == being.work_tile
	)
	if working_now:
		if not account.is_active(being.id):
			account.enter(being.id, now)
			_wood_account_by_being[being.id] = building_id
			being.last_work_time = now
	elif account.is_active(being.id):
		account.exit(being.id, now)
		var intervals: Array = account.take_pending(being.id)
		for interval in intervals:
			_apply_wood_interval(being, int(interval[0]), int(interval[1]), account)
		_wood_account_by_being.erase(being.id)


func _wood_accounts_state() -> Dictionary:
	var result := {}
	for key in _wood_accounts:
		result[str(key)] = _wood_accounts[key].get_state()
	return result

func _next_day_start(now: int) -> int:
	return (floori(float(now) / float(WWClock.SECONDS_PER_DAY)) + 1) * WWClock.SECONDS_PER_DAY


func _handle_life(world: WWWorldSim, event: Dictionary) -> void:
	var now := int(event["time"])
	var snapshot := beings.duplicate()

	for being in snapshot:
		if not being.alive:
			continue
		var was_child: bool = being.is_child()
		being.age_days += 1
		if being.birth_cooldown_days > 0:
			being.birth_cooldown_days -= 1
		if being.divorce_cooldown_days > 0:
			being.divorce_cooldown_days -= 1
		if was_child and not being.is_child():
			_jobs_dirty = true
		if being.is_elder() and being.job != &"unemployed" and being.job != &"beggar":
			_jobs_dirty = true
		being.health = minf(1.0, being.health + 0.05)

		var death_chance := 0.0
		if being.age_days >= being.max_age_days:
			death_chance = 1.0
		elif being.age_days >= being.elder_age_days:
			var old_age_span := maxi(1, being.max_age_days - being.elder_age_days)
			death_chance = clampf(
				float(being.age_days - being.elder_age_days)
				/ float(old_age_span) * 0.01 + 0.0005,
				0.0,
				0.02
			)
		if world.rng.chance(death_chance):
			_kill_being(being, world)
			continue

		if being.pregnant:
			being.pregnancy_days += 1
			if being.pregnancy_days >= being.gestation_days:
				_birth(being, world, now)

	for being in snapshot:
		if not being.alive or being.sex != &"female":
			continue
		if being.partner_id < 0 or being.pregnant or being.divorce_cooldown_days > 0:
			continue
		var partner: WWBeing = _by_id.get(being.partner_id)
		if partner == null or not partner.alive or partner.divorce_cooldown_days > 0:
			continue
		if world.rng.chance(0.0001):
			_divorce(being, partner, world)

	_pair_partners(world)

	for being in beings:
		if not being.alive or not being.is_adult() or being.sex != &"female":
			continue
		if being.reproduction_mode != &"sexual":
			continue
		if being.pregnant or being.partner_id < 0 or being.birth_cooldown_days > 0:
			continue
		var partner: WWBeing = _by_id.get(being.partner_id)
		if partner == null or not partner.alive:
			continue
		if _home_free_capacity(being) <= 0:
			var free_home := _find_free_home()
			if free_home.x < 0:
				continue
			being.home_tile = free_home
			being.homeless = false
			partner.home_tile = free_home
			partner.homeless = false
		if world.rng.chance(being.daily_fertility):
			being.pregnant = true
			being.pregnancy_days = 0

	for being in beings:
		if (
			not being.alive
			or not being.is_adult()
			or being.reproduction_mode != &"spore"
			or being.birth_cooldown_days > 0
			or being.settlement_id < 0
		):
			continue
		if being.spore_cap > 0 and _count_settlement_species(
			being.settlement_id, being.species_id
		) >= being.spore_cap:
			continue
		if world.rng.chance(being.daily_fertility):
			_birth_spore(being, world, now)

	_migrate_singles(world)
	if _jobs_dirty:
		_reassign_jobs(world)

	if world.fast_forward:
		_macro_construction(world)
		_macro_logistics(world)
	else:
		_plan_travel(world, now)

	world.schedule_event(now + 86400, EVENT_LIFE, {})


func _pair_partners(world: WWWorldSim) -> void:
	var women: Array = []
	var men: Array = []
	for being in beings:
		if not being.alive or not being.is_adult() or being.partner_id >= 0:
			continue
		if being.reproduction_mode != &"sexual":
			continue
		if being.divorce_cooldown_days > 0:
			continue
		if being.sex == &"female":
			women.append(being)
		else:
			men.append(being)
	world.rng.shuffle(women)
	world.rng.shuffle(men)
	for i in mini(women.size(), men.size()):
		women[i].partner_id = men[i].id
		men[i].partner_id = women[i].id


func _home_free_capacity(being: WWBeing) -> int:
	if being.homeless or being.home_tile.x < 0:
		return 0
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"house" and building.entrance == being.home_tile:
			var residents := 0
			for other in beings:
				if other.alive and not other.homeless and other.home_tile == building.entrance:
					residents += 1
			return maxi(0, building.capacity - residents)
	return 0


func _divorce(a: WWBeing, b: WWBeing, world: WWWorldSim) -> void:
	var mover := b if b.sex == &"male" else a
	a.partner_id = -1
	b.partner_id = -1
	a.divorce_cooldown_days = 365
	b.divorce_cooldown_days = 365

	var free_home := _find_free_home()
	if free_home.x >= 0:
		mover.home_tile = free_home
		mover.homeless = false
	else:
		mover.home_tile = map.world_to_tile(mover.position)
		mover.homeless = true

	world.events.emit_event(&"being_divorced", {
		"x": mover.position.x,
		"y": mover.position.y,
	})


func _find_free_home() -> Vector2i:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"house" or building.entrance.x < 0:
			continue
		var residents := 0
		for other in beings:
			if other.alive and not other.homeless and other.home_tile == building.entrance:
				residents += 1
		if residents < building.capacity:
			return building.entrance
	return Vector2i(-1, -1)


func _count_settlement_species(settlement_id: int, species_id: StringName) -> int:
	var count := 0
	for being in beings:
		if (
			being.alive
			and being.settlement_id == settlement_id
			and being.species_id == species_id
		):
			count += 1
	return count


func _birth_spore(parent: WWBeing, world: WWWorldSim, now: int) -> void:
	var child := _new_child_base(parent, world, now)
	beings.append(child)
	_by_id[child.id] = child
	parent.birth_cooldown_days = parent.birth_cooldown_default
	births_total += 1
	world.events.emit_event(&"being_born", {
		"x": child.position.x,
		"y": child.position.y,
		"species": String(child.species_id),
	})
	if world.event_driven:
		_schedule_being_event(child, world, now, &"start", &"birth")


func _new_child_base(parent: WWBeing, world: WWWorldSim, now: int) -> WWBeing:
	var child := WWBeing.new()
	child.id = _next_id
	_next_id += 1
	child.sex = &"male" if world.rng.chance(0.5) else &"female"
	child.age_days = 0
	child.alive = true
	child.faction_id = parent.faction_id
	child.settlement_id = parent.settlement_id
	child.home_tile = parent.home_tile
	child.homeless = parent.homeless
	child.position = parent.position
	child.prev_position = child.position
	child.color_seed = world.rng.randi_range(0, 1000000)
	child.species_id = parent.species_id
	WWDataCatalog.apply_species(child, parent.species_id)
	WWDataCatalog.apply_personal_traits(child, world.rng)
	child.money = 0
	child.needs = {"hunger": 0.2, "energy": 0.8}
	child.needs_time = now
	child.hunger_rate = HUNGER_PER_TICK
	child.energy_rate = -ENERGY_PER_TICK
	child.job = &"unemployed"
	child.work_tile = Vector2i(-1, -1)
	child.work_building = -1
	child.last_work_time = -1
	return child


func _birth(mother: WWBeing, world: WWWorldSim, now: int) -> void:
	var partner: WWBeing = _by_id.get(mother.partner_id)
	var child := WWBeing.new()
	child.id = _next_id
	_next_id += 1
	child.sex = &"male" if world.rng.chance(0.5) else &"female"
	child.age_days = 0
	child.alive = true
	child.faction_id = mother.faction_id
	child.parent_ids = [mother.id, partner.id if partner != null else -1]
	child.home_tile = mother.home_tile
	child.homeless = mother.homeless
	child.position = mother.position
	child.prev_position = child.position
	child.color_seed = world.rng.randi_range(0, 1000000)
	child.species_id = mother.species_id
	child.settlement_id = mother.settlement_id
	WWDataCatalog.apply_species(child, mother.species_id)
	WWDataCatalog.apply_personal_traits(child, world.rng)
	child.money = 0
	child.needs = {"hunger": 0.2, "energy": 0.8}
	child.needs_time = now
	child.hunger_rate = HUNGER_PER_TICK
	child.energy_rate = -ENERGY_PER_TICK
	child.job = &"unemployed"
	child.work_tile = Vector2i(-1, -1)
	child.work_building = -1
	child.last_work_time = -1
	beings.append(child)
	_by_id[child.id] = child

	mother.pregnant = false
	mother.pregnancy_days = 0
	mother.birth_cooldown_days = mother.birth_cooldown_default
	births_total += 1

	world.events.emit_event(&"being_born", {
		"x": child.position.x,
		"y": child.position.y,
	})
	if world.event_driven:
		_schedule_being_event(child, world, now, &"start", &"birth")


func _kill_being(being: WWBeing, world: WWWorldSim) -> void:
	being.alive = false
	being.pregnant = false
	if being.soldier_faction >= 0 and faction_system != null:
		faction_system.on_soldier_lost(being.soldier_faction, world)
	being.job = &"unemployed"
	being.work_tile = Vector2i(-1, -1)
	being.work_building = -1
	being.build_site = -1
	being.soldier_faction = -1
	being.clear_timed_path()
	if being.partner_id >= 0:
		var partner: WWBeing = _by_id.get(being.partner_id)
		if partner != null and partner.partner_id == being.id:
			partner.partner_id = -1
	being.partner_id = -1
	_jobs_dirty = true
	deaths_total += 1

	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"cemetery":
			building.add_grave()
			break

	if necromancer_system != null:
		necromancer_system.on_being_died(world)

	world.events.emit_event(&"being_died", {
		"x": being.position.x,
		"y": being.position.y,
	})


func apply_war_casualties(faction_id: int, count: int, world: WWWorldSim) -> void:
	var soldiers := []
	var adults := []
	for being in beings:
		if not being.alive or being.faction_id != faction_id:
			continue
		if being.soldier_faction >= 0:
			soldiers.append(being)
		elif being.is_adult():
			adults.append(being)
	world.rng.shuffle(soldiers)
	world.rng.shuffle(adults)
	var candidates := []
	candidates.append_array(soldiers)
	candidates.append_array(adults)
	for i in mini(count, candidates.size()):
		_kill_being(candidates[i], world)


func release_soldiers(world: WWWorldSim) -> void:
	for being in beings:
		if being.soldier_faction >= 0:
			being.soldier_faction = -1
			being.ranged = false
			being.attack_range = 2.5
			being.attack_damage = 0.06
			being.health = 1.0
			being.job = &"unemployed"
			being.work_tile = Vector2i(-1, -1)
			being.work_building = -1
	_jobs_dirty = true
	_reassign_jobs(world)


func _reassign_jobs(world: WWWorldSim) -> void:
	var slots := _collect_job_slots()
	world.rng.shuffle(slots)
	_assign_local_jobs(world, slots)
	_jobs_dirty = false


func _macro_day(being: WWBeing, world: WWWorldSim, now: int) -> void:
	if not being.alive:
		return
	being.sync_needs(now)
	being.clear_timed_path()
	being.inside = false

	var worked := (
		being.is_adult()
		and being.work_building >= 0
		and being.work_tile.x >= 0
		and being.job != &"unemployed"
		and being.job != &"beggar"
	)
	if worked:
		being.position = map.tile_center(being.work_tile)
		being.prev_position = being.position
		being.last_work_time = now - 10 * 3600
		_settle_work(being, world, now)
		being.last_work_time = -1

	var home := being.home_tile
	if home.x < 0 or being.homeless:
		home = map.world_to_tile(being.position)
	being.position = map.tile_center(home)
	being.prev_position = being.position

	_macro_eat(being, world, 4, now)
	being.needs["energy"] = clampf(float(being.needs.get("energy", 0.0)) + 0.5, 0.0, 1.0)
	being.activity = &"wander"


func _macro_eat(being: WWBeing, world: WWWorldSim, meals: int, now: int) -> void:
	being.sync_needs(now)
	var key := _tile_key(being.home_tile)
	var have := int(home_food.get(key, 0))
	var eaten := mini(meals, have)
	if have > 0:
		home_food[key] = have - eaten

	if eaten < meals:
		var market := _market_for_being(being)
		if market >= 0:
			var building: WWBuilding = map.buildings[market]
			var price := maxi(1, get_food_price())
			var can_buy := mini(meals - eaten, int(being.money / price))
			can_buy = mini(can_buy, building.get_stock(WWGoods.FOOD))
			if can_buy > 0:
				being.money -= can_buy * price
				if economy != null:
					economy.receive_payment(can_buy * price)
				building.take_stock(WWGoods.FOOD, can_buy)
				eaten += can_buy

	if eaten >= meals:
		being.needs["hunger"] = 0.0
	else:
		being.needs["hunger"] = clampf(
			float(being.needs.get("hunger", 0.0)) + 0.15 * float(meals - eaten), 0.0, 1.0
		)


func _macro_construction(world: WWWorldSim) -> void:
	var storage := _storage_index()
	if storage < 0:
		return
	var storage_building: WWBuilding = map.buildings[storage]

	for i in range(map.buildings.size() - 1, -1, -1):
		var site: WWBuilding = map.buildings[i]
		if site.type != &"construction" or site.build_time <= 0:
			continue
		var need_wood := maxi(0, site.build_wood - site.get_stock(WWGoods.WOOD))
		if need_wood > 0:
			site.add_stock(WWGoods.WOOD, storage_building.take_stock(WWGoods.WOOD, need_wood))
		var need_stone := maxi(0, site.build_stone - site.get_stock(WWGoods.STONE))
		if need_stone > 0:
			site.add_stock(WWGoods.STONE, storage_building.take_stock(WWGoods.STONE, need_stone))
		if _site_ready(site):
			site.build_progress = site.build_time
			_complete_construction(site, world)


func _macro_logistics(world: WWWorldSim) -> void:
	var market := _market_index()
	var storage := _storage_index()
	if market < 0 and storage < 0:
		return

	for i in map.buildings.size():
		if i == market or i == storage:
			continue
		var building: WWBuilding = map.buildings[i]
		if building.type == &"construction":
			continue

		if market >= 0:
			var market_building: WWBuilding = map.buildings[market]
			var food_space := MARKET_FOOD_CAP - market_building.get_stock(WWGoods.FOOD)
			if food_space > 0:
				var moved := mini(food_space, building.get_stock(WWGoods.FOOD))
				if moved > 0:
					building.take_stock(WWGoods.FOOD, moved)
					market_building.add_stock(WWGoods.FOOD, moved)

		if storage >= 0:
			var storage_building: WWBuilding = map.buildings[storage]
			for good in [WWGoods.WOOD, WWGoods.STONE]:
				var space := STORAGE_CAP - storage_building.get_stock(good)
				if space > 0:
					var moved := mini(space, building.get_stock(good))
					if moved > 0:
						building.take_stock(good, moved)
						storage_building.add_stock(good, moved)


func enter_fast_forward(world: WWWorldSim) -> void:
	for being in beings:
		if not being.alive:
			continue
		being.clear_timed_path()
		_schedule_being_event(being, world, _next_day_start(world.clock.tick_index), EVENT_FAST, &"fast")


func exit_fast_forward(world: WWWorldSim) -> void:
	for being in beings:
		if not being.alive:
			continue
		_schedule_being_event(being, world, world.clock.tick_index, &"start", &"resume")


func _sync_being(being: WWBeing, now: int) -> void:
	being.sync_needs(now)
	being.sync_position(now)


func _handle_arrival(being: WWBeing, world: WWWorldSim, now: int) -> void:
	being.sync_position(now)
	var route := being.path
	for i in range(0, route.size(), 4):
		var tile := map.world_to_tile(route[i])
		if map.add_wear(tile.x, tile.y, 4.0):
			pathfinder.update_tile(tile)
			world.events.emit_event(&"road_formed", {"x": tile.x, "y": tile.y})
	var target := being.target_tile
	being.clear_timed_path()
	being.target_tile = target


func _settle_activity(being: WWBeing, world: WWWorldSim, now: int) -> void:
	if being.activity == &"work" and being.last_work_time >= 0:
		_settle_work(being, world, now)
		being.last_work_time = -1
	elif being.activity == &"haul" and being.last_work_time >= 0:
		_settle_wages_for_elapsed(being, maxi(0, now - being.last_work_time))
		being.last_work_time = -1
	if being.activity == &"build" and being.last_build_time >= 0:
		_settle_build(being, world, now)
		being.last_build_time = -1


func _settle_wages_for_elapsed(being: WWBeing, elapsed: int) -> void:
	if elapsed <= 0:
		return
	being.wage_seconds += float(elapsed)
	var wages := int(being.wage_seconds / WAGE_INTERVAL)
	if wages > 0:
		being.wage_seconds -= float(wages * WAGE_INTERVAL)
		for _i in wages:
			_pay_wage(being)


func _settle_work(being: WWBeing, world: WWWorldSim, now: int) -> void:
	debug_settle_calls += 1
	var elapsed := maxi(0, now - being.last_work_time)
	if elapsed <= 0:
		return
	var wages_started := Time.get_ticks_usec()
	_settle_wages_for_elapsed(being, elapsed)
	debug_settle_wages_usec += Time.get_ticks_usec() - wages_started
	being.work_seconds += float(elapsed)
	var batches := int(being.work_seconds / WORK_BATCH_TICKS)
	if batches <= 0:
		return
	being.work_seconds -= float(batches * WORK_BATCH_TICKS)

	if being.work_building < 0 or being.work_building >= map.buildings.size():
		return
	var workplace: WWBuilding = map.buildings[being.work_building]

	if being.job == &"hunter":
		if animal_system != null and (
			being.last_hunt_time < 0 or now - being.last_hunt_time >= 6 * 3600
		):
			var preferred: StringName = &""
			if faction_system != null:
				preferred = faction_system.get_hunt_preference(being.faction_id)
			var hunt_started := Time.get_ticks_usec()
			var hunted: int = animal_system.cull_near(_hunt_position(being), 120.0, preferred)
			debug_settle_hunt_usec += Time.get_ticks_usec() - hunt_started
			if hunted > 0:
				workplace.add_stock(WWGoods.FOOD, hunted)
				_record_produced(hunted)
			being.last_hunt_time = now
		return

	if being.job == &"butcher":
		if animal_system != null and (
			being.last_slaughter_time < 0 or now - being.last_slaughter_time >= 6 * 3600
		):
			var slaughter_started := Time.get_ticks_usec()
			var slaughtered: int = animal_system.slaughter_livestock_near(
				_hunt_position(being), 120.0
			)
			debug_settle_slaughter_usec += Time.get_ticks_usec() - slaughter_started
			if slaughtered > 0:
				workplace.add_stock(WWGoods.FOOD, slaughtered)
				_record_produced(slaughtered)
			being.last_slaughter_time = now
		return

	if being.job == &"farmer":
		var harvest_started := Time.get_ticks_usec()
		_harvest_field(workplace)
		debug_settle_harvest_usec += Time.get_ticks_usec() - harvest_started
		return

	var good: StringName
	var resource_type: StringName
	match being.job:
		&"woodcutter":
			good = WWGoods.WOOD
			resource_type = &"tree"
		&"miner":
			good = WWGoods.STONE
			resource_type = &"rock"
		&"gatherer":
			good = WWGoods.FOOD
			resource_type = &"berry"
		_:
			return

	for _i in batches:
		if workplace.get_stock(good) >= WORKPLACE_STOCK_CAP:
			break
		var tile := _find_resource_near(being.position, resource_type)
		if tile.x < 0:
			break
		var node = map.get_resource(tile)
		if node == null or node.amount <= 0:
			break
		var amount := mini(WORK_BATCH_AMOUNT, node.amount)
		node.amount -= amount
		workplace.add_stock(good, amount)
		_record_produced(amount)


func _settle_build(being: WWBeing, world: WWWorldSim, now: int) -> void:
	var elapsed := maxi(0, now - being.last_build_time)
	if elapsed <= 0:
		return
	_settle_wages_for_elapsed(being, elapsed)
	if being.build_site < 0 or being.build_site >= map.buildings.size():
		return
	var site: WWBuilding = map.buildings[being.build_site]
	if site.type != &"construction" or not _site_ready(site):
		return
	site.build_progress += elapsed
	if site.build_progress >= site.build_time:
		_complete_construction(site, world)
		being.build_site = -1
		being.force_reevaluate = true



func _can_default_work_fastpath(being: WWBeing, world: WWWorldSim) -> bool:
	if being.activity != &"work" or being.inside:
		return false
	if being.job in [&"unemployed", &"beggar", &"carrier", &"builder"]:
		return false
	if being.work_tile.x < 0 or being.target_tile != being.work_tile:
		return false
	if not being.path.is_empty():
		return false
	if map.world_to_tile(being.position) != being.work_tile:
		return false
	if being.work_building < 0 or being.work_building >= map.buildings.size():
		return false
	var workplace: WWBuilding = map.buildings[being.work_building]
	if not workplace.is_workplace():
		return false
	var hunger := float(being.needs.get("hunger", 0.0))
	if being.hunger_rate > 0.0 and hunger >= HUNGER_URGENT:
		return false
	var energy := float(being.needs.get("energy", 1.0))
	if energy <= ENERGY_TIRED or world.clock.is_night():
		return false
	var hour := world.clock.get_hour()
	if hour < WORK_START_HOUR or hour >= WORK_END_HOUR:
		return false
	if being.travel_destination >= 0 or being.travel_origin >= 0:
		return false
	if (
		necromancer_system != null
		and being.is_adult()
		and necromancer_system.has_threat_near(being.position, 24.0)
	):
		return false
	if (
		being.soldier_faction >= 0
		and faction_system != null
		and faction_system.is_at_war()
	):
		return false
	return true

func _reevaluate_event(being: WWBeing, world: WWWorldSim, now: int) -> void:
	var profile_default := debug_trace_sources and _active_source == &"default"
	var profile_arrival := debug_trace_sources and _active_source == &"path"
	var activity_before := being.activity
	var target_before := being.target_tile
	var path_assigned := false
	var random_assigned := false
	var at_target := false
	var performed := false
	if profile_default:
		debug_default_calls += 1
	elif profile_arrival:
		debug_arrival_calls += 1

	being.sync_needs(now)
	being.sync_position(now)
	if being.inside and being.activity != &"sleep":
		being.inside = false

	var desired_started := Time.get_ticks_usec()
	var desired := _desired_activity(being, world)
	var desired_elapsed := Time.get_ticks_usec() - desired_started
	debug_desired_usec += desired_elapsed
	if profile_default:
		debug_default_desired_usec += desired_elapsed
	elif profile_arrival:
		debug_arrival_desired_usec += desired_elapsed
	var activity: StringName = desired["activity"]
	var target: Vector2i = desired["target"]
	if debug_trace_sources:
		if profile_default:
			debug_default_activity_result[activity] = int(debug_default_activity_result.get(activity, 0)) + 1
		elif profile_arrival:
			debug_arrival_activity_result[activity] = int(debug_arrival_activity_result.get(activity, 0)) + 1

	if activity != being.activity:
		if being.activity == &"sleep":
			being.inside = false
		being.activity = activity
		being.clear_timed_path()
		being.target_tile = target
		_set_activity_rates(being, activity)
	elif target != being.target_tile and not being.is_path_active_at(now):
		being.target_tile = target
		being.clear_timed_path()

	if debug_trace_sources and target == being.target_tile and being.is_path_active_at(now):
		debug_path_active_skips += 1
	if target.x < 0:
		random_assigned = true
		_assign_event_random_target(being, world, now)
		if profile_default or profile_arrival:
			_record_source_outcome(
				profile_default, profile_arrival,
				activity != activity_before, target != target_before,
				path_assigned, random_assigned, at_target, performed
			)
		return

	var at_started := Time.get_ticks_usec()
	at_target = _at_target(being, target)
	var at_elapsed := Time.get_ticks_usec() - at_started
	debug_at_target_usec += at_elapsed
	if profile_default:
		debug_default_at_target_usec += at_elapsed
	elif profile_arrival:
		debug_arrival_at_target_usec += at_elapsed
	if at_target:
		being.clear_timed_path()
		being.target_tile = target
		var perform_started := Time.get_ticks_usec()
		_perform_event_at_target(being, world, now)
		performed = true
		var perform_elapsed := Time.get_ticks_usec() - perform_started
		debug_perform_usec += perform_elapsed
		if profile_default:
			debug_default_perform_usec += perform_elapsed
		elif profile_arrival:
			debug_arrival_perform_usec += perform_elapsed
		if profile_default or profile_arrival:
			_record_source_outcome(
				profile_default, profile_arrival,
				activity != activity_before, target != target_before,
				path_assigned, random_assigned, at_target, performed
			)
		return

	if not being.is_path_active_at(now):
		var assign_started := Time.get_ticks_usec()
		_assign_event_path(being, target, world, now)
		path_assigned = true
		var assign_elapsed := Time.get_ticks_usec() - assign_started
		debug_assign_usec += assign_elapsed
		if profile_default:
			debug_default_assign_usec += assign_elapsed
		elif profile_arrival:
			debug_arrival_assign_usec += assign_elapsed

	if being.activity == &"haul" and being.last_work_time < 0:
		being.last_work_time = now
	if profile_default or profile_arrival:
		_record_source_outcome(
			profile_default, profile_arrival,
			activity != activity_before, target != target_before,
			path_assigned, random_assigned, at_target, performed
		)


func _record_source_outcome(
	profile_default: bool,
	profile_arrival: bool,
	activity_changed: bool,
	target_changed: bool,
	path_assigned: bool,
	random_assigned: bool,
	at_target: bool,
	performed: bool
) -> void:
	if not profile_default and not profile_arrival:
		return
	var changed := (
		activity_changed or target_changed or path_assigned or random_assigned
	)
	if profile_default:
		debug_default_activity_changed += 1 if activity_changed else 0
		debug_default_target_changed += 1 if target_changed else 0
		debug_default_path_assigned += 1 if path_assigned else 0
		debug_default_random_target += 1 if random_assigned else 0
		debug_default_at_target += 1 if at_target else 0
		debug_default_performed += 1 if performed else 0
		debug_default_noop += 0 if changed else 1
	elif profile_arrival:
		debug_arrival_activity_changed += 1 if activity_changed else 0
		debug_arrival_target_changed += 1 if target_changed else 0
		debug_arrival_path_assigned += 1 if path_assigned else 0
		debug_arrival_random_target += 1 if random_assigned else 0
		debug_arrival_at_target += 1 if at_target else 0
		debug_arrival_performed += 1 if performed else 0
		debug_arrival_noop += 0 if changed else 1


func _perform_event_at_target(being: WWBeing, world: WWWorldSim, now: int) -> void:
	match being.activity:
		&"work":
			if being.last_work_time < 0:
				being.last_work_time = now
		&"sleep":
			if not being.homeless and being.home_tile.x >= 0:
				being.inside = true
		&"eat":
			_try_eat(being)
		&"buy":
			_try_buy(being, world)
		&"forage":
			_try_forage(being)
		&"haul":
			_do_haul(being, world)
		&"build":
			_event_builder_at_target(being, world, now)
		&"fight":
			apply_soldier_attack(being, world)
		&"shoot":
			apply_soldier_attack(being, world)
		&"siege":
			apply_siege_attack(being, world)
		&"fight_undead":
			apply_undead_attack(being, world)
		_:
			pass


func _event_builder_at_target(being: WWBeing, world: WWWorldSim, now: int) -> void:
	if being.build_site < 0 or being.build_site >= map.buildings.size():
		being.force_reevaluate = true
		return
	var site: WWBuilding = map.buildings[being.build_site]
	if site.type != &"construction":
		being.build_site = -1
		being.force_reevaluate = true
		return

	var tile := map.world_to_tile(being.position)
	if tile == site.entrance:
		if being.carrying > 0:
			site.add_stock(being.haul_good, being.carrying)
			being.carrying = 0
			being.haul_good = &""
			being.force_reevaluate = true
			return
		if _site_ready(site):
			being.last_build_time = now
		else:
			being.force_reevaluate = true
		return

	var storage := _storage_index()
	if storage < 0 or tile != map.buildings[storage].entrance:
		being.force_reevaluate = true
		return

	var storage_building: WWBuilding = map.buildings[storage]
	var need_wood := maxi(0, site.build_wood - site.get_stock(WWGoods.WOOD))
	var need_stone := maxi(0, site.build_stone - site.get_stock(WWGoods.STONE))
	var take := 0

	if need_wood > 0 and storage_building.get_stock(WWGoods.WOOD) > 0:
		take = mini(mini(CARRIER_CAPACITY, need_wood), storage_building.get_stock(WWGoods.WOOD))
		storage_building.take_stock(WWGoods.WOOD, take)
		being.haul_good = WWGoods.WOOD
		being.carrying = take
	elif need_stone > 0 and storage_building.get_stock(WWGoods.STONE) > 0:
		take = mini(mini(CARRIER_CAPACITY, need_stone), storage_building.get_stock(WWGoods.STONE))
		storage_building.take_stock(WWGoods.STONE, take)
		being.haul_good = WWGoods.STONE
		being.carrying = take
	being.force_reevaluate = true


func _set_activity_rates(being: WWBeing, activity: StringName) -> void:
	if activity == &"sleep":
		being.hunger_rate = HUNGER_PER_TICK * 0.4
		being.energy_rate = SLEEP_RECOVERY_PER_TICK
	else:
		being.hunger_rate = HUNGER_PER_TICK
		being.energy_rate = -ENERGY_PER_TICK


func _at_target(being: WWBeing, target: Vector2i) -> bool:
	if target.x < 0:
		return false
	return map.world_to_tile(being.position) == target


func _assign_event_random_target(being: WWBeing, world: WWWorldSim, now: int) -> void:
	var current := map.world_to_tile(being.position)
	for _attempt in 8:
		var tile := _wander_target(being, world.rng)
		if tile.x < 0:
			return
		if tile == current:
			continue
		var points := pathfinder.find_path(current, tile)
		if points.size() > 1:
			_assign_timed_path(being, points, now)
			return
	being.idle_ticks = world.rng.randi_range(20, 60)
	being.clear_timed_path()


func _assign_event_path(being: WWBeing, target: Vector2i, world: WWWorldSim, now: int) -> void:
	if debug_trace_sources:
		debug_path_assign_calls += 1
		debug_step_path_calls += 1
		if being.target_tile == target:
			debug_path_target_unchanged += 1
	var current := map.world_to_tile(being.position)
	if target.x < 0:
		_assign_event_random_target(being, world, now)
		return
	if target == current:
		if debug_trace_sources:
			debug_path_target_clears += 1
		being.clear_timed_path()
		being.target_tile = target
		return
	if debug_trace_sources:
		var pair_key := "%d,%d>%d,%d" % [current.x, current.y, target.x, target.y]
		if debug_path_pairs.has(pair_key):
			debug_path_pair_repeats += 1
		debug_path_pairs[pair_key] = int(debug_path_pairs.get(pair_key, 0)) + 1
	var calls_before := pathfinder.debug_calls
	var hits_before := pathfinder.debug_cache_hits
	var direct_before := pathfinder.debug_direct_calls
	var search_started := Time.get_ticks_usec() if debug_trace_sources else 0
	var points: PackedVector2Array
	if being.activity == &"travel" and road_graph != null:
		if debug_trace_sources:
			debug_path_road_calls += 1
		points = road_graph.find_route(
			map.tile_center(current), map.tile_center(target), pathfinder
		)
	else:
		points = pathfinder.find_path(current, target)
	if debug_trace_sources:
		var search_elapsed := Time.get_ticks_usec() - search_started
		debug_path_search_calls += 1
		debug_path_search_usec += search_elapsed
		debug_step_path_search_usec += search_elapsed
		debug_path_cache_hits += pathfinder.debug_cache_hits - hits_before
		debug_path_direct += pathfinder.debug_direct_calls - direct_before
	if points.size() <= 1:
		if debug_trace_sources:
			debug_path_empty += 1
		if being.activity == &"work":
			_record_unreachable_work(being, current, target)
		being.clear_timed_path()
		being.target_tile = target
		being.idle_ticks = world.rng.randi_range(20, 60)
		return
	_assign_timed_path(being, points, now)




func _record_produced(amount: int) -> void:
	if amount <= 0:
		return
	debug_produced_amount += amount
	debug_production_batches += 1

func _record_unreachable_work(
	being: WWBeing, start: Vector2i, target: Vector2i
) -> void:
	debug_unreachable_work_beings[being.id] = true
	if being.work_building >= 0:
		debug_unreachable_work_places[being.work_building] = true
		debug_unreachable_by_workplace[being.work_building] = (
			int(debug_unreachable_by_workplace.get(being.work_building, 0)) + 1
		)
	var start_walkable := map.is_walkable_tile(start.x, start.y)
	var target_walkable := map.is_walkable_tile(target.x, target.y)
	var connected := (
		start_walkable
		and target_walkable
		and pathfinder.are_connected(start, target)
	)
	var work_settlement := -1
	if being.work_building >= 0 and being.work_building < map.buildings.size():
		work_settlement = map.buildings[being.work_building].settlement_id
	if being.settlement_id == work_settlement:
		debug_unreachable_same_settlement += 1
	else:
		debug_unreachable_different_settlement += 1
	if not target_walkable:
		debug_unreachable_target_blocked += 1
	elif connected:
		debug_unreachable_same_component += 1
	else:
		debug_unreachable_different_component += 1
	if debug_unreachable_examples.size() >= 10:
		return
	var building_info := {}
	if being.work_building >= 0 and being.work_building < map.buildings.size():
		var building: WWBuilding = map.buildings[being.work_building]
		building_info = {
			"type": String(building.type),
			"entrance": [building.entrance.x, building.entrance.y],
			"settlement": building.settlement_id,
		}
	debug_unreachable_examples.append({
		"being": being.id,
		"start": [start.x, start.y],
		"target": [target.x, target.y],
		"home": [being.home_tile.x, being.home_tile.y],
		"same_component": connected,
		"start_component": pathfinder.component_id(start),
		"target_component": pathfinder.component_id(target),
		"same_settlement": being.settlement_id == work_settlement,
		"start_walkable": start_walkable,
		"target_walkable": target_walkable,
		"work_building": being.work_building,
		"building": building_info,
		"settlement": being.settlement_id,
	})

func _ensure_segment_costs() -> void:
	if (
		_segment_cost_version == map.buildings_version
		and _segment_cost_road_version == map.road_version
		and _segment_cost_path_version == map.path_version
	):
		return
	_segment_costs.clear()
	_segment_cost_version = map.buildings_version
	_segment_cost_road_version = map.road_version
	_segment_cost_path_version = map.path_version


func _segment_base_cost(a: Vector2, b: Vector2) -> float:
	var tile := map.world_to_tile(b)
	var factor := map.get_speed_factor(tile.x, tile.y)
	return a.distance_to(b) / maxf(0.001, factor)


func _assign_timed_path(being: WWBeing, points: PackedVector2Array, now: int) -> void:
	var copy_started := Time.get_ticks_usec() if debug_trace_sources else 0
	var route := PackedVector2Array()
	route.append(being.position)
	for i in range(1, points.size()):
		route.append(points[i])
	if debug_trace_sources:
		var copy_elapsed := Time.get_ticks_usec() - copy_started
		debug_path_copy_usec += copy_elapsed
		debug_step_path_copy_usec += copy_elapsed
	if route.size() < 2:
		return

	if segment_cost_cache_enabled:
		_ensure_segment_costs()
	var duration_started := Time.get_ticks_usec() if debug_trace_sources else 0
	var durations := PackedFloat32Array()
	var total := 0.0
	for i in range(1, route.size()):
		var a := route[i - 1]
		var b := route[i]
		var base_cost := 0.0
		if i == 1:
			base_cost = _segment_base_cost(a, b)
			if debug_trace_sources:
				debug_path_terrain_queries += 1
		elif segment_cost_cache_enabled:
			var tile_a := map.world_to_tile(a)
			var tile_b := map.world_to_tile(b)
			var key := Vector4i(tile_a.x, tile_a.y, tile_b.x, tile_b.y)
			if _segment_costs.has(key):
				base_cost = float(_segment_costs[key])
				if debug_trace_sources:
					debug_path_segment_hits += 1
					debug_path_segment_repeats += 1
			else:
				base_cost = _segment_base_cost(a, b)
				_segment_costs[key] = base_cost
				if debug_trace_sources:
					debug_path_segment_misses += 1
					debug_path_terrain_queries += 1
			if _segment_costs.size() > SEGMENT_COST_CACHE_LIMIT:
				_segment_costs.clear()
		else:
			base_cost = _segment_base_cost(a, b)
			if debug_trace_sources:
				debug_path_terrain_queries += 1
		if debug_trace_sources:
			debug_path_segments += 1
		var duration := base_cost / maxf(0.001, being.speed)
		total += duration
		durations.append(total)
	if debug_trace_sources:
		var duration_elapsed := Time.get_ticks_usec() - duration_started
		debug_path_duration_usec += duration_elapsed
		debug_step_path_duration_usec += duration_elapsed
	var set_started := Time.get_ticks_usec() if debug_trace_sources else 0
	being.set_timed_path(route, durations, now)
	if debug_trace_sources:
		var set_elapsed := Time.get_ticks_usec() - set_started
		debug_path_set_usec += set_elapsed
		debug_step_path_set_usec += set_elapsed


func _schedule_being_event(being: WWBeing, world: WWWorldSim, time: int, reason: StringName, source: StringName = &"other") -> void:
	var scheduled_time := maxi(time, world.clock.tick_index)
	if debug_trace_sources:
		debug_source_counts[source] = int(debug_source_counts.get(source, 0)) + 1
		if not debug_step_source_planned.has(source):
			debug_step_source_planned[source] = []
		var planned_samples: Array = debug_step_source_planned[source]
		if planned_samples.size() < 8:
			planned_samples.append(scheduled_time)
	being.event_epoch += 1
	being.last_schedule_source = source
	var data := {
		"id": being.id,
		"epoch": being.event_epoch,
		"reason": reason,
		"source": source,
	}
	if debug_trace_sources:
		data["planned"] = scheduled_time
	world.schedule_event(scheduled_time, EVENT_BEING, data)


func _schedule_next(being: WWBeing, world: WWWorldSim, now: int) -> void:
	var prof := debug_trace_sources and _active_source == &"default"
	var sched_t := Time.get_ticks_usec() if prof else 0
	var interval := _event_interval(world)
	var offset := int(being.id) % interval if interval > 0 else 0
	var earliest := now + interval + offset
	if being.force_reevaluate:
		being.force_reevaluate = false
		_schedule_being_event(being, world, earliest, &"reevaluate", &"force")
		return

	var best_time := now + 60
	var best_reason: StringName = &"reevaluate"
	var best_priority := 99
	var best_source: StringName = &"default"

	if being.is_path_active_at(now):
		best_time = being.path_end_time
		best_reason = &"arrival"
		best_source = &"path"
		best_priority = 0

	if prof:
		debug_default_sched_prefix_usec += Time.get_ticks_usec() - sched_t
		sched_t = Time.get_ticks_usec()
	var hunger := float(being.needs.get("hunger", 0.0))
	if being.hunger_rate > 0.0 and hunger < HUNGER_URGENT:
		var t := now + int(ceil((HUNGER_URGENT - hunger) / being.hunger_rate))
		t = maxi(t, now + 1)
		if t < best_time or (t == best_time and 1 < best_priority):
			best_time = t
			best_reason = &"reevaluate"
			best_source = &"hunger"
			best_priority = 1

	var energy := float(being.needs.get("energy", 1.0))
	if being.energy_rate < 0.0 and energy > ENERGY_TIRED:
		var t := now + int(ceil((energy - ENERGY_TIRED) / (-being.energy_rate)))
		t = maxi(t, now + 1)
		if t < best_time or (t == best_time and 1 < best_priority):
			best_time = t
			best_reason = &"reevaluate"
			best_source = &"energy"
			best_priority = 1
	elif being.energy_rate > 0.0 and energy < 0.95:
		var t := now + int(ceil((0.95 - energy) / being.energy_rate))
		t = maxi(t, now + 1)
		if t < best_time or (t == best_time and 1 < best_priority):
			best_time = t
			best_reason = &"reevaluate"
			best_source = &"energy"
			best_priority = 1

	if prof:
		debug_default_sched_needs_usec += Time.get_ticks_usec() - sched_t
		sched_t = Time.get_ticks_usec()
	var phase_time := _next_phase_time(now)
	if phase_time < best_time or (phase_time == best_time and 2 < best_priority):
		best_time = phase_time
		best_reason = &"reevaluate"
		best_source = &"phase"
		best_priority = 2

	if prof:
		debug_default_sched_phase_usec += Time.get_ticks_usec() - sched_t
		sched_t = Time.get_ticks_usec()
	if being.activity == &"work" and being.path.is_empty() and being.last_work_time >= 0:
		var t := now + WAGE_INTERVAL
		if t < best_time or (t == best_time and 3 < best_priority):
			best_time = t
			best_reason = &"reevaluate"
			best_source = &"wage"
			best_priority = 3

	if being.activity == &"build" and being.last_build_time >= 0:
		if being.build_site >= 0 and being.build_site < map.buildings.size():
			var site: WWBuilding = map.buildings[being.build_site]
			if site.type == &"construction" and _site_ready(site):
				var t := now + maxi(1, site.build_time - site.build_progress)
				if t < best_time or (t == best_time and 3 < best_priority):
					best_time = t
					best_reason = &"reevaluate"
					best_source = &"build"
					best_priority = 3

	if being.path.is_empty():
		var immediate := false
		if being.activity in [
			&"eat", &"buy", &"forage", &"haul", &"wander", &"beg", &"march", &"fight",
			&"shoot", &"siege", &"travel", &"visit", &"march_undead", &"fight_undead",
		]:
			immediate = true
		if immediate:
			var t := earliest
			if t < best_time or (t == best_time and 3 < best_priority):
				best_time = t
				best_reason = &"reevaluate"
				best_source = &"activity"
				best_priority = 3

	if interval > 1 and best_priority >= 3:
		best_time = maxi(best_time, earliest)
	if best_time <= now:
		best_time = earliest
	if prof:
		debug_default_sched_post_usec += Time.get_ticks_usec() - sched_t
		sched_t = Time.get_ticks_usec()
	_schedule_being_event(being, world, best_time, best_reason, best_source)
	if prof:
		debug_default_sched_event_usec += Time.get_ticks_usec() - sched_t



func _can_stable_work(being: WWBeing, world: WWWorldSim) -> bool:
	if being.force_reevaluate:
		return false
	if being.activity != &"work" or being.inside:
		return false
	if being.job in [&"unemployed", &"beggar", &"carrier", &"builder"]:
		return false
	if being.work_tile.x < 0 or being.target_tile != being.work_tile:
		return false
	if not being.path.is_empty() or map.world_to_tile(being.position) != being.work_tile:
		return false
	if being.work_building < 0 or being.work_building >= map.buildings.size():
		return false
	if not map.buildings[being.work_building].is_workplace():
		return false
	if float(being.needs.get("hunger", 0.0)) >= HUNGER_URGENT:
		return false
	if float(being.needs.get("energy", 1.0)) <= ENERGY_TIRED:
		return false
	if world.clock.is_night():
		return false
	var hour := world.clock.get_hour()
	if hour < WORK_START_HOUR or hour >= WORK_END_HOUR:
		return false
	if being.travel_destination >= 0 or being.travel_origin >= 0:
		return false
	if (
		necromancer_system != null
		and being.is_adult()
		and necromancer_system.has_threat_near(being.position, 24.0)
	):
		return false
	if being.soldier_faction >= 0 and faction_system != null and faction_system.is_at_war():
		return false
	return true


func _schedule_stable_work(being: WWBeing, world: WWWorldSim, now: int) -> void:
	var interval := _event_interval(world)
	var offset := int(being.id) % interval if interval > 0 else 0
	var accounting_time := now + (60 if interval <= 1 else interval + offset)
	var best_time := accounting_time
	var best_source: StringName = &"stable_account"
	if being.hunger_rate > 0.0:
		var hunger := float(being.needs.get("hunger", 0.0))
		var t := now + maxi(1, int(ceil((HUNGER_URGENT - hunger) / being.hunger_rate)))
		if t < best_time:
			best_time = t
			best_source = &"hunger"
	if being.energy_rate < 0.0:
		var energy := float(being.needs.get("energy", 1.0))
		var t := now + maxi(1, int(ceil((energy - ENERGY_TIRED) / (-being.energy_rate))))
		if t < best_time:
			best_time = t
			best_source = &"energy"
	var phase_time := _next_phase_time(now)
	if phase_time < best_time or (phase_time == best_time and best_source == &"stable_account"):
		best_time = phase_time
		best_source = &"phase"
	if best_time <= now:
		best_time = now + 1
	_schedule_being_event(being, world, best_time, &"reevaluate", best_source)

func _event_interval(world: WWWorldSim) -> int:
	if performance_mode:
		return 100 if world.clock.time_scale >= 1.0 else 10
	return 1


func _next_phase_time(now: int) -> int:
	var day := floori(float(now) / float(WWClock.SECONDS_PER_DAY))
	var second := now % WWClock.SECONDS_PER_DAY
	var phases := [
		6 * WWClock.SECONDS_PER_HOUR,
		7 * WWClock.SECONDS_PER_HOUR,
		17 * WWClock.SECONDS_PER_HOUR,
		21 * WWClock.SECONDS_PER_HOUR,
	]
	for phase in phases:
		if phase > second:
			return day * WWClock.SECONDS_PER_DAY + phase
	return (day + 1) * WWClock.SECONDS_PER_DAY + phases[0]


func _schedule_next_phase(world: WWWorldSim, now: int) -> void:
	world.schedule_event(_next_phase_time(now), EVENT_PHASE, {})


func _desired_activity(being: WWBeing, world: WWWorldSim) -> Dictionary:
	var hour := world.clock.get_hour()
	var hunger := float(being.needs.get("hunger", 0.0))
	var energy := float(being.needs.get("energy", 1.0))

	if (
		necromancer_system != null
		and being.is_adult()
		and necromancer_system.has_threat_near(being.position, 24.0)
	):
		return _defend_activity(being)

	if being.activity == &"sleep" and energy < 0.95 and (world.clock.is_night() or hour < 6):
		return {"activity": &"sleep", "target": being.home_tile}

	if hunger >= HUNGER_URGENT:
		if _home_has_food(being):
			return {"activity": &"eat", "target": being.home_tile}
		var market := _market_for_being(being)
		if _can_buy_food(being, market):
			return {"activity": &"buy", "target": map.buildings[market].entrance}
		if being.job == &"beggar":
			return {"activity": &"beg", "target": Vector2i(-1, -1)}
		var food_tile := _find_food_source(being)
		if food_tile.x >= 0:
			return {"activity": &"forage", "target": food_tile}
		return {"activity": &"wander", "target": Vector2i(-1, -1)}

	if energy <= ENERGY_TIRED or world.clock.is_night():
		return {"activity": &"sleep", "target": being.home_tile}

	var travel := _travel_activity(being, world)
	if not travel.is_empty():
		return travel

	if being.soldier_faction >= 0 and faction_system != null and faction_system.is_at_war():
		return _soldier_activity(being)

	if hour >= WORK_START_HOUR and hour < WORK_END_HOUR:
		if being.job == &"carrier":
			return _carrier_activity(being)
		if being.job == &"builder":
			return _builder_activity(being)
		if being.work_tile.x >= 0 and being.job != &"unemployed" and being.job != &"beggar":
			return {"activity": &"work", "target": being.work_tile}
		if being.job == &"beggar":
			return {"activity": &"beg", "target": Vector2i(-1, -1)}
		return {"activity": &"wander", "target": Vector2i(-1, -1)}

	return {"activity": &"wander", "target": Vector2i(-1, -1)}


func _carrier_activity(being: WWBeing) -> Dictionary:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_carrier_calls += 1
		if _active_source == &"path":
			debug_carrier_arrival_calls += 1
	var result := _carrier_activity_inner(being)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_carrier_usec += elapsed
		if _active_source == &"path":
			debug_carrier_arrival_usec += elapsed
	return result


func _carrier_activity_inner(being: WWBeing) -> Dictionary:
	if being.haul_to >= map.buildings.size() or being.haul_from >= map.buildings.size():
		_clear_haul(being)

	if being.carrying > 0:
		if being.haul_to < 0:
			_clear_haul(being)
		else:
			var dest: WWBuilding = map.buildings[being.haul_to]
			if dest.entrance.x >= 0:
				return {"activity": &"haul", "target": dest.entrance}
	elif being.haul_from >= 0:
		var src: WWBuilding = map.buildings[being.haul_from]
		if src.entrance.x >= 0:
			return {"activity": &"haul", "target": src.entrance}

	if not _claim_transport_order(being):
		return {"activity": &"wander", "target": Vector2i(-1, -1)}

	var claimed: WWBuilding = map.buildings[being.haul_from]
	return {"activity": &"haul", "target": claimed.entrance}


func _apply_activity(being: WWBeing, desired: Dictionary, world: WWWorldSim) -> void:
	var activity: StringName = desired["activity"]
	if activity != being.activity:
		if being.activity == &"sleep":
			being.inside = false
		being.activity = activity
		being.clear_path()

	var target: Vector2i = desired["target"]
	if target.x < 0:
		if being.is_path_done():
			_assign_random_target(being, world)
		return

	if target == being.target_tile and not being.is_path_done():
		return

	being.target_tile = target
	if map.world_to_tile(being.position) == target:
		being.clear_path()
		being.target_tile = target
		return

	var points := pathfinder.find_path(map.world_to_tile(being.position), target)
	if points.size() > 1:
		being.set_path(points)
	else:
		being.clear_path()
		being.target_tile = target


func _perform_activity(being: WWBeing, world: WWWorldSim) -> void:
	if being.target_tile.x >= 0 and map.world_to_tile(being.position) != being.target_tile:
		return

	match being.activity:
		&"eat":
			_try_eat(being)
		&"work":
			_do_work(being, world)
		&"forage":
			_try_forage(being)
		&"buy":
			_try_buy(being, world)
		&"haul":
			_do_haul(being, world)
		&"build":
			_do_builder(being, world)
		&"sleep":
			if not being.homeless and being.home_tile.x >= 0:
				being.inside = true
		_:
			pass


func _do_work(being: WWBeing, world: WWWorldSim) -> void:
	being.work_progress += 1
	if being.work_progress % WAGE_INTERVAL == 0:
		_pay_wage(being)

	if being.work_progress % WORK_BATCH_TICKS != 0:
		return

	if being.work_building < 0 or being.work_building >= map.buildings.size():
		return
	var workplace: WWBuilding = map.buildings[being.work_building]

	if being.job == &"hunter":
		if animal_system != null and (
			being.last_hunt_time < 0
			or world.clock.tick_index - being.last_hunt_time >= 6 * 3600
		):
			var preferred: StringName = &""
			if faction_system != null:
				preferred = faction_system.get_hunt_preference(being.faction_id)
			var hunted: int = animal_system.cull_near(_hunt_position(being), 120.0, preferred)
			if hunted > 0:
				workplace.add_stock(WWGoods.FOOD, hunted)
				_record_produced(hunted)
			being.last_hunt_time = world.clock.tick_index
		return

	if being.job == &"butcher":
		if animal_system != null and (
			being.last_slaughter_time < 0
			or world.clock.tick_index - being.last_slaughter_time >= 6 * 3600
		):
			var slaughtered: int = animal_system.slaughter_livestock_near(
				_hunt_position(being), 120.0
			)
			if slaughtered > 0:
				workplace.add_stock(WWGoods.FOOD, slaughtered)
				_record_produced(slaughtered)
			being.last_slaughter_time = world.clock.tick_index
		return

	if being.job == &"farmer":
		_harvest_field(workplace)
		return

	var good: StringName
	var resource_type: StringName
	match being.job:
		&"woodcutter":
			good = WWGoods.WOOD
			resource_type = &"tree"
		&"miner":
			good = WWGoods.STONE
			resource_type = &"rock"
		&"gatherer":
			good = WWGoods.FOOD
			resource_type = &"berry"
		_:
			return

	if workplace.get_stock(good) >= WORKPLACE_STOCK_CAP:
		return

	var tile := _find_resource_near(being.position, resource_type)
	if tile.x < 0:
		return
	var node = map.get_resource(tile)
	if node == null or node.amount <= 0:
		return

	var amount := mini(WORK_BATCH_AMOUNT, node.amount)
	node.amount -= amount
	workplace.add_stock(good, amount)
	_record_produced(amount)
	world.events.emit_event(&"goods_produced", {
		"x": tile.x,
		"y": tile.y,
		"good": String(good),
		"amount": amount,
	})


func _try_buy(being: WWBeing, world: WWWorldSim) -> void:
	var market := _market_for_being(being)
	if market < 0:
		return

	var building: WWBuilding = map.buildings[market]
	var stock := building.get_stock(WWGoods.FOOD)
	var price := get_food_price()
	if price <= 0:
		return
	var affordable := being.money / price
	var amount := mini(mini(BUY_AMOUNT, affordable), stock)
	if amount <= 0:
		return

	being.money -= amount * price
	if economy != null:
		economy.receive_payment(amount * price)
	building.take_stock(WWGoods.FOOD, amount)
	var key := _tile_key(being.home_tile)
	home_food[key] = int(home_food.get(key, 0)) + amount
	world.events.emit_event(&"food_bought", {"amount": amount, "money": being.money})


func _try_forage(being: WWBeing) -> void:
	var tile := map.world_to_tile(being.position)
	var node = map.get_resource(tile)
	if node == null or node.type != &"berry" or node.amount <= 0:
		return
	var collected := mini(3, node.amount)
	node.amount -= collected
	var key := _tile_key(being.home_tile)
	home_food[key] = int(home_food.get(key, 0)) + collected


func _try_eat(being: WWBeing) -> void:
	var key := _tile_key(being.home_tile)
	var food := int(home_food.get(key, 0))
	if food > 0:
		home_food[key] = food - 1
		being.needs["hunger"] = 0.0
		being.needs["energy"] = clampf(float(being.needs.get("energy", 1.0)) + 0.05, 0.0, 1.0)
	else:
		being.activity = &"wander"
		being.clear_path()


func _do_haul(being: WWBeing, world: WWWorldSim) -> void:
	var tile := map.world_to_tile(being.position)

	if being.carrying > 0:
		if being.haul_to < 0 or being.haul_to >= map.buildings.size():
			_clear_haul(being)
			return
		var dest: WWBuilding = map.buildings[being.haul_to]
		if tile == dest.entrance:
			var space := _destination_space(being.haul_to, being.haul_good)
			if space <= 0:
				world.events.emit_event(&"goods_discarded", {
					"good": String(being.haul_good),
					"amount": being.carrying,
				})
				_clear_haul(being)
				return
			var deposit := mini(being.carrying, space)
			if deposit > 0:
				dest.add_stock(being.haul_good, deposit)
				being.carrying -= deposit
				world.events.emit_event(&"goods_delivered", {
					"good": String(being.haul_good),
					"amount": deposit,
				})
			if being.carrying <= 0:
				_clear_haul(being)
		return

	if being.haul_from < 0 or being.haul_from >= map.buildings.size():
		_clear_haul(being)
		return

	var src: WWBuilding = map.buildings[being.haul_from]
	if tile != src.entrance:
		return

	var available := src.get_stock(being.haul_good)
	var take := mini(being.haul_amount, available)
	if take <= 0:
		_release_reservation(being.haul_from, being.haul_good, being.haul_amount)
		_clear_haul(being)
		return

	src.take_stock(being.haul_good, take)
	_release_reservation(being.haul_from, being.haul_good, being.haul_amount)
	being.carrying = take
	world.events.emit_event(&"goods_picked_up", {
		"good": String(being.haul_good),
		"amount": take,
	})


func _builder_activity(being: WWBeing) -> Dictionary:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_builder_calls += 1
		if _active_source == &"path":
			debug_builder_arrival_calls += 1
	var result := _builder_activity_inner(being)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_builder_usec += elapsed
		if _active_source == &"path":
			debug_builder_arrival_usec += elapsed
	return result


func _builder_activity_inner(being: WWBeing) -> Dictionary:
	if being.build_site < 0 or being.build_site >= map.buildings.size():
		being.build_site = _find_construction_site()
		being.carrying = 0
		being.haul_good = &""
		if being.build_site < 0:
			return {"activity": &"wander", "target": Vector2i(-1, -1)}

	var site: WWBuilding = map.buildings[being.build_site]
	if site.type != &"construction" or site.entrance.x < 0:
		being.build_site = -1
		return {"activity": &"wander", "target": Vector2i(-1, -1)}

	if being.carrying > 0 or _site_ready(site):
		return {"activity": &"build", "target": site.entrance}

	var storage := _storage_index()
	if storage < 0 or map.buildings[storage].entrance.x < 0:
		return {"activity": &"wander", "target": Vector2i(-1, -1)}
	return {"activity": &"build", "target": map.buildings[storage].entrance}


func _do_builder(being: WWBeing, world: WWWorldSim) -> void:
	if being.build_site < 0 or being.build_site >= map.buildings.size():
		return
	var site: WWBuilding = map.buildings[being.build_site]
	if site.type != &"construction":
		being.build_site = -1
		return

	var tile := map.world_to_tile(being.position)

	if tile == site.entrance:
		if being.carrying > 0:
			site.add_stock(being.haul_good, being.carrying)
			world.events.emit_event(&"building_material_delivered", {"amount": being.carrying})
			being.carrying = 0
			being.haul_good = &""
			return

		if _site_ready(site):
			being.work_progress += 1
			if being.work_progress % WAGE_INTERVAL == 0:
				_pay_wage(being)
			site.build_progress += 1
			if site.build_progress >= site.build_time:
				_complete_construction(site, world)
				being.build_site = -1
				being.activity = &"wander"
				being.clear_path()
		return

	var storage := _storage_index()
	if storage < 0 or tile != map.buildings[storage].entrance:
		return

	var storage_building: WWBuilding = map.buildings[storage]
	var need_wood := maxi(0, site.build_wood - site.get_stock(WWGoods.WOOD))
	var need_stone := maxi(0, site.build_stone - site.get_stock(WWGoods.STONE))
	var take := 0

	if need_wood > 0 and storage_building.get_stock(WWGoods.WOOD) > 0:
		take = mini(mini(CARRIER_CAPACITY, need_wood), storage_building.get_stock(WWGoods.WOOD))
		storage_building.take_stock(WWGoods.WOOD, take)
		being.haul_good = WWGoods.WOOD
		being.carrying = take
		world.events.emit_event(&"building_material_picked_up", {"good": "wood", "amount": take})
	elif need_stone > 0 and storage_building.get_stock(WWGoods.STONE) > 0:
		take = mini(mini(CARRIER_CAPACITY, need_stone), storage_building.get_stock(WWGoods.STONE))
		storage_building.take_stock(WWGoods.STONE, take)
		being.haul_good = WWGoods.STONE
		being.carrying = take
		world.events.emit_event(&"building_material_picked_up", {"good": "stone", "amount": take})


func _site_ready(site: WWBuilding) -> bool:
	return (
		site.get_stock(WWGoods.WOOD) >= site.build_wood
		and site.get_stock(WWGoods.STONE) >= site.build_stone
	)


func _find_construction_site() -> int:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_construction_calls += 1
	var found := -1
	for i in map.buildings.size():
		if map.buildings[i].type == &"construction":
			found = i
			break
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_construction_usec += elapsed
		if _active_source == &"path":
			debug_construction_arrival_usec += elapsed
	return found


func _complete_construction(site: WWBuilding, world: WWWorldSim) -> void:
	site.type = &"house"
	site.capacity = maxi(1, site.build_capacity)
	site.color = Color(0.70, 0.55, 0.38)
	site.work_slots = 0
	site.job_id = &""
	site.stock.clear()
	site.build_progress = 0
	site.build_time = 0
	site.build_wood = 0
	site.build_stone = 0
	site.build_capacity = 0
	map.mark_buildings_dirty()
	_assign_homeless_to_free_homes()
	world.events.emit_event(&"house_built", {"x": site.origin.x, "y": site.origin.y})


func _assign_homeless_to_free_homes() -> void:
	var free_by_entrance := {}
	var settlement_by_entrance := {}
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"house" and building.capacity > 0 and building.entrance.x >= 0:
			free_by_entrance[building.entrance] = building.capacity
			settlement_by_entrance[building.entrance] = building.settlement_id

	for being in beings:
		if being.alive and not being.homeless and free_by_entrance.has(being.home_tile):
			free_by_entrance[being.home_tile] = int(free_by_entrance[being.home_tile]) - 1

	for being in beings:
		if not being.alive or not being.homeless:
			continue
		for entrance in free_by_entrance:
			if int(free_by_entrance[entrance]) > 0:
				being.home_tile = entrance
				being.homeless = false
				being.settlement_id = int(settlement_by_entrance.get(entrance, -1))
				free_by_entrance[entrance] = int(free_by_entrance[entrance]) - 1
				break


func _settlement_planner(world: WWWorldSim) -> void:
	var homeless := 0
	for being in beings:
		if being.alive and being.homeless:
			homeless += 1
	if homeless <= 0 and not _housing_pressure():
		return
	if _find_construction_site() >= 0:
		return

	var storage := _storage_index()
	if storage < 0:
		return
	var use_double := homeless >= 6
	var size := DOUBLE_HOUSE_SIZE if use_double else COTTAGE_SIZE
	var capacity := DOUBLE_HOUSE_CAPACITY if use_double else COTTAGE_CAPACITY
	var wood_cost := DOUBLE_HOUSE_WOOD if use_double else COTTAGE_WOOD
	var stone_cost := DOUBLE_HOUSE_STONE if use_double else COTTAGE_STONE

	var storage_building: WWBuilding = map.buildings[storage]
	if storage_building.get_stock(WWGoods.WOOD) < wood_cost:
		return
	if storage_building.get_stock(WWGoods.STONE) < stone_cost:
		return

	var target_settlement := _target_settlement_for_housing()
	var target_center := (
		target_settlement.center if target_settlement != null else _village_center()
	)
	var origin := _find_free_site(target_center, size)
	if origin.x < 0:
		return

	var site := WWBuilding.new(
		&"construction", origin, size, Color(0.55, 0.50, 0.42), 0, 0, &"", {}
	)
	site.build_wood = wood_cost
	site.build_stone = stone_cost
	site.build_time = HOUSE_BUILD_TICKS
	site.build_capacity = capacity
	if target_settlement != null:
		site.settlement_id = target_settlement.id
	map.add_building(site)
	site.entrance = _find_entrance(site)
	if faction_system != null:
		site.faction_id = faction_system.faction_at(site.entrance)
	for tile in site.get_footprint():
		pathfinder.update_tile(tile)
	world.events.emit_event(&"construction_started", {"x": origin.x, "y": origin.y})


func _target_settlement_for_housing() -> WWSettlement:
	if map.settlements.is_empty():
		return null
	var homeless := {}
	for being in beings:
		if not being.alive or not being.homeless:
			continue
		homeless[being.settlement_id] = int(homeless.get(being.settlement_id, 0)) + 1
	var best: WWSettlement = null
	var best_count := -1
	for settlement in map.settlements:
		if settlement.faction_id >= 2:
			continue
		var count := int(homeless.get(settlement.id, 0))
		if settlement.settlement_type == &"city":
			count += 1
		if count > best_count:
			best_count = count
			best = settlement
	return best


func _migrate_singles(world: WWWorldSim) -> void:
	for being in beings:
		if (
			not being.alive
			or not being.is_adult()
			or being.partner_id >= 0
			or being.soldier_faction >= 0
			or being.job not in [&"unemployed", &"beggar"]
			or being.settlement_id < 0
		):
			continue
		if not world.rng.chance(0.02):
			continue
		var target := _settlement_with_free_home(being.settlement_id)
		if target == null:
			continue
		var entrance := _free_home_in_settlement(target.id)
		if entrance.x < 0:
			continue
		being.home_tile = entrance
		being.homeless = false
		being.settlement_id = target.id
		being.travel_destination = -1
		being.travel_origin = -1
		being.travel_return_at = 0
		_jobs_dirty = true


func _settlement_with_free_home(exclude_id: int) -> WWSettlement:
	var candidates: Array = []
	for settlement in map.settlements:
		if settlement.id == exclude_id or settlement.faction_id >= 2:
			continue
		if _free_home_in_settlement(settlement.id).x >= 0:
			candidates.append(settlement)
	if candidates.is_empty():
		return null
	return candidates[0]


func _free_home_in_settlement(settlement_id: int) -> Vector2i:
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if (
			building.type != &"house"
			or building.settlement_id != settlement_id
			or building.entrance.x < 0
		):
			continue
		var residents := 0
		for being in beings:
			if being.alive and not being.homeless and being.home_tile == building.entrance:
				residents += 1
		if residents < building.capacity:
			return building.entrance
	return Vector2i(-1, -1)


func _find_free_site(target: Vector2, size: Vector2i) -> Vector2i:
	var best := Vector2i(-1, -1)
	var best_distance := INF
	for y in range(2, map.size.y - size.y):
		for x in range(2, map.size.x - size.x):
			var free := true
			for oy in size.y:
				for ox in size.x:
					var tile := Vector2i(x + ox, y + oy)
					if (
						not map.is_walkable_tile(tile.x, tile.y)
						or map.has_resource(tile)
						or map.building_tiles.has(tile)
					):
						free = false
						break
				if not free:
					break
			if not free:
				continue
			var center := Vector2(
				float(x) + float(size.x) * 0.5,
				float(y) + float(size.y) * 0.5
			)
			var distance := target.distance_squared_to(center)
			if distance < best_distance:
				best_distance = distance
				best = Vector2i(x, y)
	return best


func _housing_pressure() -> bool:
	var capacity := 0
	var residents := 0
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"house":
			capacity += building.capacity
	for being in beings:
		if being.alive:
			residents += 1
	return capacity - residents < 2


func _village_center() -> Vector2:
	var sum := Vector2.ZERO
	var count := 0
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type == &"house":
			sum += Vector2(building.origin) + Vector2(building.size) * 0.5
			count += 1
	if count == 0:
		return Vector2(map.size) * 0.5
	return sum / float(count)


func _claim_transport_order(being: WWBeing) -> bool:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_transport_calls += 1
		if _active_source == &"path":
			debug_transport_arrival_calls += 1
	var result := _claim_transport_order_inner(being)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_transport_usec += elapsed
		if _active_source == &"path":
			debug_transport_arrival_usec += elapsed
	return result


func _claim_transport_order_inner(being: WWBeing) -> bool:
	var market := _market_for_settlement(being.settlement_id)
	var storage := _storage_for_settlement(being.settlement_id)

	if market >= 0:
		var market_building: WWBuilding = map.buildings[market]
		var market_space := market_food_cap - market_building.get_stock(WWGoods.FOOD)
		if market_space >= MIN_TRANSPORT_LOAD:
			var source := _find_source_for_good(
				WWGoods.FOOD, market, storage, being.settlement_id
			)
			if source >= 0:
				var amount := mini(
					mini(CARRIER_CAPACITY, market_space), _available_stock(source, WWGoods.FOOD)
				)
				if amount >= MIN_TRANSPORT_LOAD:
					_reserve(source, WWGoods.FOOD, amount)
					_set_haul(being, source, market, WWGoods.FOOD, amount)
					return true

	if storage >= 0:
		var storage_building: WWBuilding = map.buildings[storage]
		for good in [WWGoods.WOOD, WWGoods.STONE]:
			var space := STORAGE_CAP - storage_building.get_stock(good)
			if space < MIN_TRANSPORT_LOAD:
				continue
			var source := _find_source_for_good(
				good, market, storage, being.settlement_id
			)
			if source < 0:
				continue
			var amount := mini(mini(CARRIER_CAPACITY, space), _available_stock(source, good))
			if amount < MIN_TRANSPORT_LOAD:
				continue
			_reserve(source, good, amount)
			_set_haul(being, source, storage, good, amount)
			return true

	return false


func _destination_space(building: int, good: StringName) -> int:
	if building < 0 or building >= map.buildings.size():
		return 0
	var b: WWBuilding = map.buildings[building]
	if b.type == &"market" and good == WWGoods.FOOD:
		return maxi(0, market_food_cap - b.get_stock(good))
	if b.type == &"storage" and (good == WWGoods.WOOD or good == WWGoods.STONE):
		return maxi(0, STORAGE_CAP - b.get_stock(good))
	return 9999



func _ensure_transport_candidates() -> void:
	if _transport_candidates_version == map.buildings_version:
		return
	_transport_candidates_by_settlement.clear()
	for i in map.buildings.size():
		var settlement_id: int = map.buildings[i].settlement_id
		if not _transport_candidates_by_settlement.has(settlement_id):
			_transport_candidates_by_settlement[settlement_id] = []
		_transport_candidates_by_settlement[settlement_id].append(i)
	_transport_candidates_version = map.buildings_version

func _find_source_for_good(
	good: StringName, market: int, storage: int, settlement_id: int = -1
) -> int:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_source_good_calls += 1
	var found := -1
	var candidates: Array = []
	if transport_candidate_index_enabled:
		_ensure_transport_candidates()
		candidates = _transport_candidates_by_settlement.get(settlement_id, [])
	else:
		for i in map.buildings.size():
			candidates.append(i)
	for i in candidates:
		if debug_trace_sources:
			debug_source_good_checks += 1
		if i == market or i == storage:
			continue
		var candidate: WWBuilding = map.buildings[i]
		if candidate.type == &"construction":
			continue
		if candidate.entrance.x < 0:
			continue
		if settlement_id >= 0 and candidate.settlement_id != settlement_id:
			if debug_trace_sources:
				debug_source_good_skip_settlement += 1
			continue
		if (
			transport_source_filter_enabled
			and candidate.stock.is_empty()
			and not candidate.is_workplace()
			and candidate.type not in [&"field", &"farm"]
		):
			if debug_trace_sources:
				debug_source_good_skip_empty += 1
			continue
		if debug_trace_sources:
			debug_source_good_available_checks += 1
		if _available_stock(i, good) >= MIN_TRANSPORT_LOAD:
			found = i
			if debug_trace_sources:
				debug_source_good_found += 1
			break
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_source_good_usec += elapsed
		if _active_source == &"path":
			debug_source_good_arrival_usec += elapsed
	return found


func _available_stock(building: int, good: StringName) -> int:
	return map.buildings[building].get_stock(good) - int(
		reserved.get(_res_key(building, good), 0)
	)


func _set_haul(being: WWBeing, from_building: int, to_building: int, good: StringName, amount: int) -> void:
	being.haul_from = from_building
	being.haul_to = to_building
	being.haul_good = good
	being.haul_amount = amount
	being.carrying = 0


func _clear_haul(being: WWBeing) -> void:
	being.haul_from = -1
	being.haul_to = -1
	being.haul_good = &""
	being.haul_amount = 0
	being.carrying = 0


func _reserve(building: int, good: StringName, amount: int) -> void:
	var key := _res_key(building, good)
	reserved[key] = int(reserved.get(key, 0)) + amount


func _release_reservation(building: int, good: StringName, amount: int) -> void:
	var key := _res_key(building, good)
	var value := int(reserved.get(key, 0)) - amount
	if value > 0:
		reserved[key] = value
	else:
		reserved.erase(key)


func _res_key(building: int, good: StringName) -> String:
	return "%d:%s" % [building, good]


func _rebuild_reservations() -> void:
	reserved.clear()
	for being in beings:
		if being.carrying == 0 and being.haul_from >= 0 and being.haul_amount > 0:
			_reserve(being.haul_from, being.haul_good, being.haul_amount)


func _defend_activity(being: WWBeing) -> Dictionary:
	if necromancer_system == null:
		return {"activity": &"wander", "target": Vector2i(-1, -1)}
	var unit: WWUndead = necromancer_system.nearest_undead(being.position, 24.0)
	if unit == null:
		return {"activity": &"wander", "target": Vector2i(-1, -1)}
	var target := map.world_to_tile(unit.position)
	if being.position.distance_to(unit.position) <= 2.5:
		return {"activity": &"fight_undead", "target": map.world_to_tile(being.position)}
	return {"activity": &"march_undead", "target": target}


func apply_undead_attack(attacker: WWBeing, world: WWWorldSim) -> bool:
	if attacker == null or not attacker.alive or necromancer_system == null:
		return false
	var unit: WWUndead = necromancer_system.nearest_undead(attacker.position, 2.5)
	if unit == null:
		return false
	unit.health = maxf(0.0, unit.health - 0.08)
	attacker.last_attack_time = world.clock.tick_index
	world.events.emit_event(&"undead_damaged", {
		"x": unit.position.x,
		"y": unit.position.y,
		"health": unit.health,
	})
	if unit.health <= 0.0:
		necromancer_system.kill_undead(unit, world)
	return true


func _soldier_activity(being: WWBeing) -> Dictionary:
	var enemy := _nearest_enemy_soldier(being, 16.0)
	if enemy != null:
		var enemy_tile := map.world_to_tile(enemy.position)
		var distance := being.position.distance_to(enemy.position)
		if distance <= being.attack_range:
			if being.ranged and distance > 2.5:
				return {"activity": &"shoot", "target": map.world_to_tile(being.position)}
			return {"activity": &"fight", "target": map.world_to_tile(being.position)}
		return {"activity": &"march", "target": enemy_tile}

	if (
		faction_system.is_at_war()
		and faction_system.soldier_count(1 - being.faction_id) <= 0
	):
		var fortification: WWBuilding = faction_system.get_siege_target(
			being.faction_id, being.position
		)
		if fortification != null:
			var entrance := fortification.entrance
			if entrance.x < 0:
				entrance = fortification.origin + fortification.size / 2
			var fort_pos := map.tile_center(entrance)
			if being.position.distance_to(fort_pos) <= being.attack_range + 1.0:
				return {
					"activity": &"siege",
					"target": map.world_to_tile(being.position),
				}
			return {"activity": &"march", "target": entrance}

	var front: Vector2i = faction_system.war_target(
		being.faction_id, being.position, being.id
	)
	if front.x < 0:
		return {"activity": &"wander", "target": Vector2i(-1, -1)}
	if map.world_to_tile(being.position) == front:
		return {"activity": &"fight", "target": front}
	return {"activity": &"march", "target": front}


func _nearest_enemy_soldier(being: WWBeing, radius: float) -> WWBeing:
	var best: WWBeing = null
	var best_distance := radius * radius
	for other in beings:
		if not other.alive or other.soldier_faction < 0:
			continue
		if other.soldier_faction == being.soldier_faction:
			continue
		var distance := being.position.distance_squared_to(other.position)
		if distance < best_distance:
			best_distance = distance
			best = other
	return best


func apply_soldier_attack(attacker: WWBeing, world: WWWorldSim) -> bool:
	if attacker == null or not attacker.alive:
		return false
	var target := _nearest_enemy_soldier(attacker, attacker.attack_range)
	if target == null:
		return false
	target.health = maxf(0.0, target.health - attacker.attack_damage)
	attacker.last_attack_time = world.clock.tick_index
	world.events.emit_event(&"soldier_hit", {
		"x": target.position.x,
		"y": target.position.y,
		"health": target.health,
		"ranged": attacker.ranged,
	})
	if target.health <= 0.0:
		_kill_being(target, world)
	return true


func apply_siege_attack(attacker: WWBeing, world: WWWorldSim) -> bool:
	if attacker == null or not attacker.alive or faction_system == null:
		return false
	var target: WWBuilding = faction_system.get_siege_target(
		attacker.faction_id, attacker.position
	)
	if target == null:
		return false
	var entrance := target.entrance
	if entrance.x < 0:
		entrance = target.origin + target.size / 2
	if attacker.position.distance_to(map.tile_center(entrance)) > attacker.attack_range + 1.0:
		return false
	var damage := maxf(0.5, attacker.attack_damage * 8.0)
	target.health = maxf(0.0, target.health - damage)
	world.events.emit_event(&"fortification_hit", {
		"x": target.origin.x,
		"y": target.origin.y,
		"health": target.health,
	})
	if target.health <= 0.0:
		faction_system.on_fortification_destroyed(target, world)
	return true


func _hunt_position(being: WWBeing) -> Vector2:
	if being.work_tile.x >= 0:
		return map.tile_center(being.work_tile)
	return being.position


func _harvest_field(field: WWBuilding) -> void:
	if field.type != &"field" or not field.crop_ripe:
		return
	var harvested := int(round(float(CROP_HARVEST_FOOD) * harvest_yield_multiplier))
	field.add_stock(WWGoods.FOOD, harvested)
	_record_produced(harvested)
	field.crop_ripe = false
	field.crop_progress = 0.0


func _find_resource_near(pos: Vector2, type: StringName) -> Vector2i:
	var scan_started := Time.get_ticks_usec()
	debug_resource_scan_calls += 1
	_ensure_resource_index()
	var by_type: Dictionary = _resource_buckets.get(type, {})
	var best := Vector2i(-1, -1)
	if by_type.is_empty():
		debug_resource_scan_usec += Time.get_ticks_usec() - scan_started
		return best
	var best_distance := GATHER_RADIUS * GATHER_RADIUS
	var cell := Vector2i(floori(pos.x / float(RESOURCE_CELL_SIZE)), floori(pos.y / float(RESOURCE_CELL_SIZE)))
	var max_ring := ceili(GATHER_RADIUS / float(RESOURCE_CELL_SIZE)) + 1
	for radius in range(0, max_ring + 1):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if radius > 0 and maxi(absi(ox), absi(oy)) != radius:
					continue
				var key := cell + Vector2i(ox, oy)
				var tiles: Array = by_type.get(key, [])
				for tile in tiles:
					var node: WWResourceNode = map.resources.get(tile, null)
					if node == null or node.amount <= 0:
						continue
					debug_resource_scan_tiles += 1
					var distance := pos.distance_squared_to(map.tile_center(tile))
					if distance > GATHER_RADIUS * GATHER_RADIUS:
						continue
					if (
						distance < best_distance
						or (is_equal_approx(distance, best_distance) and (best.x < 0 or tile.x < best.x or (tile.x == best.x and tile.y < best.y)))
					):
						best_distance = distance
						best = tile
	debug_resource_scan_usec += Time.get_ticks_usec() - scan_started
	return best


func _ensure_resource_index() -> void:
	if _resource_index_version == map.resources_version:
		return
	_resource_buckets.clear()
	for tile in map.resources:
		var node: WWResourceNode = map.resources[tile]
		if node == null:
			continue
		if not _resource_buckets.has(node.type):
			_resource_buckets[node.type] = {}
		var cells: Dictionary = _resource_buckets[node.type]
		var cell := Vector2i(floori(float(tile.x) / RESOURCE_CELL_SIZE), floori(float(tile.y) / RESOURCE_CELL_SIZE))
		if not cells.has(cell):
			cells[cell] = []
		cells[cell].append(tile)
	_resource_index_version = map.resources_version


func _find_food_source(being: WWBeing) -> Vector2i:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_food_scan_calls += 1
		if _active_source == &"path":
			debug_food_arrival_calls += 1
	var candidates: Array = food_sources_by_settlement.get(
		being.settlement_id, food_sources
	)
	var buckets: Dictionary = _food_buckets_by_settlement.get(
		being.settlement_id, _food_buckets_global
	)
	if candidates.is_empty():
		candidates = food_sources
		buckets = _food_buckets_global
	var best := Vector2i(-1, -1)
	if food_spatial_index_enabled and not buckets.is_empty():
		best = _find_food_in_buckets(buckets, being.position)
	else:
		var best_distance := INF
		for i in candidates.size():
			if debug_trace_sources:
				debug_food_scan_candidates += 1
				if _active_source == &"path":
					debug_food_arrival_candidates += 1
			var tile: Vector2i = candidates[i]
			var node = map.get_resource(tile)
			if node == null or node.amount <= 0:
				continue
			var distance := being.position.distance_squared_to(map.tile_center(tile))
			if distance < best_distance:
				best_distance = distance
				best = tile
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_food_scan_usec += elapsed
		if best.x >= 0:
			debug_food_scan_hits += 1
		if _active_source == &"path":
			debug_food_arrival_usec += elapsed
			if best.x >= 0:
				debug_food_arrival_hits += 1
	return best


func _find_food_in_buckets(buckets: Dictionary, pos: Vector2) -> Vector2i:
	var best := Vector2i(-1, -1)
	var best_distance := INF
	var best_index := 2147483647
	var cell := Vector2i(
		floori(pos.x / float(FOOD_CELL_SIZE)),
		floori(pos.y / float(FOOD_CELL_SIZE))
	)
	var max_radius := maxi(map.size.x, map.size.y) / FOOD_CELL_SIZE + 2
	for radius in range(0, max_radius + 1):
		for oy in range(-radius, radius + 1):
			for ox in range(-radius, radius + 1):
				if radius > 0 and maxi(absi(ox), absi(oy)) != radius:
					continue
				var entries: Array = buckets.get(cell + Vector2i(ox, oy), [])
				for entry in entries:
					if debug_trace_sources:
						debug_food_scan_candidates += 1
						if _active_source == &"path":
							debug_food_arrival_candidates += 1
					var tile: Vector2i = entry[0]
					var index: int = entry[1]
					var node = map.get_resource(tile)
					if node == null or node.amount <= 0:
						continue
					var distance := pos.distance_squared_to(map.tile_center(tile))
					if distance < best_distance or (distance == best_distance and index < best_index):
						best_distance = distance
						best_index = index
						best = tile
		if best.x >= 0:
			var lower := float(radius) * float(FOOD_CELL_SIZE)
			if best_distance < lower * lower:
				break
	return best


func _rebuild_food_sources() -> void:
	food_sources.clear()
	food_sources_by_settlement.clear()
	_food_buckets_by_settlement.clear()
	_food_buckets_global.clear()
	for tile in map.resources:
		var node: WWResourceNode = map.resources[tile]
		if node.type == &"berry" and node.amount > 0:
			food_sources.append(tile)
			var settlement := map.nearest_settlement(map.tile_center(tile))
			var settlement_id := settlement.id if settlement != null else -1
			if not food_sources_by_settlement.has(settlement_id):
				food_sources_by_settlement[settlement_id] = []
			food_sources_by_settlement[settlement_id].append(tile)
	for i in food_sources.size():
		_food_add_bucket(_food_buckets_global, food_sources[i], i)
	for settlement_id in food_sources_by_settlement:
		var tiles: Array = food_sources_by_settlement[settlement_id]
		if not _food_buckets_by_settlement.has(settlement_id):
			_food_buckets_by_settlement[settlement_id] = {}
		var buckets: Dictionary = _food_buckets_by_settlement[settlement_id]
		for i in tiles.size():
			_food_add_bucket(buckets, tiles[i], i)


func _food_add_bucket(buckets: Dictionary, tile: Vector2i, index: int) -> void:
	var cell := Vector2i(floori(float(tile.x) / FOOD_CELL_SIZE), floori(float(tile.y) / FOOD_CELL_SIZE))
	if not buckets.has(cell):
		buckets[cell] = []
	buckets[cell].append([tile, index])


func _ensure_market_index() -> void:
	if _market_index_version == map.buildings_version:
		return
	_market_by_settlement.clear()
	_market_global_index = -1
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"market":
			continue
		if _market_global_index < 0:
			_market_global_index = i
		if not _market_by_settlement.has(building.settlement_id):
			_market_by_settlement[building.settlement_id] = i
	_market_index_version = map.buildings_version


func _market_for_settlement(settlement_id: int) -> int:
	if not market_index_enabled:
		if settlement_id >= 0:
			for i in map.buildings.size():
				var building: WWBuilding = map.buildings[i]
				if building.type == &"market" and building.settlement_id == settlement_id:
					return i
		for i in map.buildings.size():
			if map.buildings[i].type == &"market":
				return i
		return -1
	_ensure_market_index()
	if settlement_id >= 0 and _market_by_settlement.has(settlement_id):
		return int(_market_by_settlement[settlement_id])
	return _market_global_index


func _storage_for_settlement(settlement_id: int) -> int:
	if settlement_id >= 0:
		for i in map.buildings.size():
			var building: WWBuilding = map.buildings[i]
			if building.type == &"storage" and building.settlement_id == settlement_id:
				return i
	return _storage_index()


func _market_for_being(being: WWBeing) -> int:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_market_calls += 1
		if _active_source == &"path":
			debug_market_arrival_calls += 1
	var result := _market_for_settlement(being.settlement_id)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_market_usec += elapsed
		if _active_source == &"path":
			debug_market_arrival_usec += elapsed
	return result


func _market_index() -> int:
	if not market_index_enabled:
		for i in map.buildings.size():
			if map.buildings[i].type == &"market":
				return i
		return -1
	_ensure_market_index()
	return _market_global_index


func _storage_index() -> int:
	for i in map.buildings.size():
		if map.buildings[i].type == &"storage":
			return i
	return -1


func _regional_food_transfer(world: WWWorldSim) -> void:
	if map.settlements.is_empty():
		return
	for faction_id in [0, 1]:
		var city: WWSettlement = null
		for settlement in map.settlements:
			if settlement.faction_id == faction_id and settlement.settlement_type == &"city":
				city = settlement
				break
		if city == null:
			continue
		var market := _market_for_settlement(city.id)
		if market < 0:
			continue
		var market_building: WWBuilding = map.buildings[market]
		var space := market_food_cap - market_building.get_stock(WWGoods.FOOD)
		if space <= 0:
			continue
		for settlement in map.settlements:
			if settlement.faction_id != faction_id or settlement.id == city.id:
				continue
			for i in map.buildings.size():
				if space <= 0:
					break
				var building: WWBuilding = map.buildings[i]
				if (
					building.settlement_id != settlement.id
					or building.type in [&"house", &"construction"]
				):
					continue
				var available := building.get_stock(WWGoods.FOOD)
				if available <= 0:
					continue
				var moved := mini(mini(space, available), 60)
				building.take_stock(WWGoods.FOOD, moved)
				market_building.add_stock(WWGoods.FOOD, moved)
				space -= moved
				if moved > 0:
					world.events.emit_event(&"regional_food_transfer", {
						"from": settlement.id,
						"to": city.id,
						"amount": moved,
					})


func _can_buy_food(being: WWBeing, market: int) -> bool:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_can_buy_calls += 1
		if _active_source == &"path":
			debug_can_buy_arrival_calls += 1
	if market < 0:
		if debug_trace_sources:
			debug_can_buy_usec += Time.get_ticks_usec() - started
		return false
	var building: WWBuilding = map.buildings[market]
	var result := (
		building.entrance.x >= 0
		and building.get_stock(WWGoods.FOOD) > 0
		and being.money >= get_food_price()
	)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_can_buy_usec += elapsed
		if _active_source == &"path":
			debug_can_buy_arrival_usec += elapsed
	return result


func get_food_price() -> int:
	if economy != null:
		return economy.food_price
	return FOOD_PRICE


func _pay_wage(being: WWBeing, amount: int = 1) -> void:
	if economy != null:
		economy.pay_wage(being, amount)
	else:
		being.money += amount


func _home_has_food(being: WWBeing) -> bool:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_home_food_calls += 1
		if _active_source == &"path":
			debug_home_food_arrival_calls += 1
	var result := int(home_food.get(_tile_key(being.home_tile), 0)) > 0
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_home_food_usec += elapsed
		if _active_source == &"path":
			debug_home_food_arrival_usec += elapsed
	return result


func _update_needs(being: WWBeing) -> void:
	var hunger := float(being.needs.get("hunger", 0.0))
	var energy := float(being.needs.get("energy", 1.0))
	if being.activity == &"sleep":
		hunger += HUNGER_PER_TICK * 0.4
		energy += SLEEP_RECOVERY_PER_TICK
	else:
		hunger += HUNGER_PER_TICK
		energy -= ENERGY_PER_TICK

	being.needs["hunger"] = clampf(hunger, 0.0, 1.0)
	being.needs["energy"] = clampf(energy, 0.0, 1.0)


func _assign_random_target(being: WWBeing, world: WWWorldSim) -> void:
	for _attempt in 8:
		var tile := _wander_target(being, world.rng)
		if tile.x < 0:
			return
		if tile == map.world_to_tile(being.position):
			continue
		var points := pathfinder.find_path(map.world_to_tile(being.position), tile)
		if points.size() > 1:
			being.set_path(points)
			return
	being.idle_ticks = world.rng.randi_range(20, 60)


func _wander_target(being: WWBeing, rng: WWRng) -> Vector2i:
	var home_settlement := _settlement_id_for_tile(being.home_tile)
	if home_settlement >= 0:
		being.settlement_id = home_settlement
	var settlement: WWSettlement = map.get_settlement(being.settlement_id)
	if settlement == null:
		settlement = map.nearest_settlement(being.position)
	if settlement != null:
		var target := _settlement_target(settlement, rng)
		if target.x >= 0:
			return target
	return _random_spawn_tile(rng)


func _settlement_target(settlement: WWSettlement, rng: WWRng) -> Vector2i:
	if settlement.poi_tiles.is_empty():
		var center_tile := Vector2i(settlement.center)
		if map.is_walkable_tile(center_tile.x, center_tile.y):
			return center_tile
		return Vector2i(-1, -1)
	for _attempt in 8:
		var tile: Vector2i = settlement.poi_tiles[
			rng.randi_range(0, settlement.poi_tiles.size() - 1)
		]
		if (
			map.is_walkable_tile(tile.x, tile.y)
			and settlement.center.distance_to(map.tile_center(tile)) <= settlement.radius
		):
			return tile
	return Vector2i(-1, -1)


func _plan_travel(world: WWWorldSim, now: int) -> void:
	for being in beings:
		if (
			not being.alive
			or not being.is_adult()
			or being.travel_destination >= 0
			or being.job not in [&"unemployed", &"beggar"]
		):
			continue
		var origin: WWSettlement = map.get_settlement(being.settlement_id)
		if origin == null or origin.links.is_empty():
			continue
		var travel_chance := 0.03 + float(
			being.trait_modifiers.get("travel_chance", 0.0)
		)
		if not world.rng.chance(clampf(travel_chance, 0.005, 0.20)):
			continue
		being.travel_origin = origin.id
		being.travel_destination = int(
			origin.links[world.rng.randi_range(0, origin.links.size() - 1)]
		)
		being.travel_return_at = now + world.rng.randi_range(4, 8) * 3600


func _travel_activity(being: WWBeing, world: WWWorldSim) -> Dictionary:
	var started := Time.get_ticks_usec() if debug_trace_sources else 0
	if debug_trace_sources:
		debug_travel_calls += 1
		if _active_source == &"path":
			debug_travel_arrival_calls += 1
	var result := _travel_activity_inner(being, world)
	if debug_trace_sources:
		var elapsed := Time.get_ticks_usec() - started
		debug_travel_usec += elapsed
		if _active_source == &"path":
			debug_travel_arrival_usec += elapsed
	return result


func _travel_activity_inner(being: WWBeing, world: WWWorldSim) -> Dictionary:
	if being.travel_destination < 0 or being.travel_origin < 0:
		return {}
	var origin: WWSettlement = map.get_settlement(being.travel_origin)
	var destination: WWSettlement = map.get_settlement(being.travel_destination)
	if origin == null or destination == null:
		being.travel_destination = -1
		being.travel_origin = -1
		being.travel_return_at = 0
		return {}
	var now := world.clock.tick_index
	if now >= being.travel_return_at:
		if being.position.distance_to(origin.center) <= origin.radius + 1.0:
			being.travel_destination = -1
			being.travel_origin = -1
			being.travel_return_at = 0
			return {}
		return {
			"activity": &"travel",
			"target": _settlement_target(origin, world.rng),
		}
	if being.position.distance_to(destination.center) <= destination.radius + 1.0:
		return {
			"activity": &"visit",
			"target": _settlement_target(destination, world.rng),
		}
	return {
		"activity": &"travel",
		"target": _settlement_target(destination, world.rng),
	}


func _settlement_id_for_tile(tile: Vector2i) -> int:
	if tile.x < 0 or tile.y < 0:
		return -1
	for building in map.buildings:
		if building.entrance == tile and building.settlement_id >= 0:
			return building.settlement_id
	var settlement := map.nearest_settlement(map.tile_center(tile))
	return settlement.id if settlement != null else -1


func _random_spawn_tile(rng: WWRng) -> Vector2i:
	if map.spawn_points.is_empty():
		return Vector2i(-1, -1)
	return map.spawn_points[rng.randi_range(0, map.spawn_points.size() - 1)]


func _mark_usage(tile: Vector2i, world: WWWorldSim) -> void:
	if map.add_wear(tile.x, tile.y, 1.0):
		pathfinder.update_tile(tile)
		world.events.emit_event(&"road_formed", {"x": tile.x, "y": tile.y})


func _collect_home_tiles() -> Array:
	var homes := []
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if building.type != &"house" or building.capacity <= 0:
			continue
		var settlement := map.get_settlement(building.settlement_id)
		if settlement != null and settlement.faction_id >= 2:
			continue
		var entrance: Vector2i = building.entrance
		if entrance.x >= 0 and map.is_walkable_tile(entrance.x, entrance.y):
			for _slot in maxi(1, building.capacity):
				homes.append(entrance)
	return homes


func _collect_job_slots() -> Array:
	var slots := []
	for i in map.buildings.size():
		var building: WWBuilding = map.buildings[i]
		if not building.is_workplace() or building.entrance.x < 0:
			continue
		var settlement := map.get_settlement(building.settlement_id)
		if settlement != null and settlement.faction_id >= 2:
			continue
		for _slot in building.work_slots:
			slots.append({
				"job": building.job_id,
				"building": i,
				"tile": building.entrance,
				"settlement_id": building.settlement_id,
			})
	var carrier_added := false
	for settlement in map.settlements:
		if settlement.faction_id >= 2:
			continue
		slots.append({
			"job": &"carrier",
			"building": -1,
			"tile": Vector2i(-1, -1),
			"settlement_id": settlement.id,
		})
		carrier_added = true
	if not carrier_added:
		for _i in CARRIER_COUNT:
			slots.append({
				"job": &"carrier", "building": -1, "tile": Vector2i(-1, -1)
			})
	for _i in BUILDER_COUNT:
		slots.append({"job": &"builder", "building": -1, "tile": Vector2i(-1, -1)})
	return slots


func _find_entrance(building: WWBuilding) -> Vector2i:
	if building.entrance.x >= 0 and map.is_walkable_tile(building.entrance.x, building.entrance.y):
		return building.entrance

	var candidates: Array = []
	for x in range(building.origin.x - 1, building.origin.x + building.size.x + 1):
		candidates.append(Vector2i(x, building.origin.y - 1))
		candidates.append(Vector2i(x, building.origin.y + building.size.y))
	for y in range(building.origin.y, building.origin.y + building.size.y):
		candidates.append(Vector2i(building.origin.x - 1, y))
		candidates.append(Vector2i(building.origin.x + building.size.x, y))
	for i in candidates.size():
		var tile: Vector2i = candidates[i]
		if map.is_walkable_tile(tile.x, tile.y):
			return tile
	return Vector2i(-1, -1)


func _tile_key(tile: Vector2i) -> String:
	return "%d,%d" % [tile.x, tile.y]


func set_home_food(tile: Vector2i, amount: int) -> void:
	home_food[_tile_key(tile)] = maxi(0, amount)


func get_home_food(tile: Vector2i) -> int:
	return int(home_food.get(_tile_key(tile), 0))


func get_state() -> Dictionary:
	var list := []
	for being in beings:
		list.append(being.get_state())
	return {
		"next_id": _next_id,
		"beings": list,
		"home_food": home_food.duplicate(),
		"planner_accum": _planner_accum,
		"births_total": births_total,
		"deaths_total": deaths_total,
		"jobs_dirty": _jobs_dirty,
		"wood_accounting_enabled": wood_accounting_enabled,
		"wood_accounts": _wood_accounts_state(),
	}


func set_state(state: Dictionary) -> void:
	_next_id = int(state.get("next_id", 1))
	beings.clear()
	for entry in state.get("beings", []):
		var being := WWBeing.new()
		being.set_state(entry)
		beings.append(being)

	home_food.clear()
	var saved_food: Dictionary = state.get("home_food", {})
	for key in saved_food:
		home_food[str(key)] = int(saved_food[key])
	_planner_accum = int(state.get("planner_accum", 0))
	births_total = int(state.get("births_total", 0))
	deaths_total = int(state.get("deaths_total", 0))
	_jobs_dirty = bool(state.get("jobs_dirty", false))
	wood_accounting_enabled = bool(state.get("wood_accounting_enabled", false))
	_wood_accounts.clear()
	_wood_account_by_being.clear()
	var wood_state: Dictionary = state.get("wood_accounts", {})
	for key in wood_state:
		var account = WoodAccountScript.new()
		account.set_state(wood_state[key])
		_wood_accounts[int(key)] = account
	_rebuild_food_sources()
	_rebuild_reservations()
	_by_id.clear()
	for being in beings:
		_by_id[being.id] = being
