# V2 Kernel Slice

Dieser Slice enthält nur den deterministischen Zeit-/Event-Kern (V2-101 bis
V2-105). Es gibt keine Agenten-, Welt-, Wirtschafts- oder UI-Logik.

## Bausteine

- `sim_clock.gd`: ganzzahliger Tick-Zähler, keine Frame-Abhängigkeit.
- `event_scheduler.gd`: Min-Heap mit stabiler Ordnung `(time, seq)`.
- `rng_streams.gd`: getrennte `RandomNumberGenerator`-Instanzen für `world`,
  `agents` und `economy`; Seed-Ableitung deterministisch, Zustände separat
  speicherbar.
- `sim_kernel.gd`: hält Clock, Scheduler und RNG-Streams, verwaltet Handler
  pro Event-`kind`, verarbeitet Events deterministisch und bietet einen
  Snapshot für Clock, Scheduler und RNG.

## Semantik

- Ein Event ist `{time, seq, kind, data}`. `seq` wird pro Scheduler monoton
  vergeben; die Reihenfolge ist immer `(time, seq)`.
- `advance_to(target)` verarbeitet alle Events mit `time <= target` in
  Reihenfolge. Vor dem Handler wird die Clock auf `event.time` gesetzt; nach
  dem Lauf steht sie auf `target`. Events mit `time > target` bleiben im
  Scheduler.
- `schedule_event(time, ...)` verlangt `time >= clock.tick_index()`. Ein
  Ereignis in der Vergangenheit wird mit Fehler abgelehnt.
- Unbekannte Event-Kinds werden konsumiert, rufen aber keinen Handler auf und
  ändern keinen Handler-Zustand.
- `clear()` im Scheduler entfernt alle Events und setzt `next_seq` auf 0.
- Handler sind Konfiguration, nicht Snapshot-Zustand. Nach `restore_snapshot`
  müssen Handler erneut registriert sein.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_kernel.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_simulation_units.tscn
godot --headless --path V2 --quit-after 180 res://tests/test_sim_calendar.tscn
```

Erfolg endet mit der exakten Zeile `V2_KERNEL_TESTS_OK` und Exitcode 0.
