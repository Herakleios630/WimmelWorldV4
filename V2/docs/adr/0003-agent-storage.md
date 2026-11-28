# ADR 0003 — Hybrid-Agentenspeicher

Status: entschieden, 2026-11-07

## Entscheidung

V2 verwendet einen **Hybrid-Agentenspeicher**:

- Objekt-/Record-Teil für stabile Identität und kalten, seltenen Zustand
- kompakte Arrays für heiße Felder wie Position, Bedürfnisse, Termine,
  Aktivität und einfache Flags
- IDs identifizieren Agenten; Arrays bleiben über Löschungen stabil oder
  werden über eine saubere ID-Indirektion verwaltet
- keine zweite autoritative Kopie eines Feldes

## Begründung

Ein reines Objektmodell ist einfach, aber bei 10k Agenten teuer und
cacheunfreundlich. Reine SoA-Arrays sind schnell, aber für Beziehungen,
Persistenz und Debugging aufwendig. Der Hybrid hält den heißen Pfad kompakt,
ohne die gesamte Spielerlogik in Arrays zu zwingen.

## Folgen

- Zustandsbesitz und Synchronisation zwischen Objekt- und Hot-Store müssen
  dokumentiert und getestet werden.
- Save/Load speichert den autoritativen Zustand, nicht beide Kopien.
- Änderungen an heißen Feldern brauchen klare Lese-/Schreibregeln.
- Ein späterer Wechsel zu mehr SoA bleibt möglich, ohne den gesamten Kern zu
  verwerfen.
