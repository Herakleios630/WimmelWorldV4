# WimmelWorld – Roadmap

Stand: 2026-11-07

Diese Datei ist die verbindliche Übersicht für Prioritäten und Leitplanken.
Die konkreten Aufgaben, Abhängigkeiten, Tests und Abschlusskriterien stehen in
den [Arbeitskarten](arbeitskarten/README.md). Der historische Bestand weiter
unten bleibt als Hintergrund und Backlog erhalten; bei widersprüchlichen alten
Prioritäten gelten die aktuelle Reihenfolge und Arbeitskarten.

## Aktuelle Ziele und Grenzen

- WimmelWorld bleibt ein eigenständiges Spiel und simuliert Bewohner, Tiere,
  Wirtschaft und Konflikte weltweit. Die Kamera steuert nur Darstellung und
  Bedienung, niemals Simulationsaktivität.
- **Verbindliches nächstes Skalierungsziel: mindestens 10.000 gleichzeitig
  lebende, individuelle und weltweit aktive Bewohner**, zusätzlich zu Tieren.
  Das Ziel soll möglichst früh nachweisbar erreicht werden. „Aktiv“ heißt:
  reale eigene Zustände und weltweite Entscheidungen/Interaktionen zum
  relevanten Simulationszeitpunkt, nicht ständiges Neuberechnen jedes Frames.
- Bei 10.000 Bewohnern ist die Standardgeschwindigkeit Taste 3 mit etwa
  20 realen Minuten pro Welttag anzustreben, möglichst mit 60 FPS auf der
  dokumentierten Zielmaschine. 60 FPS und die Leistungsfähigkeit bei 10.000
  sind Ziele, keine gemessenen Zusagen.
- Darstellungs-LOD ist erlaubt; ein allein durch Sichtbarkeit bestimmtes
  Simulations-LOD nicht. Kein stilles Aussetzen, Verfälschen von Ereignissen
  oder Kaschieren von Zeitrückstand zur Erreichung des Skalierungsziels.
- Gleicher Ausgangszustand, Seed, Simulationsversion/-konfiguration und gleiche
  Eingaben zu gleichen Simulationszeitpunkten sollen bei gleicher Simulationszeit
  denselben relevanten Weltzustand ergeben. Kamera, Frame-Aufteilung und
  Geschwindigkeit dürfen ihn nicht still verändern. Das ist ein Ziel, kein
  bereits vollständig nachgewiesener Zustand.
- Langfristig soll auch exakter Schnellvorlauf bis hin zu fünf simulierten Jahren
  mit dem normalen Verlauf übereinstimmen. Ein abweichender Makromodus darf
  nicht als exakte Simulation ausgegeben werden.
- Die spätere optionale Kopplung an Cursed Beyond ist Zukunftsplanung, keine
  aktuelle Implementierungsfreigabe. Beide Spiele bleiben eigenständig.
- Änderungen an Maßstab, Weltgröße, Balance, Save-Vertrag und Integration
  benötigen einen dokumentierten Plan und passende Tests.

## Verbindliche Prioritäten

Die Karten sind absichtlich noch nicht als implementiert markiert. Jeder
Arbeitsauftrag beginnt mit einer Prüfung des aktuellen Codes und Status.

### P0 – 10.000 Bewohner, Korrektheit und belastbare Messung

- [ ] [WW-01: Ereigniszeiten, Weltreisen und Determinismus](arbeitskarten/01-simulation.md)
- [ ] [WW-02: Save/Load, Navigation und Replay-Vertrag](arbeitskarten/02-persistenz.md)
- [ ] [WW-03: Benchmark und Beobachtbarkeit](arbeitskarten/03-benchmark.md)
- [ ] [WW-04: Simulation und Rendering gezielt optimieren](arbeitskarten/04-performance.md)
- [ ] [WW-11: 10.000 aktive Individuen – Skalierungsziel](arbeitskarten/11-skalierung.md)
- [ ] [WW-13: Schrittweise Kernmigration und Zuständigkeiten](arbeitskarten/13-kernmigration.md)

**Nächster konkreter Auftrag (2026-11-07):** Die schrittweise Kernmigration
in [WW-13](arbeitskarten/13-kernmigration.md) ist als Planungsrichtung
gewählt. Zunächst den eng begrenzten Referenzfall und die fachlichen
Entscheidungsalternativen für einen Betriebskonto-Prototyp vorbereiten;
Accounting-, Prioritäts- und Save-Änderungen erst nach ausdrücklicher
Freigabe implementieren. Zuständigkeiten aus dem großen Being-System
schrittweise und überprüfbar lösen, nicht Dateien um ihrer Größe willen
zerlegen und keinen vollständigen Rewrite beginnen.

Der deaktivierte Stable-Work-Prototyp behält das bisherige Accounting-
Intervall; ein Gewinn ist bislang nicht belegt. Die Such-/Reiseregeln aus
[WW-04](arbeitskarten/04-performance.md#abgestimmtes-such--ziel--und-reisemodell-2026-11-07)
bleiben eine getrennte, teilweise verhaltensändernde Designetappe.
M2 und M3 bleiben getrennt offen; der
[Arbeitskarten-Index](arbeitskarten/README.md) enthält die Ausführungsreihenfolge.

### P1 – Performance und Darstellung

- [ ] [WW-05: Exakter Schnellvorlauf](arbeitskarten/05-schnellvorlauf.md)
- [ ] [WW-06: Sichtbarkeit, Heatmaps und Beobachtung](arbeitskarten/06-darstellung.md)

WW-05 ist ein größeres Folgeprojekt, keine
Voraussetzung für die ersten P0-Fixes. Eine reine Heatmap kann unabhängig davon
geplant werden, darf aber die Simulation nicht verändern.

### P2 – Welt und Spielsysteme

- [ ] [WW-07: Maßstab, Reisen, Weltgröße und Natur](arbeitskarten/07-welt.md)
- [ ] [WW-08: Wirtschaft, Politik, Krieg und Weltentwicklung](arbeitskarten/08-weltsysteme.md)
- [ ] [WW-12: Haushalte, Arbeit und Grundwirtschaft](arbeitskarten/12-wirtschaft-arbeit.md)
- [ ] [WW-10: UX, Erweiterbarkeit und historisches Backlog](arbeitskarten/10-projektpflege.md)

WW-12 hält eine mit dem Nutzer abgestimmte Planungsrichtung fest, ist aber
keine Implementierungsfreigabe. Die erste Wirtschaftsphase ist Grundversorgung
und Lagerbilanz; Verarbeitung/Instandhaltung und Dienste folgen stufenweise.

### P3 – Spätere gemeinsame Welt

- [ ] [WW-09: Cursed Beyond, Serverwelt und Missionen](arbeitskarten/09-kopplung.md)

WW-09 dokumentiert einen späteren Entwurf. Keine Netzwerk-, Cursed-Beyond- oder
LLM-Implementierung ohne separate Planung und Freigabe. Weitere P2-/P3-Ideen
bleiben Optionen, keine Zusage sofortiger Umsetzung.

## Zuletzt überprüfte Ausgangslage

Stand der Analysen und Berichte bis 2026-11-07, keine dauerhafte
Leistungsgarantie:

- Headless-Tests: 433 Checks bestanden.
- Ein kurzer grafischer Lauf **vor dem Ankunftsfix** auf Ryzen 5 5600 / RTX 5060:
  Aufbau 9,79 s;
  1008 Bewohner und am Messende 300 Tiere. Speed 3 im Nahzoom: Ø 58,55 ms,
  p95 137,57 ms, p99 137,72 ms, Ø 28,44 Scheduler-Events pro Frame.
- Nach dem Ankunftsfix meldet WW-01 einen weiteren kurzen Lauf mit Speed-3-p95
  etwa 137 ms und etwa 74 Scheduler-Events/Frame. Die Fenster sind zu kurz
  für eine belastbare Ursachen- oder Skalierungsaussage.
- **Historische 10k-Basis vor Weltkorrektur:** Warm-up 6,8 s,
  300-Tick-Lauf 10,0 s; 1.839 unerreichbare Bewohner an 30 Arbeitsplätzen,
  5.178 Einheiten produziert. Diese Zahlen bleiben als Vergleichsbasis.
- **Korrigiertes neues 10k-Profil:** Build 24,6 s, Warm-up 8,1 s,
  300-Tick-Lauf **3,08 s**; 5.486 Einheiten, 641 Batches, 0 unerreichbare
  Bewohner. 1k: Build 28,5 s, Warm-up 0,8 s, Messlauf **0,90 s**, 0
  unerreichbare Ziele. Technisches 10k: 72 obdachlos. Kein M2-/M3-Nachweis.
- **Verbleibendes Profilrisiko:** Die technisch überpackte 10k-Welt hat
  noch 72 Obdachlose; die Produktionswelt bleibt davon getrennt. Keine
  pauschale Job-Filterung oder Teleports.
- **Regulärer 10k-Speed-3-Pilot (30 s, grafisch):** 2.154/2.160 Ticks,
  6 Ticks Rückstand; p50/p95/p99 16/16/21 ms, Maximum 149 ms.
- **M2-Produktionsprofil:** 15.168 Wohnkapazität, 10.480 Jobslots,
  300 Tiere zu Beginn, 0 Obdachlose, 0 abgelehnte Jobs. Der letzte
  5-Minuten-Lauf ergab **21.144/21.600 (97,89 %)**; **6,33 s Clamping**,
  `due_events=0`; Spikes ab ca. 209 s. Gate verfehlt. Keine drei Läufe,
  kein M2-/M3-Nachweis.
- Ein eigener headless 30-s-Pilot mit `m2_production.tscn` erreichte
  2.159/2.161 erwartete Ticks (99,91 %), bei 160.987 Events und maximal
  1.355 Events je `advance`; Step p50/p95/p99 32,98/50,25/130,50 ms.
  Nur Kurzpilot, nicht grafisch und kein M2-Nachweis. Im Fenster sank die
  beobachtete Zahl lebender Tiere zeitweise auf 114; ausstehende Aktionen
  bereits toter Tiere sind zu prüfen.
- Für 10.000 existieren Warm-up und 300-Tick-Messlauf; weitere
  Speed-3-/Langzeitfenster und CPU-/GPU-Trennung bleiben offen.
- Direkte kameraabhängige Aktivierung wurde im untersuchten Kern nicht gefunden;
  Kamera-, Schrittgrößen- und Reisevergleiche fehlen.
- Der globale Performance-Modus verändert nachrangige Reevaluierungszeiten
  abhängig von der Geschwindigkeit. Seit dem WW-01-Fix wird im getesteten
  Fall ohne `force_reevaluate` die Ankunft auf `path_end_time` geplant.
  Weitere Pfade und tatsächliche Folgeereignisse sind offen. Der
  Makro-Schnellvorlauf verändert weiterhin das Simulationsverhalten.
- Restore/Navigation, zeitbezogene Positionen anderer Akteure und
  Frame-Initialisierung benötigen gezielte Regressionstests. Sie sind
  Untersuchungspunkte, soweit noch kein Laufzeitfehler reproduziert wurde.
- Performance-Kandidaten nach aktueller Inspektion: tote Tiere mit
ausstehenden Events, globale Being-/Animal-`on_advance`-Durchläufe,
Bedürfnis-Dictionary-Allokationen, lineare Positionssuche in langen Pfaden,
wiederholte Desired-/Schedule-Arbeit und grafische Vollscans. Nur der kurze
headless Pilot wurde selbst ausgeführt; Kostenanteile von `on_advance`,
Render/GPU und Scheduler-Heap sind noch nicht isoliert. Reihenfolge und
Messfragen stehen in [WW-04](arbeitskarten/04-performance.md).

## Arbeitsweise

1. [Arbeitskarten-Index](arbeitskarten/README.md) und die betroffene Karte lesen.
2. Eine kleine Teilaufgabe umsetzen; neue Anforderungen und Änderungen an
   Verhalten, Save und Balance ausdrücklich dokumentieren.
3. Relevante Tests und gegebenenfalls vergleichbare Benchmarks ausführen.
4. Status und Ergebnisse **auf der Karte**, bei Bedarf auch in README und
   dieser Übersicht aktualisieren. Nicht getestete Punkte bleiben offen.
5. Bei wesentlichen offenen Designentscheidungen oder außerhalb des
   freigegebenen Umfangs vor Umsetzung Rücksprache halten.

## Historischer Bestand und Backlog

Die folgenden Abschnitte dokumentieren den vorherigen Stand und erhalten
bestehende Featurewünsche. Ihre alten P-Nummern und Reihenfolgen sind historisch,
nicht die aktuelle Ausführungsreihenfolge. Checkboxen sind historische
Implementierungsangaben, keine Garantie für heutige Korrektheit oder Leistung.

## Leitplanken

- [x] Determinismus bewahren.
- [x] Headless-Testbarkeit bewahren.
- [x] Kein Voll-Rebuild des RoadGraph pro Straßenänderung.
- [ ] Vollscans pro Frame sind reduziert und budgetiert; sichtbare Rest-Scans
      werden gemessen (nicht pauschal „erledigt“).
- [x] Historisches Kernziel: große Welten und 1000+ Bewohner behandeln.
      Aktuelles Ziel: 10.000 aktive Individuen, siehe WW-11.
- [x] Strukturen (Mauern/Tore/Friedhöfe) nicht als normale Gebäude zählen.
- [ ] Jede größere Performance-Änderung mit reproduzierbaren Messwerten belegen.
- [ ] Jede neue Kernlogik mit Tests absichern.

## Aktueller Basiszustand

- [x] Standardwelt 320×240 mit 68 Bewohnern.
- [x] Großwelt 1024×768 mit einer zusammenhängenden Landmasse.
- [x] 15 Siedlungen inklusive Ork-Lager.
- [x] 305 Häuser / 1848 Wohnplätze / 1008 Bewohner / 0 Obdachlose.
- [x] ca. 300 Tiere.
- [x] 433 Test-Checks grün.
- [x] Main-Smoke ohne Fehler.
- [x] Speed 1: ca. 53–57 FPS im Nah-/Fernzoom.
- [x] Speed 3: ca. 20–30 FPS bei weltweiter Simulation; Performance offen.
- [x] Mega-Welt-Build: ca. 10 s (einmalig, Ziel < 10 s erreicht).

## Historisch P0 – Performance & Stabilität

### Zusätzlich erledigt 2026-11-05

- [x] Fernzoom-Übersichtstextur statt Chunk-Baking.
- [x] Chunk-Bake-Budget 1 Chunk/Frame.
- [x] Gebäude-Hover-Grid.
- [x] Pathfinder-Pfad-Cache mit Invalidierung.
- [x] Gesampelter Trampelverschleiß für Agenten und Tiere.
- [x] Agents-Re-Evaluierungsintervall eingeführt.
- [ ] Wirksame und verhaltenskorrekte Phasenlast-Verteilung untersuchen;
      `PHASE_SPREAD_SECONDS = 1` verteilt aktuell nichts.
- [x] Performance-Modus für Mega-Welt bei hohen Zeit-skalen; Tests behalten
      feines Verhalten.
- [x] Kamerabhängiges Simulations-LOD entfernt: Bewohner und Tiere entscheiden
      weltweit; Kamera filtert nur Rendering/Minimap.
- [x] Darstellungs-LOD zeigt Agenten, Tiere und Karawanen auch im Fernzoom als
      Marker.
- [ ] Weltweite Simulation performant machen (Event-Batching, Pfadkosten,
      globales deterministisches LOD).
- [x] Stadtmauern umschließen alle Stadtgebäude; Test auf Mauerüberlappung.
- [x] Benchmark-Szene für Speed 1 fern/nah und Speed 3 nah mit p95/p99.
- [ ] Speed 3 fern und ausreichend lange, getrennt aufgewärmte Messungen.
- [ ] Speed 3 bei weltweiter Simulation stabil auf 60 FPS bringen.
- [ ] Speed 3 über alle Messläufe/Zielhardware stabil auf 60 FPS bringen.
- [ ] Event-/Pfadkosten bei weltweiter Simulation senken; Benchmark nach jeder Änderung.
- [ ] Benchmark um Zielhardware, Seed, Kamerafahrt und Memory erweitern.
- [x] Build-Time unter 10 s bringen.

### Erledigt

- [x] Agenten-LOD: Fernzoom als Crowd, mittlerer Zoom als Dots, Nahzoom detailliert.
- [x] Tier-Darstellungs-LOD; im normalen Fernzoom werden Marker gezeichnet.
- [x] Straßen/Grenzen/Gräber im Fernzoom ausblenden.
- [x] Statische Welt in 32-Tile-Chunks backen.
- [x] Minimap auf max. ~256 px begrenzen und nur bei Dirty/10 s neu bauen.
- [x] Kameraausschnitt als Rahmen auf der Minimap anzeigen.
- [x] Nutztiere wandern auf Weiden; Tier-LOD im Fernzoom.
- [x] Tore mit Mindestabstand; Straßen an Toren zusammengeführt.
- [x] Häuser können nicht mehr auf Toren/Wällen gebaut werden.
- [x] UI-Refresh drosseln; wichtige Bereiche aktualisieren derzeit etwa 2×/s.
- [x] Hover-Spatial-Grid mit ~150 ms Refresh.
- [x] RoadGraph nur inkrementell über Dirty-Tiles aktualisieren.
- [ ] RoadGraph und Pfad-Caches nach Laden/Rückspulen korrekt invalidieren und
      vorwärmen; vorhandenes Verhalten ist nicht ausreichend getestet.
- [x] RoadGraph zwischen Bewohnern und Karawanen teilen.
- [x] Hausstraßen günstig direkt erzeugen; teure A*-Pfade für Massenhäuser vermeiden.
- [x] Freeze-Ursache „RoadGraph-Voll-Rebuild bei jeder Trampelstraße“ beheben.
- [x] Ein-Kontinent-Welt statt fragmentierter Inselwelt.

### Offen / nächste Performance-Arbeiten

- [x] **Build-Time der Mega-Welt unter 10 s bringen** (ca. 9.8 s).
  - [ ] Weltgenerierungs-Stufen einzeln profilen (Height, Moisture, Biome, Resources, Buildings, Roads, Fortifications, Components, Spawn-Points).
  - [ ] Building-Placement-Suche (`_too_close`, Land-Suche) auf Spatial Hash / lokale Suche umstellen.
  - [ ] Resource-Scatter und Walkable-Component-Berechnung auf große Karten optimieren.
  - [ ] Fortifications/Straßen-Erzeugung auf große Siedlungszahlen prüfen.
- [ ] **Chunk-Streaming hitchfrei machen.**
  - [x] Nur ein begrenztes Chunk-Budget pro Frame backen.
  - [ ] Chunk-Eviction/Reset bei Weltwechsel und langen Kamera-Sprüngen prüfen.
  - [ ] Messen: schnelles Zoomen, Springen zwischen Siedlungen, Weltwechsel `R`/`G`.
- [ ] **Frame-Time-Budget automatisieren.**
  - [ ] Benchmark-Szene für 1000/1500 Bewohner, Speed 1/3/9, Fern-/Nahzoom.
  - [ ] Messwerte für CPU-Sim, Rendering, UI und Chunk-Baking getrennt erfassen.
  - [ ] Regressionstests gegen FPS-/Build-Time-Schwellen.
- [ ] **Simulationskosten bei 1000+ Bewohnern weiter senken.**
  - [ ] Event-Queue- und Pathfinding-Spitzen messen.
  - [x] Pfad-Caching für lokale Standardziele prüfen und einbauen.
  - [ ] Kameraunabhängige Beschleunigung untersuchen; keine Akteure aufgrund
        ihrer Sichtbarkeit aussetzen oder anders simulieren.
- [ ] **Speicher & Save-Größe prüfen.**
  - [ ] Chunk-Texturen und Map-Arrays bei 1024×768 messen.
  - [ ] Save-Größe/Keyframe-Kosten und Ladezeit dokumentieren.
- [ ] **Visuelle Fernzoom-Strategie.**
  - [ ] Straßen im Fernzoom ggf. als gebackene/grobe Ebene statt komplett ausblenden.
  - [ ] Politische Grenzen im Fernzoom als grobe Overlay-Linien prüfen.
- [x] **Lokale Hausstraßen/Wege** günstig als kurze Stichwege zu vorhandenen
      Straßen ergänzt, ohne pro-Haus-A*.

### Performance-Abnahmekriterien

- [ ] 1000 Bewohner, Speed 1, Fernzoom: stabil 60 FPS auf der Zielmaschine.
- [ ] 1000 Bewohner, Speed 1, Nahzoom: stabil 60 FPS.
- [ ] Kein Hänger > 250 ms beim Zoomen/Pannen zwischen Siedlungen.
- [x] Mega-Welt-Build < 10 s.
- [ ] Keine Frame-Einbrüche unter 30 FPS bei Speed 1 im normalen Spiel.
- [ ] Tests und Main-Smoke nach jeder Performance-Änderung grün.

## Historisch P1 – Welt, Natur & Verteilung

### Erledigt

- [x] Großwelt deutlich vergrößert: 1024×768.
- [x] Mehr Siedlungen und Häuser statt überfüllter 15/16-Häuser.
- [x] Hauskapazität wieder normalisiert; 0 Obdachlose.
- [x] Siedlungen über die Karte verteilt; längere Wege.
- [x] Land-Snapping für Siedlungszentren.
- [x] Ein zusammenhängender Kontinent mit Außenküste.
- [x] Mehr Wildtiere und Nutztiere.
- [x] Mehr Naturfläche zwischen Siedlungen.

### Offen

- [ ] **Kontinentform natürlicher machen.**
  - [ ] Weniger kreisrund; Buchten, Halbinseln, unregelmäßige Küsten.
  - [ ] Keine neue Zersplitterung in viele Inseln.
  - [ ] Optional einzelne große Binnenseen statt vieler kleiner Wasserflecken.
- [ ] **Biom-/Naturvielfalt erhöhen.**
  - [ ] Mehr Waldtypen, Lichtungen, Feuchtgebiete, Felsregionen.
  - [ ] Ressourcendichte und Regeneration auf große Karten balancieren.
  - [ ] Tierarten, Populationsgrößen und Wanderrouten ausbauen.
- [ ] **Siedlungsverteilung polieren.**
  - [ ] Mindestanzahl Häuser pro Siedlung garantieren.
  - [ ] Siedlungen mit 0 Häusern vermeiden.
  - [ ] Stadt-/Dorfgrößen und Abstände besser skalieren.
  - [ ] Prüfen, ob 15 Siedlungen bei 1000 Bewohnern die richtige Dichte sind.
- [ ] **Spätere Weltstufe: 1–2 Kontinente.**
  - [ ] Nur nach expliziter Entscheidung; aktuell bewusst ein Kontinent.
  - [ ] Häfen, Schiffe, Seefahrt und Seehandel erst danach.
  - [ ] Küstenstädte, Handelsrouten und Fraktionsinteressen im Meer designen.
- [ ] **Langfristig:** Flüsse, Seen, Jahreszeiten, Biodiversität, Naturkatastrophen.

## Historisch P2 – Backlog-Paket B

Historisch weitgehend erledigt; offen bleibt die physische Ausdifferenzierung.

### Erledigt

- [x] B3: sichtbare Karawanen zwischen Stadt und Dörfern.
- [x] B3: Warenlieferung, Straßenrouting, Save/Load.
- [x] B5: Fraktionsschatzkammern, Handelseinnahmen.
- [x] B11/B12: Stadtmauern, Tore, Wachtürme, Tempel, Friedhof.
- [x] B11/B12: Mauern/Tore/Friedhöfe als Strukturen statt normale Gebäude.
- [x] Friedhöfe mit einzelnen Gräbern/Gruften und Wachstum.
- [x] Tore nur an begehbaren Stellen; Erreichbarkeitsprüfung.
- [x] Mauern/Tore als Belagerungsziele.
- [x] Stadtmauern umschließen die tatsächlichen Stadtgebäude; Häuser liegen innen oder außen, nie in der Mauer.
- [x] Test: Häuser überlappen keine Mauer; alle Stadthäuser sind über Tore erreichbar.
- [x] Stadtmauern umschließen die tatsächlichen Stadtgebäude; Häuser liegen
      innen oder außen, nie in der Mauer.
- [x] Alle Stadthäuser sind über Tore erreichbar; Testabdeckung erweitert.

### Offen

- [x] **B4 physischer Warenfluss / Embargo-Durchsetzung (Basis).**
  - [x] Karawanen transportieren konkrete Warenmengen sichtbar durch die Welt.
  - [x] Fraktionshandel zwischen Städten bei Handelsvertrag/Allianz.
  - [x] Embargo verhindert neue Fraktionskarawanen.
  - [x] Marktknappheit fließt in den Preisindex ein.
  - [ ] Produktion und Nachfrage reagieren tiefer auf ausbleibende Lieferungen.
  - [ ] Zölle/Handelsabgaben und Schmuggel als mögliche spätere Ausbaustufe prüfen.
- [ ] Weitere B-Punkte aus dem historischen Backlog in dieser Datei konkretisieren,
      sobald sie wieder aufgegriffen werden.

## Historisch P3 – Backlog-Paket A (Agenten, Fraktionen, KI)

### Erledigt

- [x] A1 (Teil): JSON-getriebene Fraktionen, Spezies, Traits.
- [x] A1 (Teil): Schatzkammern, Beziehungen, Territorien, Enklaven.
- [x] A1 (Teil): Aurora/Dornwald/Orks/Untote.
- [x] A6: Handelsverträge, Embargo, Wirtschaftsbeziehungen.
- [x] A6: Fraktionsübersicht in der UI.
- [x] Untote als dritte Fraktion mit Krypta, Nekromant und eigenem Krieg.
- [x] Soldaten als echte Bewohner, Formationen, Fernkampf, Belagerung.

### Offen

- [ ] **A1 vollständig: beliebige Fraktionen wirklich kriegsfähig machen.**
  - [ ] Fronten und Kriegsziele für alle Fraktionen statt Spezialfall Aurora/Dornwald.
  - [ ] Dynamische Allianzen, Koalitionen und gemeinsame Feinde.
  - [ ] Fraktionsspezifische Kriegsziele und Friedensbedingungen.
- [ ] **A11: geskriptete Fraktions-/Politik-KI.**
  - [ ] Langfristige Ziele pro Fraktion.
  - [ ] Reaktion auf Krisen, Kriege, Knappheit und Nachbarn.
  - [ ] Abgrenzung zu emergenten Systemen dokumentieren.
- [ ] Weitere Spezies/Fraktionen als JSON-Module.
- [ ] Tiefere Politik: Intrigen, Verträge, Tribut, Bündnisse, Kriegsmüdigkeit verfeinern.

## Historisch P4 – Backlog-Pakete G, D, E, C, F, H

Die Reihenfolge war festgelegt als **B → G → D → E → A → C → F → H**.
B und A sind teilweise bzw. weitgehend erledigt. Die Detaildefinitionen der
Pakete G, D, E, C, F und H müssen vor ihrem Start schriftlich nachgezogen werden,
damit keine Feature-Wünsche verloren gehen.

- [ ] **G – nächstes Backlog-Paket: Inhalt definieren und starten.**
- [ ] **D – Inhalt definieren und starten.**
- [ ] **E – Inhalt definieren und starten.**
- [ ] **A – Restpunkte abschließen (siehe P3).**
- [ ] **C – Inhalt definieren und starten.**
- [ ] **F – Inhalt definieren und starten.**
- [ ] **H – Inhalt definieren und starten.**

Für jedes Paket beim Start ergänzen:

- [ ] Ziel und Nutzen.
- [ ] Betroffene Systeme/Dateien.
- [ ] Datenmodell/JSON-Änderungen.
- [ ] Save-/Load-Auswirkung.
- [ ] Tests.
- [ ] Performance-Auswirkung.
- [ ] UI-/Visualisierung.
- [ ] Akzeptanzkriterien.

## Historisch P5 – UI, UX, Persistenz & Dokumentation

### Erledigt

- [x] Rechte Seitenleiste mit Minimap.
- [x] Tabs `Welt / Politik / Orte / Wirtschaft / Hilfe`.
- [x] Aufklappbare Bereiche, Hover-Inspector.
- [x] Siedlungs- und Gebäude-Details.
- [x] Save/Load, Keyframes, Rückspulen.
- [x] Headless-Test-Suite.
- [x] README und Roadmap unter `docs/`.
- [x] Ereignis-Chronik im Hilfe-Tab.
- [ ] Bewohner verfolgen und Ereignis-Details/Filter.
- [ ] Karawanen-/Embargo-Erklärung im UI ausbauen.

### Offen

- [ ] Save-Migration und Versionsschema für zukünftige Änderungen.
- [ ] Datenkatalog-Validierung mit klaren Fehlermeldungen.
- [ ] Modding-/Datenformat-Dokumentation für Fraktionen/Spezies/Traits.
- [ ] UI-Hilfe an aktuelle Systeme angleichen.
- [ ] Balance-/Bedienbarkeitsdurchlauf bei 1000 Bewohnern.
- [ ] Optional: Tutorial-/Einsteigerhinweise.
- [ ] Optional: Audio-/Feedback-Ebene, falls später gewünscht.
- [ ] Performance-Hinweise im Debug-Overlay (Frame-Zeit, Chunk-Bakes, Sim-Zeit).

## Historisch P6 – Langfristige Vision

- [ ] 1–2 Kontinente mit Häfen und Seefahrt.
- [ ] Schiffe, Seekarten, maritime Handelsrouten.
- [ ] Tiefere Wirtschaftsketten und physische Warenströme.
- [ ] Tiefere Politik und geskriptete Fraktions-KI.
- [ ] Weitere Spezies, Kulturen und Fraktionspakete.
- [ ] Bildung, Kultur, Religion, Krankheit, Handwerk und soziale Netzwerke
      (sofern im Backlog bestätigt).
- [ ] Weltweite Simulation unabhängig von der Kamera beschleunigen; ein
      abweichender globaler Simulationsmodus wäre gesondert zu entscheiden.
- [ ] Modding-/Plugin-Export und langfristige Save-Kompatibilität.

## Definition of Done für Roadmap-Punkte

Ein Punkt gilt nur als erledigt, wenn seine kartenbezogenen Akzeptanzkriterien
erfüllt und die passenden Tests tatsächlich ausgeführt sind. Relevante
Auswirkungen auf Determinismus, Save/Load, UI und Performance sind nachzuweisen;
bei Performanceänderungen gehört ein vergleichbarer Benchmark dazu. Ergebnisse,
bekannte Grenzen und betroffene Dokumentation werden aktualisiert. Nicht jede
reine Dokumentationsänderung benötigt einen Spiel-Smoke-Test.
