# Working Rules

- For non-trivial design, performance, or simulation-semantics decisions:
  present **2-3 viable alternatives** with trade-offs and ask the user to
  decide before implementing.
- Do not silently choose between materially different solutions.
- Preserve determinism, event order, RNG consumption, save/load state, and
  individual actor state.
- Do not use LOD, visibility, teleportation, skipped events, artificial time
  skipping, or filtering to hide behavioral problems.
- Measure before and after with identical load, seed, warm-up, and conditions.
- Treat M2 and M3 as separate acceptance tracks. A short, headless, or
  technical-density run is not an M2/M3 proof.

# Arbeitsmodus: Projektmanagement mit Subagenten

- Der Hauptagent arbeitet standardmaessig als **Projektmanager und Reviewer**,
  nicht als primaerer Implementierer.
- Implementierungsaufgaben werden an Subagenten delegiert. Bevorzugt wird
  dafuer der Subagent `general`; fuer reine Bestands-/Coderecherche `explore`.
  Die Modellwahl des Subagenten erfolgt ueber die jeweilige Subagenten-
  Konfiguration, nicht durch den Task-Aufruf.
- Der Hauptagent schreibt selbst nur:
  - kurze Dokumentations-/Statusaenderungen,
  - triviale Ein-Datei-Korrekturen ohne Verhaltens-/Architekturentscheidung,
  - dringende kleine Fixes, wenn eine Delegation nicht moeglich ist.
- Vor jeder Delegation muss der Hauptagent einen ausreichend konkreten
  Auftrag liefern:
  - Ziel und expliziter Umfang,
  - betroffene Dateien/Pfade und erlaubte Aenderungen,
  - einzuhaltende Regeln (Determinismus, RNG, Save/Load, Events, M2/M3,
    V1/V2-Grenzen),
  - bereits bekannte Befunde und nicht erneut zu untersuchende Punkte,
  - Akzeptanzkriterien und konkrete Testbefehle,
  - erwartetes Ergebnisformat (geaenderte Dateien, Tests, Risiken, offene
    Punkte),
  - Verbot breiter Nebenumbauten und ungefragter Designentscheidungen.
- Design-/Semantikentscheidungen bleiben beim Hauptagenten und werden weiterhin
  mit 2-3 Alternativen dem Nutzer vorgelegt.
- Subagenten duerfen keine neuen fachlichen Regeln, Balancewerte oder
  Prioritaetsordnungen still einfuehren. Bei unklaren Anforderungen muessen sie
  den Auftrag als blockiert zurueckgeben.
- Der Hauptagent prueft nach jeder Delegation selbst:
  - tatsaechliche Aenderungen und deren Umfang,
  - unerlaubte V1-/V2-Ueberschreitungen,
  - Determinismus, Event-/RNG-/Save-Auswirkungen,
  - Tests und Main-Smoke,
  - Dokumentations- und Arbeitskartenpflege.
- Subagenten erhalten keine unnoetigen Gesamtkontexte. Der Hauptagent uebergibt
  nur die fuer die Aufgabe benoetigten Pfade, Regeln und Befunde und prueft
  anschliessend das Ergebnis gegen den Gesamtstand.
- Parallele Subagenten duerfen nicht gleichzeitig dieselben Dateien aendern.
  Schreibende Aufgaben werden pro Dateibereich sequenziell delegiert;
  Rechercheaufgaben duerfen parallel laufen.
- Der Hauptagent bleibt fuer die abschliessende Aussage zu Erfolg, Tests,
  Messungen, Risiken und offenen Entscheidungen verantwortlich.

# Subagenten: Surgical Brief

- **Dateigröße:** Keine Code-Datei über **800 Zeilen**; Split nach Aufgabe, ein
  Modul = ein Datenmodell + eine Invariante. Bei Wachstum früh splitten, nicht
  nachträglich refaktorieren.
- **Ein Pfad pro Konzept:** keine Legacy-/v2-Parallelpfade in der Produktion,
  keine doppelten Wahrheiten (z. B. zwei Crossing-Checks, display als
  Geometrie-Schalter).
- **Stabile IDs** für referenzierbare Objekte (Siedlungen, Flüsse, Knoten) ab
  dem Schritt, in dem sie entstehen.
- Jeder Implementierungsauftrag ist ein **Surgical Brief** mit: Ziel in einem
  Satz, exakt erlaubte Dateien/Funktionen/Zeilen, exakte Aenderung, **Non-Goals**
  (was nicht angefasst werden darf), Definition of Done, Quick-Check, Budget
  und Berichtsformat.
- Subagenten treffen **keine Design-/Semantikentscheidungen**. Bei Unklarheit
  oder fehlendem Kontext wird der Auftrag **blockiert** zurueckgegeben
  (konkrete Frage + Ist-Stand), nicht selbst entschieden.
- **Hartes Budget:** max. 15-20 Tool-Calls pro Auftrag, genau ein Change pro
  Task. Danach stoppen und Ist-Stand melden, auch wenn unfertig.
- **Subagent-Test:** genau **ein** gezielter Quick-Check auf den betroffenen
  Pfad (`node poc/world/verify_aoi.js --quick[=<gruppe>]`): nur betroffene
  Checks, 512²/Chunk, keine Screenshots, keine Hash-Varianten, keine
  Vollsuite. `--quick` ist kein Abnahme-Ersatz.
- **Hauptagent-Abnahme:** Vollsuite (`verify_aoi`, `verify_step1/2/3`,
  `verify_landscape`, `verify_climate`), Headless/Screenshots,
  `git diff --stat`, `node --check` und BOM-Pruefung. Behauptungen des
  Berichts werden gegen den tatsaechlichen Diff geprueft.
- **Ziele numerisch:** konkrete Parameter, erwartete Metriken und ggf.
  Screenshot-Name; keine vagen Adjektive.
- **Bericht:** geaenderte Dateien, tatsaechliche Aenderungen, durchgefuehrte
  Checks mit Ergebnis, Hashes, offene Punkte. Nichts berichten, was nicht im
  Diff steht.

## Brief-Template (Kurzform)

```
Ziel: <ein Satz, exakt>
Nur aendern: <Datei + Funktion/Zeilen>
Exakte Aenderung: <was genau, wie>
Non-Goals: <was NICHT geaendert werden darf>
Definition of Done: <erwartetes Verhalten/Ergebnis>
Quick-Check: node poc/world/verify_aoi.js --quick[=<gruppe>], <erwartete Ausgabe>
Budget: max. 15-20 Tool-Calls; danach Stop + Ist-Stand melden.
Bei Unklarheit: blockiert melden, keine Designentscheidung.
Bericht: Dateien, Aenderungen, Quick-Check-Ergebnis, offene Punkte.
```

# Fehlerkultur: keine Wiederholungsschleifen

- Wenn ein Fehler zum **zweiten Mal** auftritt oder eine neue Implementierung
  bekannte Fehler wiederholt: **STOP**. Nicht weiterbauen.
- Zuerst **Root Cause + bestehende Loesung pruefen**: Gibt es bereits eine
  funktionierende Umsetzung (z. B. Chunk-Engine fuer Strassen/Bloecke/Haeuser)?
  Dann wiederverwenden oder erweitern, nicht neu erfinden.
- Vor jedem neuen Generator/neuer Asset-Familie klaeren: Warum reicht die
  vorhandene Loesung nicht? Ergebnis dokumentieren.
- Bei wiederholten, unklaren oder strittigen Problemen **externe KI** mit
  einem konkreten Prompt einbeziehen (Ist-Zustand, Ziele, Constraints,
  erwartete Ausgabe) **oder den Nutzer fragen**. Beides ist ausdruecklich
  erwuenscht; Schweigen/Weiterprobieren ist es nicht.
- Externe Vorschlaege pruefen, gegen die Projektregeln abwaegen und die
  Entscheidung samt Begruendung in der Roadmap/Doku festhalten.
- Keine stillen Neuimplementierungen, keine parallelen Loesungen fuer dasselbe
  Problem. Eine Engine, Configs statt Duplikate.
- Reihenfolge bei Stocken: Root Cause -> Wiederverwendung -> externer Input
  oder Rueckfrage -> erst dann Code.
