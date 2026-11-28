# V2 Runtime

`src/runtime/agent_slice_runtime.gd` ist eine kleine Composition Root fuer den
minimalen Agent-Slice. Sie verbindet Kernel, `AgentStateStore`, `AgentRuntime`,
`WakeupRuntime` und `AccountingRuntime`, ohne Fachpolitik, Provider-/Aktivitaets-
Entscheidung, RNG, Clock, UI oder Kamera hinzuzufuegen.

## Konstruktor

`_init(kernel = null, store = null, world = null, road_graph = null)`

- `kernel`/`store` werden bei `null` mit Defaults erzeugt.
- `world` steuert den lokalen `GridPathfinder` (`world()`, `pathfinder()`).
- `road_graph` steuert einen eigenen `HierarchicalRouter` (`road_graph()`,
  `road_router()`).

## Reise-Helfer

- `start_travel(agent_id, points, durations, start_time, arrival_activity)`:
  nutzt ausschliesslich caller-gelieferte Punkte und Dauern.
- `start_travel_to(agent_id, start_tile, goal_tile, start_time,
  ticks_per_tile, arrival_activity)`: Route ueber lokalen
  `GridPathfinder.find_path` und `RouteGeometry`.
- `start_travel_via_graph(agent_id, from_node, to_node, start_time,
  ticks_per_tile, arrival_activity)`: Route ausschliesslich ueber
  `HierarchicalRouter.route`, Knoten-Tiles ueber `RoadGraph.get_node`,
  Geometrie/Motion ueber `RouteGeometry`; kein Flat-Fallback. Die Graphkosten
  muessen fuer diese API der Manhattan-Geometrielange der Route entsprechen
  (`route.cost == RouteGeometry.total_length()`). Weicht der explizite
  Kantenpreis davon ab, wird der Aufruf mit `push_error` und `false` abgelehnt;
  Routenkosten und Reisezeit laufen dann nicht still auseinander.

Alle drei teilen sich Token-, Start-/End- und Deadline-Logik. Ungueltige
Eingaben, unbekannte/tote Agenten, fehlende Karten/Graph-Verbindungen oder
ungueltige Routen liefern `false` ohne Event, Tokenverbrauch oder
Deadline-/Positionsschreiben. `position_at`, `has_motion`, `motion_start` und
`motion_end` sind reine Abfragen ohne RNG-/Clock-/Store-Schreibzugriff.

## SettlementRuntime

`src/runtime/settlement_runtime.gd` ist die wiederverwendbare, konfigurierbare
V2-Settlement-Runtime. Sie erzeugt standardmaessig eine `TerrainWorldMap` mit
chunk-lazy Terrain-Walkability, Gebäude-Footprints und Strassen aus dem
automatisch erzeugten prozeduralen Snapshot. Der Snapshot wird nur akzeptiert,\nwenn jedes Wohnhaus ueber Strassentiles erreichbar ist. Eine injizierte autoritative Map
hat Vorrang; `terrain_world: false` schaltet fuer synthetische Legacy-Tests auf
das fruehere leere `WorldMap`-Grid zurueck. Sie erzeugt `SimKernel`,
`AgentSliceRuntime` (Store/Runtime/Wakeup/Accounting), `ActivityModel`,
`ProviderSearch`-Nutzung, `WorkAccount`, die Agenten und deren logische
Settlement-Termine. Der Ablauf umfasst Needs, ActivityModel, ProviderSearch,
`start_travel_to`, Hunger-Reset, Sleep, Work/Account enter/exit,
Accounting-Deliveries und echte Arbeitswege.

Faellige Termine, Provider-Ankuenfte und Arbeits-Ankuenfte werden pro Siedlung
und Tick zu je einem Batch-Event zusammengefasst (`settlement_due_batch`,
`settlement_arrival_batch`, `settlement_work_arrival_batch`). Innerhalb eines
Batches werden die Agenten in Einfuegereihenfolge verarbeitet und jeder Eintrag
wird ueber seinen Token und seine Pending-Zeit validiert; ein Agent wird pro Tick
hoechstens einmal verarbeitet. Einzelne `settlement_arrival`-/
`settlement_work_arrival`-Events werden nicht mehr geplant.

Es gibt **keine versteckten Defaults**. Jede Rate, jedes Intervall, jede Menge,
jede Kennung, Weltgroesse, Startneed und der Delivery-Callback muessen explizit
in der Config stehen. Die Validierung ist atomar: fehlt ein Pflichtfeld oder ist
es ungueltig, liefert `configure`/`_init` `false` und es wird keine halbe
Runtime erzeugt (`is_configured()`, `config_error()`).

### Pflichtfelder der Config

`seed`, `agent_count`, `world_size`, `total_ticks`, `settlement_id`,
`settlement_center` (Vector2i), `provider_resource_id`, `provider_records`,
`account_id`, `account_resource_id`, `account_capacity`, `account_cash`,
`delivery_callback` (Callable), `decision_interval`, `first_due_span`,
`ticks_per_tile`, `hunger_rate`, `energy_rate`, `sleep_recovery`, `max_energy`,
`start_hunger_base`, `start_hunger_span`, `start_energy_base`,
`start_energy_span`.

### Multi-Siedlungen

Enthaelt die Config `settlements` oder `accounts`, laeuft die Runtime im
Multi-Modus. Dann sind `settlements` (`{id, center, account_id}`), `accounts`
(`{id, resource_id, capacity, cash}`) und `providers` (Katalogform mit
`settlement_id`) Pflicht. Die gemeinsamen Felder (`seed`, `agent_count`,
`world_size`, `total_ticks`, `decision_interval`, `first_due_span`,
`ticks_per_tile`, `hunger_rate`, `energy_rate`, `sleep_recovery`, `max_energy`,
`start_hunger_base/span`, `start_energy_base/span`) bleiben gleich.

- Siedlungs-IDs, Konto-IDs und Provider-IDs sind eindeutig; jedes Settlement
  referenziert sein eigenes Konto, und jedes Settlement hat mindestens einen
  Provider. Provider eines Settlements teilen sich eine `resource_id`.
- Agenten werden per `index % settlements.size()` zugeordnet und starten im
  Zentrum ihrer Siedlung. `index` ist die Erzeugungsreihenfolge.
- Jedes Settlement besitzt ein eigenes `WorkAccount`/`AccountingRuntime`-Konto;
  `_work`, `_seek_food` und `_sleep` buchen im Konto der Agenten-Siedlung.
- `ProviderSearch` bekommt die Heimat-Siedlung des Agenten und alle Provider;
  gesucht wird die `resource_id` der Heimat-Siedlung.
- `counters()`/`summary()` enthalten zusaetzlich `settlements`/`accounts` mit
  per-Siedlung- und per-Konto-Aggregaten (`provider_arrivals`, `work_entries`,
  `deliveries`, `delivered_ticks`, ...).
- Die Validierung bleibt atomar: ungueltige Multi-Configs erzeugen keine halbe
  Runtime.

### Arbeitsplaetze

Optional enthaelt die Config `workplaces` (Array von `{id, settlement_id, tile}`):

- IDs sind eindeutig, `settlement_id` muss eine bekannte Siedlung referenzieren,
  `tile` muss in der Welt liegen und jede Siedlung braucht mindestens einen
  Arbeitsplatz. Ungueltige Arbeitsplaetze lehnen die gesamte Config atomar ab.
- Agenten werden deterministisch per `index % workplaces_der_siedlung.size()`
  einem Arbeitsplatz ihrer Siedlung zugeordnet und starten im Siedlungszentrum.
- Der Arbeitsweg laeuft ausschliesslich ueber `start_travel_to`; es gibt keinen
  Teleport und keinen Konto-Eintritt waehrend des Arbeitswegs. Der Eintritt ins
  `WorkAccount` erfolgt erst im gebatchten
  `settlement_work_arrival_batch`-Event.
- Hunger, Schlaf und Food-Travel verlassen das Konto. Food-Arrival setzt den
  Hunger zurueck und startet danach den Arbeitsweg.
- Ein Arbeitsplatz darf optional `job_id` (nicht-leerer String) tragen. Die
  `job_id` ist reine Metadaten-/Produktionszuordnung: sie wird validiert, ueber
  `job_for(agent_id)` an den Agenten gebunden und ueber `workplaces()`/`summary()`
  ausgeliefert. Sie waehlt keine Arbeit aus und fuegt keine Produktions- oder
  Lohnwerte hinzu. Ohne `job_id` bleibt das bisherige Verhalten unveraendert.
- Ohne `workplaces` bleibt der bisherige Single-/Multi-Ablauf unveraendert; als
  Fallback dient das Siedlungszentrum als Arbeitsplatz.
- Bei prozeduralem Weltinhalt werden Feld- und Herden-Arbeitsplaetze
  deterministisch ergaenzt. Feldarbeit laeuft ueber `field_id`, Tierpflege
  ueber `herd_id`; beide nutzen die vorhandene Arbeitsankunft, keine
  Zusatz-Events pro Feld/Tier.

### API

- `_init(config = {})` / `configure(config) -> bool`
- `start() -> bool`, `run() -> int`, `advance_to(target_tick) -> int`
- `summary() -> Dictionary`, `counters() -> Dictionary`
- Getter: `runtime()`, `store()`, `kernel()`, `account()`, `world()`,
  `accounting_runtime()`, `agent_ids()`, `pending_count()`, `pending_time(id)`,
  `is_traveling(id)`, `config()`, `settlements()`, `accounts()`,
  `settlement_for(agent_id)`, `account_for(agent_id)`, `workplaces()`,
  `workplace_for(agent_id)`, `job_for(agent_id)`, `is_at_work(id)`,
  `work_arrival_ticks(agent_id)`, `work_entry_ticks(agent_id)`
- `counters()` enthaelt zusaetzlich `work_arrivals` und `work_travel_starts`
  (global sowie pro Siedlung/Konto).
- Optionaler `agent_offset_span` staffelt Initial-Due und normale Need-Wakes
  deterministisch pro Agent (Default 10). Akute Hunger-/Energie-Wakes bleiben
  unverzögert.
- `grain_balance(year=0)` liefert pro Siedlung `stock`, `bootstrap`, `produced`,
  `seed_reserved`, `feed`, `household`, `household_shortage` und
  `feed_shortage`. Der Futter-Batch läuft vor dem Haushalts-Batch; Saatgut
  bleibt ein separater Bestand. Beim Jahreswechsel wird das laufende Ledger als
  `grain_history` archiviert und ein neues Jahr begonnen.
- Kein UI/Node, kein RNG, keine Datei-I/O im Runtime-Kern.

`delivery_callback(id, start, end, account_id)` wird fuer jeden
Accounting-Beitrag aufgerufen. Die Abbildung von Intervall zu Menge/Lohn bleibt
beim Aufrufer; die Runtime enthaelt keine Produktions-/Balancewerte.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_agent_slice_graph_route.tscn
godot --headless --path V2 --quit-after 240 res://tests/test_settlement_runtime.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_multi_settlement_runtime.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_workplace_settlement_runtime.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_daily_multi_production.tscn
godot --headless --path V2 --quit-after 300 res://tests/test_daily_economy.tscn
godot --headless --path V2 --quit-after 900 res://tests/benchmark_daily_multi_profiles.tscn
```

Der Graph-Test endet mit `V2_AGENT_SLICE_GRAPH_ROUTE_TESTS_OK`, die
Settlement-Runtime-Tests mit `V2_SETTLEMENT_RUNTIME_TESTS_OK`,
`V2_MULTI_SETTLEMENT_RUNTIME_TESTS_OK`,
`V2_WORKPLACE_SETTLEMENT_RUNTIME_TESTS_OK` bzw.
`V2_DAILY_MULTI_PRODUCTION_TESTS_OK`,
`V2_DAILY_ECONOMY_TESTS_OK` und Exitcode 0. Der optionale
Multi-Profil-Benchmark endet mit `V2_DAILY_MULTI_PROFILES_BENCH_OK`. Alle sind
technische V2-Slices und keine M2/M3- oder Performance-Aussage.
