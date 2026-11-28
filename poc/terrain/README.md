# V4 Terrain-Lab (POC)

Vereinfachter Tile-ID-Ground-Shader für die bindende 2:1-ISO-Projektion
(D4-028). Kein Tileset, keine Übergangskacheln, kein Windgras. Ackerflächen
sind Shader-Tiles (O4-014), keine Bodentilesets oder Einzelprops.

## Start

Der POC wird über den POC-Root serviert:

```powershell
python -m http.server 8768 --bind 127.0.0.1 --directory poc
```

Dann öffnen:

```
http://127.0.0.1:8768/terrain/index.html
```

Direkt Links:

- `?winter=1&still=1` — Winter, ganze Karte, keine Animation
- `?season=0` / `1` / `2` / `3` — Frühling/Sommer/Ernte/Winter (setzt Doy
  und Schnee, baut die Feldstufen neu)
- `?relief=1` / `?relief=0` — Relief an/aus (Default an)
- `?height=1` — Height-Debug, Farben je Level 0-4
- `?time=12&doy=172` — Uhrzeit/Jahrestag (Default Mittag, Sommer)
- `?ids=1` — Material- und Feld-IDs
- `?cx=30.3&cy=54.5&zoom=2.5` — Kamera für Nahaufnahmen
- `?selftest=1` — Selbsttest (26 Checks)

## Datenvertrag

- **Karte:** 64×64 Tiles, 1 Tile = 1 m. ID-Detail 128×128 (0,5 m) mit
  1-Zellen-Rand (130×130), nearest, clamp. Wear bleibt 64×64 (1 m).
- **IDs:** 1 Gras, 2 Erde/Weg, 3 Stein, 4 Wasser, 5 Waldboden, 6 Sand,
  7 Pflugacker, 8 bestellt, 9 wachsend, 10 reif, 11 abgeerntet, 12 Wiese,
  13 Weide. Feldstufen sind eigene IDs; Fruchtsorten (Weizen, Gerste,
  Roggen, Gemüse) nutzen nur Muster/Detail, keine eigenen IDs.
- **Materialauswahl:** 2×2-Zellen um den Fragmentpunkt, bilineare Gewichte;
  der sichtbare Gewinner ist die Zelle mit Gewicht ≥ 0,5. Die
  Gewichtsschwelle erzeugt gerundete Ecken; ein niederfrequentes Warp-
  Rauschen frant die Kante aus. Muster nur in Weltkoordinaten.
- **Schnee:** eigener Layer, kein Material. Schneetiefe (UI/uniform) ×
  Materialeignung × (1 − Wear) × Rauschen; drei Helligkeitsstufen.
  Wasser bekommt keinen Schnee.
- **Wear:** R8-Textur 64×64; Basis-Wear aus Straßen/Platz/Wunschlinien,
  Agenten stempeln pro Tile-Schritt. Der Shader liest nur; die Simulation
  besitzt den Zustand. Speichern/Laden über `localStorage` im POC.
- **Agenten:** vier deterministische Läufer auf Straßen und einer
  Wunschlinie; Prewarm 180 s erzeugt einen sichtbaren Startzustand. Kein
  RNG im Renderpfad.
- **Ausgabe:** 28-stufig quantisiert, harte Pixelkanten, keine AA.

## Höhenfeld

- **Raster:** 128×128 (0,5 m), deterministisch aus dem Seed. Kontinent-
  Rauschen (2 Oktaven), Hügel-/Feinrauschen und eine Ridge-Terrasse;
  Wasserlevel 0,28, Feuchte aus zwei Noise-Oktaven.
- **Level 0–4:** 0 Wasser (< 0,28), 1 Niederung (0,28–0,42), 2 Ebene
  (0,42–0,58), 3 Hügel (0,58–0,74), 4 Fels/Klippe (≥ 0,74 oder Steilheit
  > 0,030 pro 0,5-m-Zelle).
- **Klassen:** 0 Wasser, 1 Sumpf/Niederung (Level 1 + Feuchte > 0,56),
  2 Ebene, 3 Hügel, 4 Fels/Klippe. Steilheit aus Zentraldifferenz;
  Klippen sind unpassierbar, Sumpf nicht bebaubar.
- **Datenvertrag:** `TERRAIN.height` (Float32 0–1), `heightLevel`,
  `heightClass`, `moisture`, `slope`, `walkable`, `buildable`,
  `heightAt(x, y)` mit Weltkoordinaten. Damit können Stadt/POI später
  dieselbe Höhe lesen; `debug()` liefert das komplette Feld.

## Felder / Ackerflächen

- **Parzellen:** 7 große, achsenparallele Feldstücke (8×8 m, teils 12 m
  Kantenlänge) deterministisch aus Seed und Doy. Kandidaten werden nach
  Trockenanteil sortiert; Wasser, Stein, Straßen und Steilhänge bleiben
  unangetastet. Jede Parzelle hat einen 1-m-Erdrain (ID 2); zwischen
  Parzellen bleibt mindestens 1 m Abstand.
- **Wachstum:** Die Stufe folgt dem Jahrestag mit einem festen
  Parzellen-Offset: früh Pflugacker (7), bestellt (8), wachsend (9), reif
  (10), abgeerntet/Stoppel (11). Der Saison-Slider setzt Doy/Schnee und
  baut die ID-/Detail-Texturen neu; Wear bleibt dabei erhalten.
- **Crop-Varianten:** Weizen, Gerste, Roggen und Gemüse unterscheiden sich
  über Reihenbreite, Farbe und Detailmuster in einer zusätzlichen R8-
  Feldtextur (Crop + Reihenrichtung). Kornreihen laufen pro Parzelle in
  klarer Richtung; Pflugacker zeigt Furchen, Stoppel kurze Schnittkanten.
- **Wiese/Weide:** IDs 12/13 als große zusammenhängende Flächen, mit
  Blüten-/Weide-Muster statt Reihen. Kein Schnee-Ausschluss: Felder,
  Wiese und Weide tragen denselben Schnee-/Wear-Layer wie das Übrige.
- **Datenvertrag:** `TERRAIN.fields()` und `TERRAIN.fieldStage(doy, phase)`
  liefern Parzellen bzw. Reifegrad; die Feldmetadaten liegen im Renderpfad
  (Feldtextur).

## Sonne / Tageslauf

- **Ephemeride:** wie `poc/housekit/iso_l.js` (`sunFor`, `lightFor`),
  Münster 51,96° N. Deklination aus Jahrestag, Stundenwinkel aus Uhrzeit;
  Sonnen-/Mondrichtung, Intensität, Ambient, Dämmerungsfaktor und
  Lichtfarbe gehen als Uniforms in den Terrain-Shader. Gleiche Uhrzeit,
  Datum und Tageszeit wie die Haus-POCs.
- **Bedienung:** `?time=` (0–24 h, Default 12) und `?doy=` (1–365,
  Default 172); UI-Slider „Uhrzeit“/„Jahrestag“. Der Stand wird im HUD
  mit Elevation und Phase (Tag/Dämmerung/Nacht) angezeigt.
- **Wirkung:** tagsüber warm, Dämmerung kühl/dim, nachts Mondlicht
  (kühl, ohne Sonnenanteil). Normale, Slope, Klippen, Wasser und Schnee
  folgen dem Licht; weiterhin nur Shading/Farbe, keine Geometrie,
  Okklusion oder Sortierung.

## Shader-Relief (flach)

- **Textur:** eine zusätzliche RGBA8-Textur 130×130 mit 1-Zellen-Rand;
  R = Höhe, G = Feuchte, B = Level, A = Flags (begehbar/baubar/Wasser/
  Sumpf/Fels). Sampling über die Tile-UV, keine Geometrie.
- **Normale:** Zentraldifferenz aus den 4 Nachbar-Höhen per `texelFetch`;
  Sonne/Mond aus der Ephemeride, Diffus + Ambient. Steile Flächen werden
  rockiger und dunkler, sonnenzugewandte Kanten bekommen Kantenlicht.
- **Masken:** Wasser bei Level 0 (Straßen/Stein bleiben obenauf), Ufer
  über die Höhenkante, Sumpf bei Level 1 + Feuchte, Schnee über die
  bestehende Logik mit Höhenfaktor (höher = mehr Schnee), dezente
  Konturlinien an den Level-Grenzen.
- **Flach:** keine Vertex-Verschiebung, keine Meshes, keine Änderung an
  Okklusion/Sortierung. Gebäude bleiben flach; nur Shading/Farbe.
  Echtes Z (Terrassen/Mesh) ist ein späterer, separater Schritt.

## Implementierung

- `terrain.js` — Map-/Height-/Feld-/Wear-Erzeugung, Agenten,
  Sonnenephemeride, WebGL2-Relief-Shader, UI, Tests.
- `index.html` — Labor mit Slidern, Debug und HUD.
- Kein Godot; der Shader ist die vereinfachte Referenz für V4 (Cursed
  Beyond: ID-Grid + 2×2-Gewichte + Weltmuster + Masken, ohne Bevel,
  Shore, Grasbewegung oder Style-Atlas).

## Selbsttest

`?selftest=1` prüft WebGL2, Programm-Link, Texturgrößen (ID, Wear,
Height, Feld), Materialvielfalt, Basis-Wear, deterministische Map und
Wear-Stempel, deterministisches Höhenfeld, Level 0–4, Wasser, Klippen,
begehbare/baubare Zellen, deterministische Feld-Map, große Parzellen,
Fruchtvarianten, Wiese/Weide, alle Reifegrade, keine Feldüberlappung mit
Wasser/Stein sowie Sonnen-Uniforms, Relief-Richtung, Tag/Nacht-
Unterschied, Sonnen-Determinismus und Rechenzeit. Ergebnis:
`TERRAIN_PREVIEW_OK`.

Stand 2026-11-26: 26/26 Checks grün. Felder:
`shots/terrain_fields_spring.png`, `shots/terrain_fields_summer.png`,
`shots/terrain_fields_harvest.png`, `shots/terrain_fields_winter.png`.
Relief-Screenshots: `shots/terrain_relief.png`,
`shots/terrain_relief_height.png`, `shots/terrain_relief_water.png`,
`shots/terrain_relief_cliff.png`.
Sonne: `shots/terrain_sun_noon.png`, `shots/terrain_sun_dusk.png`,
`shots/terrain_sun_night.png`, `shots/terrain_sun_side.png`.
Basis: `shots/terrain6_winter.png`, `shots/terrain3_summer.png`.

Hinweis: Die 1-m-ID wirkte bei weitem Zoom wie ein Schachbrett; die
0,5-m-Detail-ID plus Weltmuster/Kantenwarp macht die Übergänge organisch.
Die Achsen sind korrekt (kein gedrehter Shader); sichtbar waren die
1-m-Materialzellen.

## Offene Punkte

- Echtes Z: Terrassen oder Mesh aus dem Höhenfeld, Gebäudehöhen und
  Okklusion/Sortierung; aktuell bewusst nur flaches Shading.
- Höhenfeld und Map-Fluss sind noch unabhängig; später aus demselben
  Generator speisen.
- Kachelauflösung 16 vs. 32 Texel/Tile und Fillrate auf integrierter GPU.
- Wear-Subzellen (8×8) statt 1 m für feinere Pfade.
- Save/Load in den V4-Sim-Kern (nicht nur localStorage).
- Straßen-/Wunschlinien aus dem City-Generator statt handgesetzter Pfade.
- Schnee-Refill über Wetterzeit; aktuell statischer Winter-Slider.
