# V2 Data Slice

Minimale, eigene V2-Datenbasis und Validator (V2-205). Kein Welt-, RNG-,
Agenten- oder Wirtschaftszustand; eigene V2-JSONs und eigene V2-Semantik.

## Dateien

- `data/species/human.json`: Spezies mit Altersgrenzen, `base_speed`,
  `hunger_rate_per_tick` (positiv) und `energy_rate_per_tick` (negativ).
- `data/factions/valley.json`: Fraktion mit `color` (drei Kanäle 0..255),
  `species_id` und `trait_ids` (Default `[]`).
- `data/traits/core.json`: eigener V2-Trait-Array mit `id`, `display_name`,
  `modifiers` und `description`.
- `data/settlements/north.json`, `data/settlements/south.json`: eigene
  V2-Siedlungen mit `id`, `display_name`, `faction_id`, `center` und
  `providers`. North liefert `grain`, South liefert `wood`.
- `src/data/data_catalog.gd`: lädt und validiert die Daten.
- `src/data/settlement_catalog.gd`: lädt und validiert Siedlungen; prüft
  Pflichtfelder, Tiles und global eindeutige Provider-IDs. `providers()`
  liefert die flache Anbieterliste mit ergänzter `settlement_id`.

## Vorzeichen

- `hunger_rate_per_tick > 0`: Hunger steigt pro Tick.
- `energy_rate_per_tick < 0`: Energie sinkt pro Tick.
- `base_speed > 0`.

## Validator

`load_from_paths(species_paths, faction_paths, trait_paths)` liest JSON aus
expliziten Pfaden. `load_from_records(...)` validiert bereits geparste Records.

Geprüft werden Pflichtfelder, Typen, ganzzahlige Alterswerte, positive/negative
Raten, drei Farbkanäle, eindeutige IDs pro Kategorie sowie existierende
`species_id`- und `trait_ids`-Referenzen. Fehler stehen in `errors()`; für
Pflichtfelder gibt es keine stillen Defaults. `trait_ids` einer Fraktion fehlt
laut Schema nur dann, wenn sie als `[]` gemeint ist.

`get_state()` liefert IDs sortiert; Pfad- oder Record-Reihenfolge ändert das
validierte Ergebnis nicht.

## Test

```text
godot --headless --path V2 --quit-after 120 res://tests/test_data.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_job_catalog.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_settlement_data.tscn
```

Erfolg endet mit `V2_DATA_TESTS_OK` bzw. `V2_SETTLEMENT_DATA_TESTS_OK` und
Exitcode 0.
