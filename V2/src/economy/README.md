# V2 Economy Slice — Accounting-Kern

Dieser Slice enthält den begrenzten Accounting-Kern für V2-401/402/403 und den
reinen Knappheits-/Bilanzkern für Waren und Kasse aus V2-404. Es gibt keine
Welt-, Pfad-, UI-, Kamera-, RNG-, Clock- oder Scheduler-Logik und keine
erfundenen Produktions-, Lohn-, Kapazitäts- oder Balancewerte.

Die fachliche Entscheidung steht in `docs/adr/0005-accounting.md`.

## Bausteine

- `work_account.gd`: reine Konto-, Intervall-, Pending- und Rotationslogik.
  - `enter(id, time)`, `exit(id, time)`, `remove(id, time)`
  - `materialize(term_time)`, `flush_until(time)`, `due_check(time)`
  - stabile `order`-Liste, `cursor_id`, offene Intervalle und Pending
  - `get_state()`/`set_state()` mit `VERSION`
- `accounting_runtime.gd`: bindet ein oder mehrere Konten an den V2-Kernel.
  - pro Konto ein eigenes `accounting_term`-Event mit `(time, seq)`
  - Handler materialisiert fällige Beiträge und ruft
    `callback(id, start, end, account_id)` pro Intervall
  - keine Produktions-/Lohnlogik; Callbacks entscheiden außerhalb des Kerns
- `business_ledger.gd`: reiner Knappheits-/Bilanzkern (V2-404).
  - Ressourcen explizit per `{id, capacity, initial}` konfigurierbar, Kasse
    explizit per `setup(resources, cash)`
  - `produce`, `consume`, `pay_wage` liefern `accepted`/`overflow`,
    `accepted`/`unmet` bzw. `paid`/`shortfall`; Bestand und Kasse bleiben nie
    negativ und nie über der Kapazität
  - `settle_claims(claims)` verarbeitet Claims in übergebener Reihenfolge; je
    Claim erst `produce`, dann `consume`, dann `wage`; keine Umsortierung
  - Claim-Form:
    `{produce: [{resource_id, amount}], consume: [{resource_id, amount}], wage}`
   - `get_balance()` und `get_state()`/`set_state()` mit `VERSION` halten die
     konfigurierte Ressourcenreihenfolge; keine Dictionary-Iteration ordnet
     Ergebnisse
- `settlement_economy.gd`: externe Settlement-Ökonomie über `BusinessLedger`.
   - explizite `accounts` mit `id`, `resource_id`, `capacity`, `initial_stock`,
     `initial_cash`, `production_per_tick`, `wage_per_tick`; keine Defaults
   - pro Account ein eigenes `BusinessLedger`; keine Schattenbestände
   - `delivery_callback(id, start, end, account_id)` bucht
     `duration * production_per_tick` und `duration * wage_per_tick` über
     `settle_claims`; nicht-positive Dauer und unbekannte Accounts ändern nichts
   - `consume(account_id, resource_id, amount)` und
     `consume_for_agents(account_id, resource_id, per_agent, agent_count)`
     delegieren strikt sequenziell an den Ledger; keine negativen Bestände
   - `accounts()`, `ledger()`, `stock()`, `cash()`, `config_errors()`; ungültige
     Configs werden atomar abgelehnt, eine vorherige Economy bleibt unverändert
   - `get_state()`/`set_state()` mit `VERSION` (Config + Ledger-States)

## Invarianten

- Termine liegen alle 30 Ticks: 30, 60, 90, …
- Ein Beitrag ist `[start, end)`; zukünftige Beiträge werden nie emittiert.
- Austritt/Unterbrechung sichert das offene Intervall als Pending; der nächste
  Termin materialisiert es genau einmal.
- Term-lokale Rotation über die stabile Eintrittsordnung; Cursor ist eine
  Teilnehmer-ID. Keine Dictionary-Iteration bestimmt die Ergebnisordnung.
- Keine dauerhafte Bevorzugung nach Eintrittsnummer oder Being-ID.
- Keine Reservierung, keine Doppelbuchung; wiederholte Materialisierung
  desselben Termins liefert nichts.
- Callback nur für tatsächlich fällige Beiträge. Der Runtime erzeugt keinen
  RNG-, Clock- oder Scheduler-Seitenzustand außer den geplanten Term-Events.
- Waren und Kasse entstehen nur aus explizit übergebenen Mengen; der Ledger
  erfindet keine Werte und führt keinen RNG-/Clock-/Scheduler-Zustand.
- `produce`/`consume`/`pay_wage` sättigen an Kapazität, Bestand bzw. Kasse und
  melden den Rest separat; weder Bestand noch Kasse werden negativ.
- `settle_claims` verarbeitet Claims strikt in Eingabereihenfolge und liefert
  genau ein Ergebnis je Claim. Ein fehlerhafter Claim wird vollständig
  abgelehnt, ohne den Zustand zu ändern.

## Prüfung

```text
godot --headless --path V2 --quit-after 120 res://tests/test_work_account.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_accounting_runtime.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_business_ledger.tscn
godot --headless --path V2 --quit-after 120 res://tests/test_settlement_economy.tscn
```

Erfolg endet mit den exakten Zeilen `V2_WORK_ACCOUNT_TESTS_OK`,
`V2_ACCOUNTING_RUNTIME_TESTS_OK`, `V2_BUSINESS_LEDGER_TESTS_OK` und
`V2_SETTLEMENT_ECONOMY_TESTS_OK` sowie Exitcode 0.

## Offene Grenzen

- Der Ledger kennt keine Termine, Arbeit, Preise, Produktionsrezepte oder
  Marktlogik; alle Mengen kommen explizit vom Aufrufer.
- Negativbestände entstehen nicht, weil jede Buchung an Kapazität, Bestand und
  Kasse sättigt; Schulden werden nicht still geführt, sondern als `shortfall`
  bzw. `unmet`/`overflow` gemeldet.
- Der Ledger ist nicht an den Kernel, Save-/Replay-Pfad oder ein Settlement
  gebunden; diese Integration bleibt späteren Aufgaben vorbehalten.
- `SettlementEconomy` liefert nur die Callback-/Ledger-Schicht. Sie besitzt
  keinen Kernel, keine Uhr, keinen Scheduler und keinen Settlement-Begriff; die
  Zuordnung von Siedlungen, Arbeit und Terminen bleibt beim `SettlementRuntime`
  bzw. beim Aufrufer.
- Keine M2-/M3- oder Performance-Aussage.
