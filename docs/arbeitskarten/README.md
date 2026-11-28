# Arbeitskarten für WimmelWorld

Stand: 2026-11-07. Diese Karten konkretisieren die
[Roadmap](../roadmap.md); die [Projektübersicht](../README.md) beschreibt
Vision und aktuellen Stand. Eine Karte enthält den operativen Status ihrer
Teilaufgaben; eine in Bearbeitung befindliche Karte ist nicht abgeschlossen.

## Reihenfolge

| Karte | Priorität | Ziel | Einstieg / Abhängigkeit |
|---|---|---|---|
| [WW-01](01-simulation.md) | P0 | Ereigniszeiten, Weltreisen, Determinismus | **in Bearbeitung**; ein Ankunftsfehler reproduziert und angepasst |
| [WW-02](02-persistenz.md) | P0 | Save/Load, Navigation, Replay | Sofort untersuchen; Fortsetzungsvergleich nutzt WW-01-Testgrundlagen |
| [WW-03](03-benchmark.md) | P0 | Reproduzierbare Messung | Sofort, unabhängig von Verhaltensänderungen |
| [WW-04](04-performance.md) | P0 | Gemessene Optimierungen für 10.000 | Pro Änderung passende Messungen und Korrektheitstests aus WW-01/02/03 |
| [WW-11](11-skalierung.md) | P0 | Mindestens 10.000 weltweit aktive Individuen | Sofort: skalierende Lastprofile, mit WW-01/03/04 verzahnt |
| [WW-13](13-kernmigration.md) | P0 | Schrittweise Kernmigration und Zuständigkeiten | Referenz und Entscheidungsgate vor Betriebskonto-Prototyp |
| [WW-05](05-schnellvorlauf.md) | P1 | Exakter Schnellvorlauf | Entwurf sofort möglich; Umsetzung auf WW-01/02 aufbauen |
| [WW-06](06-darstellung.md) | P1 | Sichtbarkeit, Heatmaps, Beobachtung | Planung unabhängig; Simulationsvergleiche aus WW-01 nutzen |
| [WW-07](07-welt.md) | P2 | Maßstab, Reisen, Weltgröße, Natur | Zuerst untersuchen; größere Änderungen nach P0 und Messbasis |
| [WW-08](08-weltsysteme.md) | P2 | Wirtschaft, Politik, Krieg, KI, Krankheiten | Nach Grundlagen; einzelne Features separat planen |
| [WW-12](12-wirtschaft-arbeit.md) | P2 | Haushalte, Ausbildung, Grundversorgung und Warenketten | Planung abgestimmt; Zahlen, Bilanz und Phasenabnahme vor Implementierung konkretisieren |
| [WW-09](09-kopplung.md) | P3 | Gemeinsame Serverwelt und Missionen | Vorerst Design; Implementierung nur nach gesonderter Freigabe |
| [WW-10](10-projektpflege.md) | P2 | UX, Erweiterbarkeit, altes Backlog | Dokumentations- und Bestandsarbeiten unabhängig möglich |

Abhängigkeiten gelten für die jeweils betroffene Änderung, nicht als pauschales
Verbot paralleler Analyse. P2/P3 sind nicht automatisch zur Implementierung
freigegeben. Ein LOD, das Ergebnisse kameraabhängig verändert, ist grundsätzlich
ausgeschlossen; ein global abweichender Modus ist eine separate Entscheidung.

## Ausführung durch GPT-6 LUNA oder eine andere implementierende KI

Eine Etappe mit ihren Voraussetzungen und Gates als zusammenhängenden Auftrag
bearbeiten, den aktuellen Code vor Änderungen prüfen und vorhandene
Nutzeränderungen erhalten. Nach einer abgeschlossenen Etappe Ergebnis, Tests,
Messdaten und offene Entscheidung berichten; nicht ungefragt in gesperrte
Folgeetappen übergehen. Bei fachlichen Entscheidungen 2–3 konkrete
Alternativen und Folgen vorlegen und die Freigabe abwarten. Fehlende
Umgebung, fehlgeschlagene Tests und unvollständige Gates ausdrücklich nennen.
Die Nennung des Modells ändert weder Simulations- noch Abnahmeregeln.

## Nächster Auftrag an die implementierende KI

1. [WW-13](13-kernmigration.md), WW-01/02/03/04/11 und den aktuellen Code
   lesen. Bereits erledigte Tests und Befunde nicht erneut als offen ausgeben.
   Die gewählte Richtung ist eine **schrittweise Kernmigration**, kein Rewrite.
2. WW-13 Etappe 0 ausführen: begrenzten Referenzfall für normale Holzarbeit
   und die bestehenden Zuständigkeiten untersuchen. Kleine semantikerhaltende
   Extraktionen sind möglich, aber kein vorausgesetzter Komplettumbau.
3. WW-13 Etappe 1: 2–3 konkrete Accounting-/Gleichzeitigkeitsalternativen mit
   Auswirkungen auf Waren, Konkurrenz, Löhne, RNG und Save vorlegen und die
   Nutzerentscheidung abwarten. Die Richtungswahl ist keine Freigabe für
   geänderte Wirtschaftsregeln oder eine neue Prioritätsordnung.
4. Nach Freigabe den begrenzten Betriebskonto-Prototyp nach WW-13 Etappe 2
   umsetzen und an dessen 50-%-Eventziel, Bilanz, Unterbrechungen und
   wiederholtem A/B messen. Bis zur Abnahme von Wake-ups und Persistenz bleibt
   die Probe auf den kontrollierten Testaufbau beschränkt.
5. WW-13 Etappen 3/4: vollständige Zustellung für den betroffenen Bereich,
   zeitkorrekte Positionsleser, Save-Versionierung und Fortsetzung absichern.
   Nicht abgedeckte Fälle blockieren die normale Aktivierung. Erst danach
   weitere Tätigkeiten einzeln entscheiden.
6. WW-04-Such-/Reiseregeln und WW-12-Wirtschaft bleiben getrennte Etappen;
   offene Balancewerte und bewusste Verhaltensänderungen vor Umsetzung
   abstimmen. Kein simulationsveränderndes LOD, Teleport, übersprungenes
   Ereignis oder Zeitverlust als Performance-Lösung.
7. Zu jeder Änderung gezielte Tests, Vergleich und dokumentierten Status
   liefern. M2 erst nach allen WW-11-Kriterien und drei gültigen Läufen melden;
   M3 separat grafisch messen. Kurze Profile und Prototyp-Gates sind kein
   Ersatz für diese Abnahmen.

Fehlschlagende neue Tests nicht still deaktivieren oder als erledigt markieren.
Falls eine Entscheidung den Umfang deutlich verändert, Rücksprache halten.

## Einheitliche Status- und Abschlussregeln

- `[ ]` bedeutet offen, auch wenn bereits untersucht; `[x]` nur nach erfüllten
  konkreten Akzeptanzkriterien. Teilfortschritt mit Datum und Belegen bei der
  jeweiligen Karte vermerken, keine fertigen Ergebnisse erfinden.
- Zuerst aktuelle Codepfade prüfen: frühere Analysen und Messungen sind
  Momentaufnahmen. Verdachtsfälle als solche kennzeichnen, bis ein
  reproduzierender Test vorliegt.
- Bestehendes Verhalten, Saves und Daten schützen. Absichtliche Änderungen
  benennen; Migration, Kompatibilität und Fehlerfälle bei Bedarf mitplanen.
- Für Codeänderungen passende gezielte Tests, bestehende Suite und je nach
  betroffenem Bereich Smoke/Benchmark ausführen. Bei fehlender Umgebung oder
  nicht ausgeführten Tests den Grund nennen. Dokumentation allein erfordert
  keinen Spiel-Smoke-Test.
- Benchmark-Ergebnisse mit Hardware, Seed, Szenario, Dauer, Warm-up und
  Samplezahl dokumentieren. Eine Messung gilt nicht pauschal für alle Rechner.
- Bei Änderungen an Simulation, Datenmodell oder Verhalten die betroffene
  Karte, Dokumentation und gegebenenfalls Roadmap aktualisieren. Die
  historische Roadmap ist Hintergrund, nicht eine zweite Liste neuer Aufgaben.
- Keine externen Projekte verändern, keine Integration oder LLM-Anbindung
  beginnen und keine großen Abhängigkeiten installieren, solange dies nicht
  ausdrücklich freigegeben ist.
- WW-12 dokumentiert abgestimmte Wirtschaftsregeln, aber keine Freigabe,
  sämtliche Phasen gleichzeitig zu implementieren. Phase und Abnahmekriterien
  der jeweils nächsten Teilaufgabe beachten.

## Berichtsformat je abgeschlossener Teilaufgabe

Ziel und Umfang; umgesetztes Verhalten; ausgeführte Tests und deren Ergebnisse;
gegebenenfalls vergleichbare Vorher/Nachher-Messung; Änderungen an Save/Balance;
angepasste Dokumente; verbleibende Risiken und nächster kleiner Schritt.

## Kurzbenchmark und gestufter Ablauf

- Engpass-Vorauswahl über `tests/m2_entry_benchmark.tscn` (Entry Tick 43.800,
  Warm-up 60 Ticks, Fenster 300 Ticks). Snapshot-Version 1; bei
  Code-/Datenänderungen mit WW_BENCH_MODE=generate neu erzeugen.
- Snapshot muss gegen den normalen Verlauf bei gleicher Simulationszeit
  validiert werden; Cache-Aufbau/Restore getrennt messen. Eine frühere
  Wear-Divergenz wurde später laut Bericht behoben und der Entry validiert;
  nach relevanten Änderungen erneut prüfen.
- Je Änderung gezielte Tests; Kurzfenster-Vorher/Nachher; bei belegtem
  Gewinn ein vollständiges 5-Minuten-A/B-Paar; keine langen Wiederholungen
  ohne konkrete Frage. M2 erst nach drei vollständigen gültigen Läufen.
- Keine Eventverschiebung oder neue Wake-up-Regel aus Sammelzeiten ableiten.
- 2026-11-07: Entry-Snapshot validiert. Zusätzliche Zustände:
  Scheduler-_next_seq, `force_reevaluate`, `last_schedule_source`,
  _jobs_dirty; Cache-Reset vor Vergleich. Kurzfenster 300 Ticks
  reproduziert den 8.016-Event-Chunk (größer als M2-Spitze 6.267).
- 2026-11-07: Snapshot-Entry validiert; Kurzfenster enthält den
  8.016-Event-Chunk (M2-Burst 6.267). Marktindex als belegter Gewinn:
  5-Minuten-A/B 98,153 -> 98,505 %. Detaillierte Quellinstrumentierung
  kostet ca. 7 %; keine Heap-Optimierung.