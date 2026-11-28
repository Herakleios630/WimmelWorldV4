# ADR 0002 — Konfigurierbare kleine Startwelt

Status: entschieden, 2026-11-07

## Entscheidung

V2 startet mit einer **kleinen, konfigurierbaren Testwelt** und behält ein
separates Produktionsprofil für spätere Skalierung.

- kleine Default-Welt für schnelle vertikale Scheiben
- Weltgröße, Siedlungen und Ressourcen sind Konfiguration
- Produktions-/10k-Profil wird nicht mit der Testwelt vermischt
- Kartenversionen und Save-Vertrag berücksichtigen die Größe

## Begründung

Eine zu große Startwelt erschwert frühe Tests und verdeckt Architekturfehler
durch lange Wege und Generierungszeiten. Eine zu kleine Welt darf nicht
unbemerkt als Endabnahme gelten; deshalb bleibt das Produktionsprofil separat.

## Folgen

- Tests laufen standardmäßig klein.
- M2/M3 nutzen ausdrücklich das Produktionsprofil.
- Weltgenerierung, Navigation und Speicher müssen größenunabhängig sein.
- Eine Weltgrößenänderung ist eine versionierte Konfigurationsänderung.
