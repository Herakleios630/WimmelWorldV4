# V2-Architektur

## Ziel

Ein kleiner, deterministischer Simulationskern, der 10.000+ individuelle,
weltweit aktive Bewohner plus Tiere ermöglicht, ohne Kameraabhängigkeit und
ohne verstecktes Aussetzen von Ereignissen.

Die folgende Struktur ist eine Zielgrenze, noch keine existierende Klasse.

## Schichten

### 1. Simulationskern

- ganzzahlige Simulationszeit
- fester deterministischer Scheduler mit `(time, seq)`
- getrennte RNG-Streams, mindestens Welt, Agenten, Wirtschaft, Kampf
- kompakte Ereignis-Records
- keine Nodes, keine UI, keine Kamera, keine Engine-Szenen
- pro Agent höchstens der früheste Termin im Scheduler; weitere logische
  Termine bleiben im Agentenzustand

### 2. Welt und Raum

- Karte, Biomes, Ressourcen, Gebäude, Siedlungen in klar getrennten Stores
- eigene Zell-/Chunk-Indizes für statische und bewegliche Dinge
- deterministische Kandidaten- und Gleichstandsreihenfolge
- Versionsnummern für Karte, Gebäude, Wege und Bestände
- Caches sind abgeleitet, nie autoritativ

### 3. Agenten

- Identität und Persistenz
- Bedürfnisse und Raten
- aktive Tätigkeit und Unterbrechungszustand
- logische nächste Termine
- Arbeits-, Wohnungs- und Reisebindung
- Fortsetzungszustand nach Pausen
- lokale bekannte Anbieter/Ziele
- kein großer per-Agent-Dictionary-Zustand in heißen Schleifen

### 4. Entscheidung und Tätigkeit

- Bedürfnisse, Routinen, Dringlichkeit und zulässige Unterbrechungen
- einfache Zustandsautomaten plus Utility-/Prioritätsauswahl
- Commitments und Fortsetzung statt ständigem Hin-und-her-Wechsel
- Arbeit, Versorgung, Schlaf, Reise und Gefahr als getrennte Übergänge
- keine vollständige Neuplanung pro Frame
- externe Wake-ups für Gefahr, Job, Gebäude, Weg und Bestand

### 5. Navigation

- zeitabhängige individuelle Positionen
- Routen-Cache und wiederverwendbare Geometrie
- getrennte Reisezeit, Geschwindigkeit und Startzeit
- hierarchisches Straßenrouting erst nach gemessenem Bedarf
- keine erzwungenen Umwege über Dorfzentren

### 6. Abrechnung und Wirtschaft

- Arbeit, Produktion, Löhne und Bestand sind getrennte Termine
- individuelle Arbeitsintervalle und Reste
- Betriebs-/Haushaltskonten mit deterministischer Materialisierung
- fällige Buchungen vor relevanten Zugriffen, keine zukünftigen
- keine doppelte Buchung zwischen alten und neuen Pfaden
- Warenreservierungen nur explizit und deterministisch

### 7. Persistenz und Replay

- versionierter Save-Vertrag
- Agenten, Termine, Konten, RNG, Scheduler, Event-Sequenz und Konfiguration
- deterministische Rekonstruktion abgeleiteter Indizes
- Fortsetzung nach Save/Load testen, nicht nur Snapshot-Roundtrip
- alte V1-Saves bleiben sichtbar getrennt oder werden ausdrücklich migriert

### 8. Darstellung

- liest ausschließlich Views/Snapshots
- keine Simulation in Nodes, Hover, Minimap oder Kamera
- Chunk-/Instancing-Strategie erst nach Messung
- Kamera, Zoom und Sichtbarkeit verändern keinen Agentenzustand

## Verträge

1. **Ein Zustandsbesitzer:** Jedes Feld hat genau eine autoritative Quelle.
2. **Determinismus:** Gleiche Ausgangslage, Seed, Konfiguration und Eingaben
   ergeben bei gleicher Sim-Zeit denselben relevanten Zustand.
3. **Ereignisordnung:** `(time, seq)` bleibt die Grundordnung. Neue
   Prioritätsklassen sind versionierte Verhaltensänderungen.
4. **Keine stillen Sprünge:** keine Teleports, LOD-gesteuerten Agenten,
   ausgelassenen Events oder künstlichen Zeitgewinne.
5. **Abrechnung vor Zugriff:** Fällige Beiträge werden vor konkurrierenden
   Lese-/Schreibzugriffen materialisiert.
6. **Messbar:** Jede Performancebehauptung braucht Last, Seed, Warm-up,
   Szene, Dauer und Rohdaten.

## Geplante Verzeichnisstruktur

```text
V2/
  project.godot
  README.md
  ROADMAP.md
  TODO.md
  ARCHITECTURE.md
  OLD_DATA.md
  src/
    kernel/
    world/
    agents/
    decisions/
    navigation/
    economy/
    persistence/
    view/
  tests/
  data/
  docs/
```

Diese Struktur wird mit den V2-Slices angelegt. V2-Daten und Assets werden
eigenständig geführt; V1 dient nur als Referenz und wird nicht importiert.
