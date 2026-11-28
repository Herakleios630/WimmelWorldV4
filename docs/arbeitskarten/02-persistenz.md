# WW-02 – Persistenz, Navigation und Replay

**Priorität:** P0 · **Status:** offen · **Voraussetzungen:** Untersuchung sofort;
für Fortsetzungsvergleiche die Testgrundlagen aus WW-01 nutzen.

## Ziel und Ausgangslage

Save/Load und Rückspulen müssen den maßgeblichen Weltzustand und ausstehende
Ereignisse so wiederherstellen, dass der weitere Verlauf bei gleichen Eingaben
dem Kontrolllauf entspricht. Karten-, Simulations- und Balancekonfiguration
gehören zum Vertrag oder müssen nachweislich und versioniert rekonstruierbar
sein.

Im zuletzt geprüften Code ersetzt `world_map.set_state` Kartenarrays und leert
Dirty-Tiles; `_after_restore()` baut den Pathfinder neu auf, aber ein
entsprechender RoadGraph-Neuaufbau bzw. eine Cache-Invalidierung ist nicht
ersichtlich. Dies ist ein gezielt zu reproduzierendes Risiko. Height/Moisture
stehen nicht im Snapshot; Wear wird quantisiert. Die Auswirkungen nicht
vorwegnehmen.

## Aufgaben

- [ ] Für [WW-13](13-kernmigration.md) verhaltensrelevante Modellversion,
      Betriebskonten, individuelle Arbeits-/Lohnreste, logische Termine,
      Zustellungs-Epochen und deren Eventreihenfolge inventarisieren. Pro
      Feld Speichern oder deterministische Rekonstruktion festlegen.
- [ ] Alte Saves vor Aktivierung neuer Regeln ausdrücklich migrieren oder
      sichtbar ablehnen. Vor und nach Buchung und Unterbrechung sowie mitten
      auf Reisen speichern und über Folgeereignisse hinaus mit Kontrollläufen
      vergleichen; keine Doppelbuchung bei gemischten Migrationspfaden.
- [ ] Aktuelle Snapshot-/Save-Version, Reihenfolge der Systeme, Uhr, RNG,
      Scheduler, Akteurs-IDs, Pfade, Waren und Konfiguration inventarisieren.
- [ ] Kontrolllauf und Save/Load mitten auf Bewohner-, Tier- und Karawanenreise
      bis über die Ankunft hinaus vergleichen. Prüfen, dass Waren exakt einmal
      ankommen und keine Ereignisse verloren gehen oder doppelt laufen.
- [ ] Straßen und Gebäude nach Snapshot ändern, zurückspulen und alte/neue
      Routen vergleichen. Pathfinder, RoadGraph, Versionsnummern und
      Pfad-/Routen-Caches einschließlich derselben Kartengröße testen.
- [ ] Laden zwischen unterschiedlichen Weltgrößen und Groß-/Standardwelt
      prüfen: Kartengröße, Kameragrenzen, Systemeinstellungen, Balance,
      Navigation, Minimap und Darstellung.
- [ ] `performance_mode`, Produktions-/Marktparameter und weitere
      verhaltensrelevante Einstellungen in den Save-Vertrag aufnehmen oder
      eine eindeutig versionierte Rekonstruktion nachweisen.
- [ ] Height/Moisture, Wear-Genauigkeit und abgeleitete Indizes untersuchen:
      speichern oder aus versioniertem Seed/Generator reproduzierbar
      rekonstruieren; Auswirkungen und Grenzen dokumentieren.
- [ ] Ausgewählte Lösung für Cache-Neuaufbau und -Invalidierung nach Restore
      testen. Ein vollständiger Wiederaufbau beim seltenen Restore kann
      angemessen sein; kein Voll-Rebuild bei jeder Straßenänderung.
- [ ] Format-/Simulationsversion, ungültige oder nicht unterstützte Saves,
      Migration und ausdrückliche Fehlermeldungen definieren. Keine stillen
      Erfolgsmeldungen für unvollständiges Laden.
- [ ] Replay-Vertrag planen: initialer Zustand, Version/Konfiguration,
      chronologisch geordnete Eingaben, RNG und akzeptierte externe
      Entscheidungen samt Simulationszeitpunkt. Noch keine LLM-Anbindung.
- [ ] Save-Größe, Ladezeit und Keyframe-Kosten an der Großwelt messen und
      Einschränkungen dokumentieren.
- [ ] Beim WW-11-Profil mit 10.000 Bewohnern Save-/Ladezeit, Peak-Speicher und
      Fortsetzung einer aktiven Reise prüfen; ohne vollständiges 10.000er-Profil
      bereits mit kleineren kontrollierten Fällen beginnen.

## Abnahme

- [ ] Test vergleicht relevante Zustände und weitere Ereignisse **nach** dem
      Laden, nicht nur den Snapshot unmittelbar danach.
- [ ] Restore-Szenarien mit gleicher und unterschiedlicher Weltgröße sowie
      veränderten Straßen und Gebäuden haben eindeutige Ergebnisse.
- [ ] Karten-/Systemkonfiguration und Speichervertrag sind dokumentiert;
      unsupported/migrationsbedürftige Saves scheitern sichtbar oder werden
      nachweislich korrekt migriert.
- [ ] Tests, mögliche Kompatibilitätsänderungen und Messbedingungen sind
      dokumentiert.

**Relevante Stellen:** `core/world/world_map.gd`, `core/world/world_system.gd`,
`core/world_sim.gd`, `core/persistence/`, `core/navigation/`, `demo/main.gd`.

## Fortschritt

- 2026-11-06: Planung erstellt; Cache-/Restore-Probleme sind zu verifizieren.

- 2026-11-06: Offscreen-Reise getestet: Speichern mitten auf dem Pfad,
  Wiederherstellen, Fortsetzung und pünktliches Ankommen. Pfad- und
  Routen-Cache invalidieren bei Begehbarkeitsänderungen; 407 Checks grün.
- 2026-11-06: Save-/Lade-Restzeiten der Produktion getestet:
  work_seconds und wage_seconds überstehen den Being-State-Roundtrip.
- 2026-11-06: Ressourcenindex nach Map-Save/Load gegen lineare Referenz
  geprüft; Auswahl bleibt gleich. Produktionsreste work_seconds und
  wage_seconds getestet.