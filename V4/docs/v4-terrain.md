# V4 Terrain — Weltmaßstab, Höhe, Hydrologie, Material

Stand: 2026-11-26. Planungsdokument. `poc/terrain/` ist der lokale
Shader-/Höhen-Prototyp, nicht die Weltgenerierung.

## Weltmaßstab (aus den Markdowns)

- **71-km-Welt:** V3-G5a spezifiziert 100.000 Agenten über die 71-km-Welt
  (`V3/docs/v3-g5a-functional-spec.md:10`).
- **3 Nationen:** V3-Plan 3.6 rechnet mit ~101.400 Einwohnern und ~90
  Siedlungen: 3 Großstädte, 3 Mittelstädte, 6 Kleinstädte, 12 Kirchdörfer,
  12 größere Dörfer, 30 Bauerschaften, 24 Einzelhöfe
  (`V3/docs/v3-plan.md`, Abschnitt 3.6).
- **Abstände:** 71 km / √90 ≈ **7,5 km** mittlerer Siedlungsabstand;
  pro Nation ~30 Siedlungen. Das passt zu mittelalterlichen Reisedistanzen
  (Dorf–Kleinstadt 3–8 km, Stadt–Stadt 15–30 km).
- Die `512²`-Fläche im V4-Plan (`V4/docs/v4-plan.md:34`) ist die
  **Stadt-Testfläche**, nicht die Welt.

**Zielauflösung (Ergebnis zählt, keine 69-m-Vorgabe):** Welt 71×71 km.
Terrain/Erosion **4096² (17,3 m)** als Bake, Runtime **2048² (34,7 m)**,
optional 8192² (8,7 m) offline; Stadtregion **1 m** (AOI). 1024² (69 m) ist
nur noch Debug-/Site-Karte, kein Qualitätsziel. Die 69 m entstanden nur aus
71 km / 1024² und waren ein Vorschlag, keine Anforderung.

## Höhenbereich, Darstellung, Zoom/LOD (2026-11-26)

- **Kontinent: 0–1200 m** (Meer = 0). Höchster Gipfel ~1200 m; Schneegrenze
  ~900 m; Baumgrenze ~700 m; Gebirge 600–1100 m; Hügel 150–400 m; Ebenen
  0–150 m; Städte/POIs 30–250 m; Pässe 500–800 m.
- **Darstellung 1×** (keine vertikale Übertreibung). Die 71-km-Gesamtsicht ist
  kein Spielzustand; auf dem lokalen Ausschnitt sind 100 m Höhenunterschied
  bereits deutlich.
- **Zoom/LOD:** Die Welt bleibt als Datensatz vollständig (71 km, 4096²-Bake /
  2048²-Runtime).
  Die Kamera zeigt Ausschnitte; Zoomstufen z. B. 1 m (Haus/Stadt), 2 m, 4 m,
  8 m, 16 m (Region/Nation). LOD nur fürs Rendering (Gelände, Objekte,
  Siedlungsmarker); Simulation, Agenten und Events laufen ungekürzt, Ferne
  wird nur ausgeblendet, nie simuliert/übersprungen. Eine separate Weltkarte
  zeigt Nationen/Siedlungen.
- **4 lokale Stufen:** Die bisherigen 0–4 bleiben lokale Stadt-/POI-
  Höhenklassen; das Weltfeld ist in Metern (0–1200). Stadt-Level mappen auf
  lokale Höhenbänder; Burg/Kathedrale auf die höchste lokale Klasse.
- **Sonne:** Terrain nutzt dieselbe Ephemeride wie die Häuser (Münster
  51,96° N, Datum/Zeit, Dämmerung/Nacht); Relief-Shading folgt dem
  Sonnenstand.

## Entscheidungen

- **Höhe:** Makro-Template + Noise (Kontinent-, Gebirgs-, Beckenform vorgeben;
  Details prozedural; Gipfel/Flussmündungen bewusst gesetzt).
- **Hydrologie:** Flow-basiert (Senken füllen, D8, Akkumulation); Flüsse
  entstehen aus der Höhe, nie unabhängig gemalt.
- **Material:** f(Höhe, Steigung, Wasser, Feuchte, Temperatur); Wasser nur an
  tiefen Stellen, Fels an steil/hoch, Schnee hoch, Sand an Küste/Ufer, Sumpf
  tief+feucht.
- **Visualisierung:** vorerst flach; Höhe als Daten (Höhengitter, Klassen,
  Fluss, Material) für Terraingenerierung und POI-Platzierung. Shader-Relief
  ist nur Shading; sichtbares Z (Terrassen/Slope-Tileset/Mesh) später.

## Stufen

**P0 — Makro-Höhe**
- Kontinent-/Meerform, Küste, Sea-Level, Gebirgszüge, Gipfel, Becken,
  Talachsen, grobe Klimazonen.
- Template (Silhouette, Ranges, Hauptbecken, höchste Punkte) + Noise-Detail
  + optionale Erosion; deterministisch pro Seed.
- Höchste bebaubare Punkte markieren (Burg/Kathedrale), Flussmündungen und
  Stadtstandorte vorgeben.

**P1 — Hydrologie**
- Priority-Flood füllt Senken (Seen mit Auslauf); D8-Fließrichtung;
  Einzugsgebiets-Akkumulation; Bäche aus den Bergen fließen zusammen;
  Flussbreite/Ordnung wächst; Mündungen ins Meer; Wasserscheiden.
- Täler optional leicht einkerben; Fluss-/Seeufer; keine Wasserfläche ohne
  Quelle/Auslauf; kein bergauf fließendes Wasser.
- Akzeptanz: Höhe entlang des Flusses monoton fallend; jeder Fluss endet in
  See/Meer; Seen haben Auslauf.

**P2 — Material/Biome**
- Wasser (Fluss/See/Meer), Sand (Küste/Ufer), Gras, Wald (Feuchte/Temperatur),
  Fels (steil/hoch), Schnee (hoch/kalt), Sumpf (tief+feucht), Felder/Wege um
  Siedlungen.
- Material-ID nie unabhängig von Höhe/Wasser; Ufer und Flussbett konsistent.

**P3 — Stadt/Lokal**
- Stadtstandort an Fluss/Küste/Hügel; höchster Punkt für Burg/Kathedrale,
  Markt zentral; Mauer folgt der Kontur; Brücken an Flüssen; Felder/Weiden
  außen; Höhenlevel 0–4 aus dem Weltfeld; 1-m-Region.
- 3 Nationen, ~90 Siedlungen: die 71-km-Welt liefert die Makro-Lage; die
  Stadtgeneratoren die lokale Form.

**P4 — Render**
- Height-/Material-/Wasser-Texturen im bestehenden Shader; flaches Relief
  (Normale aus Nachbarn, Slope, Klippen, Wasser, Konturen, Schnee).
- Sichtbares Z später: Terrassen (Tile-Z), 2:1-Slope-Tileset oder Mesh; alle
  auf denselben Höhendaten.

## Prototyp-Stand (T1)

- `poc/terrain/`: 128×128-Höhenfeld, Level 0–4, Klassen, Steilheit,
  Begehbarkeit/Baubarkeit; Shader-Relief (Height-Textur, Zentraldifferenz,
  Wasser/Ufer, Fels, Schnee, Konturen); 14/14 Tests.
- Exposed: `TERRAIN.height`, `heightLevel`, `heightClass`, `classes`,
  `moisture`, `slope`, `walkable`, `buildable`, `heightAt`.
- Der Prototyp ist ein lokaler Patch (128 m); die 71-km-Welt braucht die
  Makro-/Hydrologie-Stufen P0/P1 und die 1024²-Auflösung.

## Wear, Schnee, Wetter

- **Wear (POC):** lebt in der Simulation als R8-Textur 64×64. Basis-Wear
  entsteht pro Seed aus Straßen/Platz/Desire-Lines; vier deterministische
  Agenten laufen 180 s Prewarm und stempeln danach live pro Tile-Schritt.
  Die Textur wird bei Änderung hochgeladen; Save/Load im POC über
  localStorage, im V4-Sim-Kern gehört der State der Sim.
- **Schnee (POC):** aktuell ein statischer Winter-Slider; Coverage =
  Winter × Materialeignung × (1 − Wear) × Rauschen × Höhenfaktor. Kein
  Akkumulieren, Schmelzen oder Refill über Zeit.
- **Geplant:** Wetter-/Zeitlayer mit Schneetiefe und Nässe/Matsch;
  Akkumulation (Temperatur/Höhe/orographisch), Schmelze (Sonne/Temperatur/
  Hang), Refill (Wetter), Wind/Verwehung, Agenten-Trampling; Höhe/Sonne/
  Relief; Save/Load pro Seed/Hash; feinere Wear-Subzellen (8×8) für Pfade;
  Performance-Budget. Der Shader liest nur; die Sim besitzt die Layer.

## Landschafts-Evolution / Erosion (2026-11-26)

Entscheidung nach externer Analyse (Copilot/Grok, konsolidiert):

- **Phase 1 (Browser):** Stream-Power-Inzision `E = K·A^m·S^n` + Hillslope-
  Diffusion + kapazitätsbegrenzte Sediment-/Depositionsschritte auf dem
  4096²-Bake (17 m; Runtime 2048²); 10–20 Iterationen; Flow/Acc alle 2–3
  Iterationen neu; die Fluss-Polylines (Meterbreite) treiben die Inzision.
  Startparameter (an 0–1200 m / 17–35 m zu eichen): K_SP 0,005–0,02, m 0,45–0,6,
  n 1,0, K_diff 0,05–0,15, K_cap 0,01–0,02, ACC_MIN 300–600, dt 0,8–1,5,
  Talus 32–38°.
- **Phase 2:** Valley Widening (30–80 m), Floodplains (2–20× Flussbreite),
  Alluvial Fans, Deltas/Ästuare, Seen-Terrassen.
- **Phase 3 (Offline/Godot):** Tectonic Uplift, Divide Migration/River
  Capture, Thermal/Landsliding, lange Erosionsläufe; Heightmap/Masken als
  Asset.
- **Skalen:** keine globale 1-m-Erosion. Makro erosionsgeprägt, AOI 700 m
  lokal (Upsample + Detail-Noise + River-Carving + 3–6 Iterationen mit
  Makro-Randbedingung).
- **Warnungen:** Stream-Power allein erzeugt überall Canyons → Valley
  Widening + Deposition zwingend; Priority-Flood nach jeder Iteration
  (Seen-Auslauf); keine Droplet-/Shallow-Water-/LBM-Erosion global;
  Determinismus Float32 + Seed; realer Build 300–700 ms.
- **Validierung:** Hypsometrie 0,35–0,65; Slope–Area/Concavity 0,35–0,55;
  Hack 0,55–0,7; Drainage Density 0,8–2,2 km/km²; Sinuosität 1,3–2,5;
  Fans/Deltas; Richtungs-Histogramm gegen 45°-Artefakte.
- Referenzen: Cordonnier (tectonic + fluvial), Génevaux (feature/hydrology),
  Howard/Tucker (stream power), Barnes (priority-flood), Tarboton D∞,
  Freeman MFD, Mei (hydraulic), Musgrave.

## Offen

- Endgültige Erosions-Auflösung (4096²/17 m vs. 8192²/8,7 m offline; 2048² Runtime).
- Method-3-River-Network als primärer Geländegenerator; Stream-Power nur Nachschliff.
- Erste Weltregion vs. volle 71 km (Performance, Speicher).
- Erosion (hydraulisch/thermal) jetzt oder später.
- Klima-/Feuchte-Modell und Biome im Detail.
- Sichtbare Z-Stufe (Terrassen/Slope-Tileset/Mesh).
