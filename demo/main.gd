extends Node2D

## M2 demo: needs, daily schedule, jobs, day/night, roads and a debug view.
## Controls: 0 = pause, 1-9 = speed, Space = pause, R = new world, F1 = debug.

const SPAWN_COUNT := 60
const START_SEED := 20261103
const WORLD_SIZE := Vector2i(320, 240)
const LARGE_WORLD_SIZE := Vector2i(1024, 768)
const LARGE_SETTLEMENT_COUNT := 14
const LARGE_BUILDING_COUNT := 28
const LARGE_WORKPLACE_SETS := 3
const LARGE_VILLAGE_WORKPLACE_SETS := 2
const LARGE_EXTRA_VILLAGES := 4
const LARGE_SPAWN_COUNT := 1000
const PRODUCTION_WORLD_SIZE := Vector2i(1024, 768)
const PRODUCTION_SETTLEMENT_COUNT := 14
const PRODUCTION_BUILDING_COUNT := 28
const PRODUCTION_WORKPLACE_SETS := 3
const PRODUCTION_VILLAGE_WORKPLACE_SETS := 2
const PRODUCTION_CAPACITY_MULTIPLIER := 8.0
const PRODUCTION_JOB_MULTIPLIER := 40.0

const SAVE_PATH := "user://wimmelworld_save.json"
const MAX_KEYFRAMES := 5

var sim: WWWorldSim
var world: WWWorldMap
var world_system: WWWorldSystem
var pathfinder: WWPathfinder
var being_system: WWBeingSystem
var animal_system: WWAnimalSystem
var faction_system: WWFactionSystem
var necromancer_system: WWNecromancerSystem
var economy: WWEconomySystem
var caravan_system: WWCaravanSystem
var view: WWWorldView
var camera: WWFreeCamera

var _label: Label
var _inspector: RichTextLabel
var _status: Label
var _sidebar: ColorRect
var _minimap: TextureRect
var _minimap_frame: Panel
var _tabs: TabContainer
var _sections: Dictionary = {}
var _settlements_box: VBoxContainer
var _settlement_sections: Dictionary = {}
var _minimap_texture: ImageTexture
var _minimap_timer := 0.0
var _minimap_dirty := true
var _minimap_road_version := -1
var _ui_timer := 0.0
var _settlement_ui_timer := 0.0
var _hover_grid: Dictionary = {}
var _hover_grid_msec := -1000
var _building_grid: Dictionary = {}
var _building_grid_msec := -1000
var _status_until_msec := 0
var _day_night: CanvasModulate
var _seed := START_SEED
var _large_world := false
var production_world := false
var _keyframes: Array = []
var _last_keyframe_day := -1
var _last_chronicle_tick := -1


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color(0.10, 0.11, 0.14))
	_day_night = CanvasModulate.new()
	add_child(_day_night)
	_create_ui()
	_build_world(_seed)


func _process(delta: float) -> void:
	if sim == null:
		return
	_update_fast_forward()
	sim.step(minf(delta, 0.25))
	_update_hover()
	_update_minimap_frame()
	_update_daylight()
	_ui_timer += delta
	if _ui_timer >= 0.5:
		_ui_timer = 0.0
		if world.buildings_dirty or world.road_version != _minimap_road_version:
			_minimap_dirty = true
		_refresh_label()
		_refresh_inspector()
	_settlement_ui_timer += delta
	if _settlement_ui_timer >= 1.0:
		_settlement_ui_timer = 0.0
		_refresh_settlement_ui()
		if _tabs != null and _tabs.current_tab == 4:
			_refresh_chronicle()
	_update_status()
	_minimap_timer += delta
	if _minimap_timer >= 10.0 and _minimap_dirty:
		_minimap_timer = 0.0
		_rebuild_minimap()
	if not sim.fast_forward and sim.clock.get_day() != _last_keyframe_day:
		_record_keyframe(false)


func _update_fast_forward() -> void:
	var desired := sim.clock.time_scale > WWWorldView.AGENTS_VISIBLE_MAX_TIME_SCALE
	if desired == sim.fast_forward:
		return
	sim.fast_forward = desired
	if being_system != null:
		if desired:
			being_system.enter_fast_forward(sim)
		else:
			being_system.exit_fast_forward(sim)
	if animal_system != null:
		if desired:
			animal_system.enter_fast_forward(sim)
		else:
			animal_system.exit_fast_forward(sim)
	if necromancer_system != null and not desired:
		necromancer_system.resume(sim)


func _unhandled_input(event: InputEvent) -> void:
	if sim == null:
		return
	if not (event is InputEventKey) or not event.pressed or event.echo:
		return

	if event.keycode == KEY_SPACE:
		sim.clock.toggle_pause()
	elif event.keycode == KEY_F1:
		if view != null:
			view.debug_enabled = not view.debug_enabled
	elif event.keycode == KEY_R:
		_build_world(_seed + 1)
	elif event.keycode == KEY_F5:
		_save_game()
	elif event.keycode == KEY_F9:
		_load_game()
	elif event.keycode == KEY_F6:
		_record_keyframe(true)
	elif event.keycode == KEY_F7:
		_rewind_keyframe()
	elif event.keycode == KEY_H:
		_cycle_hunt_decree()
	elif event.keycode == KEY_K:
		_cycle_political_decree()
	elif event.keycode == KEY_N:
		_raise_undead_debug()
	elif event.keycode == KEY_G:
		_large_world = not _large_world
		_build_world(_seed + 1)
		_set_status(
			"Großwelt: %d Siedlungen, %d Bewohner"
			% [world.settlements.size(), LARGE_SPAWN_COUNT]
			if _large_world else "Kleine Welt"
		)
	elif event.keycode == KEY_J:
		_toggle_war()
	elif event.keycode >= KEY_0 and event.keycode <= KEY_9:
		sim.clock.set_speed_index(event.keycode - KEY_0)
	_refresh_label()


func _build_world(seed_value: int) -> void:
	_seed = seed_value
	_last_chronicle_tick = -1
	_building_grid.clear()
	_building_grid_msec = -1000
	if is_instance_valid(view):
		view.queue_free()
	if is_instance_valid(camera):
		camera.queue_free()
	if _inspector != null:
		_inspector.visible = false

	var world_size := (
		PRODUCTION_WORLD_SIZE if production_world
		else (LARGE_WORLD_SIZE if _large_world else WORLD_SIZE)
	)
	var config := WWWorldGenConfig.new(seed_value, world_size)
	if production_world:
		config.building_count = PRODUCTION_BUILDING_COUNT
		config.settlement_count = PRODUCTION_SETTLEMENT_COUNT
		config.workplaces_per_settlement = PRODUCTION_WORKPLACE_SETS
		config.village_workplaces_per_settlement = PRODUCTION_VILLAGE_WORKPLACE_SETS
		config.extra_villages_per_faction = 4
		config.faction_settlement_spread = 0.10
		config.house_capacity_multiplier = PRODUCTION_CAPACITY_MULTIPLIER
		config.village_building_fraction = 0.75
		config.job_slots_multiplier = PRODUCTION_JOB_MULTIPLIER
	elif _large_world:
		config.building_count = LARGE_BUILDING_COUNT
		config.settlement_count = LARGE_SETTLEMENT_COUNT
		config.workplaces_per_settlement = LARGE_WORKPLACE_SETS
		config.village_workplaces_per_settlement = LARGE_VILLAGE_WORKPLACE_SETS
		config.extra_villages_per_faction = LARGE_EXTRA_VILLAGES
		config.faction_settlement_spread = 0.10
		config.house_capacity_multiplier = 1.0
		config.village_building_fraction = 0.75
		config.job_slots_multiplier = 4.0
	else:
		config.building_count = 8
		config.settlement_count = 6
		config.workplaces_per_settlement = 2
		config.village_workplaces_per_settlement = 1
		config.job_slots_multiplier = 1.0
	config.use_faction_templates = true
	config.include_optional_factions = true
	var generator := WWWorldGenerator.new()
	world = generator.generate(config)
	pathfinder = WWPathfinder.new(world)
	_keyframes.clear()
	_last_keyframe_day = -1

	sim = WWWorldSim.new(seed_value)
	sim.clock.set_time_of_day(6, 0)
	world_system = WWWorldSystem.new(world)
	being_system = WWBeingSystem.new(world, pathfinder)
	being_system.performance_mode = _large_world
	being_system.road_graph.ensure_current()
	being_system.market_food_cap = 500 if _large_world else 80
	being_system.harvest_yield_multiplier = 5.0 if _large_world else 1.0
	economy = WWEconomySystem.new(being_system)
	being_system.economy = economy
	caravan_system = WWCaravanSystem.new(world, pathfinder)
	caravan_system.road_graph = being_system.road_graph
	sim.add_system(world_system)
	sim.add_system(being_system)
	sim.add_system(economy)
	sim.add_system(caravan_system)
	being_system.spawn_random(
		LARGE_SPAWN_COUNT if _large_world else SPAWN_COUNT, sim
	)
	being_system.assign_life(sim)
	for settlement in world.settlements:
		if settlement.faction_id == 3:
			being_system.spawn_settlement_population(
				settlement.id, 8, &"ork", 3, sim
			)
			break
	sim.add_system(WWRoadSystem.new(world, pathfinder))
	sim.add_system(WWNatureSystem.new(world))
	sim.add_system(WWFarmingSystem.new(world))
	animal_system = WWAnimalSystem.new(world, pathfinder)
	if production_world:
		animal_system.minimum_initial_animals = 300
	sim.add_system(animal_system)
	being_system.animal_system = animal_system

	faction_system = WWFactionSystem.new(world)
	faction_system.include_optional_factions = true
	faction_system.set_being_system(being_system)
	faction_system.set_animal_system(animal_system)
	being_system.faction_system = faction_system
	caravan_system.faction_system = faction_system
	sim.add_system(faction_system)

	necromancer_system = WWNecromancerSystem.new(world)
	necromancer_system.set_being_system(being_system)
	necromancer_system.faction_system = faction_system
	faction_system.set_necromancer_system(necromancer_system)
	being_system.necromancer_system = necromancer_system
	sim.add_system(necromancer_system)

	sim.event_driven = true

	view = WWWorldView.new()
	view.setup(
		world, sim, being_system, animal_system, faction_system,
		necromancer_system, caravan_system
	)
	add_child(view)

	camera = WWFreeCamera.new()
	add_child(camera)
	camera.make_current()
	var bounds := Rect2(Vector2.ZERO, Vector2(world.size) * float(WWWorldView.TILE_PX))
	camera.setup(bounds, bounds.get_center(), 2.0)

	sim.clock.set_speed_index(WWClock.DEFAULT_SPEED_INDEX)
	_rebuild_settlement_sections()
	_minimap_dirty = true
	_rebuild_minimap()
	_update_daylight()
	_refresh_label()


func _create_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)

	_sidebar = ColorRect.new()
	_sidebar.anchor_left = 1.0
	_sidebar.anchor_right = 1.0
	_sidebar.anchor_top = 0.0
	_sidebar.anchor_bottom = 1.0
	_sidebar.offset_left = -460.0
	_sidebar.offset_right = 0.0
	_sidebar.color = Color(0.055, 0.065, 0.08, 0.93)
	layer.add_child(_sidebar)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 8)
	margin.add_theme_constant_override("margin_right", 8)
	margin.add_theme_constant_override("margin_top", 8)
	margin.add_theme_constant_override("margin_bottom", 8)
	_sidebar.add_child(margin)

	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 6)
	margin.add_child(column)

	_minimap = TextureRect.new()
	_minimap.custom_minimum_size = Vector2(440, 220)
	_minimap.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_minimap.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_minimap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(_minimap)

	_minimap_frame = Panel.new()
	_minimap_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var frame_style := StyleBoxFlat.new()
	frame_style.bg_color = Color(0.0, 0.0, 0.0, 0.0)
	frame_style.border_width_left = 2
	frame_style.border_width_right = 2
	frame_style.border_width_top = 2
	frame_style.border_width_bottom = 2
	frame_style.border_color = Color(1.0, 0.9, 0.3, 0.95)
	_minimap_frame.add_theme_stylebox_override("panel", frame_style)
	_minimap.add_child(_minimap_frame)

	_tabs = TabContainer.new()
	_tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_tabs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	column.add_child(_tabs)
	_build_tabs()

	_inspector = RichTextLabel.new()
	_inspector.custom_minimum_size = Vector2(440, 170)
	_inspector.bbcode_enabled = false
	_inspector.fit_content = false
	_inspector.scroll_active = true
	_inspector.add_theme_font_size_override("normal_font_size", 15)
	_inspector.add_theme_color_override("default_color", Color(0.95, 0.96, 0.92))
	_inspector.visible = false
	column.add_child(_inspector)

	_label = Label.new()
	_label.visible = false
	layer.add_child(_label)

	_status = Label.new()
	_status.anchor_top = 1.0
	_status.anchor_bottom = 1.0
	_status.offset_left = 16.0
	_status.offset_top = -42.0
	_status.offset_right = 760.0
	_status.offset_bottom = -12.0
	_status.add_theme_font_size_override("font_size", 18)
	_status.add_theme_color_override("font_color", Color(1.0, 0.92, 0.62))
	_status.add_theme_color_override("font_outline_color", Color(0.0, 0.0, 0.0, 0.9))
	_status.add_theme_constant_override("outline_size", 5)
	_status.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_status.visible = false
	layer.add_child(_status)


func _build_tabs() -> void:
	var overview := _create_tab_box("Welt")
	_add_section(overview, "world", "Welt & Zeit")
	_add_section(overview, "population", "Bevölkerung")

	var factions := _create_tab_box("Politik")
	_add_section(factions, "politics", "Diplomatie & Politik")
	_add_section(factions, "faction_list", "Alle Fraktionen")
	_add_section(factions, "undead", "Untote")
	_add_section(factions, "wild", "Wildtiere")

	_settlements_box = _create_tab_box("Orte")

	var economy := _create_tab_box("Wirtschaft")
	_add_section(economy, "market", "Markt & Lager")
	_add_section(economy, "money", "Geld & Preise")

	var help := _create_tab_box("Hilfe")
	_add_section(help, "help", "Steuerung")
	_add_section(help, "chronicle", "Ereignis-Chronik")
	_add_section(help, "debug", "Debug")


func _create_tab_box(title: String) -> VBoxContainer:
	var scroll := ScrollContainer.new()
	scroll.name = title
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var box := VBoxContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.add_theme_constant_override("separation", 4)
	scroll.add_child(box)
	_tabs.add_child(scroll)
	return box


func _add_section(parent: VBoxContainer, key: String, title: String) -> RichTextLabel:
	var box := VBoxContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var button := Button.new()
	button.text = "▾ " + title
	button.toggle_mode = true
	button.button_pressed = true
	button.alignment = HORIZONTAL_ALIGNMENT_LEFT
	button.add_theme_font_size_override("font_size", 15)
	box.add_child(button)
	var body := RichTextLabel.new()
	body.bbcode_enabled = false
	body.fit_content = true
	body.scroll_active = false
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_font_size_override("normal_font_size", 14)
	body.add_theme_color_override("default_color", Color(0.88, 0.90, 0.86))
	box.add_child(body)
	parent.add_child(box)
	var captured_title := title
	button.toggled.connect(func(on: bool) -> void:
		body.visible = on
		button.text = ("▾ " if on else "▸ ") + captured_title
	)
	_sections[key] = body
	return body


func _set_section(key: String, text: String) -> void:
	if _sections.has(key):
		_sections[key].text = text


func _rebuild_settlement_sections() -> void:
	if _settlements_box == null or world == null:
		return
	for child in _settlements_box.get_children():
		child.queue_free()
	_settlement_sections.clear()
	for settlement in world.settlements:
		var key := "settlement_%d" % settlement.id
		var body := _add_section(
			_settlements_box,
			key,
			"%s – %s" % [settlement.name, _specialty_label(settlement.specialty)]
		)
		_settlement_sections[settlement.id] = body


func _rebuild_minimap() -> void:
	if _minimap == null or world == null:
		return
	var step := maxi(1, int(ceil(float(world.size.x) / 256.0)))
	var image_size := Vector2i(
		int(ceil(float(world.size.x) / float(step))),
		int(ceil(float(world.size.y) / float(step)))
	)
	var image := Image.create(image_size.x, image_size.y, false, Image.FORMAT_RGBA8)
	for y in image_size.y:
		for x in image_size.x:
			var world_x := mini(world.size.x - 1, x * step)
			var world_y := mini(world.size.y - 1, y * step)
			var color := WWBiomes.get_color(world.get_biome(world_x, world_y))
			if world.is_road(world_x, world_y):
				color = color.lerp(Color(0.58, 0.49, 0.32), 0.55)
			if (
				faction_system != null
				and faction_system.owner.size() == world.size.x * world.size.y
			):
				var owner_id := faction_system.get_owner(world_x, world_y)
				if owner_id == 2:
					color = color.lerp(Color(0.62, 0.30, 0.75), 0.45)
				elif owner_id == 3:
					color = color.lerp(Color(0.42, 0.62, 0.28), 0.45)
				elif owner_id == 0 or owner_id == 1:
					color = color.lerp(
						faction_system.get_faction_color(owner_id), 0.22
					)
			image.set_pixel(x, y, color)
	for settlement in world.settlements:
		var col := Color(0.95, 0.88, 0.35)
		if faction_system != null:
			col = faction_system.get_faction_color(settlement.faction_id)
		var tile := Vector2i(settlement.center) / step
		if image_size.x > 0 and image_size.y > 0:
			tile.x = clampi(tile.x, 0, image_size.x - 1)
			tile.y = clampi(tile.y, 0, image_size.y - 1)
			image.fill_rect(Rect2i(tile, Vector2i.ONE), col)
	_minimap_texture = ImageTexture.create_from_image(image)
	_minimap.texture = _minimap_texture
	_minimap_dirty = false
	_minimap_road_version = world.road_version


func _refresh_chronicle() -> void:
	if sim == null or not _sections.has("chronicle"):
		return
	var history: Array = sim.events.get_history()
	if history.is_empty():
		_set_section("chronicle", "Noch keine Ereignisse.")
		return
	var last: Dictionary = history[history.size() - 1]
	var last_tick := int(last.get("tick", -1))
	if last_tick == _last_chronicle_tick:
		return
	_last_chronicle_tick = last_tick
	var lines := []
	var start := maxi(0, history.size() - 12)
	for i in range(start, history.size()):
		var event: Dictionary = history[i]
		lines.append("Tick %d  %s" % [
			int(event.get("tick", 0)),
			_chronicle_event_label(StringName(event.get("type", &""))),
		])
	_set_section("chronicle", "\n".join(lines))


func _chronicle_event_label(kind: StringName) -> String:
	var labels := {
		&"being_born": "Geburt",
		&"being_died": "Tod",
		&"house_built": "Haus fertig",
		&"construction_started": "Bau begonnen",
		&"building_material_delivered": "Baumaterial geliefert",
		&"road_formed": "Weg entstanden",
		&"animal_hunted": "Tier erlegt",
		&"wildlife_returned": "Wildtiere zurück",
		&"trade_caravan_arrived": "Karawane angekommen",
		&"trade_caravan_departed": "Karawane gestartet",
		&"caravan_arrived": "Karawane angekommen",
		&"caravan_departed": "Karawane gestartet",
		&"trade_pact": "Handelspakt",
		&"embargo": "Embargo",
		&"war_declared": "Krieg erklärt",
		&"peace_made": "Frieden geschlossen",
		&"graves_consecrated": "Gräber geweiht",
		&"undead_raised": "Untote erhoben",
	}
	return labels.get(kind, String(kind))


func _refresh_label() -> void:
	if _label == null or sim == null:
		return
	var being_count := 0
	var animal_count := 0
	var undead_count := 0
	var homeless := 0
	if being_system != null:
		for being in being_system.beings:
			if not being.alive:
				continue
			being_count += 1
			if being.homeless:
				homeless += 1
	if animal_system != null:
		animal_count = animal_system.animals.size()
	if necromancer_system != null:
		undead_count = necromancer_system.undead.size()
	var births := being_system.births_total if being_system != null else 0
	var deaths := being_system.deaths_total if being_system != null else 0
	var graves := 0
	for i in world.buildings.size():
		var b: WWBuilding = world.buildings[i]
		if b.type == &"cemetery":
			graves += b.grave_count

	var faction_line := "Fraktionen: -"
	if faction_system != null and faction_system.factions.size() >= 2:
		var left_name := faction_system.get_faction_name(0)
		var right_name := faction_system.get_faction_name(1)
		var preference := faction_system.get_hunt_preference(0)
		var war_label := "Frieden"
		if faction_system.is_at_war():
			var war_exhaustion := maxf(
				float(faction_system.get_faction(0).get("war_exhaustion", 0.0)),
				float(faction_system.get_faction(1).get("war_exhaustion", 0.0))
			)
			war_label = "KRIEG seit %d Tagen, Müdigkeit %d%%, Ziel %s" % [
				faction_system.war_days,
				int(round(war_exhaustion * 100.0)),
				_war_goal_label(faction_system.war_goal),
			]
		var west_army := float(faction_system.get_faction(0).get("army", 0.0))
		var east_army := float(faction_system.get_faction(1).get("army", 0.0))
		var west_soldiers := faction_system.soldier_count(0)
		var east_soldiers := faction_system.soldier_count(1)
		var west_faction := faction_system.get_faction(0)
		var influence := float(west_faction.get("influence", 0.0))
		var decree := StringName(west_faction.get("decree", &"none"))
		var relation := faction_system.get_relation(0, 1)
		faction_line = (
			(
				"Fraktionen: %s / %s   %s   Armeen %.0f/%.0f   Soldaten %d/%d\n"
				+ "Politik %s: %.0f Einfluss, Erlass %s (K)   Jagd %s (H)   %s"
			) % [
				left_name,
				right_name,
				war_label,
				west_army,
				east_army,
				west_soldiers,
				east_soldiers,
				left_name,
				influence,
				_decree_label(decree),
				_hunt_label(preference),
				_relation_label(relation),
			]
		)
		faction_line += "\nHerrschaft: %s, Traits: %s" % [
			_alignment_label(StringName(west_faction.get("alignment", &"neutral"))),
			_traits_label(west_faction.get("political_traits", [])),
		]
		var ork_faction := faction_system.get_faction(3)
		if not ork_faction.is_empty():
			faction_line += "\nOrks: %s, Armee %.0f, Beziehung %s" % [
				ork_faction.get("name", "Orks"),
				float(ork_faction.get("army", 0.0)),
				_relation_label(faction_system.get_relation(0, 3)),
			]
		if faction_system.is_undead_active():
			var undead_faction := faction_system.get_faction(2)
			faction_line += (
				"\nUntote: %s, Armee %.0f, Gräber %d, Krypta %d, Macht %.0f, %s"
				% [
					_faction_relation_with_undead(faction_system),
					float(undead_faction.get("army", 0.0)),
					graves,
					faction_system.crypt_radius,
					float(undead_faction.get("influence", 0.0)),
					_decree_label(StringName(undead_faction.get("decree", &"none"))),
				]
			)

	if animal_system != null:
		var wild_counts := animal_system.species_counts()
		faction_line += "\nWild: Hirsche %d, Hasen %d, Wölfe %d, Nutztiere %d" % [
			int(wild_counts.get(&"deer", 0)),
			int(wild_counts.get(&"rabbit", 0)),
			int(wild_counts.get(&"wolf", 0)),
			animal_system.livestock_count(),
		]

	var market_food := 0
	var storage_wood := 0
	var storage_stone := 0
	var construction_count := 0
	for i in world.buildings.size():
		var building: WWBuilding = world.buildings[i]
		if building.type == &"market":
			market_food = building.get_stock(WWGoods.FOOD)
		elif building.type == &"storage":
			storage_wood = building.get_stock(WWGoods.WOOD)
			storage_stone = building.get_stock(WWGoods.STONE)
		elif building.type == &"construction":
			construction_count += 1

	var treasury := 0
	var pockets := 0
	var food_price := 0
	var inflation := 1.0
	var minted := 0
	if economy != null:
		treasury = economy.treasury
		pockets = economy.total_being_money()
		inflation = economy.price_index
		minted = economy.minted_today
	if being_system != null:
		food_price = being_system.get_food_price()

	var debug_state := "AUS (F1)"
	if view != null and view.debug_enabled:
		debug_state = "AN (F1)   orange=arbeiten gruen=sammeln magenta=einkaufen braun=transportieren gelb=essen blau=schlafen grau=betteln cyan=umherstreifen rot=obdachlos"
	var agents_state := "sichtbar"
	if view != null and not view.agents_visible():
		agents_state = "aus (Fast-Forward)"

	_label.text = "WimmelWorld M3b  -  Seed %d  -  %s\nTicks: %d   Speed: %s   Beings: %d   Tiere: %d   Untote: %d   Agenten: %s   Obdachlos: %d   Baustelle: %d   FPS: %d\nBevölkerung: %d lebend   Geburten: %d   Tode: %d   Gräber: %d\n%s\nMarkt: Essen %d   Lager: Holz %d  Stein %d\nGeld: Kasse %d   Beutel %d   Essenpreis %d   Inflation x%.2f   Geprägt %d\nDebug: %s\nRechtsklick ziehen: Kamera   Mausrad: Zoom   Maus über Figur/Gebäude: Details\n0 Pause   1-9 Speed   Leertaste Pause   R neue Welt   G Großwelt   F1 Debug   H Jagd   K Erlass   N Nekromant\nJ Krieg/Frieden   F5 Speichern   F9 Laden   F6 Keyframe   F7 Zurückspulen" % [
		_seed,
		sim.clock.get_time_string(),
		sim.get_tick(),
		_format_speed(),
		being_count,
		animal_count,
		undead_count,
		agents_state,
		homeless,
		construction_count,
		Engine.get_frames_per_second(),
		being_count,
		births,
		deaths,
		graves,
		faction_line,
		market_food,
		storage_wood,
		storage_stone,
		treasury,
		pockets,
		food_price,
		inflation,
		minted,
		debug_state,
	]

	var wild_text := "Keine Tierdaten"
	if animal_system != null:
		var counts := animal_system.species_counts()
		wild_text = (
			"Hirsche: %d\nHasen: %d\nWölfe: %d\nNutztiere: %d"
			% [
				int(counts.get(&"deer", 0)),
				int(counts.get(&"rabbit", 0)),
				int(counts.get(&"wolf", 0)),
				animal_system.livestock_count(),
			]
		)
	_set_section("world", (
		"Seed: %d\nTag: %s\nTicks: %d\nSpeed: %s\nAgenten: %s\nFPS: %d\nWelt: %d × %d"
		% [
			_seed, sim.clock.get_time_string(), sim.get_tick(), _format_speed(),
			agents_state, Engine.get_frames_per_second(),
			world.size.x, world.size.y,
		]
	))
	_set_section("population", (
		"Bevölkerung: %d\nGeburten: %d\nTode: %d\nGräber: %d\nObdachlos: %d\nBaustellen: %d"
		% [being_count, births, deaths, graves, homeless, construction_count]
	))
	_set_section("politics", faction_line)
	var faction_list := ""
	if faction_system != null:
		for faction in faction_system.factions:
			var faction_id := int(faction["id"])
			var relations := []
			for other in faction_system.factions:
				var other_id := int(other["id"])
				if other_id == faction_id:
					continue
				relations.append(
					"%s: %s" % [
						other.get("name", "?"),
						_relation_label(faction_system.get_relation(faction_id, other_id)),
					]
				)
			faction_list += (
				"%s (%s)\n"
				+ "  Armee %.0f | Soldaten %d | Einfluss %.0f | Schatz %.0f\n"
				+ "  Traits: %s\n"
				+ "  %s\n\n"
			) % [
				faction.get("name", "?"),
				_alignment_label(StringName(faction.get("alignment", &"neutral"))),
				float(faction.get("army", 0.0)),
				faction_system.soldier_count(faction_id),
				float(faction.get("influence", 0.0)),
				float(faction.get("treasury", 0.0)),
				_traits_label(faction.get("political_traits", [])),
				", ".join(relations),
			]
	_set_section("faction_list", faction_list)
	_set_section("wild", wild_text)
	_set_section("market", (
		"Markt: Essen %d\nLager: Holz %d   Stein %d\nKarawanen: %d"
		% [
			market_food, storage_wood, storage_stone,
			caravan_system.caravans.size() if caravan_system != null else 0,
		]
	))
	_set_section("money", (
		"Kasse: %d\nBeutel: %d\nEssenspreis: %d\nInflation: x%.2f\nGeprägt: %d"
		% [treasury, pockets, food_price, inflation, minted]
	))
	_set_section("help", (
		"0 Pause   1–9 Speed   Leertaste Pause\n"
		+ "R neue Welt   G Großwelt   F1 Debug\n"
		+ "H Jagd   K Erlass   N Nekromant   J Krieg/Frieden\n"
		+ "F5 Speichern   F9 Laden   F6 Keyframe   F7 Zurückspulen\n"
		+ "Rechtsklick ziehen: Kamera   Mausrad: Zoom"
	))
	_set_section("debug", "Debug: %s" % debug_state)
	_refresh_settlement_ui()


func _refresh_settlement_ui() -> void:
	if world == null or _settlement_sections.is_empty():
		return
	if _tabs == null or _tabs.current_tab != 2:
		return
	var population := {}
	var homeless := {}
	var employed := {}
	for being in being_system.beings:
		if not being.alive:
			continue
		var sid: int = being.settlement_id
		population[sid] = int(population.get(sid, 0)) + 1
		if being.homeless:
			homeless[sid] = int(homeless.get(sid, 0)) + 1
		if being.job not in [&"unemployed", &"beggar"]:
			employed[sid] = int(employed.get(sid, 0)) + 1
	var food := {}
	var building_count := {}
	var structure_count := {}
	for building in world.buildings:
		var sid: int = building.settlement_id
		if sid < 0:
			continue
		if building.structure:
			structure_count[sid] = int(structure_count.get(sid, 0)) + 1
			continue
		building_count[sid] = int(building_count.get(sid, 0)) + 1
		food[sid] = int(food.get(sid, 0)) + building.get_stock(WWGoods.FOOD)
	for settlement in world.settlements:
		var body: RichTextLabel = _settlement_sections.get(settlement.id)
		if body == null:
			continue
		var role := "Dorf"
		if settlement.settlement_type == &"city":
			role = "Stadt"
		elif settlement.settlement_type == &"camp":
			role = "Lager"
		body.text = (
			"%s (%s, %s)\nFraktion: %s\nBevölkerung: %d\nBeschäftigt: %d\nObdachlos: %d\nGebäude: %d\nEssen: %d"
			% [
				settlement.name,
				role,
				_specialty_label(settlement.specialty),
				_faction_name(settlement.faction_id),
				int(population.get(settlement.id, 0)),
				int(employed.get(settlement.id, 0)),
				int(homeless.get(settlement.id, 0)),
				int(building_count.get(settlement.id, 0)),
				int(food.get(settlement.id, 0)),
			]
		)


func _update_minimap_frame() -> void:
	if _minimap == null or _minimap_frame == null or world == null or camera == null:
		return
	if _minimap.texture == null or _minimap.size.x <= 0.0 or _minimap.size.y <= 0.0:
		return
	var image_size := _minimap.texture.get_size()
	if image_size.x <= 0.0 or image_size.y <= 0.0:
		return
	var fit := minf(
		_minimap.size.x / image_size.x,
		_minimap.size.y / image_size.y
	)
	var display_size := image_size * fit
	var offset := (_minimap.size - display_size) * 0.5
	var bounds := view._visible_tiles()
	var map_size := Vector2(world.size)
	var frame_pos := offset + Vector2(bounds.position) / map_size * display_size
	var frame_size := Vector2(bounds.size) / map_size * display_size
	_minimap_frame.position = frame_pos
	_minimap_frame.size = frame_size


func _update_hover() -> void:
	if view == null or being_system == null:
		return
	if (
		_sidebar != null
		and _sidebar.get_global_rect().has_point(get_viewport().get_mouse_position())
	):
		view.hovered_being = null
		view.hovered_building_index = -1
		return

	var mouse_world := get_global_mouse_position() / float(WWWorldView.TILE_PX)
	var mouse_tile := world.world_to_tile(mouse_world)
	var best: WWBeing = null
	if view.agents_visible():
		var now_msec := Time.get_ticks_msec()
		if now_msec - _hover_grid_msec >= 150:
			_hover_grid.clear()
			for being in being_system.beings:
				if not being.alive or being.inside:
					continue
				var tile := Vector2i(
					floori(being.position.x), floori(being.position.y)
				)
				if not _hover_grid.has(tile):
					_hover_grid[tile] = []
				_hover_grid[tile].append(being)
			_hover_grid_msec = now_msec
		var best_distance := 1.3
		for oy in range(-1, 2):
			for ox in range(-1, 2):
				var bucket: Array = _hover_grid.get(
					mouse_tile + Vector2i(ox, oy), []
				)
				for being in bucket:
					var center: Vector2 = being.position + Vector2(0.0, -0.6)
					var distance: float = mouse_world.distance_to(center)
					if distance < best_distance:
						best_distance = distance
						best = being

	view.hovered_being = best
	if best != null:
		view.hovered_building_index = -1
		return

	var tile := world.world_to_tile(mouse_world)
	var now := Time.get_ticks_msec()
	if now - _building_grid_msec >= 500:
		_building_grid.clear()
		for i in world.buildings.size():
			for grid_tile in world.buildings[i].get_footprint():
				_building_grid[grid_tile] = i
		_building_grid_msec = now
	view.hovered_building_index = int(_building_grid.get(tile, -1))


func _refresh_inspector() -> void:
	if _inspector == null:
		return
	if view == null:
		_hide_inspector()
		return
	if view.hovered_being != null:
		_show_being_inspector(view.hovered_being)
	elif view.hovered_building_index >= 0 and view.hovered_building_index < world.buildings.size():
		_show_building_inspector(view.hovered_building_index)
	else:
		_hide_inspector()


func _hide_inspector() -> void:
	_inspector.visible = false


func _show_being_inspector(being: WWBeing) -> void:
	var path_left := maxi(0, being.path.size() - being.path_index)
	var target := _format_tile(being.target_tile)

	var tile := world.world_to_tile(being.position)
	var biome_def := WWBiomes.get_def(world.get_biome(tile.x, tile.y))
	var terrain_name: String = biome_def.get("name", "?")
	var on_road := world.is_road(tile.x, tile.y)
	var speed_factor := world.get_speed_factor(tile.x, tile.y)
	var home_food := being_system.get_home_food(being.home_tile)

	var lines: Array[String] = []
	lines.append("Bewohner #%d" % being.id)
	lines.append("Fraktion: %s" % _faction_name(being.faction_id))
	lines.append("Siedlung: %s" % _settlement_label(being.settlement_id))
	lines.append("Spezies: %s" % _species_label(being.species_id))
	if not being.trait_ids.is_empty():
		lines.append("Traits: %s" % _traits_label(being.trait_ids))
	if being.travel_destination >= 0:
		lines.append("Reiseziel: %s" % _settlement_label(being.travel_destination))
	lines.append("Geschlecht: %s" % ("weiblich" if being.sex == &"female" else "männlich"))
	lines.append("Alter: %d Jahre" % int(being.age_days / 365))
	if being.soldier_faction >= 0:
		lines.append(
			"Rolle: %s von %s"
			% ["Bogenschütze" if being.ranged else "Soldat", _faction_name(being.soldier_faction)]
		)
		lines.append("Gesundheit: %d%%" % int(round(being.health * 100.0)))
	lines.append("Partner: %s" % ("-" if being.partner_id < 0 else "#%d" % being.partner_id))
	var children := 0
	for other in being_system.beings:
		if other.alive and other.parent_ids.has(being.id):
			children += 1
	lines.append("Kinder: %d" % children)
	if being.sex == &"female":
		lines.append("Schwanger: %s" % ("ja" if being.pregnant else "nein"))
	lines.append("Beruf: %s" % _job_label(being.job))
	lines.append("Wohnung: %s" % ("obdachlos" if being.homeless else "Haus"))
	lines.append("Geld: %d" % being.money)
	lines.append("Arbeitsplatz: %s" % _building_label(being.work_building))
	lines.append("Aktivität: %s" % _activity_label(being.activity))
	lines.append("Position: %.1f, %.1f" % [being.position.x, being.position.y])
	lines.append("Ziel: %s" % target)
	lines.append("Pfad: %d Schritte" % path_left)
	lines.append("Tempo: %.2f m/s" % being.speed)
	lines.append("Gelände: %s%s" % [terrain_name, " (Weg)" if on_road else ""])
	lines.append("Tempo-Faktor: x%.2f" % speed_factor)
	lines.append("Vorrat zuhause: %d" % home_food)
	if being.carrying > 0:
		lines.append("Trägt: %d %s" % [being.carrying, _goods_label(being.haul_good)])
	var current_needs := being.get_needs_at(sim.clock.sim_seconds)
	lines.append("Hunger: %d%%" % int(round(float(current_needs.get("hunger", 0.0)) * 100.0)))
	lines.append("Energie: %d%%" % int(round(float(current_needs.get("energy", 1.0)) * 100.0)))

	_inspector.visible = true
	_inspector.text = "\n".join(lines)


func _show_building_inspector(index: int) -> void:
	var building: WWBuilding = world.buildings[index]
	var lines: Array[String] = []
	lines.append(_building_label(index))
	lines.append("Fraktion: %s" % _faction_name(building.faction_id))
	lines.append("Siedlung: %s" % _settlement_label(building.settlement_id))
	lines.append("Größe: %dx%d" % [building.size.x, building.size.y])
	lines.append("Eingang: %s" % _format_tile(building.entrance))

	if building.type == &"house":
		var residents := _residents_of(building)
		lines.append("Bewohner: %d / %d" % [residents.size(), building.capacity])
		if not residents.is_empty():
			lines.append("IDs: %s" % ", ".join(residents))

	if building.is_fortification():
		lines.append("Befestigung: %d / %d" % [
			int(round(building.health)), int(round(building.max_health))
		])
		if building.destroyed:
			lines.append("Zustand: zerstört")

	if building.is_workplace():
		lines.append("Arbeitsplätze: %d (%s)" % [building.work_slots, _job_label(building.job_id)])
		var workers := _workers_of(index)
		lines.append("Arbeiter: %d%s" % [
			workers.size(),
			"" if workers.is_empty() else " (" + ", ".join(workers) + ")",
		])

	if building.type == &"field":
		if building.crop_ripe:
			lines.append("Feld: reif")
		else:
			lines.append("Feld: wächst (%d/24)" % int(floor(building.crop_progress)))

	if building.type == &"farm" and animal_system != null:
		var livestock := 0
		for animal in animal_system.animals:
			if animal.alive and animal.owner_building == index:
				livestock += 1
		lines.append("Tiere: %d" % livestock)

	if building.type == &"cemetery":
		lines.append("Gräber: %d" % building.grave_count)

	if building.type == &"construction":
		lines.append("Benötigt: Holz %d, Stein %d" % [building.build_wood, building.build_stone])
		lines.append("Geliefert: Holz %d, Stein %d" % [
			building.get_stock(WWGoods.WOOD),
			building.get_stock(WWGoods.STONE),
		])
		lines.append("Fortschritt: %d / %d" % [building.build_progress, building.build_time])
		var builders := []
		for being in being_system.beings:
			if being.build_site == index:
				builders.append("#%d" % being.id)
		lines.append("Bauarbeiter: %s" % ("-" if builders.is_empty() else ", ".join(builders)))

	var goods := _goods_summary(building)
	if goods != "":
		lines.append("Waren: %s" % goods)

	if building.type == &"market":
		lines.append("Essenspreis: %d Geld" % being_system.get_food_price())

	_inspector.visible = true
	_inspector.text = "\n".join(lines)


func _residents_of(building: WWBuilding) -> Array:
	var residents := []
	for being in being_system.beings:
		if not being.homeless and being.home_tile == building.entrance:
			residents.append("#%d" % being.id)
	return residents


func _workers_of(index: int) -> Array:
	var workers := []
	for being in being_system.beings:
		if being.work_building == index:
			workers.append("#%d" % being.id)
	return workers


func _goods_summary(building: WWBuilding) -> String:
	var parts := []
	for good in WWGoods.ALL:
		var amount := building.get_stock(good)
		if amount > 0:
			parts.append("%s %d" % [_goods_label(good), amount])
	return ", ".join(parts)


func _alignment_label(alignment: StringName) -> String:
	match alignment:
		&"good":
			return "Gut"
		&"evil":
			return "Böse"
		_:
			return "Neutral"


func _species_label(species_id: StringName) -> String:
	var species := WWDataCatalog.get_species(species_id)
	return str(species.get("name", String(species_id)))


func _traits_label(trait_ids: Array) -> String:
	var names := []
	for trait_id in trait_ids:
		var trait_def := WWDataCatalog.get_trait(StringName(trait_id))
		names.append(str(trait_def.get("name", String(trait_id))))
	return ", ".join(names)


func _settlement_label(id: int) -> String:
	var settlement: WWSettlement = world.get_settlement(id)
	if settlement == null:
		return "-"
	var type_name := "Dorf"
	if settlement.settlement_type == &"city":
		type_name = "Stadt"
	elif settlement.settlement_type == &"camp":
		type_name = "Lager"
	if settlement.specialty != &"none" and settlement.specialty != &"spore":
		type_name += ", %s" % _specialty_label(settlement.specialty)
	return "%s (%s)" % [settlement.name, type_name]


func _specialty_label(specialty: StringName) -> String:
	match specialty:
		&"farm":
			return "Landwirtschaft"
		&"wood":
			return "Forst"
		&"stone":
			return "Stein"
		&"gather":
			return "Sammeln"
		&"hunt":
			return "Jagd"
		&"services":
			return "Dienste"
		_:
			return "allgemein"


func _format_tile(tile: Vector2i) -> String:
	if tile.x < 0 or tile.y < 0:
		return "-"
	return "%.0f, %.0f" % [float(tile.x) + 0.5, float(tile.y) + 0.5]


func _activity_label(activity: StringName) -> String:
	match activity:
		&"work":
			return "arbeiten"
		&"eat":
			return "essen"
		&"sleep":
			return "schlafen"
		&"beg":
			return "betteln"
		&"forage":
			return "sammeln"
		&"buy":
			return "einkaufen"
		&"haul":
			return "transportieren"
		&"build":
			return "bauen"
		&"shoot":
			return "schießen"
		&"siege":
			return "belagern"
		&"travel":
			return "reisen"
		&"visit":
			return "besuchen"
		_:
			return "umherstreifen"


func _job_label(job: StringName) -> String:
	match job:
		&"woodcutter":
			return "Holzfäller"
		&"miner":
			return "Steinmetz"
		&"gatherer":
			return "Sammler"
		&"farmer":
			return "Bauer"
		&"hunter":
			return "Jäger"
		&"butcher":
			return "Metzger"
		&"soldier":
			return "Soldat"
		&"laborer":
			return "Arbeiter"
		&"beggar":
			return "Bettler"
		&"shopkeeper":
			return "Händler"
		&"carrier":
			return "Träger"
		&"builder":
			return "Bauarbeiter"
		_:
			return "arbeitslos"


func _building_label(index: int) -> String:
	if index < 0 or index >= world.buildings.size():
		return "-"
	var building: WWBuilding = world.buildings[index]
	match building.type:
		&"market":
			return "Markt"
		&"storage":
			return "Lager"
		&"woodcutter":
			return "Holzfällerhütte"
		&"quarry":
			return "Steinbruch"
		&"gatherer":
			return "Sammlerhütte"
		&"field":
			return "Feld"
		&"farm":
			return "Bauernhof"
		&"hunter_lodge":
			return "Jägerhütte"
		&"butcher":
			return "Metzgerei"
		&"cemetery":
			return "Friedhof"
		&"temple":
			return "Tempel"
		&"keep":
			return "Bergfried"
		&"wall":
			return "Mauer"
		&"gate":
			return "Stadttor"
		&"watchtower":
			return "Wachturm"
		&"spore_bed":
			return "Sporenlager"
		&"house":
			return "Haus"
		&"construction":
			return "Baustelle"
		_:
			return String(building.type)


func _goods_label(good: StringName) -> String:
	if good == WWGoods.FOOD:
		return "Essen"
	if good == WWGoods.WOOD:
		return "Holz"
	if good == WWGoods.STONE:
		return "Stein"
	return String(good)


func _update_daylight() -> void:
	if _day_night == null or sim == null:
		return

	var hour := float(sim.clock.get_seconds_of_day()) / 3600.0
	var night := Color(0.42, 0.48, 0.68)
	var day := Color(1.0, 1.0, 1.0)
	var dawn_dusk := Color(0.95, 0.78, 0.62)
	var color := day

	if hour < 5.0 or hour >= 22.0:
		color = night
	elif hour < 7.0:
		color = night.lerp(dawn_dusk, (hour - 5.0) / 2.0)
	elif hour < 9.0:
		color = dawn_dusk.lerp(day, (hour - 7.0) / 2.0)
	elif hour < 18.0:
		color = day
	elif hour < 20.0:
		color = day.lerp(dawn_dusk, (hour - 18.0) / 2.0)
	elif hour < 22.0:
		color = dawn_dusk.lerp(night, (hour - 20.0) / 2.0)

	_day_night.color = color


func _set_status(text: String) -> void:
	if _status == null:
		return
	_status.text = text
	_status.visible = true
	_status_until_msec = Time.get_ticks_msec() + 3500


func _update_status() -> void:
	if _status != null and _status.visible and Time.get_ticks_msec() > _status_until_msec:
		_status.visible = false


func _save_game() -> void:
	var err := WWSaveManager.save_to_file(SAVE_PATH, sim)
	if err == OK:
		_set_status("Spiel gespeichert")
	else:
		_set_status("Speichern fehlgeschlagen (%d)" % err)


func _load_game() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		_set_status("Kein Spielstand gefunden")
		return
	var err := WWSaveManager.load_from_file(SAVE_PATH, sim)
	if err != OK:
		_set_status("Laden fehlgeschlagen (%d)" % err)
		return
	_after_restore()
	_set_status("Spiel geladen")


func _record_keyframe(show_status: bool) -> void:
	if sim == null:
		return
	_keyframes.append(sim.snapshot())
	while _keyframes.size() > MAX_KEYFRAMES:
		_keyframes.pop_front()
	_last_keyframe_day = sim.clock.get_day()
	if show_status:
		_set_status("Keyframe gespeichert (%s)" % sim.clock.get_time_string())


func _rewind_keyframe() -> void:
	if _keyframes.is_empty():
		_set_status("Kein Keyframe zum Zurückspulen")
		return
	var snapshot: Dictionary = _keyframes.pop_back()
	sim.restore(snapshot)
	_after_restore()
	_set_status("Zurückgespult: %s" % sim.clock.get_time_string())


func _after_restore() -> void:
	pathfinder.rebuild()
	world.buildings_dirty = true
	if view != null:
		view.refresh_static()
	_last_keyframe_day = sim.clock.get_day()
	_update_fast_forward()
	if necromancer_system != null and not sim.fast_forward:
		necromancer_system.resume(sim)
	_refresh_label()
	_refresh_inspector()


func _toggle_war() -> void:
	if faction_system == null or faction_system.factions.size() < 2:
		_set_status("Keine Fraktionen")
		return
	if faction_system.is_at_war():
		faction_system.make_peace(sim)
		_set_status("Frieden zwischen den Ländern")
	else:
		faction_system.declare_war(0, 1, sim)
		_set_status("Krieg: Aurora gegen Dornwald")
	_refresh_label()


func _faction_name(id: int) -> String:
	if faction_system == null:
		return "-"
	return faction_system.get_faction_name(int(id))


func _hunt_label(species: StringName) -> String:
	match species:
		&"deer":
			return "Hirsche"
		&"rabbit":
			return "Hasen"
		&"wolf":
			return "Wölfe"
		&"pig":
			return "Schweine"
		&"cow":
			return "Kühe"
		_:
			return "Tiere"


func _cycle_hunt_decree() -> void:
	if faction_system == null or faction_system.factions.size() < 2:
		_set_status("Keine Fraktionen")
		return
	var preferences := [&"deer", &"rabbit", &"wolf"]
	var current := faction_system.get_hunt_preference(0)
	var index := preferences.find(current)
	var next: StringName = preferences[(index + 1) % preferences.size()]
	faction_system.set_hunt_preference(0, next)
	faction_system.get_faction(0)["decree"] = (
		&"hunt_deer" if next == &"deer" else &"hunt_rabbit"
	)
	_set_status("Dekret %s: mehr %s jagen" % [
		faction_system.get_faction_name(0),
		_hunt_label(next),
	])
	_refresh_label()


func _raise_undead_debug() -> void:
	if necromancer_system == null:
		_set_status("Kein Nekromant")
		return
	var graves := 0
	for building in world.buildings:
		if building.type == &"cemetery":
			graves += building.grave_count
	if not necromancer_system.active:
		if graves < 3:
			_set_status("Nekromantie braucht mindestens 3 Gräber")
			return
		if necromancer_system.awaken(sim):
			_set_status("Die Untoten erheben sich als dritte Fraktion")
		else:
			_set_status("Die Untoten schlafen bereits")
	elif graves > 0:
		var raised := necromancer_system.raise_undead(sim, 2)
		_set_status("Das Ritual erhebt %d Untote" % raised)
	else:
		_set_status("Keine Gräber für ein Ritual")
	_refresh_label()


func _faction_relation_with_undead(factions: WWFactionSystem) -> String:
	if not factions.is_undead_active():
		return "schlafen"
	if not factions.is_undead_war():
		return "Frieden"
	return "KRIEG"


func _cycle_political_decree() -> void:
	if faction_system == null or faction_system.factions.size() < 2:
		_set_status("Keine Fraktionen")
		return
	var options: Array[StringName] = [
		&"none", &"festival", &"conscription", &"trade_pact"
	]
	if faction_system.is_at_war():
		options.append(&"peace_offer")
	if faction_system._embargo_target(0) >= 0:
		options.append(&"embargo")
	if faction_system.is_undead_active():
		if not faction_system.is_allied():
			options.append(&"coalition")
		options.append(&"consecration")
		if faction_system.is_undead_war():
			options.append(&"armistice")
	var current := StringName(faction_system.get_faction(0).get("decree", &"none"))
	var index := options.find(current)
	for offset in range(1, options.size() + 1):
		var candidate: StringName = options[(index + offset) % options.size()]
		if faction_system.enact_decree(0, candidate, sim):
			_set_status("Erlass %s: %s" % [
				faction_system.get_faction_name(0),
				_decree_label(candidate),
			])
			_refresh_label()
			return
	_set_status("Nicht genug Einfluss oder falsche Lage fuer einen Erlass")


func _decree_label(decree: StringName) -> String:
	match decree:
		&"festival":
			return "Fest"
		&"conscription":
			return "Wehrpflicht"
		&"trade_pact":
			return "Handelspakt"
		&"embargo":
			return "Embargo"
		&"consecration":
			return "Gräberweihe"
		&"coalition":
			return "Bündnis"
		&"armistice":
			return "Waffenstillstand"
		&"peace_offer":
			return "Friedensangebot"
		&"raise_dead":
			return "Totenruf"
		&"terror":
			return "Schrecken"
		&"expand_crypt":
			return "Krypta ausbauen"
		&"summon_lich":
			return "Lich beschwören"
		&"hunt_deer":
			return "Hirsche jagen"
		&"hunt_rabbit":
			return "Kaninchen jagen"
		_:
			return "keiner"


func _relation_label(relation: StringName) -> String:
	match relation:
		&"war":
			return "Krieg"
		&"trade":
			return "Handel"
		&"alliance":
			return "Bündnis"
		&"embargo":
			return "Embargo"
		_:
			return "Frieden"


func _war_goal_label(goal: StringName) -> String:
	match goal:
		&"tribute":
			return "Tribut"
		&"humiliation":
			return "Demütigung"
		_:
			return "Grenzland"


func _format_speed() -> String:
	if sim.clock.is_paused():
		return "Pause"
	var minutes_per_day := 30.0 / sim.clock.time_scale
	if minutes_per_day >= 60.0:
		return "%.2fx (%.1f h/Tag)" % [
			sim.clock.time_scale, minutes_per_day / 60.0
		]
	return "%.2fx (%.0f min/Tag)" % [sim.clock.time_scale, minutes_per_day]
