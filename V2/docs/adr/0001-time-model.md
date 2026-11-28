# ADR 0001 — Hybrid-Zeitmodell

Status: entschieden, 2026-11-07

## Entscheidung

V2 verwendet ein **Hybrid-Zeitmodell**:

- ein globaler, ganzzahliger Simulations-Tick für globale Systeme,
- zusätzlich logische individuelle Termine für Agenten und Tätigkeiten,
- pro Agent höchstens der früheste Termin im Scheduler,
- weitere Termine bleiben im Agentenzustand.

Der Scheduler ordnet nach `(time, seq)`. Es gibt keine Frame-Timer und keine
kamerabhängige Aktivierung.

## Begründung

Rein feste Ticks zwingen 10.000 Agenten zu regelmäßigem Polling. Rein
eventgetriebene Globalsysteme erschweren Periodika, Wirtschaft und Replay.
Hybrid erlaubt teure Agentenentscheidungen nur bei relevanten Terminen und
hält globale Systeme planbar.

## Folgen

- Ereigniszeit und Tick müssen dieselbe Zeitbasis verwenden.
- Globale Systeme brauchen explizite Perioden als Events oder feste
  Tick-Hooks.
- Ein einzelner Agent darf nicht mehrere konkurrierende Zukunftstermine im
  Heap halten; die Quelle bleibt der Agentenzustand.
- Batch-Größen und Tick-Reihenfolge müssen getestet werden.

## Verworfene Alternativen

- **Reiner fester Tick:** einfacher, aber ungeeignet für 10k-Polling.
- **Rein eventgetrieben:** effizient, aber zu komplex für globale Systeme und
  Replay-Vertrag.
