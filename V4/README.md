# V4 — Grid-City + House/Prop-Kit

Status: **Dokumentation und Art-POCs, kein Spielcode.**
Stand: 2026-11-25. V4 ist ein eigener Ordner (D4-014); der Simulationskern
wird aus dem V3-Pin kopiert (`docs/v4-pin.md`).

## Was V4 ist

- **Grid-City:** orthogonale Stadt, H/V-Straßen, Stadt füllt ihre Hülle.
- **2:1-ISO (Diamant) ist bindend** (D4-028); die Simulation bleibt im
  Kachelraum, geändert werden nur Screen-Transform, Sort, Input, Anker,
  Okklusion und Atlanten.
- **Index-Art:** Index-PNGs (R = Material, A = Deckung), Farbe zur Laufzeit
  über Paletten; Blockouts liefern Flächen, Normalen und Okklusion.
- **House-Kit + Props:** L-Haus, 6×6-Standardhaus, Zäune, Mauern, Tore,
  Bäume, Sonderbauten durch dieselbe Pipeline.
- **Terrain:** Tile-ID-Ground-Shader mit 2×2-Gewichten, Weltmustern,
  Schnee- und Wear-Masken; keine Boden-Tilesets.

## Aktueller Inhalt

| Pfad | Inhalt |
|---|---|
| `docs/v4-plan.md` | Ziel, Scope, Meilensteine, V4-vs-V3 |
| `docs/v4-roadmap.md` | Master-Roadmap: Scope-Freeze, offene Arbeit, Reihenfolge (2026-11-26) |
| `docs/v4-decisions.md` | Entscheidungen D4-001…D4-029 und offene Punkte |
| `docs/v4-art.md` | Index-Bänder, Paletten, Pipeline, 2:1-ISO, Terrain/Vegetation |
| `docs/v4-city.md` | Grid-City-Spezifikation, Parzellen, Mauer, KPIs |
| `docs/v4-assets.md` | Vertrag für Bäume, Zäune, Mauern, Tore, Mühlen, Türme |
| `docs/v4-assets-roadmap.md` | Backlog: fehlende Assets, POI-Ausbau, Prioritäten (2026-11-26) |
| `docs/v4-terrain.md` | Welt-/Terrainplan: 71 km, Makro-Höhe, Hydrologie, Material, Stadt, Shader |
| `docs/v4-asset-pipeline.md` | Verbindliche Asset-Bau-Pipeline: Normals, UVs, QA, Migration |
| `docs/v4-next.md` | Nächste Schritte, POC-Stand, Abnahmekriterien |
| `docs/v4-pin.md` | V3-Pin: Commit, Tag, kopierbarer Sim-Kern |
| `poc/housekit/` | L-Haus, Row S/M/L/XL, Farm2 klein/groß/Langhaus; 28+23+24 Tests |
| `poc/terrain/` | Tile-ID-Shader, Height/Relief, Sonne, Wear; 19 Tests |
| `poc/city/` | Grid-/Parzellengenerator, Tür-Anker; 9 Tests |
| `poc/cityplan/` | Referenzplan, POI-Planer (19/25), Settlement-Map; Kit-Footprints/Höhe |
| `poc/props/` | 72 Assets (Bäume/Zäune/Mauern/Stadtmauer/Türme/Tor/Scatter/Brücken/Markt); 27 Tests |

| `poc/chunks/` | Chunk-City: POI-Docking/Merge, BSP, Wand; 50 Tests |

| `poc/church/` | Kapelle/Pfarrkirche/Stadtkirche/Kathedrale/Kloster/Tempel; 15 Tests |

| `poc/castle/` | Keep/Palas/Torhaus mit Zugbrücke/Kapelle/Brunnen; 15 Tests |

| `poc/town/` | Rathaus/Gilde/Markthalle/Inn/Spital/Bad/Korn/Lager/Mühlen; 14 Tests |

| `poc/craft/` | 10 Berufe, 3 Hüllen, Hofprops; 15 Tests |

| `poc/nature/` | Tiere/Vegetation/Kahn/Ruine; 19 Assets, 7 Tests |

| `poc/_pipeline/` | Shared Blender-/Painter-Helper: Innenpunkt-Normals, Per-Face-Licht, QA |

| `poc/world/` | Weltgenerator W1/W2: 71 km, Höhe/Flüsse/Biome/Nationen/Sites, `WORLD_OK` |

| `poc/settlements/` | S1a/S1b: 90 Sites/3 Nationen, Dorf-/Kirchdorf-Pläne, Felder, `SETTLEMENTS_OK` |

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

- `/housekit/iso_l.html?selftest=1`
- `/terrain/index.html?selftest=1&winter=1`
- `/city/index.html?selftest=1&seed=7`
- `/cityplan/index.html?selftest=1&seed=7`
- `/cityplan/poi_plan.html?selftest=1&tier=stadt&seed=7`
- `/cityplan/tier_map.html?selftest=1&tier=dorf&seed=7`
- `/props/index.html?selftest=1&snow=1`

- `/chunks/index.html?selftest=1&v=7`

- `/church/iso_church.html?selftest=1`

- `/castle/iso_castle.html?selftest=1`

- `/town/iso_town.html?selftest=1`

- `/craft/iso_craft.html?selftest=1`

- `/nature/iso_nature.html?selftest=1`

## V3-Pin

```
Tag:     v3-pin-v4 (lokal, nicht gepusht)
Commit:  0d97fc0c9e2b1e9b5b15c4d7aa695068771835df
Datum:   2026-11-25 13:38 +0100
Branch:  main
Status:  Arbeitsbaum clean (104 Dateien, 12.912 Zeilen)
Details: docs/v4-pin.md
```

## Nächster Schritt
Worldgen (71 km, 0–1200 m, Flow-Hydrologie), dann Tier-Siedlungen + echte
Footprints/POI-Docking und Platzierung. Der Scope ist eingefroren:
`docs/v4-roadmap.md` ist die maßgebliche Reihenfolge; offen ist dort nur
A6 (L/U-Platzhalter) und die W/S/A7/R/M/V-Punkte.