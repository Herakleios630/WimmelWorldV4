# V2 Agent Slice

Minimaler Hybrid-Agentenspeicher plus Agent/terminbasierter Test (V2-106).
Keine Welt-, Karten-, Wirtschafts-, Pfad- oder UI-Logik. Kein RNG.

## Bausteine

- `agent_store.gd`: Hot-Arrays fuer `id`, `alive`, `activity_code` und
  `next_deadline`; kalter Zustand als Metadaten-Dictionary pro Agent. Jedes
  Feld hat genau einen autoritativen Besitzer, keine Spiegelkopie.
- `agent_runtime.gd`: verbindet Store und `V2SimKernel`. Setzt den naechsten
  Termin, plant ihn als `agent_due`-Event und verarbeitet ihn im Handler. Ein
  monotoner Token pro Agent macht veraltete/doppelte Events wirkungslos.

## Semantik

- Pro Agent haelt der Scheduler hoechstens den fruehesten Termin; die Quelle
  bleibt `next_deadline` im Store.
- Bei Faelligkeit wird die Clock auf die Eventzeit gesetzt, dann Deadline
  geleert, Aktivitaetscode gesetzt und der Termin protokolliert.
- Ein bereits verarbeiteter Termin wird nicht erneut verarbeitet; ein neu
  gesetzter Folgetermin bleibt bis zu seiner Zeit offen.
- Reihenfolge ist immer `(time, seq)` des Kernels.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_agent.tscn
```

Erfolg endet mit der exakten Zeile `V2_AGENT_TESTS_OK` und Exitcode 0.
