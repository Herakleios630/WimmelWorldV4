# ADR 0008 - Simulationseinheiten

Status: entschieden, 2026-11-09

## Entscheidung

- **1 Tick = 1 Sim-Sekunde**
- **86.400 Ticks = 1 Sim-Tag**
- **365 Sim-Tage = 1 Sim-Jahr**
- **1 Tile = 3 x 3 m**
- **8 x 8 px pro Tile** (nur Darstellung)
- Fußgeschwindigkeit: **1,2 m/s = 0,4 Tiles/s**
- Eine Tile zu Fuß: **2,5 Sim-Sekunden**

Verbindliche Quelle: `src/kernel/simulation_units.gd`.
`SimClock`, `SimCalendar` und `WorldScale` beziehen ihre Werte daraus.

## Semantik

- Ticks sind ganzzahlig. Bruchteile aus Realzeit werden nicht in die
  Simulationszeit übernommen, sondern vom Aufrufer auf ganze Ticks geführt.
- Die Runtime darf für Bewegung ein eigenes `ticks_per_tile` konfigurieren.
  Dieses muss aus dem Einheitenvertrag abgeleitet und dokumentiert werden.
- Kalenderfenster (Aussaat/Ernte) verwenden absolute Sim-Tage; ein
  absoluter Tag 1 ist der erste Tag von Jahr 0.
- `SimCalendar` ist eine reine Kalenderhilfe und besitzt keinen eigenen
  Zustand.
- Meter/Tile werden nicht in der Simulation als Float-Position gespeichert,
  sondern nur für Anzeige, Konfiguration und Kalibrierung verwendet.

## Folgen

- Tageslänge, Jahreszeiten, Reisen, Landwirtschaft und Bedürfnisse verwenden
  dieselbe Basis.
- Das bisherige 5-m-/1-m-Durcheinander ist für V2 beendet.
- `SimClock` und `WorldScale` dürfen keine abweichenden privaten Konstanten
  mehr einführen.
- V1-Arbeitskarten bleiben Referenz, aber nicht Einheitenquelle für V2.
