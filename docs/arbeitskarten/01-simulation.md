# WW-01 – Ereigniszeiten, Reisen und Determinismus

**Priorität:** P0 · **Status:** in Bearbeitung · **Voraussetzungen:** keine.
WW-02 und WW-04 nutzen die hier entstehenden Vergleichstests.
Letzte Aktualisierung: 2026-11-06.

## Ziel und aktuelle Hinweise

Bewohner, Tiere und Karawanen simulieren weltweit, unabhängig von der Kamera.
Bei gleichem Ausgangszustand, Seed, Simulationsversion/-konfiguration und
gleichen Eingaben zu gleichen Simulationszeitpunkten soll bei gleicher
Simulationszeit derselbe relevante Weltzustand entstehen. Kamera, Zoom,
Frame-Aufteilung und Geschwindigkeit zählen nicht als Welteingabe.

Zuletzt geprüft: `performance_mode` verwendet je nach Geschwindigkeit 10–19
oder 100–199 simulierte Sekunden Mindestabstand. Ein nachgewiesener Fall
verspäteter Ankunftsplanung wurde behoben; tatsächliche Verarbeitung und
Folgeentscheidungen sind weiter zu prüfen. `PHASE_SPREAD_SECONDS = 1`
verteilt nichts.
Beim ersten `step()` kann die Systeminitialisierung vom ersten Fortschritt
abhängen. Andere Akteure können bei Events anhand ihrer zuletzt
synchronisierten statt ihrer aktuellen zeitbasierten Position abgefragt
werden. Letztere Risiken mit Tests belegen, nicht als reproduzierte Fehler
ausgeben. Code erneut prüfen.

## Aufgaben

- [ ] Für [WW-13](13-kernmigration.md) den Bestand an direkten
      Positionslesern bei Bewohnern, Tieren, Gefahr und Kampf prüfen.
      Begegnungen bewegter Akteure bei feinen/groben Advances und zum
      tatsächlichen Ereigniszeitpunkt vergleichen; pauschale Synchronisierung
      erst nach vollständiger Absicherung der Leser reduzieren.
- [ ] Gleichzeitige Hunger-, Ankunfts-, Gefahr-, Job-, Gebäude- und
      Wegereignisse nach explizit freigegebener Reihenfolge testen. Alte
      `(time, seq)`-Semantik und globale RNG-Nutzung bei reinem Refactoring
      erhalten; absichtliche Änderungen als neue Version getrennt prüfen.
- [ ] Externe Änderungen sofort zum Eingriffszeitpunkt zustellen und
      Arbeitsreste zuvor korrekt abrechnen. Bewegliche Gefahr muss auch den
      Eintritt in Reichweite erkennen; `force_reevaluate` oder seltenes
      Polling allein ist kein Nachweis eines rechtzeitigen Wake-ups.
- [x] Vorhandene Event-, Scheduler- und Bewegungstests sichten; einen kleinen
      Event-Modus-Testaufbau mit identischem Anfangszustand schaffen.
- [x] Im kleinen Szenario `advance_to(200)` mit 200 Einzelschritten
      vergleichen: gleicher Seed und Snapshot bei Tick 200.
- [x] Initialisierung über den tatsächlichen Demo-Einstieg `step(real_delta)`
      bei unterschiedlichen ersten Framegrößen vergleichen: Uhr,
      Start-Events, RNG, Reihenfolge und initiale Akteure. Der vorhandene
      `advance_to`-Test belegt diesen Einstieg nicht.
- [x] Einen Bewohner auf kurzem Pfad mit Speed-1- und Speed-3-Konfiguration
      vergleichen: Im Test ohne `force_reevaluate` wird die Ankunft für beide
      Geschwindigkeiten auf `path_end_time` geplant. Der Test deckt den
      reproduzierten Mindestintervall-Fall ab.
- [ ] Längeren Pfad inklusive tatsächlicher Ankunftsverarbeitung,
      Folgeentscheidungen und Ereignisreihenfolge über den Scheduler prüfen.
- [x] Hunger-, Phasen- und `force_reevaluate`-Zeiten geprüft: Hunger und Phase bleiben exakt, `force_reevaluate` nutzt bewusst das globale Performance-Intervall. Energie- und Planner-Gleichzeitigkeit bleiben offen.
- [ ] Zwei interagierende bewegte Akteure und Tiere bei feinen/groben
      Fortschrittsbatches vergleichen; Positionsabfragen zum tatsächlichen
      Ereigniszeitpunkt nachvollziehen.
- [ ] Start und Durchqueren des Sichtfelds für Bewohner und Tiere prüfen:
      Kamera fest, Kamera an anderer Stelle und Kamerasprung; auch ohne
      Sichtbarkeit starten, bewegen und ankommen lassen.
- [ ] Karawanenabzug, aktive Reise, Ankunft und Warenübergabe mit genauer
      Warenbilanz prüfen; keine Duplikation oder stiller Verlust.
- [x] Den reproduzierten Fall „Ankunft wird durch Mindestintervall verzögert“
      angepasst: Im getesteten Pfad nutzt `arrival` wieder `being.path_end_time`.
      Andere Pfade einschließlich `force_reevaluate` bleiben zu prüfen.
- [ ] Event-Batching darf Zeitpunkt, Reihenfolge und Zufallsnutzung nicht
      still ändern; nächster Test mit mehreren Akteuren.
- [ ] Vergleich auf normale Geschwindigkeiten, verschiedene Batchgrößen,
      längere Zeiträume und mehrere Seeds ausweiten; Kamerazustand,
      Darstellungszustand und gewählte Geschwindigkeit separat behandeln.
- [ ] Die Korrektheitsverträge auch bei den skalierten Lastprofilen aus WW-11
      stichprobenartig prüfen; zusätzliche Bewohner dürfen nicht zu still
      ausgelassenen Ereignissen oder kameraabhängiger Simulation führen.

## Abnahme

- [x] Neue Tests laufen im Event-Modus der Demo; sie adressieren den
      abweichenden Ankunftszeitpunkt direkt.
- [x] Gleiche kontrollierte Eingaben mit unterschiedlicher Batch-Aufteilung
      ergeben bei Tick 200 denselben Snapshot.
- [ ] Ankünfte und relevante Folgewirkungen über den echten Scheduler und
      Folgeentscheidungen nachweisen; kurze Wege unter dem bisherigen
      Mindestintervall sind durch den neuen Scheduling-Test abgedeckt.
- [x] Vorhandene Tests sind ausgeführt: 407 Checks grün.
- [ ] Verbleibende Unterschiede und Performancefolgen sind vollständig
      dokumentiert; fünf Jahre bleiben WW-05 vorbehalten.

**Relevante Stellen:** `core/world_sim.gd`, `core/sim/event_scheduler.gd`,
`core/agents/being_system.gd`, `being.gd`, `animal_system.gd`,
`core/economy/caravan_system.gd`, `render/world_view.gd`, `tests/test_runner.gd`.

## Fortschritt

- 2026-11-06: Planung erstellt; aktuelle Hinweise beruhen auf Codeanalyse.
- 2026-11-06: Reproduktion und Fix des Ankunftsfehlers.
  - Neuer Test `_test_event_arrival_not_delayed_by_interval` plant einen
    Pfad mit `path_end_time = now + 60` bei gesetztem `performance_mode`.
  - Vor dem Fix: Speed 1 bestand, Speed 3 plante die Ankunft verspätet
    (globale Mindestintervalle 100/10).
  - Fix in `_schedule_next`: Im getesteten Pfad nutzt die Ankunft
    `being.path_end_time`; das globale Intervall wird in der anschließenden
    Prioritätsprüfung nur für nachrangige Re-Evaluierungen angewandt
    (`best_priority >= 3`). Der frühere `force_reevaluate`-Zweig ist separat
    zu prüfen.
  - Ergebnis: Speed 1 und Speed 3 planen die Ankunft am selben Tick.
- 2026-11-06: Neuer Batch-Test
  `_test_event_batch_independence`; ein großer Fortschritt und 200
  Einzelschritte ergeben denselben Snapshot bei Tick 200.
- 2026-11-06: Neuer Demo-Step-Test
  `_test_demo_step_batch_sizes`; `step(1.0)` vs. 20×`step(0.05)`.
  Reproduziert: `on_start()` wurde beim ersten großen Frame erst nach dem
  Clock-Advance ausgeführt. Fix: `WWWorldSim.ensure_started()` wird vor dem
  ersten eventgetriebenen Clock-Advance aufgerufen; `advance_to()` nutzt
  denselben Pfad. Test grün.
- 2026-11-06: Testlauf
  `godot --headless --path ... res://tests/test_runner.tscn`:
  **407 Checks grün**.
- 2026-11-06: Benchmark nach dem Fix (kurzer Lauf, Mega-Welt):
  - Speed 1: ca. 57–58 FPS, p50 16,7 ms.
  - Speed 3: p50 ca. 19 ms, aber p95 ca. 137 ms und ca. 74 Scheduler-Events
    pro Frame. Die Engine-FPS-Anzeige ist wegen der Bursts nicht aussagekräftig;
    der kurze Lauf dient nur als Vorher/Nachher-Hinweis.
  - Der exakte Ankunftszeitpunkt erhöht die Eventlast; Event-Batching ist
    Aufgabe von WW-04.
- Offen: Energie-/Planner-Gleichzeitigkeit, tatsächliche Ankunfts-Folgeentscheidungen, Sichtfeld-Durchquerung, Karawanenwarenbilanz, Save/Load mitten auf der Reise und belastbare Performancemessung.
- 2026-11-06: Test für tatsächliche Ankunftsverarbeitung ergänzt: Eine geplante Ankunft wird über `advance_to` verarbeitet; der Bewohner steht am Pfadziel. 407 Checks grün.
- 2026-11-06: Neue Tests für kritische Eventzeiten: Hunger bleibt bei Speed 3 exakt, Phasenwechsel exakt, `force_reevaluate` nutzt weiterhin bewusst das globale Performance-Intervall. 407 Checks grün.

- 2026-11-06: Direktweg-Diagonalprüfung erweitert: blockiertes Feld auf der
  Diagonale, blockierte seitliche Nachbarn bei freien Start-/Zielen sowie
  freie Diagonale. Pfad-/Being-Save-Roundtrip bleibt getestet. 407 Checks grün.
- 2026-11-06: Navigation und Cache abgesichert: Zusammenhangskomponenten
  entsprechen der A*-Diagonalsemantik (auch bei einem blockierten
  Seitenfeld); Öffnen/Schließen von Wegen, Gebäudeänderungen,
  Wiederanfrage negativer Pfade und Routen-Cache-Invalidierung getestet.
  Offscreen-Save/Load mitten auf einer Reise getestet. 407 Checks grün.
- 2026-11-06: Unerreichbare Arbeitswege diagnostiziert; Weltgenerierungs-
  Pruning erfasst nur Häuser. Keine Aktivitätsbezeichnung als
  Produktionsnachweis: 10k produziert 5.178 Einheiten separat gezählt.
- 2026-11-06: Weltgenerierungs-Reparatur, erreichbare Arbeitsplatz-
  Platzierung, feste-Seed-Validierung, Ressourcenindex und Slaughter-Fix.
  Tests: 407 grün. Korrigiertes 10k: Build 17,2 s, Warm-up 10,7 s,
  Messlauf 2,72 s; 1k: 17,4/4,0/0,71 s. Restrisiko 2 bzw. 34 unerreichbare
  Ziele.
- 2026-11-06: Regulärer 30-s-Pilot (10k, Speed 3) headless und grafisch
  gemessen; 2.154/2.160 Ticks, 6 Ticks Rückstand, p50/p95/p99 16/16/19 ms,
  Maximum 143 ms. M2/M3 weiterhin offen. Aktuelle Testzahl: 420.
- 2026-11-06: Finaler Stand: grafischer 30-s-Pilot 2.154/2.160 Ticks,
  6 Ticks Rückstand, p50/p95/p99 16/16/25 ms, Maximum 149 ms.
  420 Tests grün. Restrisiko 2/1k und 34/10k unerreichbar.
- 2026-11-06: Gebäudeeingang-Validierung bei der Hauszuweisung; keine
  isolierten Fallback-Eingänge. 1k/10k: 0 unerreichbare Ziele. 422 Tests.
- 2026-11-06: Produktionsprofil-Probe: genug Wohnraum und Tiere, aber
  Arbeitsplatzerreichbarkeit unzureichend. Keine versteckte Jobfilterung;
  M2 nicht gestartet. 422 Tests grün.
- 2026-11-06: Produktionsprofil: 15.168 Wohnkapazität, 10.480 Jobslots,
  300 Tiere, 0 Obdachlose, 0 abgelehnte Jobs. M2-Warm-up blockiert mit
  3,3 Mio. Events/560 s und 0 Ticks; keine M2-Abnahme.
- 2026-11-06: Produktionsprofil erfüllt 10k/Jobs/Tiere, M2-Zeitgate verfehlt
  (96,99 %). Kein M2-/M3-Nachweis; 422 Tests grün.
- 2026-11-06: Allgemeine Event-Subscription im WorldSim; 422 Tests grün.
  M2-5-Minuten weiterhin 97,39 %, Gate verfehlt; keine drei Läufe.
### 2026-11-07 - WW-01/P0-Audit

- Langpfadtest ergänzt: Ankunft exakt bei path_end_time, Being-Event,
  Folgeevent und gleiche Folgezeit bei Ein-Tick-Batches. 433 Tests grün.
- Tote Tiere: Wander-/Ankunftsevents prüfen live; Tests belegen keine
  Bewegung, keine Folgeevents, keinen RNG-Verbrauch und Lifecycle-Bereinigung.
- M2-Messvertrag um Delta-Clamping, letzten Step-Zeitpunkt, fällige Events
  und pausierte Zeit erweitert. Kein M2-Nachweis.
- on_advance isoliert: 19,2 s in 30 s, fast vollständig Being-System.
  In-place-Need-Update und Binärsuche in get_position_at eingebaut;
  statische Frame-Synchronisierung getestet, aber wegen Semantik nicht
  als alleinige Lösung verwendet. M2-Gate weiterhin verfehlt.
- Nächster Schritt: tatsächliche sync_needs/on_advance-Kosten ohne
  Zustandsverlust reduzieren oder Event-/Bedürfnismodell datenorientiert
  bündeln; keine Hard-Coded-M2-Ausnahmen.