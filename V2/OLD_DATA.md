# V1 als Referenzquelle

V1 bleibt vollständig im Repo und ist ausschließlich Referenz für Verhalten,
Tests und Messungen. V2 importiert weder V1-Code noch V1-Daten; die V2-Daten
liegen eigenständig unter `V2/data`.

## Nur als Referenz

- vorhandene Testfälle und Messszenarien
- Welt-/Balancekonstanten nur zur Einordnung, nicht als V2-Regel
- UI-/Renderingideen nur nach eigener V2-Umsetzung

## Nicht als V2-Kern übernehmen

- `being_system.gd` als Ganzes
- `world_sim.gd` ohne neue Vertragsprüfung
- `stable_work`-/Sonderpfade
- UI-/Renderingcode mit Simulationszugriffen
- implizite Caches als autoritativer Zustand
- V1-JSON-Daten oder Assets ohne ausdrückliche neue Entscheidung

## Inventarregel

Referenzen werden dokumentiert mit:

- Quellpfad
- Zweck
- Lizenz-/Provenienzstatus
- Prüfung, ob es sich um Daten, Asset oder Code handelt
- Test-/Vergleichsnachweis

Alle V1-Dateien bleiben unverändert.
