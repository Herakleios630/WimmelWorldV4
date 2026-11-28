# V2 Persistence

`src/persistence/replay_log.gd` ist der In-Memory-Replay-Vertrag (V2-603). Er
ist keine Datei-, Netzwerk- oder UI-Schicht: es gibt keinen Datei-I/O, kein
Netzwerk und keine Kamera-/View-Anbindung.

## Inhalt des Logs

`ReplayLog` haelt genau:

- `REPLAY_VERSION`,
- den Initialzustand aus `AgentSliceRuntime.get_state()`,
- `final_tick`,
- geordnete externe Eingaben mit monoton nicht fallendem `tick`.

Callback- und Listener-Registrierungen sind bewusst nicht Teil des Zustands.
Accounting-Callbacks werden beim Replay ueber `callbacks_by_account` erneut
registriert. Wake-up-Listener werden von diesem Vertrag nicht wiederhergestellt.

## API

- `capture_initial(runtime, final_tick)` oder `_init(runtime, final_tick)`
- `append(kind, tick, payload)` und `record_*`-Helfer
- `replay(runtime, callbacks_by_account = {}) -> bool`
- `get_state()` / `set_state(state)` (versioniert; nur Initialzustand,
  `final_tick`, Eintraege)
- `entry_count()`, `get_entries()`, `validate()`

Alle Eingaben werden tief kopiert. Spaetere Mutation der Original-Arrays
veraendert das Log nicht. `get_entries()` und `get_state()` liefern Kopien.
Zustaende enthalten keine Callables; `set_state` lehnt Callables ab.

## Eingaben

Unterstuetzt werden `set_deadline`, `start_travel`, `start_travel_to`,
`start_travel_via_graph`, `announce_wakeup`, `account_enter`, `account_exit`
und `account_remove`.

`account_*` wirkt auf Konten, die bereits im wiederhergestellten
Initialzustand registriert sind. Das Registrieren neuer Konten ist nicht Teil
dieses Vertrags und muss vor dem Capture erfolgen.

## Replay-Semantik

1. Frische Runtime mit denselben optionalen World-/RoadGraph-Komponenten.
2. Initialzustand wiederherstellen.
3. Accounting-Callbacks aus `callbacks_by_account` neu registrieren.
4. Fuer jeden Eintrag zuerst `advance_to(entry.tick)`, dann Eingabe anwenden.
5. Nach dem letzten Eintrag bis `final_tick` weiterlaufen.

Fehlerhafte Logs werden durch `validate()` vor jedem Runtime-Zugriff abgelehnt.
Ein nicht-monotoner Tick, eine unbekannte Art, ein ungueltiger Payload, eine
falsche Version, ein exaktes Duplikat oder ein `final_tick` vor dem letzten
Eintrag liefern `false`, ohne die Runtime zu veraendern. Gleiche Ticks fuer
mehrere Eingaben sind erlaubt (monoton nicht fallend).

Replay erzeugt keinen eigenen RNG-, Clock- oder Scheduler-Seitenzustand. RNG
kommt ausschliesslich aus dem wiederhergestellten Kernel-Snapshot.

## Tests

```text
godot --headless --path V2 --quit-after 180 res://tests/test_replay_log.tscn
```

Erfolg endet mit `V2_REPLAY_LOG_TESTS_OK` und Exitcode 0. Die Tests treffen
keine M2-/M3-/Performance-Aussage.
