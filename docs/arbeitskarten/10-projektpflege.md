# WW-10 – UX, Erweiterbarkeit und historisches Backlog

**Priorität:** P2 für Features · **Status:** offen · **Voraussetzungen:**
Dokumentations- und Bestandsarbeiten unabhängig; Codearbeiten nach betroffenen
Grundlagen aus WW-01/02 und mit Messungen aus WW-03.

## Ziel

Bestehende Wünsche nicht verlieren und das Projekt für weitere Entwicklung,
Tests und langfristige Nutzung verständlich halten.

## Aufgaben

- [ ] Zuständigkeiten im Rahmen von [WW-13](13-kernmigration.md) bei
      tatsächlich betroffenen Änderungen nachvollziehbar auslagern:
      eindeutiger Zustandsbesitz, kleine Schnittstellen und eigene Tests.
      Keine pauschale Zerlegung großer Dateien oder parallelen
      autoritativen Zustände allein aus Stilgründen.
- [ ] Historische Pakete G, D, E, C, F und H anhand vorhandener Quellen und
      Nutzerentscheidungen rekonstruieren. Keine fehlenden Inhalte erfinden.
      B und A enthalten bereits umgesetzte und offene Teile.
- [ ] Historische Reihenfolge B → G → D → E → A → C → F → H als Kontext
      erhalten; tatsächliche Priorität nach Abhängigkeiten und Nutzerziel
      festlegen. Pro Paket Ziel, Daten, Saves, UI, Tests, Performance und
      Abnahme nachtragen.
- [ ] Datenkatalog und JSON-Formate für Fraktionen, Spezies und Traits
      dokumentieren; Validierung und klare Fehlermeldungen planen.
- [ ] Modding-/Plugin-Export und langfristige Save-Kompatibilität bewerten,
      ohne unüberprüfte Kompatibilitätsversprechen.
- [ ] UI-Hilfe an tatsächliche Systeme und Geschwindigkeiten angleichen;
      Karawanen, Embargos, Ereignisse und Auswirkung von Modi erklären.
- [ ] Bewohner-Verfolgung, Ereignisfilter und Debug-Overlay für Framezeit,
      Simulationszeit, Eventlast und Chunk-Bakes mit WW-06/03 abstimmen.
- [ ] Bedienbarkeit und Balance bei 1.000 und im WW-11-Zielprofil bei 10.000
      Bewohnern anhand konkreter Spielszenarien prüfen. Tutorial, Audio und
      Feedback optional separat planen.
- [ ] Bei jeder Umsetzung relevante Karte und README/Roadmap aktualisieren;
      bestätigte Entscheidungen, offene Fragen und aktuelle Messungen
      auseinanderhalten.

## Abnahme

- [ ] Historische Inhalte sind nachvollziehbar oder ausdrücklich als nicht
      rekonstruiert markiert; kein Paket ohne Nutzerentscheidung erfunden.
- [ ] Jedes zur Umsetzung freigegebene Teilfeature hat eigene Tests,
      Dokumentation, Save-/Performance-Auswirkungen und überprüfbare Kriterien.
- [ ] Dokumentation beschreibt die tatsächliche Bedienung und verweist auf
      die aktuelle Roadmap statt widersprüchlicher Listen.

## Fortschritt

- 2026-11-06: Historisches Backlog in der Roadmap erhalten; Details der
  Pakete G/D/E/C/F/H weiterhin unbekannt.
