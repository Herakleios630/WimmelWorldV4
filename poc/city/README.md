# V4 City-Lab (POC)

Hinweis: Dieses Grid-Lab ist die Ausgangsbasis. Das referenznahe
Top-down-Layout liegt in `../cityplan/` (C1/C2).

Straßen-/Parzellengenerator für die bindende 2:1-ISO-Projektion
(D4-028). Der POC erzeugt eine deterministische Grid-Stadt und prüft
Frontabdeckung, Überlappungen, Tür-Anker und Build-Zeit.

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/city/index.html
```

Links:

- `?view=iso` — schematische ISO-Blöcke (Default)
- `?view=top` — Top-down-Plan
- `?seed=7` — anderer Seed
- `?selftest=1` — Selbsttest (7 Checks)

## Generator

- **Raster:** 80×80 Tiles, 1 Tile = 1 m.
- **Blöcke:** 24×24 Tiles, Straßen 2 Tiles. Ein zentraler Block wird Platz.
- **Parzellen:** Reihen- und Gartenhäuser an Nord-/Südstraßen; Breiten
  4–6 (Reihe) bzw. 5–6 (Garten), Tiefe 6. Gärten hinten/seitlich/vorn;
  Reihenhäuser direkt an der Straße, Gartenhäuser mit Türpfad.
- **Haustypen:** Reihe, Gartenhaus, L (Bounding 6×6, 3×3-Hof hinten).
- **Tür-Anker:** `door_tile` an der Front, `door.path` = Pfadkacheln,
  `door.street` = Straßenkachel; der Generator validiert den Anschluss.
- **Platz:** ein Block wird Steinfläche mit Brunnen; keine Häuser.
- **Determinismus:** Seed-RNG, keine Fit-Suche; Hash über Blöcke, Häuser,
  Türen und Tiles.

## KPIs (Seed 7)

| KPI | Wert |
|---|---:|
| Häuser | 46 |
| Reihenhäuser | 26 |
| Gartenhäuser | 15 |
| L-Häuser | 5 |
| Keine Überlappungen | 0 |
| Türen an Pfad/Straße | 46/46 |
| Frontabdeckung | 84,0 % |
| Gartenanteil | 61,2 % der Blockfläche |
| Build-Zeit | ~1–3 ms |
| Determinismus-Hash | `42ce57bd` |

Die Gesamt-Straßenfläche ist bei diesem Testraster hoch (dichter
Grid-Test); der V4-KPI „3–6 Straßen-Tiles/Haus" wird als **Front/Haus**
geführt. Die Blockgröße ist ein Generatorparameter, keine Kunstentscheidung.

## Visuell

- Top-down: Straßen, Blöcke, Gärten, Häuser, Hof-Ausschnitt der L-Häuser,
  gelbe Türkacheln.
- ISO: extrudiertes schematisches Footprint-Modell (2.5D), Türen gelb.
- Die echten Haus-Sprites folgen mit dem 6×6-Painter; die Tür-Anker sind
  bereits im JSON und damit an den Generator/Wegegraph anschließbar.

## Selbsttest

`?selftest=1`: Determinismus, 30–60 Häuser, Reihen-/Garten-/L-Anteil,
Überlappungen, Tür-Pfad-/Straßen-Anbindung, Gartenanteil ≥ 20 %,
Build < 100 ms. Ergebnis: `CITY_PREVIEW_OK` (9/9).

Stand 2026-11-25. Screenshots: `shots/city4_iso.png`,
`shots/city4_top.png`.

## Offene Punkte

- 6×6-Haus-Painter und Sprite-Assembly; aktuell nur Footprints.
- Varianten: Eck-L, Handwerkshöfe, Mindesthof je Beruf.
- Straßenbreiten/Hierarchie (Haupt 3, Gasse 2) und Platzgröße.
- Tür-Anker in V4-Sim/Wegegraph übernehmen; Eingangs-Erreichbarkeit.
- KPI „Straßen-Tiles/Haus" endgültig definieren (Front vs. Gesamtfläche).
