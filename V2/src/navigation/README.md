# V2 Navigation Slice

Minimaler deterministischer Navigationskern fuer V2-501a/b, V2-502, den
RoadGraph-Kern aus V2-503a und den Cluster-/Portal-Router-Slice aus V2-503.
Keine Performance-/M2-/M3-Aussage, kein JPS, keine Glaettung, keine Teleports,
keine Events, keine UI-, Kamera-, Wirtschafts- oder Provider-Logik. Kein RNG,
keine Clock, kein Scheduler. V2-503 bleibt offen.

## Bausteine

- `grid_pathfinder.gd`: flache 4-Nachbar-A*-Suche auf dem Walkable-Grid einer
  `WorldMap`. Einheitliche Kosten 1 pro Schritt, Manhattan-Heuristik. Der
  Pathfinder liest die Karte nur und speichert keinen autoritativen Zustand.
- `route_geometry.gd`: wiederverwendbare, unveraenderliche Routengeometrie.
  Haelt nur Punkte und Segmentlaengen (Manhattan `abs(dx) + abs(dy)`,
  4-Nachbar-Geometrie). Startzeit, Geschwindigkeit (`ticks_per_tile`) und
  Reisezeit werden erst ueber `travel_ticks()` und `make_motion()` abgeleitet.
  Dieselbe Geometrie kann mehrere unabhaengige `AgentMotion`-Instanzen mit
  individueller Startzeit und Ankunft speisen.

## Routengeometrie (V2-502)

- Konstruktion ist alles-oder-nichts: bei Ablehnung bleibt das Objekt ungueltig
  und leer (`is_valid() == false`), nie halb gefuellt.
- `_init(points)` akzeptiert mindestens einen `Vector2`; `from_grid_path(path)`
  wandelt eine `Vector2i`-A*-Route in `Vector2`-Punkte um.
- `travel_ticks(ticks_per_tile)` liefert `total_length * ticks_per_tile` ohne
  Floats; Ein-Punkt-Routen ergeben 0, ungueltige Eingaben `-1`.
- `make_motion(start_time, ticks_per_tile)` erzeugt ein `AgentMotion` mit
  segmentweisen Dauern `laenge * ticks_per_tile`, veraendert die Geometrie
  nicht und liefert bei ungueltigen Parametern `null`.
- Rueckgaben sind Kopien; Punkte und Laengen werden nach der Konstruktion nicht
  mutiert. Keine Pfadsuche, kein RoadGraph, keine Glaettung, keine Teleports,
  keine Events, kein RNG, keine Clock, kein Scheduler.

## RoadGraph-Kern (V2-503a)

- `road_graph.gd`: expliziter, ungerichteter Graph mit Knoten (`id`, `tile`,
  `cluster_id`, `kind` aus `settlement`/`intersection`/`entrance`, `is_portal`)
  und Kanten mit positiven `int`-Kosten. Keine Selbstkanten, keine Doppelkanten.
- `add_node`/`add_edge` lehnen ungueltige Aufrufe ohne Mutation ab. Knoten und
  Cluster muessen explizit gesetzt werden; der Kern erfindet keine
  Siedlungspositionen und liest keine `WorldMap`.
- Adjazenz, Knoten-IDs, Cluster-IDs und Kanten werden immer aufsteigend
  ausgegeben. Dictionary-Iteration bestimmt nie die Reihenfolge.
- `cluster_ids()` und `cluster_portals(cluster_id)` liefern stabile, sortierte
  Ergebnisse. `get_neighbors(id)` ist nach Nachbar-ID sortiert.
- `find_path(from, to)` ist ein deterministischer Dijkstra. Bei gleicher
  Distanz entscheidet die kleinere Knoten-ID. Ergebnis:
  `{found, cost, nodes}`; `start == goal` ergibt `cost == 0` und `[from]`,
  unbekannte oder unerreichbare Ziele ergeben `found == false`.
- `get_state`/`set_state` sind versioniert (`STATE_VERSION == 1`) und enthalten
  Knoten, Kanten, Cluster-/Portal-Flags und die stabile Reihenfolge. Ungueltige
  Versionen oder Datensaetze werden ohne Mutation abgelehnt.
- Kein WorldMap-/A*-Umbau, keine A*-Kopplung, keine Hierarchie, kein Cache, kein
  RNG, keine Clock, kein Scheduler, keine UI und keine Kamera.

## Hierarchischer Cluster-/Portal-Router (V2-503, Slice)

- `hierarchical_router.gd`: reiner Router ueber einem expliziten `RoadGraph`.
  Keine Graph-Mutation, keine `WorldMap`-/A*-Kopplung, kein RNG, keine Clock,
  kein Scheduler, keine Reservierung und keine Events.
- `route(from, to)` liefert `{found, cost, nodes, method}`. Gleicher Cluster:
  clusterbeschraenkter Dijkstra, `method == "local"`. Unterschiedliche Cluster:
  lokale Start->Portal-Route im Startcluster, Portalgraph, lokale
  Portal->Ziel-Route im Zielcluster, `method == "hierarchical"`.
- Portalgraph: Portale im selben Cluster nutzen lokale Cluster-Dijkstra-Kosten,
  Portale in unterschiedlichen Clustern nur explizite direkte RoadGraph-Kanten.
  Es gibt keinen stillen Flat-Fallback; ohne Hierarchieroute ist
  `found == false`.
- Kandidaten werden nach Kosten und dann nach Knotenfolge/IDs deterministisch
  gewaehlt. Dictionary-Iteration bestimmt nie die Ergebnisordnung.
- `flat_route(from, to)` ist die Referenz ueber `RoadGraph.find_path`.
- Keine Performance- oder Hierarchie-vs-flach-Aussage; nur Routensemantik.
  V2-503 bleibt offen.

## RoadGraph-Builder aus V2-Daten (V2-503, Slice)

- `src/navigation/road_graph_builder.gd` baut aus bereits geparsten
  Siedlungs- und Road-Records einen expliziten `RoadGraph`. Der Builder liest
  keine Dateien, nutzt kein RNG, keine Clock, keinen Scheduler und keinen
  Weltzustand.
- Siedlungen werden nach `id` sortiert; Cluster-IDs sind deterministisch
  `0..n-1`. Knoten-Keys sind `center:<settlement_id>` und
  `provider:<provider_id>`. Knoten-IDs werden aus den sortierten Keys als
  `1..N` vergeben.
- Center-Knoten sind `kind == "settlement"` und kein Portal. Provider-Knoten
  sind `kind == "entrance"` und Portale.
- Pro Siedlung entsteht eine Kante Center->Provider mit der Manhattan-Distanz
  der Tiles; Kosten `<= 0` sind ein Fehler. Weitere Kanten stammen
  ausschliesslich aus den Road-Records `{a, b, cost}`.
- `data/navigation/valley_roads.json` ist eine stabile Road-Datei mit `id` und
  `edges`. Sie enthaelt genau eine Cross-Settlement-Kante:
  `provider:north_granary` <-> `provider:south_timber_yard`, Kosten 15
  (Manhattan-Distanz der Provider-Tiles). Keine weiteren Knoten oder Kanten.
- Ergebnis: `{ok, graph, node_by_key, cluster_by_settlement, errors}`.
  `node_by_key` ist `key -> int`, `cluster_by_settlement` ist
  `settlement_id -> int`. Bei ungueltigen Eingaben ist `ok == false`, `errors`
  ist sortiert und Graph/Mappings sind leer; es wird kein Teilgraph
  zurueckgegeben.
- V2-503 bleibt offen. Der Builder ist kein Hierarchie- oder
  Performance-/M2-/M3-Nachweis.

## Semantik

- Nachbarreihenfolge exakt: oben `(0,-1)`, links `(-1,0)`, rechts `(1,0)`,
  unten `(0,1)`. Keine Diagonalen.
- Offene Liste sortiert nach kleinstem `f`, dann nach kleinster
  Einfuege-Sequenz. Dictionary-Iteration bestimmt nie die Ergebnisordnung.
- Start und Ziel muessen in bounds und walkable sein; sonst ist der Pfad leer.
  `start == goal` liefert `[start]`. Kein Pfad liefert `[]`.
- Der Pfad enthaelt Start und Ziel, ist durchgehend 4-nachbarschaftlich und
  wird nicht geglaettet oder abgekuerzt.
- Jede Rueckgabe ist eine frische Kopie. Cache-Mutationen veraendern keine
  bereits ausgegebenen Pfade.
- Cache-Fingerprint enthaelt Map-Version, Building-Version und Road-Version,
  Start und Ziel. Aendert sich eine der drei Versionen, wird der gesamte Cache
  verworfen. Roads sind versionierte statische Records und aendern die
  Walkability nicht; eine Road-Aenderung leert den Cache, laesst den Pfad aber
  gleich.
- Der Cache ist abgeleitet, nie autoritativ. Eviction ist deterministisches
  FIFO mit explizitem Maximum (`max_cache_entries`). `max_cache_entries <= 0`
  deaktiviert den Cache.
- `clear()` leert den Cache. `reset_statistics()` setzt Hit/Miss zurueck.
  `size()`, `hit_count()` und `miss_count()` liefern den aktuellen Stand.

## Integration in `AgentSliceRuntime`

`src/runtime/agent_slice_runtime.gd` akzeptiert optional eine `WorldMap`
(`_init(kernel, store, world)`). Ist eine Welt gesetzt, legt die Runtime einen
eigenen `GridPathfinder` mit Default-Cache an und bietet `world()` /
`pathfinder()`.

`start_travel_to(agent_id, start_tile, goal_tile, start_time, ticks_per_tile,
arrival_activity)` leitet die Route ausschliesslich ueber
`GridPathfinder.find_path` und `RouteGeometry.from_grid_path` ab und baut die
Motion ueber `RouteGeometry.make_motion`. Token-, Start-/End- und
Deadline-Logik teilt sie sich mit `start_travel`; die bestehende Semantik von
`start_travel(points, durations, ...)` bleibt unveraendert.

Optional akzeptiert `_init(kernel, store, world, road_graph)` zusaetzlich einen
`RoadGraph`. Ist er gesetzt, legt die Runtime einen eigenen
`HierarchicalRouter` an und bietet `road_graph()` / `road_router()`.
`start_travel_via_graph(agent_id, from_node, to_node, start_time,
ticks_per_tile, arrival_activity)` leitet die Route ausschliesslich ueber
`HierarchicalRouter.route` ab, liest Knoten-Tiles ueber `RoadGraph.get_node`,
baut die Punkte ueber `RouteGeometry.from_grid_path` und die Motion ueber
`make_motion`. Es gibt keinen Flat-Fallback. Ist keine Route vorhanden, wird der
Aufruf mit `false` abgelehnt, ohne Event, Tokenverbrauch oder Deadline-Schreiben.
Fuer diese API muessen die Graphkosten der Manhattan-Geometrielange der Route
entsprechen (`route.cost == RouteGeometry.total_length()`); da die Reisezeit
ausschliesslich aus der Geometrie abgeleitet wird, wird eine Route mit
abweichenden expliziten Kantenkosten per `push_error` und `false` abgelehnt,
statt Routenkosten und Reisezeit still auseinanderlaufen zu lassen.

Fehlende Welt, unbekannter/toter Agent, Startzeit vor dem aktuellen Tick,
`ticks_per_tile < 1`, kein Pfad (blockiert/unerreichbar/out-of-bounds) oder
ungueltige Route liefern `false` ohne Event, ohne Tokenverbrauch und ohne
Deadline-Schreibzugriff. Das gilt analog fuer eine fehlende RoadGraph-/Hierarchie-
Verbindung im Graph-Travel. Es gibt keine Provider-/Aktivitaetsentscheidung,
keine zusaetzliche Pfadsuche, keine Glaettung und keinen RNG-/Clock-Zustand.
Der Aufrufer uebergibt `arrival_activity` explizit.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_agent_slice_route.tscn
```

Erfolg endet mit der exakten Zeile `V2_AGENT_SLICE_ROUTE_TESTS_OK` und Exitcode
0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_agent_slice_graph_route.tscn
```

Erfolg endet mit der exakten Zeile `V2_AGENT_SLICE_GRAPH_ROUTE_TESTS_OK` und
Exitcode 0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_grid_pathfinder.tscn
```

Erfolg endet mit der exakten Zeile `V2_GRID_PATHFINDER_TESTS_OK` und Exitcode 0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_route_geometry.tscn
```

Erfolg endet mit der exakten Zeile `V2_ROUTE_GEOMETRY_TESTS_OK` und Exitcode 0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_road_graph.tscn
```

Erfolg endet mit der exakten Zeile `V2_ROAD_GRAPH_TESTS_OK` und Exitcode 0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_hierarchical_router.tscn
```

Erfolg endet mit der exakten Zeile `V2_HIERARCHICAL_ROUTER_TESTS_OK` und
Exitcode 0.

```text
godot --headless --path V2 --quit-after 120 res://tests/test_road_graph_builder.tscn
```

Erfolg endet mit der exakten Zeile `V2_ROAD_GRAPH_BUILDER_TESTS_OK` und
Exitcode 0.
