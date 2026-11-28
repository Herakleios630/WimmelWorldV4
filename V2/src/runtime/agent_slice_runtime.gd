extends RefCounted

## Small composition root for the minimal agent slice.
##
## Wires the existing kernel, agent state store, agent runtime, wake-up runtime
## and accounting runtime together without adding any domain policy. It offers
## thin delegates plus three explicit travel helpers. `start_travel` takes
## caller-supplied points and durations. `start_travel_to` derives its route
## only from an injected `WorldMap` via the existing local `GridPathfinder` and
## `RouteGeometry`. `start_travel_via_graph` derives its route only from an
## injected `RoadGraph` via `HierarchicalRouter.route`. Position is read only
## from `AgentMotion`, and a new travel start invalidates the previous travel
## events via a local token. There is no provider policy, no need logic, no UI
## and no RNG here.

const KernelScript = preload("res://src/kernel/sim_kernel.gd")
const StateStoreScript = preload("res://src/agents/agent_state_store.gd")
const AgentRuntimeScript = preload("res://src/agents/agent_runtime.gd")
const MotionScript = preload("res://src/agents/agent_motion.gd")
const WakeupRuntimeScript = preload("res://src/events/wakeup_runtime.gd")
const AccountingRuntimeScript = preload("res://src/economy/accounting_runtime.gd")
const GridPathfinderScript = preload("res://src/navigation/grid_pathfinder.gd")
const RouteGeometryScript = preload("res://src/navigation/route_geometry.gd")
const HierarchicalRouterScript = preload(
	"res://src/navigation/hierarchical_router.gd"
)
const WorldMapScript = preload("res://src/world/world_map.gd")
const RoadGraphScript = preload("res://src/navigation/road_graph.gd")

const TRAVEL_POSITION_KIND: String = "agent_travel_position"
const SAVE_VERSION: int = 1

var _kernel
var _store
var _world
var _pathfinder
var _road_graph
var _road_router
var _agent_runtime
var _wakeup_runtime
var _accounting_runtime
var _travel_token: Dictionary = {}
var _motion_by_agent: Dictionary = {}
var _next_travel_token: int = 1


func _init(kernel = null, store = null, world = null, road_graph = null) -> void:
	_kernel = kernel if kernel != null else KernelScript.new()
	_store = store if store != null else StateStoreScript.new()
	_world = world
	_pathfinder = GridPathfinderScript.new(_world) if _world != null else null
	_road_graph = road_graph
	_road_router = (
		HierarchicalRouterScript.new(_road_graph) if _road_graph != null else null
	)
	_agent_runtime = AgentRuntimeScript.new(_kernel, _store)
	_wakeup_runtime = WakeupRuntimeScript.new(_kernel)
	_accounting_runtime = AccountingRuntimeScript.new(_kernel)
	_kernel.add_handler(TRAVEL_POSITION_KIND, _on_travel_position)


func kernel():
	return _kernel


func store():
	return _store


## Injected world map, or `null` when none was supplied.
func world():
	return _world


## Local A* pathfinder bound to the injected world map, or `null` when no
## world was supplied.
func pathfinder():
	return _pathfinder


## Injected road graph, or `null` when none was supplied.
func road_graph():
	return _road_graph


## Hierarchical router bound to the injected road graph, or `null` when no
## road graph was supplied.
func road_router():
	return _road_router


func agent_runtime():
	return _agent_runtime


func wakeup_runtime():
	return _wakeup_runtime


func accounting_runtime():
	return _accounting_runtime


func create_agent(meta: Dictionary = {}) -> int:
	return _agent_runtime.create_agent(meta)


func set_deadline(
	id: int,
	time: int,
	activity_code: int = AgentRuntimeScript.ACTIVITY_DUE
) -> int:
	return _agent_runtime.set_deadline(id, time, activity_code)


func announce_wakeup(
	id: int,
	source: String,
	reason: String,
	time: int
) -> Variant:
	return _wakeup_runtime.announce(id, source, reason, time)


func add_wakeup_listener(callback: Callable) -> bool:
	return _wakeup_runtime.add_accepted_listener(callback)


func register_account(
	account_id: int,
	account = null,
	callbacks = null,
	stagger_ticks: int = 0
) -> bool:
	return _accounting_runtime.register_account(
		account_id, account, callbacks, stagger_ticks
	)


func flush_account(account_id: int, time: int) -> Array:
	return _accounting_runtime.flush_until(account_id, time)


func advance_to(target_tick: int) -> int:
	return _kernel.advance_to(target_tick)


func advance_ticks(ticks: int) -> int:
	return _kernel.advance_ticks(ticks)


func start_travel(
	agent_id: int,
	points: Array,
	durations: Array,
	start_time: int,
	arrival_activity: int
) -> bool:
	if not _store.is_alive(agent_id):
		push_error(
			"AgentSliceRuntime.start_travel: agent %d is not alive" % agent_id
		)
		return false
	if start_time < _kernel.tick_index():
		push_error(
			"AgentSliceRuntime.start_travel: time %d is before current tick %d"
			% [start_time, _kernel.tick_index()]
		)
		return false
	var motion = MotionScript.new(points, durations, start_time)
	if not motion.is_valid():
		return false
	return _begin_motion(agent_id, motion, start_time, arrival_activity)


## Start a travel on a local A* route from `start_tile` to `goal_tile`.
##
## The route is derived only from the injected `WorldMap` through
## `GridPathfinder.find_path` and `RouteGeometry.from_grid_path`. Time comes
## from `RouteGeometry.make_motion(start_time, ticks_per_tile)`. A missing
## world, an unknown/dead agent, a start time before the current tick,
## `ticks_per_tile < 1`, an empty (unreachable/blocked/out-of-bounds) path or an
## invalid route rejects the call with `false` without scheduling any event,
## consuming a travel token or writing a deadline. No provider or activity
## decision is made here; the caller passes `arrival_activity`.
func start_travel_to(
	agent_id: int,
	start_tile: Vector2i,
	goal_tile: Vector2i,
	start_time: int,
	ticks_per_tile: int,
	arrival_activity: int
) -> bool:
	if _world == null or _pathfinder == null:
		push_error(
			"AgentSliceRuntime.start_travel_to: no world map was injected"
		)
		return false
	if not _store.is_alive(agent_id):
		push_error(
			"AgentSliceRuntime.start_travel_to: agent %d is not alive" % agent_id
		)
		return false
	if start_time < _kernel.tick_index():
		push_error(
			"AgentSliceRuntime.start_travel_to: time %d is before current tick %d"
			% [start_time, _kernel.tick_index()]
		)
		return false
	if ticks_per_tile < 1:
		push_error(
			"AgentSliceRuntime.start_travel_to: ticks_per_tile must be >= 1"
		)
		return false
	var path: Array = _pathfinder.find_path(start_tile, goal_tile)
	if path.is_empty():
		return false
	var route = RouteGeometryScript.new()
	if not route.from_grid_path(path):
		return false
	var motion = route.make_motion(start_time, ticks_per_tile)
	if motion == null or not motion.is_valid():
		return false
	return _begin_motion(agent_id, motion, start_time, arrival_activity)


## Start a travel on a hierarchical road-graph route from `from_node` to
## `to_node`.
##
## The route is derived only from the injected `RoadGraph` through
## `HierarchicalRouter.route`. Node tiles are read via `RoadGraph.get_node`,
## the geometry is built through `RouteGeometry.from_grid_path` and the motion
## through `RouteGeometry.make_motion(start_time, ticks_per_tile)`. There is no
## flat fallback route. The router's `cost` must equal the Manhattan geometry
## length `RouteGeometry.total_length()` for this API, because travel time is
## derived solely from the geometry. A route whose explicit graph cost differs
## from its Manhattan length is rejected instead of silently letting route cost
## and travel time diverge. A missing road graph, an unknown/dead agent, a start
## time before the current tick, `ticks_per_tile < 1`, an unknown node, a route
## that `HierarchicalRouter.route` does not find or a cost/geometry mismatch
## rejects the call with `false` without scheduling any event, consuming a
## travel token or writing a deadline. No provider or activity decision is made
## here; the caller passes `arrival_activity`.
func start_travel_via_graph(
	agent_id: int,
	from_node: int,
	to_node: int,
	start_time: int,
	ticks_per_tile: int,
	arrival_activity: int
) -> bool:
	if _road_graph == null or _road_router == null:
		push_error(
			"AgentSliceRuntime.start_travel_via_graph: no road graph was injected"
		)
		return false
	if not _store.is_alive(agent_id):
		push_error(
			"AgentSliceRuntime.start_travel_via_graph: agent %d is not alive"
			% agent_id
		)
		return false
	if start_time < _kernel.tick_index():
		push_error(
			"AgentSliceRuntime.start_travel_via_graph: time %d is before current tick %d"
			% [start_time, _kernel.tick_index()]
		)
		return false
	if ticks_per_tile < 1:
		push_error(
			"AgentSliceRuntime.start_travel_via_graph: ticks_per_tile must be >= 1"
		)
		return false
	var route_result: Dictionary = _road_router.route(from_node, to_node)
	if not bool(route_result.get("found", false)):
		return false
	var route_nodes: Array = route_result.get("nodes", [])
	if route_nodes.is_empty():
		return false
	var tile_path: Array = []
	for raw_node in route_nodes:
		var node: Dictionary = _road_graph.get_node(int(raw_node))
		if node.is_empty():
			return false
		tile_path.append(node["tile"])
	var route = RouteGeometryScript.new()
	if not route.from_grid_path(tile_path):
		return false
	var route_cost: int = int(route_result.get("cost", -1))
	var geometry_length: int = route.total_length()
	if route_cost != geometry_length:
		push_error(
			"AgentSliceRuntime.start_travel_via_graph: route cost %d does not match Manhattan geometry length %d; graph costs must equal the Manhattan route length for this API"
			% [route_cost, geometry_length]
		)
		return false
	var motion = route.make_motion(start_time, ticks_per_tile)
	if motion == null or not motion.is_valid():
		return false
	return _begin_motion(agent_id, motion, start_time, arrival_activity)


func _begin_motion(
	agent_id: int,
	motion,
	start_time: int,
	arrival_activity: int
) -> bool:
	var token: int = _next_travel_token
	_next_travel_token += 1
	_travel_token[agent_id] = token
	_motion_by_agent[agent_id] = motion
	_kernel.schedule_event(
		start_time,
		TRAVEL_POSITION_KIND,
		{"id": agent_id, "token": token, "phase": "start"}
	)
	_kernel.schedule_event(
		motion.end_time(),
		TRAVEL_POSITION_KIND,
		{"id": agent_id, "token": token, "phase": "end"}
	)
	var deadline_token: int = _agent_runtime.set_deadline(
		agent_id,
		motion.end_time(),
		arrival_activity
	)
	return deadline_token >= 0


## Pure query: the position of `agent_id` at an arbitrary simulation time.
##
## This changes no clock, store, scheduler or RNG state. Only the currently
## registered motion of the agent is read.
##
## - Unknown or dead agent: returns the current store position (`Vector2.ZERO`
##   for unknown or removed agents).
## - No valid motion, or `time` before the current motion's start tick: returns
##   the current store position.
## - Valid motion and `time >= motion.start_time()`: returns exclusively
##   `motion.position_at(time)`. Times at or after the motion end are clamped to
##   the motion end position; no event is emitted and no store write happens.
func position_at(agent_id: int, time: int) -> Vector2:
	if not _store.is_alive(agent_id):
		return _store.get_position(agent_id)
	var motion = _motion_by_agent.get(agent_id, null)
	if motion != null and motion.is_valid() and time >= motion.start_time():
		return motion.position_at(time)
	return _store.get_position(agent_id)


## True when a valid motion is currently registered for the agent.
func has_motion(agent_id: int) -> bool:
	var motion = _motion_by_agent.get(agent_id, null)
	return motion != null and motion.is_valid()


## Start tick of the currently registered motion, or 0 when none is valid.
func motion_start(agent_id: int) -> int:
	var motion = _motion_by_agent.get(agent_id, null)
	if motion == null or not motion.is_valid():
		return 0
	return motion.start_time()


## End tick of the currently registered motion, or 0 when none is valid.
func motion_end(agent_id: int) -> int:
	var motion = _motion_by_agent.get(agent_id, null)
	if motion == null or not motion.is_valid():
		return 0
	return motion.end_time()


## Serializes the kernel snapshot, store, agent runtime, wake-up runtime,
## accounting runtime, travel tokens and per-agent motions. World map and road
## graph state are added only when those components were injected. Derived
## pathfinder and router caches are never part of the state; they are rebuilt
## from the restored world and graph. Handler callbacks and accounting/wake-up
## listeners are not serialized and must be registered again after a restore.
func get_state() -> Dictionary:
	var motion_state: Array = []
	var motion_ids: Array = _motion_by_agent.keys()
	motion_ids.sort()
	for agent_id in motion_ids:
		motion_state.append({
			"id": int(agent_id),
			"state": _motion_by_agent[agent_id].get_state(),
		})
	var state: Dictionary = {
		"version": SAVE_VERSION,
		"kernel": _kernel.get_snapshot(),
		"store": _store.get_state(),
		"agent_runtime": _agent_runtime.get_state(),
		"wakeup": _wakeup_runtime.get_state(),
		"accounting": _accounting_runtime.get_state(),
		"travel_token": _travel_token.duplicate(true),
		"next_travel_token": _next_travel_token,
		"motion": motion_state,
	}
	if _world != null:
		state["world"] = _world.get_state()
	if _road_graph != null:
		state["road_graph"] = _road_graph.get_state()
	return state


## Restores a state produced by `get_state`. All substates are validated on
## throwaway instances first, so an unsupported version or inconsistent state is
## rejected before any live component is touched. Optional world/road graph
## state requires the corresponding injected component. Kernel handlers stay
## registered because the live kernel instance is only re-snapshotted.
func restore_state(state: Dictionary) -> bool:
	if int(state.get("version", -1)) != SAVE_VERSION:
		push_error("AgentSliceRuntime.restore_state: unsupported state version")
		return false
	var kernel_state = state.get("kernel", null)
	var store_state = state.get("store", null)
	var agent_runtime_state = state.get("agent_runtime", null)
	var wakeup_state = state.get("wakeup", null)
	var accounting_state = state.get("accounting", null)
	var travel_token_data = state.get("travel_token", null)
	var next_travel_token_value = state.get("next_travel_token", null)
	var motion_data = state.get("motion", null)
	if (
		not (kernel_state is Dictionary)
		or not (store_state is Dictionary)
		or not (agent_runtime_state is Dictionary)
		or not (wakeup_state is Dictionary)
		or not (accounting_state is Dictionary)
	):
		push_error("AgentSliceRuntime.restore_state: missing or invalid substate")
		return false
	if not (travel_token_data is Dictionary):
		push_error("AgentSliceRuntime.restore_state: travel_token must be a dictionary")
		return false
	if typeof(next_travel_token_value) != TYPE_INT:
		push_error("AgentSliceRuntime.restore_state: next_travel_token must be an int")
		return false
	if not (motion_data is Array):
		push_error("AgentSliceRuntime.restore_state: motion must be an array")
		return false

	var world_state = null
	if state.has("world"):
		if _world == null:
			push_error("AgentSliceRuntime.restore_state: state has world but runtime has none")
			return false
		world_state = state["world"]
		if not (world_state is Dictionary):
			push_error("AgentSliceRuntime.restore_state: world state is not a dictionary")
			return false
	var graph_state = null
	if state.has("road_graph"):
		if _road_graph == null:
			push_error("AgentSliceRuntime.restore_state: state has road_graph but runtime has none")
			return false
		graph_state = state["road_graph"]
		if not (graph_state is Dictionary):
			push_error("AgentSliceRuntime.restore_state: road_graph state is not a dictionary")
			return false

	var temp_kernel = KernelScript.new()
	if not temp_kernel.restore_snapshot(kernel_state):
		return false
	var temp_store = StateStoreScript.new()
	if not temp_store.set_state(store_state):
		return false
	var temp_agent_runtime = AgentRuntimeScript.new(temp_kernel, temp_store)
	if not temp_agent_runtime.set_state(agent_runtime_state):
		return false
	var temp_wakeup = WakeupRuntimeScript.new(temp_kernel)
	if not temp_wakeup.set_state(wakeup_state):
		return false
	var temp_accounting = AccountingRuntimeScript.new(temp_kernel)
	if not temp_accounting.set_state(accounting_state):
		return false

	var motions: Array = []
	var motion_ids: Dictionary = {}
	for entry in motion_data:
		if not (entry is Dictionary):
			push_error("AgentSliceRuntime.restore_state: motion entry is not a dictionary")
			return false
		var id_value = entry.get("id", null)
		var motion_state = entry.get("state", null)
		if typeof(id_value) != TYPE_INT:
			push_error("AgentSliceRuntime.restore_state: motion id is not an int")
			return false
		if not (motion_state is Dictionary):
			push_error("AgentSliceRuntime.restore_state: motion state is not a dictionary")
			return false
		var agent_id: int = int(id_value)
		if motion_ids.has(agent_id):
			push_error("AgentSliceRuntime.restore_state: duplicate motion id %d" % agent_id)
			return false
		if not temp_store.has_agent(agent_id):
			push_error("AgentSliceRuntime.restore_state: motion for unknown agent %d" % agent_id)
			return false
		var motion = MotionScript.new()
		if not motion.set_state(motion_state):
			return false
		motion_ids[agent_id] = true
		motions.append({"id": agent_id, "motion": motion})

	var travel_token: Dictionary = {}
	var max_travel_token: int = 0
	for key in travel_token_data:
		var agent_id: int = int(key)
		if typeof(travel_token_data[key]) != TYPE_INT:
			push_error("AgentSliceRuntime.restore_state: travel token is not an int")
			return false
		var token: int = int(travel_token_data[key])
		if token < 1:
			push_error("AgentSliceRuntime.restore_state: travel token is not positive")
			return false
		if travel_token.has(agent_id):
			push_error("AgentSliceRuntime.restore_state: duplicate travel token %d" % agent_id)
			return false
		if not temp_store.has_agent(agent_id):
			push_error("AgentSliceRuntime.restore_state: travel token for unknown agent %d" % agent_id)
			return false
		if not motion_ids.has(agent_id):
			push_error("AgentSliceRuntime.restore_state: travel token without motion %d" % agent_id)
			return false
		travel_token[agent_id] = token
		if token > max_travel_token:
			max_travel_token = token
	if travel_token.size() != motions.size():
		push_error("AgentSliceRuntime.restore_state: motion without travel token")
		return false
	var next_travel_token: int = int(next_travel_token_value)
	if next_travel_token < 1 or max_travel_token >= next_travel_token:
		push_error("AgentSliceRuntime.restore_state: invalid next_travel_token")
		return false

	if world_state != null:
		var temp_world = WorldMapScript.new()
		if not temp_world.set_state(world_state):
			return false
	if graph_state != null:
		var temp_graph = RoadGraphScript.new()
		if not temp_graph.set_state(graph_state):
			return false

	var previous_world_state = _world.get_state() if _world != null else null
	if world_state != null and not _world.set_state(world_state):
		return false
	if graph_state != null and not _road_graph.set_state(graph_state):
		if world_state != null:
			_world.set_state(previous_world_state)
		return false
	if _world != null:
		_pathfinder = GridPathfinderScript.new(_world)
	if _road_graph != null:
		_road_router = HierarchicalRouterScript.new(_road_graph)

	if not _kernel.restore_snapshot(kernel_state):
		return false
	if not _store.set_state(store_state):
		return false
	if not _agent_runtime.set_state(agent_runtime_state):
		return false
	if not _wakeup_runtime.set_state(wakeup_state):
		return false
	if not _accounting_runtime.set_state(accounting_state):
		return false

	_travel_token = travel_token
	_next_travel_token = next_travel_token
	_motion_by_agent.clear()
	for entry in motions:
		_motion_by_agent[int(entry["id"])] = entry["motion"]
	return true


func _on_travel_position(event: Dictionary) -> void:
	var data = event.get("data", null)
	if not (data is Dictionary):
		return
	var id: int = int(data.get("id", -1))
	var token: int = int(data.get("token", -1))
	if int(_travel_token.get(id, -1)) != token:
		return
	var motion = _motion_by_agent.get(id, null)
	if motion == null or not motion.is_valid():
		return
	_store.set_position(id, motion.position_at(int(event["time"])))
