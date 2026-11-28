# ADR 0004 — Benchmark- und Vergleichsbasis

Status: entschieden, 2026-11-07

## Entscheidung

Jede V2-Messung dokumentiert mindestens:

- V2-Version/Commit oder eindeutige Build-ID
- Szenario und Weltgröße
- Seed
- Warm-up und Messdauer
- Anzahl und Art der Agenten/Betriebe
- Cache-/Restore-Zustand
- Hardware und Godot-Version
- Events gesamt und Events je Kategorie
- Wandzeit, p50/p95/p99, Maximum
- fachliche Werte: Bestand, Löhne, Reste, Agentenzahl

M2 und M3 werden getrennt abgenommen:

- **M2:** drei vollständige Produktionsläufe mit allen WW-11-Kriterien.
- **M3:** separater grafischer Lauf mit Kamera, Zoom, UI und Rendering.

Kurzbenchmarks, Headless-Läufe und technische Dichteprofile sind
Vorauswahl, kein M2-/M3-Nachweis.

## Folgen

- Benchmark-Skripte schreiben reproduzierbare Rohdaten.
- Vorher/Nachher nur bei identischer Last, Seed, Warm-up und Cachezustand.
- Performancegewinne ohne fachliche Korrektheit werden nicht akzeptiert.
