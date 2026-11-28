# V2 Events: Externe Wake-ups

Dieser Slice enthält ausschließlich den Wake-up-Vertrag aus V2-305. Es gibt
keine Welt-, Pfad-, Wirtschafts-, UI- oder Kamera-Logik und kein RNG.

## Bausteine

- `wakeup_registry.gd`: reine Registry mit genau einer monotonen Version pro
  Ziel-ID. `announce(id, source, reason, time)` erzeugt genau einen Record
  `{id, version, source, reason, time}`; jede externe Änderung ist ein eigener
  Aufruf, es gibt keine Zusammenfassung/Koaleszierung. `is_current`,
  `get_current_version`, `reset`, `get_state`/`set_state` sind zustandsrein.
- `wakeup_runtime.gd`: bindet die Registry an den bestehenden `V2SimKernel`.
  Jedes `announce` plant genau ein Event vom Kind `external_wakeup` über
  `schedule_event` und damit über die bestehende `(time, seq)`-Ordnung. Der
  Handler akzeptiert nur die aktuelle Version des Ziels, protokolliert
  akzeptierte und ignorierte Wake-ups getrennt und plant keine Folgeevents.

## Quellen

Explizite Quell-Strings: `danger`, `job`, `building`, `path`. Die Registry
kennt keine konkreten Weltobjekte; IDs und Quellen sind Eingaben des Aufrufers.

## Semantik

- Versionen sind pro Ziel-ID monoton und beginnen bei 1.
- Ein veralteter oder ungültiger Wake-up ändert keinen Registry-/Empfänger-
  zustand und erzeugt kein Folgeevent.
- Mehrere Änderungen am selben Tick bleiben separate Events; ihre Reihenfolge
  ist die stabile `(time, seq)`-Ordnung des Kernels.
- Der Handler liest weder Clock noch RNG; einziger Nebeneffekt ist die
  geplante Eventliste des Kernels.

## Listener-Vertrag

`wakeup_runtime.gd` bietet `add_accepted_listener(callback) -> bool` und
optional `remove_accepted_listener(callback) -> bool`. Nachdem ein Wake-up
akzeptiert und protokolliert wurde, ruft die Runtime jeden gültigen Listener mit
einer Kopie des Accepted-Records (`id`, `version`, `source`, `reason`, `time`,
`seq`, `clock`) auf.

- Listener sind ein expliziter Hook und dürfen die Simulation im Runtime-Kern
  nicht verändern; sie erhalten nur eine Kopie und keine Referenz auf den Log.
- Ein ungültiges Callable wird abgelehnt; ein nicht registrierter Listener kann
  nicht entfernt werden.
- Ignorierte oder veraltete Wake-ups lösen keinen Listener aus. Die bestehenden
  Accept-/Ignore-Logs und ihre Reihenfolge bleiben unverändert.

## Tests

```text
godot --headless --path V2 --quit-after 120 res://tests/test_wakeup.tscn
```

Erfolg endet mit der exakten Zeile `V2_WAKEUP_TESTS_OK` und Exitcode 0.
