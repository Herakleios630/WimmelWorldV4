# WW-03 – Benchmark und Beobachtbarkeit

**Priorität:** P0 · **Status:** offen · **Voraussetzungen:** keine.

## Ziel

Kosten und Engpässe reproduzierbar messen, ohne eine Ursache aus FPS allein
abzuleiten. Benchmark-Instrumentierung darf die Simulation nicht verändern und
muss für normale Nutzung abschaltbar sein. Mess-Overhead separat einschätzen.
Das 10.000er-Ziel aus [WW-11](11-skalierung.md) wird jetzt mit Priorität
vorbereitet; ein einfacher erster belastbarer Lauf ist wichtiger als auf eine
vollständig ausgebaute Profiling-Suite zu warten.

## Aufgaben

- [ ] Für [WW-13](13-kernmigration.md) das definierte Betriebskonto-Gate
      zählen: Being- und Betriebsevents einschließlich ungültierter Einträge,
      identische Akteure und Messgrenzen, mindestens drei gepaarte Läufe.
      Echter Produktions- und Konkurrenzzustand sowie Lohn-/Warenbilanz
      gehören zum Ergebnis; die 50-%-Eventreduktion allein belegt kein M2/M3.
- [ ] Kalte Aufbau-/Restore-Kosten separat von einem identisch aufgewärmten
      Fenster messen; den synchronisierten Hunger-/Ankunftsfall und die
      langlaufende Produktionswelt zusätzlich betrachten. Instrumentierte
      und uninstrumentierte Ergebnisse nicht vermischen.
- [ ] Bestehenden Kurzbenchmark dokumentieren und erhalten; für belastbare
      Vergleiche pro Szenario eigene Aufwärm- und Messphase ergänzen.
- [ ] Standardprofil definieren: fester Seed, Weltgröße und Akteurzahlen,
      Hardware/Renderer, Auflösung, Kameraposition/-zoom, Speed, Warm-up,
      Messdauer, Samplezahl und Wiederholungen.
- [ ] Als erste reproduzierbare Arbeitsbasis pro Szenario mindestens 5 Sekunden
      Warm-up, 30 Sekunden Messung und drei Läufe vorsehen. Bei praktischen
      Einschränkungen Abweichung und Grund angeben; keine Behauptung, diese
      Stichprobe beweise alle Worst Cases.
- [ ] Speed 1 und 3 jeweils fern/nah sowie Kamerafahrt und Kamerasprung messen;
      Speed 6/9 separat als aktuellen Makromodus ausweisen.
- [ ] Zeiten für p50/p95/p99, Mittelwert, Maximum und Samplezahl sowie
      Build-Zeit und Speicher ausgeben. Momentane FPS von durchschnittlicher
      Framezeit unterscheiden.
- [ ] Scheduler-Events pro Frame und pro simuliertem Zeitintervall, Maximum,
      gleichzeitig fällige Events, Typ/Grund, veraltete Events und Handler-Zeit
      erfassen. Phasenwechsel, Tageswechsel, Starts und Ankünfte gezielt
      auslösen bzw. in eigenen Szenarien beobachten.
- [ ] Pathfinder/RoadGraph-Aufrufe, Dauer, Cache-Hits/Misses und
      Invalidierungsgründe erfassen; teure lokale Suchläufe zählen.
- [ ] Simulations-, Render-/GPU-, UI-, Minimap-, Chunk-Bake- und Snapshotkosten
      soweit mit geeigneten Tools isolierbar messen; nicht messbare Anteile
      explizit offenlassen.
- [ ] Uhrfortschritt gegenüber realer Zeit und durch Delta-Clamping verlorene
      Zeit bei Hängern erfassen; Online-Echtzeit nicht aus FPS allein ableiten.
- [ ] Stufenweise Lastprofile für 1.000, 2.500, 5.000 und 10.000 Bewohner
      erstellen; 20.000+ ist ein optionaler Stressversuch. Tiere, Karawanen,
      Kämpfe, Phasenwechsel, Chunk-Streaming und Weltwechsel nicht durch
      untätige Dummy-Objekte ersetzen. Reale Einwohnerzahlen, Lebenszustand,
      Tätigkeiten, Wohn-/Jobkapazität und laufende Ereignisse ausweisen.
- [ ] Zwei Skalierungstypen getrennt ausweisen: gleiche Karte mit höherer Dichte
      sowie bei Bedarf größere Karten mit möglichst vergleichbarer Dichte.
      Eine Produktionswelt mit ausreichendem Wohnraum von einem künstlichen
      technischen Stresstest unterscheiden; kein Ergebnis als allgemeinen
      10.000er-Nachweis verkaufen.
- [ ] Zu den 30-Sekunden-Messungen für das 10.000er-Ziel ein separates
      mindestens fünfminütiges Speed-3-Dauerprofil nach Warm-up ausführen.
      Simulierten Zeitfortschritt, Events, eventuellen Rückstand, durch
      Delta-Clamping verlorene Realzeit und tatsächliche lebende Bevölkerung
      während des gesamten Messfensters erfassen.

## Abnahme

- [ ] Messbericht enthält Rohbedingungen und die Kennzahlen aller geforderten
      Speed-1/3-Nah-/Fern-Szenarien, bei verfügbaren Grafiktreibern.
- [ ] Ereignisarten und maximale Bursts sowie mindestens verfügbare CPU- und
      Pfadkosten sind nachvollziehbar; nicht isolierte GPU-Zeit ist nicht
      geraten.
- [ ] Wiederholungen und Instrumentierungs-Overhead sind dokumentiert; das
      Profil ist für Vorher/Nachher-Vergleiche nutzbar.
- [ ] Für jede erreichte Bevölkerungsstufe sind individuelle Akteure,
      repräsentative Aktivität, Zeitfortschritt und tatsächliche
      Simulationslast belegt; fehlende Stufen bleiben offen.
- [ ] Bisheriger Benchmark-Stand in README/Roadmap aktualisiert, ohne kurze
      Momentaufnahmen als dauerhafte Garantie auszugeben.

## Befund zum ruhigen Stable-Work-Fenster (2026-11-07)

Die Rohprotokolle `tests/calm_work_off.log` und `tests/calm_work_on.log`
zeigen im profilierten 60-Tick-Fenster ohne Warm-up je 4.478 Ereignisse.
Aus/an: 4,036/4,077 s Gesamtzeit; der erste Step bei Tick 43.801 benötigt
3,523/3,550 s mit je 74 Events. Im Aus-Lauf entfallen auf zwei
Arrival-Handler zusammen 3,512 s. Die restlichen 59 Steps beanspruchen
zusammen rund 0,513/0,527 s. Eine einzelne Messung belegt keinen Gewinn.

Der Benchmark leert vor dem Fenster Caches; ein beim ersten Pfadzugriff
nachgeholter Aufbau der Zusammenhangskomponenten ist eine plausible, nicht
nachgewiesene Erklärung. Der Step-Zähler `path_calls=0` erfasst den direkten
Aufruf der Zufallszielsuche nicht und widerlegt die Hypothese daher nicht.
Kaltstartkosten nicht aus dem Bericht löschen; mit gleicher Warm-up- und
Cachepolitik zusätzlich separat messen. Kurzfenster sind kein M2-/M3-Beleg.

## Fortschritt

- 2026-11-07: Gemeldeter M2-Produktionsstand: 10.000 Bewohner, 15.168
  Wohnkapazität, 10.480 Jobslots, 300 Tiere zu Beginn, keine Obdachlosen oder
  abgelehnten Jobs. Fünf Minuten ergaben in zwei Läufen 21.038/21.601 (97,39 %)
  und 20.905/21.602 (96,77 %) Ticks; Gate verfehlt, drei Läufe fehlen. Step
  p50 ca. 38–42 ms, p99 ca. 71–106 ms. Dies sind Implementierergebnisse aus
  einem Nutzerbericht, hier nicht unabhängig erneut ausgeführt.
- 2026-11-07: Eigener headless 30-s-Pilot mit `m2_production.tscn`,
  `WW_M2_DURATION=30`, Standard-Warm-up 60 Ticks: 10.000 Bewohner,
  300 Tiere zu Beginn; 2.159/2.161 erwartete Ticks (99,91 %), 160.987 Events,
  maximal 1.355 Events je `advance`, Step p50/p95/p99 32,98/50,25/130,50 ms.
  Das ist kein M2-Lauf: nur 30 s, headless und kein grafischer FPS-Nachweis.
  Während dieses Laufs wurden mindestens 114 lebende Tiere beobachtet,
  obwohl 300 zu Beginn vorhanden waren; Tiersterben und ausstehende Aktionen
  sind ein eigener Korrektheits-/Lastprüfpunkt. Die Messung umfasst nicht drei
  Wiederholungen und ist keine dauerhafte Leistungsaussage.
- M2-Zeitmessung weiter präzisieren: Delta-Clamping, Zeit des letzten Steps,
  tatsächlich fällige Events und verlorene Realzeit getrennt ausweisen.
  Pfad-/Being-Zähler vor dem Messfenster zurücksetzen oder Warm-up-Anteile
  ausdrücklich separat melden. Mindestpopulation und Mindesttierzahl über
  das gesamte Fenster nachweisen, nicht nur stichprobenartig.

- 2026-11-06: Ein kurzer Lauf als Ausgangswert dokumentiert.
- 2026-11-06: `WorldSim.last_processed` und `events_per_frame` im Benchmark
  ergänzt. Nach dem WW-01-Ankunftsfix: Speed 1 ca. 57–58 FPS; Speed 3 p50
  ca. 19 ms, p95 ca. 137 ms, ca. 74 Events/Frame. Die kurzen Messfenster
  belegen noch keine dauerhafte Rate; Warm-up/30-s-Messung und getrennte
  CPU-/GPU-/UI-Anteile bleiben offen.
- Tests: 407 Checks grün. Erweiterte Eventarten-, Burst- und Pfadkosten-
  Instrumentierung bleibt offen.

- 2026-11-06: Skalierungsbenchmark `tests/scaling_benchmark.tscn` für
  1.000/2.500/5.000/10.000 Bewohner angelegt. Technischer Dichtestress:
  Wohn-/Jobkapazität künstlich erhöht, echte Demo-Bewohner und Tiere.
  10.000: 10.000 lebend, 10.000 beschäftigt, 60 obdachlos, 300 Tiere,
  Build 19,95 s, 300 Ticks in 12,70 s. Nur ein Lauf, kein Warm-up, keine
  fünfminütige oder grafische Messung; WW-11 M2/M3 bleiben offen.
- 2026-11-06: Skalierungsbenchmark nach dem WW-01-Startfix wiederholt:
  1.000/2.500/5.000/10.000 mit echten Demo-Bewohnern; 10.000 lebend, 300 Tiere,
  60 obdachlos, Build ca. 21 s, 300 Ticks ca. 14,0 s. Nur ein kurzer Lauf,
  kein Warm-up, keine Grafik-/Langzeitmessung; WW-11 M2/M3 bleiben offen.
- 2026-11-06: Skalierungsbenchmark wählbar über WW_SCALE_POP; optionaler
  WW_SCALE_WARMUP. Ein 10.000er-Lauf mit 60 Sim-Sekunden Warm-up brach das
  300-s-Zeitfenster ohne Ergebnis ab. Das ist ein offener Laufzeit-/Eventlast-
  Blocker, kein erreichter M2-Nachweis.
- 2026-11-06: Phasenprofil 10.000: Build 10,06 s; Spawn 0,24 s; Assign
  0,21 s; Warm-up 60 Ticks 50,68 s (17.861 Events, 10.301 Pfadaufrufe,
  48,49 s Pfadzeit); Messlauf 300 Ticks 215,70 s (20.177 Events). Startposition
  auf Wohnung reduziert den Warm-up gegenüber 191,38 s, löst aber die
  weltweite Last nicht. Kein M2/M3-Nachweis.
- 2026-11-06: JPS-Option getestet und wegen Timeout verworfen; Pfadcache-Limit
  16.384. 1.000er-Nachmessung: Warm-up 10,6 s, Messlauf 30,8 s, 1.267
  Pfadaufrufe, 145 Hits, 10,2 s Pfadzeit. Kein M2/M3-Nachweis.
- 2026-11-06: Lokale A*-Gitter ohne belastbaren Gewinn verworfen. Die
  10k-Phasenmessung bleibt: Warm-up 50,7 s, 300 Ticks 215,7 s.
  Pathfinding/Eventlast bleibt der Blocker.
- 2026-11-06: 1.000er-Pathfindingprofil: 1.267 Aufrufe, 10,5 s Pfadzeit,
  145 Cache-Hits, 75 direkte Kurzwege; lokale Gitter negativ. 10k-Warm-up
  50,7 s; M2/M3 offen.
- 2026-11-06: Instrumentierung nach Zweck: Start:wander 1.007 Aufrufe,
  144 Cache-Hits, 792 Misses, 71 Direktwege; Cache-Invalidierungen 6.
  Der Messlauf hat 3.448 Events. Ein 1.000er-Vergleich um 15:00 zeigte
  dieselbe Pathfinding-Last; ein separater Produktions-/M2-Lauf fehlt.
  Direktwege: blockierte Diagonale und teures Gelände werden korrekt
  abgelehnt; Fallback bleibt begehbar. 407 Tests grün.
- 2026-11-06: Getrennte Nachmessung 1.000: Warm-up ca. 10,2 s, Messlauf
  300 Ticks ca. 29,0 s. Messlauf: 4.101 Pfadaufrufe, 23,7 s Pfadzeit,
  49 Cache-Hits, 84 Direktwege; Kontexte: unknown 3.695, reevaluate:work 389,
  reevaluate:haul 17; 7 Cache-Invalidierungen. Die Being-Eventzeit lag bei
  28,1 s. Ein Vergleich um 15:00 zeigte keine Entlastung. M2/M3 offen.
- 2026-11-06: Vergleichslauf 1.000 bei 15:00: Warm-up 10,6 s, Messlauf
  30,5 s, keine Entlastung. Nur ein zusätzlicher technischer Vergleich.
### 2026-11-06 - Aufrufer-Aufschlüsselung, Tiere und Konnektivität

- 1k-Warm-up/300-Tick vor der Konnektivitätsprüfung: 10,6 s / 30,7 s;
  Tiere allein 3.690 von 4.101 Pfadaufrufen, aber nur ca. 0,05 s Pfadzeit.
- Tiere nutzen jetzt kurze freie Direktwege (ind_clear_path) statt A*.
  1k-Messlauf danach: 23,4 s.
- 10k-Messlauf danach: 219,0 s; **3.734 Arbeitspfadaufrufe, 3.106 Misses,
  206,3 s Pfadzeit, alle mit leerem Pfad**. Die Misses durchsuchten die
  gesamte Karte, obwohl Start und Ziel nicht verbunden waren.
- Neue 8-Nachbar-Konnektivitätskomponenten (diagonal nur bei freien
  Seitenfeldern) lehnen getrennte Start-/Zielkomponenten vor A* ab.
- **1k:** Warm-up 3,1 s, Messlauf 4,9 s; 6.904 Pfadaufrufe, 52 ms Pfadzeit,
  6.499 Direktwege; Arbeitskontext 392 Aufrufe, 144 Hits, 248 Misses, 7 ms.
- **10k:** Warm-up 6,8 s, Messlauf 10,0 s; Build 9,9 s, Spawn 0,23 s,
  Assign 0,20 s. 10.579 Pfadaufrufe, 121 ms Pfadzeit, 6.811 Direktwege;
  Arbeitskontext 3.734 Aufrufe, 628 Hits, 3.106 Misses, 67 ms.
  Tierkontexte zusammen ca. 52 ms. Path-Cache-Leerungen: 32;
  Route-Cache-Leerungen: 0.
- Kontexte bleiben nach Aufrufer/Zweck getrennt; unknown trat in den
  letzten 1k/10k-Läufen nicht mehr auf. RoadGraph-Aufrufe werden als
  oad_graph:route bzw. caravan:route geführt.
- 60 Obdachlose im technischen 10k-Profil bleiben offen; M2/M3 bleiben offen.
- 2026-11-06: Abschlussmessung nach Konnektivitäts- und Tier-Optimierung:
  1k Warm-up 3,07 s / 300 Ticks 4,87 s; 10k Warm-up 6,77 s / 300 Ticks
  9,96 s. 10k: Build 9,91 s, Spawn 0,23 s, Assign 0,20 s, 10.579
  Pfadaufrufe, 121 ms Pfadzeit, 6.811 Direktwege, 32 Pfad-Cache-Leerungen,
  0 Route-Cache-Leerungen. 60 Obdachlose und M2/M3 bleiben offen.
### 2026-11-06 - Korrektheitsdiagnose 10k

- **1.839 verschiedene Bewohner** und **30 verschiedene Arbeitsplätze** hatten
  im 300-Tick-Messlauf mindestens einen fehlgeschlagenen Arbeitsweg.
- Alle 3.734 fehlgeschlagenen Suchen hatten **verschiedene
  Zusammenhangskomponenten**; keine lag im selben Component und keine hatte
  ein nicht begehbares Ziel. Start und Ziel waren jeweils begehbar.
- 3.344 Versuche lagen in derselben Siedlung, 390 in einer anderen.
- Beispiel: Bewohner 1900, Start (181,455), Ziel (186,453) am
  Hunter-Lodge-Eingang, Komponenten 2 -> 50, gleiche Siedlung 4, beide
  Ziele begehbar. Bewohner 2000: (200,558) -> (188,556), 2 -> 61,
  Siedlung 6.
- Ursache ist die **Weltgenerierung**: _prune_unreachable_buildings
  entfernt nur unerreichbare Häuser; Arbeitsplätze in isolierten
  Komponenten bleiben erhalten. _find_site_near prüft nur die freie
  Baufläche, nicht die Erreichbarkeit des Eingangs.
- Ein Versuch, unerreichbare Jobs bei der Zuweisung herauszufiltern, wurde
  verworfen: 1.543 Beschäftigte wurden zu Wanderern/Bettlern, 53.152
  Being-Events und 16,4 s Messlauf. Das verdeckt den Fehler und verändert
  den Dichtestress. Der technische 10k-Lauf bleibt unverändert.
- Nächster Korrekturschritt: isolierte Arbeitsplätze nach der Generierung
  pruning/relokalisieren und einen Test ergänzen, der alle Arbeitsplatz-
  Eingänge gegen die Siedlungskomponente prüft.

### Aktivität und Produktion, 10k-Messlauf

- beschäftigt: 10.000
- Aktivität work: 9.987, davon 1.839 mit mindestens einem
  unerreichbaren Arbeitsziel
- am Arbeitsplatz angekommen: 7.931
- auf dem Weg: 192
- unerreichbare Ziele: 1.839 Bewohner / 30 Arbeitsplätze
- tatsächlich produzierte Einheiten: 5.178 in 567 Produktionsbatches
- 60 obdachlos

ctivity=work ist ausdrücklich **kein** Produktionsnachweis; die
Produktionszahl wird separat gezählt.

### Gemischtes Probe-Profil

- 1k, bereinigte Ziele (WW_SCALE_REACHABLE_ONLY=1): 187 unerreichbare
  Jobs vor dem Lauf entfernt; danach 821 beschäftigt, 812 Aktivität
  work, 812 am Arbeitsplatz, 0 unerreichbar, 5.040 Einheiten produziert.
- 08:00 und 15:00 zeigen dasselbe Arbeitsbild; 22:00: 1.008 drinnen,
  0 Arbeit, 0 Produktion. Das ist ein technisches Probe-Profil, keine
  Produktionswelt.
### 2026-11-06 - Korrigierte Welt und Settle-Optimierung

- Weltgenerierung: Arbeitsplätze werden bei der Platzierung gegen die
  erreichbare Siedlungskomponente geprüft; nach allen Nodes werden Häuser und
  Arbeitsplätze deterministisch validiert, relokalisiert oder über zulässige
  Wandöffnungen angeschlossen. Feste Seeds 940/941/942: Erreichbarkeit,
  Gebäudetypen, Wohn-/Jobkapazitäten, keine Überlappung, deterministische
  Generierung.
- Historische 10k-Basis bleibt dokumentiert: 6,8 s Warm-up, 10,0 s Messlauf,
  1.839/30 unerreichbar, 5.178 produziert.
- Korrigiertes 10k vor Settle-Optimierung: Build 17,2 s, Warm-up 10,7 s,
  Messlauf 13,95 s; Settle 12,10 s; Ressourcenscan 6,79 s; Slaughter 4,88 s.
- Nach Ressourcenindex und Slaughter-Zählung: Messlauf **2,72 s**, Settle
  **1,00 s**, Ressourcenscan **0,16 s**, Slaughter **0,44 s**. Produktion
  unverändert 5.432 Einheiten / 629 Batches; unerreichbar 34/10.
- 1k korrigiert: Build 17,4 s, Warm-up 4,0 s, Messlauf **0,71 s**,
  Produktion 5.453 / 633, unerreichbar 2/2.
- Gemischtes bereinigtes Probe-Profil: 2 unerreichbare Jobs entfernt,
  1.006 beschäftigt, 993 Arbeit, 993 am Arbeitsplatz, 0 unerreichbar,
  5.453 Einheiten; 22:00 schlafen 1.008, 0 Arbeit/Produktion.
- **Restrisiko:** Die technisch überpackte Welt hat noch 2/1.000 bzw.
  34/10.000 unerreichbare Ziele. Das ist kein Produktionsprofil; eine
  zielgerichtete Restfall-Verbindung bleibt offen.
### 2026-11-06 - Regulärer 10k-Speed-3-Pilot

- Headless: 30,000 s real; 2.159/2.160 Sim-Ticks, Backlog 1 Tick,
  30.211 Events, max. 26 Events/Advance, 14.165 Iterationen;
  Step p50/p95/p99 1,67/4,01/5,30 ms, Maximum 32,5 ms.
- Grafisch (Nah-/Fernphasen): 30,004 s real; 2.154/2.160 Ticks, Backlog
  6 Ticks, 30.131 Events, 1.758 Frames; Frame p50/p95/p99
  **16/16/19 ms**, Maximum **143 ms**.
- Aktivität am Pilotende: 985 Arbeit, 5 unerreichbare Ziele,
  5.598 Einheiten. Kein M2-Nachweis; 5 Minuten und drei Läufe fehlen.
### 2026-11-06 - Abschlussmessung nach Gate-/Restfallkorrektur

- 10k: Build 24,1 s, Warm-up 13,0 s, Messlauf 2,87 s; 5.432 Einheiten,
  629 Batches, 34 unerreichbare Ziele.
- 1k: Build 23,7 s, Warm-up 6,0 s, Messlauf 1,05 s; 5.453 Einheiten,
  633 Batches, 2 unerreichbare Ziele.
- Grafischer Speed-3-Pilot: 2.154/2.160 Ticks, 6 Ticks Rückstand;
  p50/p95/p99 16/16/25 ms, Maximum 149 ms.
- M2 (5 Minuten, drei Läufe, Produktionswelt) bleibt offen.
- 2026-11-06: M2-Produktionsprobe: 23.808 Wohnkapazität und 10.980
  Jobslots, 489 Tiere, aber nur 2.056 erreichbare Beschäftigungen;
  11.861 abgelehnte Jobs. M2 bleibt blockiert, kein 5-Minuten-Lauf.
- 2026-11-06: M2-Produktionsprofil erfüllt Kapazität/Jobs/Tiere, aber
  Warm-up-Event-Sturm: 3,3 Mio. Events, 560 s, 0 Ticks. M2 blockiert.
- Technischer Korrekturstand: 0 unerreichbare Ziele in 1k/10k; 422 Tests.
- 2026-11-06: M2 5 Minuten: 20.951/21.601 Ticks (96,99 %), 650 Ticks
  Rückstand, 1.625.755 Events. Gate verfehlt, keine drei Läufe.
- 2026-11-07: Audit/Regressionen: 433 Tests. M2-Vertrag um Delta-Clamping,
  letzte Step-Zeit, fällige Events und pausierte Zeit erweitert; kein
  bestandener M2-Lauf. on_advance/Being-Sync bleiben Hauptkosten.
- 2026-11-07: 433 Tests. Neue Langpfad-/Folgeeventtests, tote Tier-Events,
  Delta-Clamping-, Due-Event- und Snapshot-Need-Messung. M2 nicht bestanden.
- 2026-11-07: Fensterprofil: 100 % bis 180 s; bei 209 s erster 571-ms-
  Being-Burst, danach bis 1,3 s; 27 Spikes >100 ms; 6,33 s Clamping;
  due=0. M2 21.144/21.600 (97,89 %), Gate verfehlt.
### 2026-11-07 - Spike-Ursache eingegrenzt

- 30-s-Fenster bis 180 s: 100 %, 0 Clamping, due=0.
- Ab ca. 209 s: erster Burst mit 2.103 eevaluate-Being-Events;
  danach bis ca. 6.000 Events/Step, verteilt über viele Bewohner-IDs.
- 27+ Steps >100 ms, 6,33-8,1 s Clamping; due_events=0.
- Keine Hinweise auf liegengebliebene Scheduler-Events. Der Burst ist eine
  synchronisierte Folge-Evaluierungswelle, die anschließend geclampte
  Realzeit verliert.
- on_advance separat 19 s/30 s; Lazy-Needs/Positions- und Snapshot-Sync
  sind umgesetzt und getestet. 433 Tests grün.
- Keine Eventzeitpunkt-Änderung ohne Entscheidung; M2/M3 offen.
### 2026-11-07 - Spike-Quellenanalyse

- 5-Minuten-Fenster: bis 180 s 100 %, danach synchronisierte
  eevaluate-Welle. Erster Burst 2.103 Events; danach bis 6.267.
- Die Events sind auf viele IDs verteilt; keine fälligen Scheduler-Events
  (due=0).
- Quellenzähler zeigten im Test other, weil mehrere
  _schedule_being_event-Aufrufstellen die Quelle noch nicht setzen.
  Eine belastbare Batch-Freigabe ist damit nicht erreicht.
- Batch-Prototyp wurde deshalb **nicht** implementiert; keine
  Zusammenlegung, Zeitverschiebung oder RNG-Änderung.
- on_advance bleibt separat; Lazy-Needs und Snapshot-Synchronisierung
  sind getestet. 433 Tests grün; M2/M3 offen.
### 2026-11-07 - Vollständige Source-Instrumentierung (reevaluate)

- Alle _schedule_being_event-Aufrufstellen setzen jetzt explizit
  source; Kategorien: on_start, phase, ast, esume, irth,
  orce, path, hunger, energy, wage, uild, ctivity,
  default. Fuer Debug werden zusaetzlich planned-Tick, geplante und
  verarbeitete Zaehler sowie Handler-usec je Quelle erfasst.
- Abschaltbar ueber BeingSystem.debug_trace_sources (M2:
  WW_M2_SOURCES=1); der Spike-Trace bleibt separat.
- 5-min-Profil, Seed 20261103, Warm-up 60 s, Speed 3:
  - ohne Source-Trace: 21.138/21.600 Ticks = 97,86 %
  - Source-Trace ohne Spike-Trace: 21.115/21.600 = 97,75 %
  - Source- und Spike-Trace: 21.082/21.600 = 97,60 %
- Erster Spike bei 209,17 s: 2.106 Events, davon 2.041 hunger,
  62 default, 1 path; Handler 521 ms eevaluate.
- Naechster Spike bei 209,76 s: 6.267 Events, davon 2.812 path,
  1.921 hunger, 1.480 default.
- Danach dominieren path-Arrivals (2.812-4.476 pro Spike) und
  default (ca. 550-1.572); hunger endet nach den ersten beiden
  Bursts.
- Plangezeiten: Hunger 43.921; Path 43.9xx; Default 44.0xx-44.2xx.
  Die Hunger-Synchronisation entsteht durch gleichen Startzustand
  (hunger=0) und gleiche Rate; viele Beings erreichen HUNGER_URGENT
  am selben Tick. Path-Arrivals sind ueberwiegend Folge der vorherigen
  Bewegung, nicht unabhaengige Ursache. Der Default-Zweig plant
  path-lose Beings fest auf 
ow+60 und wirkt als struktureller
  Synchronisierer fuer Folgewellen; beim ersten Spike sind nur 62
  Default-Events enthalten.
- Source-only-Overhead lag im Laufraufen (p95 8.079 vs. 8.222 us,
  p99 10.403 vs. 10.573 us); Spike-Trace kostet deutlich mehr
  (p95 10.760 us, p99 13.383 us). Kein Batch-Prototyp: die Handler
  mutieren individuellen Being-/Pfad-/Job-Zustand; gemeinsame
  zustandsneutrale Arbeit ist nicht belegt.
- Ursache der ersten Hunger-Welle: Start-Tick 28.800; bei hunger=0,
  HUNGER_URGENT=0.7 und 1/21600 pro Tick ist die Schwelle Tick
  43.920. Viele Beings erreichen sie am selben Tick; geplante Probe
  war 43.921. Das ist die direkte Ursache, nicht nur Korrelation.
### 2026-11-07 - Outcome-Profil default/arrival

Profilmodus (WW_M2_SOURCES=1, 5 min, Seed 20261103, Warm-up 60 s):
Messlauf stark verlangsamt (p50 4.868 us, 97,08 %); nur Diagnose, nicht
M2-Abnahme.

Default-Quelle:
- 1.445.713 Handleraufrufe
- Aktivitaet geaendert: 18.537 (1,28 %)
- Ziel geaendert: 19.656 (1,36 %)
- Pfad zugewiesen: 20.165 (1,39 %)
- am Ziel: 1.425.530 (98,6 %), davon 1.425.385 ohne Entscheidungs-
  aenderung (Aktivitaet/Ziel/Pfad); Folgeevent wird trotzdem geplant.
- gewuenschte Aktivitaet: 99,27 % work.
- interne Kosten: Schedule 18,23 s; Desired 11,39 s; Settle 8,34 s;
  Sync 4,52 s; Assign 3,74 s; At-Target 1,49 s; Perform 1,45 s.

Arrival (path):
- 49.092 Handleraufrufe; 24.668 (50,2 %) ohne Entscheidungsaenderung
- Aktivitaet 14.709 (30,0 %), Ziel 24.406 (49,7 %), Pfad 15.130
  (30,8 %), Random-Ziel 9.276 (18,9 %)
- Aktivitaetsergebnis: 17.213 eat, 11.119 work, 9.276 wander,
  5.902 uy, 4.743 orage, 839 haul
- Kosten: Desired 16,18 s (dominant), Arrival-Handler 1,26 s,
  Assign 1,18 s, Schedule 0,67 s, Sync 0,18 s, At/Perform 0,22 s.
- Damit ist die Ankunftskaskade vor allem wiederholte Ziel-/Bedarfssuche,
  nicht der reine Pfadabschluss.

Die Profilierung selbst ist teuer: Source-only ohne Profil 97,75 %,
mit Outcome-Profil 97,08 %; deshalb getrennt halten. Keine
Optimierung und keine Eventzeit-/RNG-Aenderung.
### 2026-11-07 - Work-at-target-Fastpath

Implementiert nur fuer default-Events, nach Sync und Settle. Guard:
Arbeit am Arbeitsziel, kein Pfad, kein Sleep/Nacht, Hunger/Energie unter
Schwelle, gueltiger Job/Arbeitsplatz, kein aktives Travel, kein Krieg,
keine Nekromanten-Gefahr. Sonst voller Entscheidungspfad. Skip nur der
redundanten Desired-/Target-/Pfadentscheidung; last_work_time wird
exakt wie im vollen Pfad gesetzt; Schedule/Folgeevent bleibt.

Tests: 448 gruen, inklusive Guard-Faelle, A/B-Snapshot, Save/Load.

5-Minuten-Profil, kein Trace, Seed 20261103, Warm-up 60 s, Speed 3:
- Referenz (WW_M2_FASTPATH=0): 97,48 %, p50 2.638 us, p95 10.983 us,
  Clamping 7,557 s, 33 Spikes, Desired 25,01 s, Schedule 15,11 s.
- Fastpath: 97,35 %, p50 2.692 us, p95 10.947 us, Clamping 7,933 s,
  42 Spikes, Desired 16,71 s, Schedule 15,52 s, 1.429.249 Fastpath-Aufrufe.
- Kein messbarer M2-Fortschrittsgewinn; Desired sinkt um 8,3 s, aber
  Schedule und die synchronisierten Wellen dominieren. Keine
  Eventzeit-/RNG-/Produktions-/Lohn-Aenderung.
### 2026-11-07 - Nahrungssuche-Zellindex und A/B

Zerlegung der Arrival-Desired-Kosten (Profil, 240 s, vor Index):
- 180-211-s-Spitze: ood_scan 667 Aufrufe, 381.887 Kandidaten,
  0,373 s; market 3.119 Aufrufe, 1.985.639 Gebaeudepruefungen,
  0,317 s; can_buy 2.796/0,005 s; home_food 7.289/0,017 s;
  	ravel 1.804/0,003 s; Arrival-Desired gesamt 3,24 s.
- Gesamt bis 240 s: ood_scan 4.865 Aufrufe, 2.813.498 Kandidaten,
  2,826 s; market 11.917 Aufrufe, 6.994.343 Pruefungen, 1,172 s;
  Arrival-Desired 12,27 s.

Optimierung _find_food_source: 16x16-Zellindex je Siedlung plus
globalem Fallback, RingSuche mit Distanzabbruch. Kandidatenindex bleibt
erhalten, damit Gleichstandsauswahl exakt der linearen Referenz folgt.
Kein Decision-Cache, keine RNG-Nutzung.

Nach Index (Profil, gleiche Bedingungen):
- Spitze 180-211 s: 667 Aufrufe, 38.716 Kandidaten, 0,051 s
  (Kandidaten -89,9 %, Zeit -86,4 %).
- Gesamt bis 240 s: 4.743 Aufrufe, 282.389 Kandidaten, 0,402 s
  (Kandidaten -90,0 %, Zeit -85,8 %).
- Marktsuche bleibt mit 1,089 s der naechste Suchkostenblock.

Zwei A/B-Paare, 300 s, Warm-up 60 s, kein Trace, Fastpath jeweils an:

| Paar | Index aus | Index an | Delta |
|---|---:|---:|---:|
| Fortschritt 1 | 97,81 % | 98,38 % | +0,57 pp |
| Fortschritt 2 | 97,38 % | 98,31 % | +0,93 pp |
| Max-Step 1 | 1,349 s | 1,299 s | -0,051 s |
| Max-Step 2 | 1,454 s | 1,310 s | -0,145 s |
| Spikes >100 ms 1 | 37 | 23 | -14 |
| Spikes >100 ms 2 | 31 | 23 | -8 |
| Clamping 1 | 6,560 s | 4,863 s | -1,696 s |
| Clamping 2 | 7,848 s | 5,078 s | -2,770 s |
| Desired 1 | 16,31 s | 14,15 s | -2,16 s |
| Desired 2 | 16,82 s | 13,95 s | -2,88 s |
| Schedule 1 | 15,94 s | 14,84 s | -1,10 s |
| Schedule 2 | 14,94 s | 14,85 s | -0,09 s |

Mittel: Fortschritt 97,60 -> 98,34 %; Clamping 7,20 -> 4,97 s;
Spikes 34 -> 23; Max-Step 1,402 -> 1,304 s. M2 bleibt mit 98,34 %
unter 99 %; kein Gate-Erfolg.

Tests: 458 gruen, inkl. lineare Referenz, Gleichstand, leerer Bestand,
Gebaeudeaenderung, konkurrierende Beings, RNG-Zustand und Save/Load.
Marktsuche ist der naechste separate Kandidat.
### 2026-11-07 - Transportquellen-Filter (A/B)

- Kritischer 211-s-Step: Carrier-Aktivitaet 2,50 -> 1,70 s,
  _find_source_for_good 2,21 -> 1,42 s, Arrival-Desired 2,91 -> 2,10 s.
- Zwei 5-Minuten-Paare: Fortschritt 98,29 -> 98,39 %,
  Max-Step 1,448 -> 1,322 s, Clamping 5,136 -> 4,831 s,
  Desired 12,01 -> 10,74 s. M2 weiter unter 99 %.
- Filter prueft leere Nicht-Arbeitsplatz-/Nicht-Feld-Gebaeude ohne
  Bestandsabfrage; Reihenfolge, Reservierung und Bestandskontrolle bleiben
  identisch. 463 Tests.
### 2026-11-07 - Transportindex und Schedule-Zerlegung

- Kritischer Step: Default-Schedule 1,690 s, davon Eventplanung 0,820 s;
  Hunger/Energie 0,186 s, Phase 0,158 s, Prefix 0,191 s,
  Post 0,187 s. Arrival-Schedule 0,113 s.
- Transportquelle: Suchzeit 1,596 -> 0,372 s; Pruefungen
  3,78 Mio. -> 0,30 Mio. Bestandsaenderungen werden live geprueft.
- Zwei A/B-Paare: Fortschritt 98,340 -> 98,333 % (kein messbarer
  Gate-Gewinn), Desired 12,77 -> 5,52 s, Arrival 16,59 -> 9,50 s,
  Spikes 26,5 -> 22, Clamping 4,968 -> 4,991 s. Noch unter 99 %.
- Beispielwege: eigenes Dorf 24 Sim-s; naechste Siedlung 119 Sim-s;
  entferntester Markt 610 Sim-s. Offene Reise-/Wartebereiche in WW-04.
### 2026-11-07 - Kurzbenchmark/Eventheap

- Snapshot-Einstieg Tick 43.800 validiert noch nicht (map.wear-Divergenz);
  Fallback normales 300-Tick-Fenster.
- 300 Ticks: 50.420 Events, Heap 10.125, stale future 0, Schedule 0,109 s,
  Pop/Sift 0,814 s, Inline-Sift ohne Gewinn verworfen.
- Keine kurze A/B-Übernahme ohne belegten Gewinn; M2/M3 offen.
- 2026-11-07: Scheduler-_next_seq in Save/Snapshot persistiert;
  pending events/Save-Load-Test gruen. Bench: 50.420 Events/300 Ticks,
  Heap 10.125, stale future 0, Schedule 0,109 s, Pop/Sift 0,814 s.
  Inline-Sift ohne Gewinn verworfen. 468 Tests; Main-Smoke sauber.
- 2026-11-07: Snapshot-Restore gruen (Entry und Fortsetzung), nach
  Persistenz von Scheduler-seq, force_reevaluate, jobs_dirty und
  Cache-Trennung. Kurzfenster enthaelt 8.016-Events-Chunk (M2-Spitze
  6.267). Profiling-Overhead ca. 2 %, Event-Handler 10,44 s,
  on_advance 2,94 s, Heap-Pop 1,28 s. 468 Tests; M2/M3 offen.
- 2026-11-07: Snapshot-Restore valide. Kurzfenster-Quellen: Default 3,419 s,
  Path 3,658 s, Hunger 1,435 s; Top-Tick 43.920/43.921 mit Hunger-Burst.
  Marktindex: Pruefungen 5,7 Mio. -> 0, Marktsuche 1,226 -> 0,024 s.
  5-Minuten-A/B: 98,153 -> 98,505 %, Clamping 5,536 -> 4,479 s,
  Max-Step 1,358 -> 1,311 s. 474 Tests; M2/M3 offen.
- 2026-11-07: Pfadzuweisung Kurzfenster: 30.653 Calls, alle Ziel
  unveraendert, 5.368 Cache-Hits, Suche 2,01 s, Dauer 1,80 s; keine
  Pfadoptimierung ohne klar redundante Teilmenge. Marktindex bleibt.
- 2026-11-07: Pfadzuweisung Kurzfenster: 30.653 Calls, alle Ziel
  unveraendert, 5.368 Cache-Hits. Segmentkosten-Cache ohne Startzeit:
  Dauer 2,462 -> 1,941 s, Terrain 941k -> 535k; 5-Min-A/B 98,542 ->
  98,477 % (kein M2-Gewinn), Path 10,503 -> 9,243 s. Kandidat abgeschlossen;
  480 Tests.