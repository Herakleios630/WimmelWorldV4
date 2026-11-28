# Town ISO

Eigenstaendiger A3-Asset-POC fuer die Stadtbauten. Pipeline wie `housekit`:
Blender-ID-Render, Index-Painter, 2:1-ISO, vier Rotationen, Tag/Nacht/Zeit,
Normal-View, Schnee und deterministische Seeds. Keine anderen POCs oder
Dokumente werden veraendert.

## Dateien

- `blockout/build_town_iso.py` — Blender-ID-Render, Meta, 4 Rotationen.
- `blockout/embed_town_iso.py` — Bake nach `blockout/town_iso_data.js`.
- `paint_town_iso.js` — Index-Painter, Paletten, Masken, Fenster, Schilder.
- `iso_town.html` — Labor, Selbsttest, PNG/JSON-Export, Screenshot-Modus.
- `shots/` — gepruefte Screenshots.

## Assets

| Key | Footprint | Merkmale |
|---|---|---|
| town_hall | 8x10 | Arkade, Turm, Uhr auf vier Seiten, Stein |
| guildhall | 6x8 | Steinsockel, Fachwerk, Schild |
| market_hall | 8x12 | offene Bogen, Markt-Awning, Schild |
| inn | 6x8 | Fachwerk, Stall mit Heu, Schild |
| hospital | 8x12 | Stein, Kapelle mit Kreuz |
| bathhouse | 5x7 | Stein, Rauchabzug |
| granary | 6x8 | Hochboden auf Steinpfosten, Treppe |
| warehouse | 8x12 | grosses Tor, Kranbalken, Schild |
| watermill | 4x6 | Wasserrad mit Felgen/Speichen/Schaufeln/Achse, Gerinne |
| windmill | 4x4 | Bockwindmuehle, Bock, Heckleiter, kompakte Kappe, vier Segel |
| windmill_tower | 4x4 | Turmwindmuehle, runder Steinturm, Kappe mit Ring, Galerie, vier Segel |
| windmill_smock | 6x6 | Hollaenderwindmuehle, octagonaler Holzkoerper, Octagon-Galerie/Kappe |

Alle Fussabdruecke sind exakt. Die Muehlen und der Hafen sind optionale
A3-Ergaenzungen; der Hafen ist nicht umgesetzt. Die Muehlen sind die
einzigen neu gebauten Assets; die uebrigen Town-Assets bleiben unveraendert.

## IDs

Holz 1, Fachwerk 2, Stein 3, Metall 4, Boden 20, Arkade 21, Tuer 37,
Tor 40, Heu 41, Dach 43, Uhr 45, Schild 46, Glas 47, Tuch 48,
Wasser 49, Rad 50, Steinkante 51, Treppe 52.

## Fenster

`windowPlan` verteilt Fenster auf allen `wall_*`-Fassaden, auch auf langen
Waenden und runden Turmsegmenten. Spaltenzahl aus Breite / 1,0-1,5 m,
Zeilen je Geschoss (maximal 4), Randzonen fuer Tueren/Tore/Ecken werden
ausgespart. Die Sichtbarkeit wird pro Pixel ueber `faces_vdepth`
(Vertiefen) geprueft; teilweise verdeckte Fenster zaehlen ab 50 %
sichtbar. Kein kompakter Fensterblock; der Selbsttest prueft
Fassadenverteilung und Raster.

## Detail-Pass

Textur-/Detailniveau Richtung L-Haus ohne neue Bauteile: Sockel/Plinthe,
Eckquader, Gurt- und Kranzgesims, Fenstergewaende/Sohlbaenke/Stuerze,
Balkenkoepfe/Maueranker, Konsolen, Trauf- und Ortgangkanten,
Basisverschmutzung, Moos am Sockel/Nordseite, Risse/Wasserraender sowie
AO unter Traufe, Fenstern und Ecken. Alles deterministisch aus Rolle, UV,
Normalen und Seed; Palettenbaender bleiben unveraendert.

## Wassermuehle

Das 4x6-Haus bleibt unveraendert; das Wasserrad sitzt an der oestlichen
Langkante, Achse X bei `x=4.16`, Mitte `y=3.0`, `z=1.75`, Radius `1.75`,
Breite `0.26`. Die Felge ist ein elliptischer Torus (18 Segmente,
6 Rohrsegmente) von `R=1.30..1.75`, je 8 Speichen pro Seite, 16
Schaufelbretter zwischen den Felgen, Nabe und Achse als Zylinder.
Das Rad ist im YZ-Schnitt ein echter Kreis; die 2:1-Projektion zeigt die
erwartete isometrische Ellipse, keine Scherung. Die Normalen werden pro
Vertex interpoliert.

Anschluss: Lagerbock `x=3.70..3.80`, Stuetzbalken `x=3.78..4.08`,
Achse `x=3.88..4.39` durch die Ostwand, Wandlager `x=3.96..4.04`,
Nabe `x=3.97..4.35`, Obergraben `x=3.72..4.42`, `y=2.45..3.55`,
`z=3.36..3.54`; Gerinne `x=3.78..4.50`, `y=0.90..5.10`, Wasser bei
`z=0.08`. Radunterkante `z=0.0` taucht in das Gerinne. Normals/UV:
Torus ID 50, Speichen und Schaufeln ID 1, Achse/Nabe/Lager ID 4,
Wasser ID 49; der Selbsttest prueft Rollen, Wasserpixel und Achsrichtung.

## Windmuehlen

Recherche-Bauweisen: Bockwindmuehle (Postmill, ganzer Bock dreht auf
Mittelpfosten und Kreuzbalken, Heckleiter am Schwanzende), Hollaender-/
Smockwindmuehle (fester Holzkoerper auf Steinbasis, umlaufende Galerie,
drehbare Kappe, vier Segel, Windrose/Fantail) und Turmwindmuehle
(Steinturm, drehbare Kappe, vier Segel). Die Segel sind vier Gitterrahmen
aus Stock, Ruten und Stoff, Breite nach Ordnung; keine Boxfluegel.

- `windmill` 4x4: Bock mit Trestle/Kreuzbalken, Schwanzbalken, Heckleiter,
  kompakter Kappe und kompakteren vier Segeln, Tuer, Fenster.
- `windmill_tower` 4x4: runder, leicht geboeschter Steinturm (12 Segmente,
  Hoehe 1,16x Durchmesser) mit glatten Randnormalen, Kappe 0,9x Turmbreite
  mit Ueberstand, Kappenring, Windwelle, Galerie auf 60 % Hoehe, Fantail,
  Tuer, Fenster, vier Segel; Segelspannweite 2,5x Turmbreite.
- `windmill_smock` 6x6: octagonale Steinbasis und Holzkoerper,
  Octagon-Galerie mit 8 Seiten/Pfosten/Deck/Zaun/Streben, octagonale
  Kappe mit Kegel und Kappenring, Windwelle, Fantail, Tuer, Fenster,
  vier Segel.
- Bockwindmuehle `windmill`: Bock, Buck, Schwanzbalken, Heckleiter, vier
  Gittersegel; die runden Bauteile liegen an Turm/Smock/Rad.

## Pipeline

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" --background --python poc/town/blockout/build_town_iso.py
python poc/town/blockout/embed_town_iso.py
```

Einzelne Assets (mehrfach `--asset` moeglich):

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" --background --python poc/town/blockout/build_town_iso.py -- --asset watermill --asset windmill_tower --asset windmill_smock --asset windmill
```

## Selbsttest

```powershell
chrome --headless=new --disable-gpu --virtual-time-budget=20000 --dump-dom "file:///C:/coding/WimmelWorld/poc/town/iso_town.html?selftest=1"
```

Erwartet: 26 PASS und `TOWN_ISO_OK`. Geprueft werden Masken, Normalen,
Footprints, Tueren/Schilder, Fenster, Fensterverteilung/-raster, lange
Waende, Arkade/Uhr, Stall/Heu, Tor/Kran, Kapelle, Muehlen,
Rundgeometrie (Zylinder/Kegel/Torus, Octagon), glatte Normalen, vier
Rotationen, Schnee, Determinismus, Paletten, Seed, Wasserrad-Bauteile/
Gerinne, Tag/Nacht/Zeit, Normal-View, die vier Segel-Gitterrahmen
(Stock/Ruten/Stoff, keine Boxfluegel), die Turmproportionen
(Hoehe/Kappe/Segelspannweite/Galerie), Bock-Trestle/Heckleiter sowie
Tag/Nacht/Schnee/Normal der Muehlen in allen vier Rotationen.

## Labor

`iso_town.html` bietet Asset-Auswahl, Rotation, Palette, Seed, Tageszeit,
Schnee, Normalen, Zoom, Masken, Nur-Maske, Footprint-Gitter, PNG,
Index-PNG, JSON und Link-Kopie. `?shot=1` blendet die Oberflaeche fuer
Screenshots aus; `time=0..1`, `normal=1` und `snow=1` steuern die
Beleuchtung, den Normal-View und den Schnee.

## Schnee

Schnee liegt deterministisch auf Boden (ID 20) und Dachflaechen (ID 43,
nz > 0,2). Waende, Tueren, Schilder, Uhr, Rad und Fluegel bleiben frei.
Die Normale wird fuer die Dachprobe angehoben; Dachkanten und Faschen
bleiben schneefrei.

## Screenshots

`shots/town_hall.png`, `shots/guildhall.png`, `shots/market_hall.png`,
`shots/inn.png`, `shots/hospital.png`, `shots/bathhouse.png`,
`shots/granary.png`, `shots/warehouse.png`, `shots/town_snow.png`.

Neu, 1440x1200, Zoom 2.5, `?shot=1`:

- `shots/hospital.png` — Spital-Fassade mit verteilten Fenstern und Detail-Pass.
- `shots/guildhall.png` — Town-Fassade, Sockel/Gesims/Fenstergewaende.
- `shots/watermill.png` — Torus-Rad, Nabe/Achse, Gerinne, Obergraben.
- `shots/windmill_tower.png` — geboeschter Steinturm, Galerie, Kappe/Ring,
  Windwelle, Fantail, vier Segel-Gitterrahmen.
- `shots/windmill_smock.png` — Octagon-Koerper/Galerie/Kappe, vier Segel.
- `shots/windmill.png` — Bock mit Trestle, Heckleiter, kompakter Kappe
  und vier Segel-Gitterrahmen.
- `shots/windmill_snow.png` — Smock mit Schnee auf Kappe/Boden.
- `shots/windmill_zoom.png` — Turmwindmuehle im Zoom, Segelrahmen und
  Kappenring.
- `shots/town_snow.png` — Town-Halle mit Schnee auf Dach/Boden.
- `shots/mills_normal.png` — Normal-View der Smockwindmuehle (glatte Kappe).
- `shots/hospital_night.png` — Spital bei Nacht mit Fensterlicht.
