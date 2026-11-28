# V4 Props-Lab (POC)

Beweis, dass die Haus-Pipeline auch für Bäume, Zäune, niedrige Mauern,
Stadtmauer, Tor und Feld/Ernte funktioniert: Low-Poly-Körper → projizierte
Face-IDs → Blender-ID-Render → `faces_px`/Normalen → Index-Painter. Fünf
Baumarten mit je drei Varianten (A/B/C) ersetzen den alten Box-Baum; Zäune,
Mauern und Stadtmauer bleiben echte 1×1-Module mit Sockets; Garbe,
Vogelscheuche, Pflug, Egge, Heuhaufen-Variante, Kornkorb, Sense und
Bienenkorb ergänzen die Feld/Ernte-Gruppe.

## Start

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

```
http://127.0.0.1:8768/props/index.html
```

- `?snow=1` — Schnee
- `?time=0..24` / `?doy=1..365` — Ephemeride Muenster 51,96 N
- `?normalView=1` — RGB-Normalen mit Face-ID-Labels/Kanten
- `?masks=1` — Face-IDs
- `?selftest=1` — Selbsttest (38 Checks)
- `?zoom=1|2|3` — Detailansicht
- `?palette=p03` — andere Palette
- `?shot=market|market_zoom|flags|street|field|field_zoom` — Screenshot-Fokus
- `?shot=citywall` / `?shot=citywall_zoom` — ältere Screenshot-Fokusse

## Bäume

| Art | Asset A/B/C | Höhe | Krone | IDs |
|---|---|---|---|---|
| Eiche | `tree_oak`, `tree_oak_b`, `tree_oak_c` | 5,8–6,6 m | 3,2–3,4 m | 1 Stamm, 2 Laub |
| Buche | `tree_beech`, `tree_beech_b`, `tree_beech_c` | 6,5–7,4 m | ~2,4 m | 1 Stamm, 7 helles Laub |
| Birke | `tree_birch`, `tree_birch_b`, `tree_birch_c` | 6,8–7,3 m | ~1,8 m | 5 Birkenrinde, 7 helles Laub |
| Fichte | `tree_spruce`, `tree_spruce_b`, `tree_spruce_c` | 7,5–7,9 m | 2,1–2,6 m | 1 Stamm, 6 Nadel |
| Tanne | `tree_fir`, `tree_fir_b`, `tree_fir_c` | 6,8–7,6 m | 3,1–3,4 m | 1 Stamm, 6 Nadel |

A ist der bisherige Baum, B/C sind parametrische Formvarianten
(`TREE_VARIANTS` im Build-Skript): Anzahl, Position und Radius der Loben
bzw. Kegel, Breite/Höhe und leichte Neigung/Verschiebung variieren
deterministisch. Sphären: 8 Segmente × 5 Ringe. Kegel: 8 Seiten.
Kronen und Kegel sind asymmetrisch versetzt; die Kollision bleibt
1 Kachel, die Krone darf optisch überstehen.

Die Nadelbäume behalten ihre spitze, rein kegelige Silhouette ohne Kappe,
Plattform oder Kegelstumpf. Schnee an steilen Nadel-/Laubflächen entsteht
stattdessen painter-seitig über eine materialabhängige Adhäsion (`snowNz`),
nicht über zusätzliche Geometrie. Face-IDs: 1 Holz, 2 Laub, 3 Stein,
5 Birkenrinde, 6 Nadel, 7 helles Laub, 8 Wehrgang.

## Niedrige Mauer

| Asset | Footprint | Höhe | Dicke | IDs | Sockets |
|---|---|---|---|---|---|
| `wall` | 1×1 | 1,15 + 0,12 m Deckplatte | 0,35 m | 3 Stein | x = ±0,5 |
| `wall_end` | 1×1 | 1,15 + 0,12 m | 0,35 m | 3 Stein | x = +0,5 |
| `wall_corner` | 1×1 | 1,15 + 0,12 m | 0,35 m | 3 Stein | x = +0,5, y = +0,5 |
| `wall_t` | 1×1 | 1,15 + 0,12 m | 0,35 m | 3 Stein | x = ±0,5, y = +0,5 |

Die niedrige Mauer liegt sichtbar auf Zaunhöhe; Zustände und Sockets
bleiben unverändert.

## Stadtmauer

| Asset | Footprint | Körper | Wehrgang | Zinnen | Sockets |
|---|---|---|---|---|---|
| `city_wall` | 1×1 | 4,8 m | 4,8 m (ID 8) | 2 | x = ±0,5 |
| `city_wall_end` | 1×1 | 4,8 m | 4,8 m | 1 + Abschluss | x = +0,5 |
| `city_wall_corner` | 1×1 | 4,8 m | Kreuzung | 3 | x = +0,5, y = +0,5 |
| `city_wall_t` | 1×1 | 4,8 m | Kreuzung | 4 | x = ±0,5, y = +0,5 |

Körper 4,8 m (zwei Geschosse), Wehrgang als helles Steinband ID 8 exakt
auf 4,8 m. Aussenkante lokal −y. Zinnen: Stein-ID 3, 0,35 m breit,
0,7 m hoch, pro Modul bei x = ±0,25; innen Brüstung 0,3 m; dazwischen
der Gang. Zinnen und Brüstung laufen im 0,5-m-Raster über Modulgrenzen.
Ecke/T kreuzen den Wehrgang; das Endstück schliesst mit einer
Endpfeilervorlage.

Das Tor `gate` ist 3×2, H 5,2 m: zwei Turmblöcke mit je zwei Zinnen,
Bogen 2,0 × 3,2 m durch 2,0 m Tiefe (8-stufig), Wehrgang 4,8 m über dem
Bogen, seitliche Maueranschlüsse bei x = ±1,5 auf 4,8 m. Zwei offene
Holzflügel (ID 1) stehen an den Bogenseiten; die 1,86 m breite Mitte
bleibt begehbar (Deko-Kollision später).

## Scatter

| Asset | Footprint | Form / Höhe |
|---|---|---|
| `barrel` | 1×1 | 8-seitiges Fass, 0,6 m dm, 0,9 m, Holzdauben + Metallreifen |
| `crate` | 1×1 | 0,8 × 0,8 × 0,8 m Kiste, Planken und Eckpfosten |
| `sack` | 1×1 | 0,5 × 0,5 × 0,7 m Sack (ID 9), oben gebunden |
| `cart` | 1×1 | Handkarre ~1,2 × 0,7 m, zwei Räder, Deichsel |
| `wagon` | 2×1 | vierraedriger Wagen ~2,2 × 1,0 m |
| `well` | 1×1 | Steinring 0,9 m, Wasser (ID 11), zwei Pfosten, Dach, Eimer |
| `statue` | 1×1 | Steinsockel + Obelisk, ~2,2 m |
| `trough` | 1×1 | Holztrog mit Wasser (ID 11) |
| `woodpile` | 1×1 | gestapelte Rundholzscheite |
| `ladder` | 1×1 | Holzleiter 0,4 × 1,8 m |
| `bench` | 1×1 | Holzbank |
| `haystack` | 1×1 | Heuhaufen ~1,8 m (ID 10) |

Material-IDs: 1 Holz, 3 Stein, 4 Metall, 9 Stoff/Sack, 10 Heu/Stroh,
11 Wasser. Symmetrische Assets (Fass, Kiste, Statue, Heuhaufen) haben
weniger unterscheidbare Rotationen; der Selbsttest prüft je Asset die
erwartete Anzahl.

## Brücken

| Asset | Footprint | Form |
|---|---|---|
| `bridge_deck` | 2×2 | Holzdeck 0,7 m, ohne Geländer |
| `bridge_rail` | 2×2 | Deck mit Geländer auf einer Längsseite |
| `bridge_rail2` | 2×2 | Deck mit Geländern auf beiden Längsseiten |
| `bridge_abutment` | 2×2 | Steinwiderlager unter dem Enddeck |
| `bridge_pier` | 1×1 | Steinpfeiler unter dem Deck, Top 0,55 m |

Composer: Breite 2/4/6 m (`rail2` | `rail+rail` | `rail+deck+rail`),
Länge 4/8/12/16 m (2-m-Module), Widerlager unter beiden Enden, Pfeiler
alle 4 m, Geländer nur aussen und durchgehend; Vorschau über einem
Wasserstreifen. Sockets: Deck/Rail 4 × bei ±1,0 m, Widerlager 2 ×,
Pfeiler-Top bei (0, 0, 0,55). Schnee auf Deck und Geländer.

## Türme

| Asset | Footprint | Körper | Zinnen | Dach | Sockets |
|---|---|---|---|---|---|
| `tower_wall` | 2×2 | 7,2 m | 4/Seite = 16 | offen | x/y = ±1,0 |
| `tower_wall_roof` | 2×2 | 7,2 m | 0 | Pyramidendach 2,6 m | x/y = ±1,0 |
| `tower_gate` | 3×3 | 8,4 m | 6/Seite = 24 | offen | x/y = ±1,5 |
| `tower_gate_roof` | 3×3 | 8,4 m | 0 | Pyramidendach 3,0 m | x/y = ±1,5 |

Stein-Ashlar-ID 3, Sockel/Plinthe, auskragender Wehrgang (ID 8),
niedrige Brüstung, Zinnen 0,35 × 0,7 m im 0,5-Raster, Holztür (ID 1),
drei Schlitze je Seite (ID 13), Dach ID 12 mit Reihen und Knauf.
Wandanschluss auf 4,8 m: Die Stadtmauer stösst seitlich an, der Turm
bleibt höher; im Turm läuft kein zweites Mauerband. Die
Kompositionsreihe zeigt Stadtmauer + Turm + Stadtmauer.

Schiessscharten: 2 (2×2) bzw. 3 (3×3) je Seite und Geschoss,
0,22 × 1,1 m, angedeutete Kreuzform, ID 13, an allen vier Seiten;
dunkel mit 1-px-Kante, sichtbar auch bei 1×; Detail-Shot bei 3×.

Tiefenordnung: `isoDrawOrder(items)` sortiert alle Sprites (Mauer, Turm,
ggf. Dach) nach `depth = Footprint-x + y` aufsteigend; bei gleichem
depth tie-break `z`, dann screen-y. Mauern mit grösserem x+y (Süd/Ost)
werden nach dem Turm gezeichnet und verdecken seinen unteren Körper;
Mauern dahinter davor. Nie nach Asset-Typ oder Einfügereihenfolge
sortieren. Zwei Vorschauen: „Turm hinter Frontmauer“ und „Turm vor
Mauer“.

## Markt/Straße (A4)

| Gruppe | Assets | Footprint | IDs / Sockets |
|---|---|---|---|
| Markt | `market_stall_1x2`, `market_stall_2x2`, `market_table`, `market_scale`, `market_basket`, `display_veg/fish/bread`, `market_cross` | 1×2, 2×2, 1×1 | 1 Holz, 4 Metall, 15 Auslage |
| Fahnen | `flag_wall`, `flag_gate`, `flag_house`, `sign_hanging` | 1×1 | 1 Pole, 14 Tuch; Sockets am Rand |
| Wehr | `portcullis`, `wall_stairs` | 2×1, 1×2 | 4 Gitter, 1 Rahmen; 2 Sockets ±1,0 |
| Straße | `brazier`, `lantern`, `wall_torch`, `puddle`, `straw_patch`, `dung_patch`, `clothesline`, `flower_box` | 1×1, 1×2 | 11 Wasser, 16 Glut, 17 Erde |

Alle 23 neuen Assets nutzen dieselben 4 Rotationen, kompakte Footprints,
Kontur und Schnee auf Oberseiten. Fahnen und Portcullis haben nur die
sinnvollen Socket-Punkte (Befestigung bzw. Toröffnung). Bestehende 49
Assets und ihre Bake-Daten bleiben unverändert.

## Feld/Ernte (A5)

| Asset | Footprint | Form / Höhe | IDs |
|---|---|---|---|
| `sheaf` | 1×1 | Garbe mit Strohband, Holzstab und Ähren, ~1,3 m | 1 Holz, 9 Stoff, 10 Heu |
| `scarecrow` | 1×1 | Kreuzpfahl, Stoffrock, Strohkrone, ~1,9 m | 1 Holz, 9 Stoff, 10 Heu |
| `plough` | 1×2 | Hakenpflug mit Sterz, Schar und Sech, ~1,0 m | 1 Holz, 4 Metall |
| `harrow` | 1×2 | Rahmenegge mit Zinken und Zugöse, ~0,2 m | 1 Holz, 4 Metall, 9 Stoff |
| `haystack_b` | 1×1 | breiter Heuhaufen mit Mittelpfahl, ~1,5 m | 1 Holz, 10 Heu |
| `grain_basket` | 1×1 | geflochtener Kornkorb mit Schaufel, ~0,6 m | 1 Holz, 10 Heu |
| `scythe` | 1×1 | Sense mit Sensenblatt und Stoffgriff, ~1,5 m | 1 Holz, 4 Metall, 9 Stoff |
| `beehive` | 1×1 | Strohkorb mit Holzreifen und Flugloch, ~0,9 m | 1 Holz, 10 Heu |

Alle acht Assets werden mit denselben vier Rotationen gebacken, haben
kompakte Footprints, Kontur und Schnee auf den Oberseiten. Der
Feldrand-Zaun besteht aus den bestehenden Modulen `fence`,
`fence_end`, `fence_corner`, `fence_gate`; als Feldkarren dient das
bestehende `cart`. Die 72 vorhandenen Assets und ihre Bake-Daten bleiben
unverändert.

## Bake

`poc/props/blockout/build_props_iso.py` → `proj/` →
`embed_props_iso.py` → `blockout/prop_iso_data.js`. Vier Rotationen
(0/90/180/270), 1 Tile = 1 m, `MARGIN=6`. Inkrementell:

```powershell
blender.exe -b --factory-startup -P blockout/build_props_iso.py -- `
  --out blockout/proj --only tower_wall,tower_wall_roof,tower_gate,tower_gate_roof
```

Die Meta-Daten enthalten `sockets` (±0,5, Tor ±1,5, Brücke ±1,0,
Turm ±1,0/±1,5, Fahne ±0,5, Portcullis ±1,0), `socket_points` mit z,
`audit` (Bounding-Box, Wehrgang-z, Zinnenzahl) und `spec` (Footprint,
Körper, Dach).

## Lab-Ansicht

- Baum-Abschnitte je Art: „Eiche/Buche/Birke/Fichte/Tanne · A/B/C“,
  je 3 Assets × 4 Rotationen.
- Abschnitte „Zäune“, „Niedrige Mauer“, „Stadtmauer“, „Tor“ mit
  Ketten X/Y für Zaun, niedrige Mauer und Stadtmauer.
- Abschnitt „Scatter · Kleinteile“ mit 12 Assets und 4 Rotationen.
- Abschnitt „Brücken · Module“ mit Composer (Breite 2/4/6, Länge
  4/8/12/16, Wasserstreifen) und Segmentkarten.
- Abschnitt „Türme“ mit 4 Assets × 4 Rotationen und der
  Kompositionsreihe „Stadtmauer + Turm + Stadtmauer“.
- Abschnitte „Markt · Stände, Auslagen, Kreuz“, „Fahnen · Banner ·
  Schild“, „Wehr · Portcullis · Maueraufgang“ und „Straße · Kleinkram“.
- Abschnitt „Feld/Ernte · Garbe, Scheuche, Gerät“ mit 8 Assets und 4
  Rotationen; `?shot=field` zeigt zusätzlich die Feldrand-Zaunkette aus
  bestehenden Modulen und den bestehenden Feldkarren, `?shot=field_zoom`
  die 3×-Detailansicht.
- Zoom 1×/2×/3× für die Detailprüfung (Karten spannen bei 2×/3× über die
  volle Breite).
- Ketten: geschlossene 6-Modul-Ketten in X- und Y-Achse,
  Socket-Fugen bei ±0,5.
- Cache-Buster: `paint_props.js?v=29`.

## Painter

- `paint_props.js`: `faces_px` per ID, Depth-Pick, Normalen, flächenlokale
  UVs: Holz/Birkenrinde, Laubcluster (dunkel bis hell), Nadel, Stein,
  Stadtmauer-Wehrgang (ID 8 heller Stein), Stoff/Sack (ID 9), Heu/Stroh
  (ID 10), Wasser (ID 11), Schiefer-/Holzdach (ID 12) mit Reihen,
  Schlitze (ID 13), Fahne/Tuch (ID 14, Streifen), Auslage (ID 15,
  Gemüse/Fisch/Brot/Blüten), Glut/Flammen (ID 16, Rot mit hellen
  Kernen), Erde/Dung (ID 17), Kontur, Schnee auf `nz > 0.38` (Dither)
  inkl. Sphären-/Kegeloberseiten.
- Steinmuster: Stadtmauer/Tor als Ashlar (Lagen 4 px, Steine 8–14 px,
  pro Lage versetzt, 1-px-Fugen, 3 Tonstufen, Kantenlicht oben). Niedrige
  Mauer als ruhiger Bruchstein (Lagen 3 px, Steine 4–8 px, versetzt).
  Zinnen/Torpfeiler haben eigene kleinere Blockflächen, Deckplatten sind
  ruhige Platten, der Wehrgang (ID 8) ist heller. Kein Pixelrauschen.
- Schnee-Adhäsion nur für IDs 2/6/7: `snowNz = nz + (1 - nz) * 0.40`
  hebt steile Laub-/Nadelflächen an die Schneeschwelle; die Deckung wird
  weich auf `snowNz` aufgetragen und gedithert, damit Kronen/Kegel nicht
  flächig weiß werden. Stein/Holz und Rinde (ID 5) bleiben bei `nz > 0.38`.
- Bäume und Zäune bleiben geometrisch und in der Malerei unverändert.

## Selbsttest

`?selftest=1`: 320 Ansichten (80 Assets × 4), 38 Checks:
100 % Maskendeckung, Normalen/Polygone, Sprite-Größen aus Meta-Daten,
Schnee verändert alle 320 Sprites, deterministischer Painter-Hash,
erwartete Rotationen je Asset unterscheidbar, Socket-Geometrie
(Module ±0,5, Tor ±1,5, Brücke ±1,0, Turm ±1,0/±1,5, Fahne,
Portcullis), niedrige Mauer
1,15 + 0,12 m / 0,35 m, Stadtmauer-Wehrgang 4,8 m, 2 Zinnen/Modul,
Tor 3×2 m / H 5,2 m / Bogen 2,0 × 3,2 m, Tor-Sockets 4,8 m, steile
Nadel-/Laubflächen mit Schnee, keine künstliche Kappe/Plattform,
Formvielfalt A/B/C je Art, Scatter 12 + Brücken 5 vorhanden,
Brücken-Sockets ±1,0 / Pfeiler 0,55, Composer 2×4, 4×8, 6×12, 6×16,
Türme 4 (Footprint 2×2/3×3, Körper 7,2/8,4 m, Zinnen 16/24, Dach,
Schlitze/Tür, Sockets 4,8 m), Schiessscharten ID 13 je Rotation
(2–3 je Seite/Geschoss, Pixel- und Flächenmenge), Turm/Mauer-Draw-Order
(Frontmauer nach Turm), Pixelprobe Front/Back (Mauer- bzw. Turmfarbe im
Overlap), Markt/Straße 17 Assets mit Footprints, Fahnen-Pole (ID 1) +
Banner (ID 14) je Rotation, Portcullis 2×1 mit Gitter ID 4 und Sockets
±1,0 sowie neue IDs 14/15/16/17, Feld/Ernte 8 Assets mit Footprints und
Material-IDs (Holz/Metall/Stoff/Heu), Feld-Assets je 4 Rotationen mit
Schnee- und Determinismus-Probe, Tag/Nacht-Differenz ueber Sonne/Mond,
RGB-Normal-View und Detail-/AO-Pass (Sockel/Plinthe, Eckquader, Gesimse,
Scharten-/Fenstergewaende, Maueranker, Konsolen, Traufe, Basis-/Nordmoos,
Efeu, Risse, Wasser-/Russraender, Kontaktschatten) auf bestehenden
Materialbaendern. Ergebnis: `PROPS_PREVIEW_OK` (38/38).

Stand 2026-11-26. Screenshots (1500×950, headless):
`shots/props_day.png` (Markt 12 h), `shots/props_night.png` (Markt 22 h),
`shots/props_detail.png` (Stadtmauer/Tor/Niedrige Mauer, 3×, 12 h),
`shots/props_normal.png` (Markt, Normal-View),
`shots/props_scatter_summer.png`, `shots/props_scatter_snow.png`,
`shots/props_bridge_4x8.png`, `shots/props_bridge_6x12.png`,
`shots/props_bridge_6x16.png`, `shots/props_bridge_zoom.png`,
`shots/props_towers_summer.png`, `shots/props_towers_roof.png`,
`shots/props_towers_snow.png`, `shots/props_towers_zoom.png`,
`shots/props_towers_slits.png`, `shots/props_towers_slits_zoom.png`,
`shots/props_towers_order_front.png`, `shots/props_towers_order_back.png`,
`shots/props_towers_order_zoom.png`,
`shots/props_market.png`, `shots/props_market_snow.png`,
`shots/props_market_zoom.png`, `shots/props_flags.png`,
`shots/props_street.png`,
`shots/props_field.png` (Feld/Ernte + Feldrand + Karren),
`shots/props_field_snow.png` (Feld/Ernte mit Schnee),
`shots/props_field_zoom.png` (Feld/Ernte, 3×).
Ältere Motive: `props_citywall_summer/snow/zoom.png`.

## Performance

Wie Castle: `HK.ephem.litRGBAFaces` beleuchtet pro Face statt pro Pixel,
Lit-RGBA wird je Sprite in 0,25-h-Stufen gecacht, Offscreen-Canvas +
Dirty-Flag und 40-ms-Slider-Throttle vermeiden Mehrfacharbeit.
`IntersectionObserver` rendert nur sichtbare Karten; Composer/Ketten sind
ebenfalls Dirty-Slots. Painter-Hashes und Selbsttest bleiben unveraendert.

## Normal-Audit

Turm-Pyramiden (ID12), Markt-Awning/Fischschwanz (ID14/15) und Brunnendach
(ID1) hatten 45°/40°-Naeherungsnormalen bzw. unnormierte Vektoren. Jetzt aus
der Geometrie berechnet; Neubake aenderte nur diese Normalen, Masken/Polygone/
Depth blieben identisch. Offene Gerueste (Leiter, Stege, Staende, Fallgitter) behalten ihre
Durchsichten; geschlossene Mauern/Tuerme haben keine Innenflaechen.
Shots: `shots/props_normal_audit.png`, `shots/props_tower_fix.png`.

## Offene Punkte

- Tor/Kollision: die Öffnung ist begehbar, aber noch nicht an die
  Deko-/Bewegungskollision angebunden.
- Scatter/Brücken: Platzierung, Kollision und Instancing noch offen.
- Integration in City/Terrain (Platzierung, Okklusion, Instancing).
- Sonderbauten: Wasserrad und Windmühle (siehe `V4/docs/v4-assets.md`).
