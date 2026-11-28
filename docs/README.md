# WimmelWorld

Stand: 2026-11-07

WimmelWorld ist eine deterministische, datengetriebene Wimmelbild-Lebenssimulation
für Godot 4. Im Mittelpunkt steht eine lebendige Welt, in der einzelne Bewohner
sichtbar leben, arbeiten, wohnen, handeln, reisen, kämpfen und sterben, während
Siedlungen, Wirtschaft, Natur, Politik und Krieg sich aus vielen kleinen
Entscheidungen entwickeln.

Das Projekt ist gleichzeitig:

- ein spielbares Godot-Demo unter `demo/`,
- ein eigenständiges Addon unter `addons/wimmelworld/`,
- eine headless testbare Simulations-Engine ohne Node-/Rendering-Abhängigkeit,
- eine Dokumentations- und Designbasis für weitere KI-/Entwicklerarbeit.

## Vision

Nicht eine Welt, die nur aus Kennzahlen besteht, sondern eine Welt, die man
beobachten kann:

- Bewohner haben sichtbare Wege, Häuser, Arbeitsplätze, Familien und Probleme.
- Siedlungen wachsen organisch, verbrauchen Ressourcen und handeln miteinander.
- Natur und Tiere existieren nicht nur als Dekoration, sondern als Ökosystem.
- Fraktionen verfolgen eigene wirtschaftliche und politische Interessen.
- Kriege, Belagerungen, Verträge und Krisen entstehen aus der Simulation.
- Die Welt soll auch bei großer Bevölkerung deterministisch und speicherbar
  bleiben; die vollständige Garantie ist noch nicht nachgewiesen.

Der langfristige Look ist ein lebendiges, leicht lesbares Wimmelbild: viele
kleine Figuren und Details, aber mit klarer Informationshierarchie und guter
Performance.

### Verbindliches Skalierungsziel: 10.000 aktive Individuen

WimmelWorld soll **möglichst bald mindestens 10.000 gleichzeitig lebende,
individuelle Bewohner** weltweit simulieren, zusätzlich zu Tieren. Sie behalten
eigene Identität, Bedürfnisse, Beziehungen, Aktivitäten und Position und können
unabhängig von der Kamera reisen und auf relevante Ereignisse reagieren. Das
bedeutet nicht, dass die gesamte Logik jedes Bewohners in jedem Frame neu
berechnet werden muss.

Angestrebt wird auch bei dieser Größe die Standardgeschwindigkeit Taste 3
(20 reale Minuten pro Welttag) mit möglichst 60 FPS auf der dokumentierten
Zielhardware. Das ist noch nicht nachgewiesen. Keine kameraabhängige
Deaktivierung, stiller Zeitverlust oder verfälschtes Ereignistiming, um das
Ziel scheinbar zu erreichen. Die messbaren Zwischenstufen und Abnahmekriterien
stehen in [WW-11](arbeitskarten/11-skalierung.md).

### Gewählte Architekturrichtung

Die Simulation soll schrittweise in klarere Zuständigkeiten für individuelle
Aktivitäten, Bewegung, Accounting und Änderungszustellung migriert werden.
Erste Probe ist ein begrenztes Betriebskonto; konkrete Buchungs- und
Prioritätsregeln benötigen vorher eine eigene Entscheidung. Große Dateien
werden dort aufgeteilt, wo dadurch Verantwortung und Tests klarer werden,
nicht als Selbstzweck. Kein vollständiger Rewrite. Plan und Gates:
[WW-13](arbeitskarten/13-kernmigration.md). M2 und M3 bleiben offen.

### Abgestimmte Such-, Ziel- und Reiseregeln

Planungsrichtung vom 2026-11-07, noch nicht als implementiert abgenommen:
Arbeitsplatz als Gebäude-ID und erreichbaren Eingang behalten; Waren und Dienste
zuerst zuhause bzw. in der eigenen Siedlung, danach in Nachbarsiedlungen suchen.
Bekannte Anbieterlisten, stabile Reiseziele und begrenzte Wiederholungen sollen
globale Dauersuche vermeiden. Stabile Tätigkeiten werden perspektivisch durch
relevante Ereignisse neu entschieden, ergänzt um eine seltene Sicherheitsprüfung.
Produktion, Löhne, Bedürfnisse und dringende Reaktionen laufen korrekt weiter.

Schnellste erreichbare Wege mit Straßen und erlaubten Abkürzungen bevorzugen;
begehbare bekannte Routen wiederverwenden, Blockaden sofort berücksichtigen.
Hierarchisches Straßenrouting ist eine messungsabhängige Folgeetappe.
Reisezeitgrenzen, Wiederholungswerte und vollständige Auslöser sind noch
abzustimmen. Bewusste Verhaltensänderungen sind keine reine Optimierung:
[Details und Abnahme in WW-04](arbeitskarten/04-performance.md#abgestimmtes-such--ziel--und-reisemodell-2026-11-07).
Die saisonale Grundwirtschaft aus WW-12 bleibt separat zu planen.

### Langfristig: gemeinsame Welt mit Cursed Beyond

WimmelWorld und das kooperative Action-Roguelike Cursed Beyond sollen
eigenständige Spiele bleiben und später optional dieselbe Fantasywelt nutzen.
WimmelWorld wäre die autoritative, dauerhaft laufende Serverwelt; Missionen
in Cursed Beyond könnten konkrete Ereignisse und Akteure beeinflussen.
Eine gerettete Nahrungskarawane würde beispielsweise ihre Reise fortsetzen
und Waren in die Zielstadt bringen; bei Verlust fehlen diese Waren tatsächlich.

Für diese spätere Online-Variante ist ein Welttag von **20 realen Minuten**
vorgesehen. Missionen dauern ungefähr **20 bis maximal 40 Minuten** und damit
etwa ein bis zwei Welttage. Echtzeit-Gameplay gegenüber beschleunigter Weltzeit
ist eine bewusste Abstraktion.

Die Welt läuft weiter. Vor einer Auftragsannahme entwickelt sich ein Ereignis
selbstständig; nach Annahme wird die Ausgangslage für die zugewiesene Gruppe
bis zum Missionsstart oder Fristablauf geschützt. Eine konkrete Begegnung kann
pausiert werden, während übrige Welt und Auftragsfrist weiterlaufen. Die Frist
beginnt mit dem Weltereignis; ihre Dauer und der genaue Timeout-Ausgang sind
offen. Zunächst ist eine Gruppe vorgesehen, später mehrere Gruppen mit
exklusiven Aufträgen. Konflikte um gemeinsame Akteure, Orte und Ressourcen
brauchen dafür zusätzliche Regeln.

Diese Kopplung, Serverimplementierung und Änderungen an Cursed Beyond sind
noch **nicht implementiert und nicht freigegeben**. Details und offene Fragen:
[WW-09](arbeitskarten/09-kopplung.md).

## Designpfeiler

1. **Determinismus**
   - Ziel: gleicher Ausgangszustand, Seed, Simulationsversion/-konfiguration
     und gleiche Eingaben zu gleichen Simulationszeitpunkten ergeben bei gleicher
     Simulationszeit denselben relevanten Weltzustand.
   - Kamera, Frame-Aufteilung und Geschwindigkeit sollen ihn nicht still
     verändern. Auch exakter Schnellvorlauf bis fünf Jahre ist ein langfristiges
     Ziel; siehe [WW-01](arbeitskarten/01-simulation.md) und
     [WW-05](arbeitskarten/05-schnellvorlauf.md).
   - Keine unkontrollierte Iteration über Dictionaries, keine echte Zeit in der
     Simulation.
   - Vorhandene Tests prüfen Teile von Snapshots, Save/Load und Wiederholbarkeit;
     vollständige Event-, Kamera- und Fortsetzungsvergleiche fehlen.

2. **Headless first**
   - Der Kern läuft ohne Szene und ohne Renderer.
   - Simulation, Tests und schnelle Vorwärtssprünge funktionieren über
     `godot --headless`.

3. **Datengetrieben**
   - Fraktionen, Spezies und Traits liegen in JSON.
   - Neue Fraktionen/Spezies sollen möglichst ohne Kerncode-Änderung ergänzbar
     sein.

4. **Emergenz statt Skript**
   - Systeme erzeugen Verhalten aus Bedürfnissen, Preisen, Wegen, Beziehungen
     und Entscheidungen.
   - Skriptgesteuerte Fraktions-/Politik-KI ist ein späteres, bewusst separates
     Paket.

5. **Performance ist Teil des Designs**
   - Eventgetriebene Simulation statt unnötiger Volltakte.
   - Chunk-Rendering, Darstellungs-LOD und inkrementelle Navigation.
   - Kamera und Sichtbarkeit entscheiden nicht über Simulationsaktivität.
     Weltweit gröbere Entscheidungen sind keine ergebnisgleiche Optimierung.
   - 10.000+ weltweit aktive Bewohner sind das nächste verbindliche
     Skalierungsziel, kein Nachgedanke.

6. **Erweiterbarkeit**
   - Weltgenerierung ist eine Pipeline aus Nodes.
   - Systeme sind austauschbar und besitzen klar getrennte Zuständigkeiten.
   - Öffentliche Spielzustände bleiben speicherbar.

## Aktueller Stand

Die Simulation ist ein spielbares Demo mit umfangreicher Kernsimulation.
Die folgende Bestandsaufnahme ist kein Nachweis aller angestrebten Garantien.

### Welt

- Standardwelt: 320×240, 68 Bewohner.
- Großwelt (`G`): 1024×768, eine zusammenhängende Landmasse mit Außenküste.
- 15 Siedlungen inklusive Ork-Lager.
- Rund 305 Häuser, 1848 Wohnplätze, 1008 Bewohner, 0 Obdachlose.
- Rund 300 Tiere (Wildtiere + Nutztiere).
- Große Abstände zwischen Siedlungen, viel Natur dazwischen.
- Spätere Ausbaustufe: 1–2 Kontinente mit Häfen und Seefahrt. Aktuell bewusst
  nur ein Kontinent.

### Simulation

- Bewohner mit Bedürfnissen, Alter, Familien, Partnern, Kindern, Wohnungen,
  Jobs, Geld, Inventar und Aktivitäten.
- Lokale Arbeitsmärkte, Löhne, Steuern, Preise, Inflation und Geldmenge.
- Abgestimmte, noch nicht implementierte Wirtschaftsplanung: gemeinsame
  Haushaltsversorgung bei sichtbaren individuellen Berufen; nicht erwerbstätig
  heißt nicht automatisch Betteln; dreijährige Berufsausbildung mit
  Produktivitätsanstieg; saisonale Grundversorgung, lokale Vorräte,
  deterministische Knappheitsverteilung und physischer Überschusshandel.
  Details und Phasen: [WW-12](arbeitskarten/12-wirtschaft-arbeit.md).
- Siedlungen mit Stadt/Dorf/Lager, Spezialisierung, lokalen Arbeitsplätzen,
  Wohnraum, Migration und Versorgung.
- Karawanen zwischen Stadt und Dörfern sowie sichtbarer Fraktionshandel
  zwischen Städten; Handelsverträge, Embargo, physische Warenlieferung,
  Schatzkammern.
- Natur: Ressourcen, Regeneration, Jagd, Felder, Ernte, Ökosystemkapazitäten.
- Tiere: Wildtiere, Prädatoren, Nutztiere, Fortpflanzung, Wanderung.
  Nutztiere bewegen sich auf Weiden in der Nähe ihrer Felder/Farmen.
- Fraktionen: Territorium, Grenzen, Beziehungen, Politik, Krieg, Soldaten,
  Belagerungen, Mauern/Tore, Kriegsmüdigkeit, Frieden, Tribut, Koalitionen.
- Untote: dritte Fraktion, Krypta, Nekromant, Skelette/Ghule/Wraiths/Lich,
  Grabraub, Terror, Konterritorium.
- Orks: optionale JSON-Fraktion, Sporenvermehrung, Lager, eigene Speziesdaten.
- Sichtbare Architektur: Häuser mit Dächern/Fenstern, Mauern mit Zinnen, Tore,
  Wachtürme, Tempel, Friedhöfe mit einzelnen Gräbern/Gruften.

### Technik

- Deterministische RNG-Streams, fester Tick, Event-Scheduler und Event-Bus.
- Save/Load, Keyframes und Rückspulen.
- Headless-Test-Suite: beim Lauf am 2026-11-07 433 Checks grün.
- Demo-UI: rechte Seitenleiste mit Minimap inklusive aktuellem Kameraausschnitt,
  Tabs `Welt / Politik / Orte / Wirtschaft / Hilfe`, aufklappbaren Bereichen,
  Hover-Inspector und Ereignis-Chronik im Hilfe-Tab.
- Rendering: 32-Tile-Chunks, Lazy Baking, Minimap-Downscale/Throttle,
  Hover-Spatial-Grid.
- Agenten-/Tier-Darstellungs-LOD: Fernzoom als Marker, mittlerer Zoom
  vereinfacht, Nahzoom detailliert.
- Navigation: inkrementeller RoadGraph statt Voll-Rebuild bei jeder neuen
  Trampelstraße; gemeinsamer Graph für Bewohner und Karawanen.

### Messung vom 2026-11-06

Ein kurzer grafischer Benchmarklauf **vor dem WW-01-Ankunftsfix** auf
Ryzen 5 5600 / RTX 5060, Godot 4.7.2 GL Compatibility, Großwelt 1024×768:

| Szenario | Ø Framezeit | p50 | p95 | p99 | Events/Frame |
|---|---:|---:|---:|---:|---:|
| Speed 1, fern | 17,09 ms | 16,67 ms | 16,67 ms | 16,67 ms | 0,50 |
| Speed 1, nah | 18,56 ms | 16,67 ms | 21,52 ms | 23,64 ms | 0,58 |
| Speed 3, nah | 58,55 ms | 29,99 ms | 137,57 ms | 137,72 ms | 28,44 |

Aufbau: 9,79 s; 15 Siedlungen, 305 Häuser, 1848 Wohnplätze und 1008 Bewohner;
am Messende 300 Tiere. Die Tierzahl beim Aufbau wird vor der Initialisierung
ausgegeben. 58,55 ms entsprechen rechnerisch etwa 17 FPS; die Engine-FPS-Anzeige
ist eine separate Momentaufnahme.

Jedes Messfenster war nur etwa zwei Sekunden lang; Speed 3 hatte kein separates
Warm-up. Eventarten, maximale Bursts, CPU und GPU wurden nicht getrennt
gemessen. Dies ist eine Momentaufnahme, keine Leistungszusage. Eine belastbare
Messmatrix ist in [WW-03](arbeitskarten/03-benchmark.md) geplant. Die
Arbeitskarte WW-01 dokumentiert zusätzlich einen kurzen Lauf nach dem Fix.
Ein technischer Dichtestress mit 10.000 lebenden Bewohnern läuft
(`tests/scaling_benchmark.tscn`), ist aber kein Produktions-/M2-Nachweis:
Wohnkapazität wurde künstlich erhöht; 72 Bewohner waren im technischen
10k-Profil obdachlos, aber 0 Ziele waren unerreichbar. **Historische Basis
vor der Weltkorrektur:** Warm-up 6,8 s, 300-Tick-Lauf 10,0 s, 1.839
unerreichbare Bewohner an 30 Arbeitsplätzen. **Korrigiertes neues Profil:**
10k: Build 24,6 s, Warm-up 8,1 s, Messlauf 3,08 s; 1k: Build 28,5 s,
Warm-up 0,8 s, Messlauf 0,90 s. Beide mit 0 unerreichbaren Zielen.
Die Weltgenerierung bereinigt/relokalisiert nun Häuser und Arbeitsplätze
deterministisch, Seed-Tests prüfen Erreichbarkeit, Kapazitäten,
Überlappungen und Determinismus. Regulärer 10k-Speed-3-Pilot (30 s):
2.154/2.160 Ticks, 6 Ticks Rückstand; grafisch p50/p95/p99 16/16/21 ms,
Maximum 149 ms. Das vorbereitete Produktionsprofil hat 15.168 Wohnkapazität,
10.480 Jobslots, 300 Tiere zu Beginn,
0 Obdachlose und 0 abgelehnte Jobs. Der 5-Minuten-Lauf erreicht
**21.144/21.600 Ticks (97,89 %)**; **6,33 s** gingen durch Delta-Clamping
verloren, `due_events=0`. Die Spikes beginnen nach 180 s mit einem
571-ms-Being-Burst und kaskadieren bis 1,3 s. Das M2-Gate ist verfehlt;
drei Läufe fehlen. Ein 30-s-Pilot erreicht 99,9 %, erklärt den Langlauf
aber nicht. Kein M2- oder M3-Nachweis. Zeitweise wurden nur 114 lebende
Tiere beobachtet; ausstehende Tierereignisse nach Tod sind als Performance- und
Korrektheitsrisiko zu prüfen. Aktuelle offene Messfragen und Kandidaten stehen
in [WW-03](arbeitskarten/03-benchmark.md) und
[WW-04](arbeitskarten/04-performance.md).

## Performance-Stand und offene Punkte

- Fernzoom nutzt jetzt eine **Übersichtstextur** statt Dutzender Chunk-Bakes.
- Chunk-Baking hat ein Budget von **1 Chunk/Frame**; statische Welt wird
  schrittweise aufgebaut, statt das Fenster zu blockieren.
- Gebäude-Hover nutzt ein **räumliches Tile-Grid** statt eines Vollscans pro
  Frame.
- Der Pathfinder hat einen **Pfad-Cache**, der bei Gebäude-/Straßenänderungen
  invalidiert wird.
- Agenten-/Tierpfade tragen **Trampelverschleiß gesampelt** auf, nicht mehr pro
  Kachel und Bewegung.
- Bewohner starten nach der Zuweisung an ihrer tatsächlichen Wohnung; kurze
  günstige Wege werden direkt statt per A* gebildet. Jump-Point-Search wurde
  im 10k-Kontext getestet und wegen Timeout verworfen.
- Hausstraßen werden nicht mehr per A* zum Siedlungsanker gebacken. Häuser
  erhalten kurze Stichwege zum nächsten vorhandenen Weg; das hält die
  Build-Zeit niedrig und vermeidet komplett offroad wirkende Dörfer.
- Im Mega-Welt-Performance-Modus hängen nachrangige Reevaluierungsintervalle
  von der Geschwindigkeit ab. Im getesteten Ankunftsfall ohne
  `force_reevaluate` wird das Ereignis seit dem Fix für Speed 1 und 3 auf
  `path_end_time` geplant. Andere Pfade und tatsächliche Folgeereignisse sind
  noch zu prüfen. `PHASE_SPREAD_SECONDS = 1` verteilt derzeit nichts.
- **Kameraunabhängigkeit:** Im untersuchten Kern wurde keine direkte
  kamerabhängige Aktivierung gefunden. Kamerafahrten, Offscreen-Reisen und
  unterschiedliche Schrittgrößen brauchen dennoch End-to-End-Tests.
- **Offener Performance-Blocker:** Das 60-FPS-Ziel ist nicht erreicht.
  Ursachen müssen erst getrennt gemessen werden. Ein globaler Modus mit anderem
  Verhalten ist nicht automatisch mit dem Determinismusziel vereinbar.
- **Neue Performance-Prüfpunkte:** tote Tiere mit ausstehenden Events,
  globale Bewohner-/Tier-Synchronisierung pro Advance, Bedürfnis-Allokationen,
  lineare Wegpositionssuche, wiederholte Aktivitäts-/Schedule-Entscheidungen
  und Render-Vollscans. Dies sind teilweise Codeinspektions-Kandidaten, keine
  bereits vollständig isolierten Kostenursachen; Details in WW-04.
- **Schnellvorlauf:** Ab Taste 6 aktiviert die Demo derzeit einen Makromodus,
  der Pfade und Tagesabläufe vereinfacht und nicht dieselbe Simulation liefert.

## Steuerung

- `0` / `Leertaste`: Pause
- `1–9`: Geschwindigkeit
  - 1 = 4 h/Tag
  - 2 = 2 h/Tag
  - 3 = 20 min/Tag (Standard)
  - 4 = 15 min/Tag
  - 5 = 12 min/Tag
  - 6 = 5 min/Tag
  - 7 = 2 min/Tag
  - 8 = 1 min/Tag
  - 9 = 30 s/Tag
- Eine Heatmap ist derzeit nicht als die geplante umschaltbare
  Standarddarstellung ab Taste 5 umgesetzt; siehe [WW-06](arbeitskarten/06-darstellung.md).
- `R`: neue Welt
- `G`: Großwelt
- `F1`: Debug
- `H`: Jagd-Erlass
- `K`: Erlass
- `N`: Nekromant
- `J`: Krieg/Frieden
- `F5` / `F9`: Speichern / Laden
- `F6` / `F7`: Keyframe / Rückspulen
- Rechtsklick/Mittelklick ziehen: Kamera
- Mausrad: Zoom
- Maus über Figur/Gebäude: Details

## Projektstruktur

```text
demo/
  main.gd / main.tscn        Spielbare Demo, UI, Kamera, Weltaufbau
addons/wimmelworld/
  core/sim/                  Clock, RNG, Event-Bus, Scheduler, Systeme
  core/world/                Weltkarte, Gebäude, Siedlungen, Natur, Untote
  core/worldgen/             Pipeline und Nodes zur Welterzeugung
  core/agents/               Bewohner, Tiere, Untote und deren Systeme
  core/factions/             Fraktionen, Politik, Krieg, Diplomatie
  core/economy/              Geld, Preise, Karawanen, Waren
  core/navigation/            Pathfinder und RoadGraph
  core/data/                 JSON-Katalog für Spezies/Fraktionen/Traits
  core/persistence/           Save/Load
  render/                    Weltansicht, LOD, Chunks, Kamera
  data/                      JSON-Inhalte
tests/
  test_runner.gd/.tscn       Headless-Test-Suite
docs/
  README.md                  Dieses Dokument
  roadmap.md                 Prioritäten und historisches Backlog
  arbeitskarten/             Konkrete Aufgaben, Abhängigkeiten und Abnahme
```

## Review 2026-11-05 (externes KI-Feedback)

Das externe Review wurde übernommen, mit folgenden Entscheidungen:

- **Speed 3 ist das wichtigste Abnahmekriterium**, weil es der Standard im Spiel
  ist. Speed 1 bleibt der Test für sichtbare Agenten; Speed 9 prüft
  Fast-Forward. Messungen brauchen Zielhardware, Seed, Kamerafahrt, Laufzeit,
  p95/p99-Framezeit, Build-Zeit und Speicher.
- **„Keine Voll-Scans pro Frame“ wird nicht mehr als pauschal erledigt
  markiert.** Einige sichtbare Scans bleiben nötig; sie müssen budgetiert und
  gemessen werden. Neu: Gebäude-Hover nutzt ein räumliches Tile-Grid.
- **RoadGraph-Fallback** wird erst berechnet, wenn keine Straßenroute existiert.
- **Chunk-Baking hat ein Frame-Budget** (`CHUNK_BAKE_BUDGET`), damit Kamera-
  Sprünge und Zoomwechsel keine langen Blockaden erzeugen.
- **Haus/Mauer-Konflikt behoben:** Stadtmauern umschließen jetzt die
  tatsächlichen Stadtgebäude. Häuser liegen innen oder außen, nie in der Mauer.
- **Historische Paketreihenfolge** B → G → D → E → A → C → F → H bleibt als
  Erinnerung, aber G/D/E/C/F/H müssen vor Start inhaltlich rekonstruiert und
  nach Abhängigkeiten geschärft werden.
- **Height/Moisture** werden nicht im Save gespeichert; Auswirkungen und
  Regeneration benötigen vor Natur-/Höhenfeatures einen Persistenzvertrag.
- **Observability** ist begonnen: Ereignis-Chronik im Hilfe-Tab. Offen bleiben
  Bewohner verfolgen und eine ausführlichere Karawanen-/Embargo-Erklärung.

## Wichtige Architekturentscheidungen

- **Tick = 1 simulierte Sekunde.** Die Clock skaliert reale Zeit auf Sim-Zeit;
  die Simulation selbst nutzt nur ganze Ticks.
- **Eventgetrieben.** Bewohner und Tiere planen Ereignisse; der Scheduler
  verarbeitet sie bis zum Zielzeitpunkt.
- **Karte als Packed Arrays.** Biomes, Höhe, Feuchtigkeit, Wege, Ressourcen und
  Walkability sind speichereffizient und deterministisch.
- **Eine Karte, mehrere Maßstabsebenen.** Statische Welt wird gechunkt und
  lazy gebacken; Agenten werden je nach Zoom detailliert oder aggregiert
  gezeichnet.
- **Mauern/Tore/Friedhöfe sind Strukturen**, keine normalen Wohn-/Wirtschafts-
  gebäude. Sie werden in `structure_ids` geführt und aus Gebäudezählungen
  ausgeschlossen.
- **Friedhöfe besitzen einzelne Grabstellen und Gruften** mit eigener Kapazität,
  Nutzung und Wachstum; Nekromantie verbraucht konkrete Gräber.
- **RoadGraph ist inkrementell.** Neue/entfernte Straßen werden als Dirty-Tiles
  nachgezogen; kein Voll-Rebuild bei jeder einzelnen Straßenänderung.
- Der RoadGraph wird von Bewohnern und Karawanen geteilt und beim Weltaufbau
  vorgewärmt. Korrekte Wiederherstellung und Cache-Invalidierung nach Laden
  oder Rückspulen sind noch zu testen.

### Maßstab und Darstellung: Planungsrichtung

- WimmelWorld: grob **5 × 5 m pro Tile** als Ziel für Planung und Reisen;
  Gebäude sind abstrahierte Symbole und nicht zwangsläufig exakte Abmessungen.
  Der aktuelle Code kommentiert noch **1 × 1 m**. Eine Umstellung von Daten,
  Bewegung und Balance ist noch nicht erfolgt.
- Cursed Beyond: **1 × 1 m** pro Tile als Ziel für spätere detaillierte Level.
  Die Abbildung aus der groben Welt ist noch nicht entworfen.
- Heatmaps sollen generell zuschaltbar und ab Geschwindigkeitstaste 5
  vorläufig die Standarddarstellung statt Figuren sein; sie nutzen echte
  Simulationsdaten und ändern keine Simulation.
- Größere Welten, Reisezeiten und Navigation werden zusammen geplant; ein
  riesiges Vollraster ist nicht automatisch die Lösung.

## Daten und Erweiterbarkeit

- Fraktionen: `addons/wimmelworld/data/factions/*.json`
- Spezies: `addons/wimmelworld/data/species/*.json`
- Traits: `addons/wimmelworld/data/traits/*.json`
- Aktuell sind Aurora, Dornwald und optionale Orks vorhanden.
- Neue Fraktionen sollen über JSON + optionale Siedlungsparameter funktionieren.
- Die Weltgenerierung läuft über `WWWorldGenConfig` und eine Pipeline aus
  Nodes; `node_overrides` erlaubt vollständig eigene Generatoren.

## Tests und Entwicklung

Godot-Console unter Windows:

```powershell
C:\Users\ajsch\AppData\Local\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_Microsoft.Winget.Source_8wekyb3d8bbwe\Godot_v4.7.2-stable_win64_console.exe
```

Nach neuen `class_name`-Dateien:

```powershell
& "<godot-console>" --headless --path "C:\coding\WimmelWorld" --import
```

Tests:

```powershell
& "<godot-console>" --headless --path "C:\coding\WimmelWorld" --quit-after 40000 "res://tests/test_runner.tscn"
```

Main-Smoke:

```powershell
& "<godot-console>" --headless --path "C:\coding\WimmelWorld" --quit-after 600
```

Benchmark (Mega-Welt; Speed 1 fern/nah und Speed 3 nah, kurze Messfenster):

```powershell
& "<godot-console>" --path "C:\coding\WimmelWorld" "res://tests/benchmark.tscn"
```

Skalierungs-Dichtestress (1.000 / 2.500 / 5.000 / 10.000 Bewohner; technische
Wohn-/Jobkapazität, kein Produktionsnachweis):

```powershell
& "<godot-console>" --headless --path "C:\coding\WimmelWorld" "res://tests/scaling_benchmark.tscn"
```

Optional nur eine Stufe und mit Warm-up messen:

```powershell
$env:WW_SCALE_POP="10000"
$env:WW_SCALE_WARMUP="60"
& "<godot-console>" --headless --path "C:\coding\WimmelWorld" "res://tests/scaling_benchmark.tscn"
Remove-Item Env:\WW_SCALE_POP
Remove-Item Env:\WW_SCALE_WARMUP
```

## Arbeitsregeln für weitere KI/Entwickler

1. **Zuerst `docs/roadmap.md` und die relevante Arbeitskarte lesen.** Keine
   neuen Features ohne Bezug zu einem Roadmap-Punkt.
2. **Determinismus nicht brechen.** Keine echte Zeit, kein ungeordnetes
   Dictionary-Iterieren in Simulationslogik, keine nicht-deterministischen
   Zufallsquellen.
3. **Performance-Gates einhalten.** Bei Änderungen an Karte, Agenten, Rendering
   oder Navigation die Frame-Zeit und Build-Zeit erneut messen.
4. **Keine Voll-Scans pro Frame oder pro Straßenänderung einführen.** RoadGraph
   bleibt inkrementell; UI/Minimap/Hover bleiben gedrosselt.
5. **Strukturen nicht wieder als normale Gebäude behandeln.**
6. **Jede relevante Codeänderung testen.** Bestehende Checks dürfen nicht
   regressieren; neue Kernlogik braucht passende neue Checks.
7. **Keine Bibliotheken ohne Prüfung einführen.** Das Projekt nutzt Godot 4.7.2
   und GDScript.
8. **Dokumentation aktuell halten.** Arbeitskarte und bei Bedarf
   `README.md`/`roadmap.md` nachziehen; nur tatsächlich geprüfte Punkte abhaken.
9. **Keine stillen Balance- oder Welten-Änderungen.** Große Welt-, Bevölkerungs-
   oder Wirtschaftsänderungen gehören in die Roadmap und werden gemessen.

## Bekannte technische Schulden

- Mega-Welt-Erzeugung liegt bei ca. 10 s; der frühere 22-s-Hotspot ist
  beseitigt.
- Einige sichtbare Vollscans bleiben: Bewohner-/Tierlisten pro Frame,
  Straßen/Grenzen über sichtbare Tiles, Gebäude-Hover alle 500 ms. Diese werden
  nicht als „beseitigt“, sondern als zu budgetierende Kosten geführt.
- Height/Moisture werden nicht gespeichert; Persistenzvertrag für spätere
  Naturfeatures fehlt noch.
- Es gibt eine Benchmark-Szene, aber noch kein automatisierbares
  Zielhardware-/CI-Profil mit festen Spezifikationen.
- Die gemessenen Speed-3-Framezeiten liegen deutlich über dem 60-FPS-Budget;
  die Anteile von Simulation, Rendering und UI sind noch nicht isoliert.
- Direkte kamerabhängige Simulationssteuerung wurde im untersuchten Kern nicht
  gefunden; das Verhalten über unterschiedliche Kamerafahrten ist nicht
  ausreichend getestet.
- RoadGraph und Pfad-Caches müssen nach Restore und bei Kartenänderungen
  nachweislich korrekt sein.
- Performance-Modus und Makro-Schnellvorlauf verletzen derzeit das angestrebte
  Ergebnisgleichheitsziel. Frame-Initialisierung und Positionsabfragen anderer
  Akteure brauchen gezielte Tests.
- Chunk-Streaming kann beim schnellen Springen/Zoomen noch kurze Hänger
  erzeugen; Budgetierung und Eviction sind offen.
- Simulation und Rendering benötigen schon bei 1.000 Bewohnern weitere
Profiling-/Benchmark-Automatisierung. Ein technischer 10.000er-Dichtestress
existiert, aber der vollständige WW-11-M2/M3-Nachweis fehlt weiterhin.
- Einzelne Siedlungen können trotz Land-Snapping wenige Häuser erhalten;
  Verteilung und Mindestgrößen sind noch zu polieren.
- Der Kontinent ist aktuell bewusst eine große, runde Landmasse. Küstenform,
  Buchten und Naturvielfalt sollen später natürlicher werden.
- Volle Kriege/Fronten sind derzeit auf Aurora/Dornwald (plus Untote)
  spezialisiert; beliebige JSON-Fraktionen kämpfen noch nicht vollständig
  gegeneinander.
- B4-Basis ist umgesetzt: Fraktionskarawanen liefern physisch Waren, Embargo
  stoppt neue Lieferungen, und Marktknappheit treibt den Preisindex. Zölle,
  Schmuggel und Produktionsanpassungen fehlen noch.
- Historische Backlog-Pakete G, D, E, C, F, H sind noch nicht schriftlich
  ausgearbeitet und müssen vor Start konkretisiert werden.

## Langfristige Ideen

- 1–2 Kontinente mit Häfen, Schiffen, Seefahrt und Seehandel.
- Mehr Natur: Flüsse, Seen, Jahreszeiten, Biodiversität, Wanderrouten.
- Tiefere Politik: dynamische Allianzen, Koalitionen, Kriegsziele, Intrigen,
  geskriptete Fraktions-KI (A11).
- Weitere Spezies und Fraktionspakete über JSON.
- Tiefere Wirtschaft: physische Warenketten, Embargo-Durchsetzung, Zölle,
  Knappheit, Preisschocks.
- Abgestimmte Wirtschaftsplanung, noch ohne Implementierung: Phase 1
  Grundversorgung und Lagerbilanz, Phase 2 Verarbeitung/Instandhaltung,
  Phase 3 weitere Dienste/Bank. Siehe WW-12; Ertrags-, Bedarfs- und
  Preiswerte müssen noch spezifiziert und über Mehrjahresprofile kalibriert
  werden.
- Ausbau von Bildung, Kultur, Religion, Krankheit, Handwerk und sozialen
  Netzwerken, sofern im Backlog definiert.
- Kameraunabhängige Beschleunigung der gesamten Simulation; keine still
  abweichende Simulation aufgrund der Entfernung.
- Optional langfristig KI-gesteuerte Politik und LLM-gestützte Entscheidungen.
  Akzeptierte externe Entscheidungen müssen für Replay mit Zeitpunkt gespeichert
  und durch Spielregeln validiert werden; keine aktuelle Implementierung.
- Modding-/Datenkatalog-Dokumentation und Save-Migration.

Die verbindliche Reihenfolge steht in [`roadmap.md`](roadmap.md), die konkreten
Aufgaben und Abnahmekriterien im [Arbeitskarten-Index](arbeitskarten/README.md).
