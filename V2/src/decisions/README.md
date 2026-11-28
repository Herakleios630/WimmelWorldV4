# V2 Decision Slice

Reine, deterministische Aktivitaets-, Unterbrechungs- und Anbieterlogik
(V2-301, V2-302, V2-303, V2-304).
Keine Welt-, Pfad-, Wirtschafts-, Routine-, UI- oder Kamera-Logik. Kein RNG,
keine Scheduler- oder Zeitmutation.

## Baustein

- `activity_model.gd`: `decide(inputs)` bildet explizite Eingaben auf genau
  eine Aktivitaet ab. Die Funktion ist zustandslos; gleiche Eingaben ergeben
  immer dieselbe Ausgabe.

Aktivitaeten: `IDLE`, `WORK`, `SEEK_FOOD`, `EAT`, `SLEEP`, `TRAVEL`, `DANGER`.

Eingaben: `danger`, `hunger` (0..100), `energy` (0..100), `work_available`,
`night`, `current_activity`.

## Prioritaet

1. `DANGER` bei `danger`.
2. Akuter Hunger (`hunger >= HUNGER_ACUTE_THRESHOLD`) ergibt `SEEK_FOOD`.
3. Akute Erschoepfung (`energy <= ENERGY_ACUTE_THRESHOLD`) oder `night`
   ergibt `SLEEP`.
4. Eine laufende `EAT`-/`TRAVEL`-Aktivitaet wird fortgesetzt.
5. `work_available` ergibt `WORK`, sonst `IDLE`.

Damit gilt: akute Versorgung schlaegt Arbeit, ein normales Arbeitsangebot
verdraengt keine aktive `SEEK_FOOD`-/`SLEEP`-Aktivitaet, und normaler Hunger
unterhalb der Schwelle unterbricht Arbeit nicht. Akuter Hunger steht vor
Schlaf; das verhindert Hin-und-her-Wechsel bei gleichzeitigen Beduerfnissen.

Die Schwellen sind benannte Konstanten in `activity_model.gd` und noch nicht an
Welt-/Balancedaten gebunden. `EAT` und `TRAVEL` werden in diesem Slice nur
fortgesetzt, nicht autonom begonnen.

## Fortsetzungskontext (V2-303)

- `activity_context.gd`: `decide_with_context(inputs, context)` ergaenzt die
  bestehende Aktivitaetsentscheidung um einen kleinen Arbeits-Fortsetzungs-
  kontext. Die Funktion ist rein: Eingaben und uebergebener Kontext werden
  nicht veraendert; der aktualisierte Kontext steht im Ergebnis.
- Der Kontext speichert `resume_activity`, `resume_target_id`,
  `resume_building_id`, `resume_job_id`, `validity` und `version`.
- Wird eine laufende `WORK`-Aktivitaet durch `DANGER`, akuten Hunger oder
  Schlaf unterbrochen, merkt sich der Kontext die Arbeit. Nach Ende der
  Unterbrechung wird `WORK` nur fortgesetzt, wenn Ziel, Building und Job
  explizit gueltig sind (`*_valid`-Booleans oder passende `*_id`-Eingaben).
- Ohne vorherige Arbeit gibt es keine Fortsetzung. Ein ungueltiger Kontext
  setzt `resumed` auf `false` und blockiert die stille Fortsetzung; gleiche
  Eingaben liefern stets dasselbe Ergebnis.
- Der Kontext liest keine Welt und nutzt kein RNG, keinen Scheduler und keine
  Uhr.

## Anbieter-/Zielsuche (V2-304)

- `provider_search.gd`: `select_provider(origin_tile, home_settlement_id,
  resource_id, providers, estimated_cost, availability)` waehlt genau einen
  Anbieter.
- Reihenfolge: eigene Siedlung vor anderen Siedlungen, innerhalb einer Stufe
  nach geschaetzten Reisekosten, bei gleichen Kosten nach stabiler Provider-ID.
- `estimated_cost` und `availability` kommen vom Aufrufer; die Kostenfunktion
  erhaelt Ursprung und Anbietertile. Es gibt keine Pfadsuche und keine
  Weltabhaengigkeit.
- `availability` wird beim Auswaehlen und bei Erfolg direkt danach erneut
  geprueft. Scheitert die zweite Pruefung, wird der naechste sortierte
  Kandidat geprueft. Leer ist das Ergebnis nur, wenn kein Kandidat beide
  Pruefungen besteht (`found: false`, `available: false`); `reason` ist dann
  `availability_lost` bei mindestens einer bestandenen Erstpruefung, sonst
  `none_available`.
- Es gibt keine Reservierung, keine Bestands-/Weltaenderung und keine
  Zeit-/Zufallsnutzung. Anbieter-Dictionaries brauchen `settlement_id`; der
  Settlement-Katalog liefert diese in `providers()` mit.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_activity.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_activity_context.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_provider_search.tscn
```

Erfolg endet mit `V2_ACTIVITY_TESTS_OK`, `V2_ACTIVITY_CONTEXT_TESTS_OK` bzw.
`V2_PROVIDER_TESTS_OK` und Exitcode 0.
