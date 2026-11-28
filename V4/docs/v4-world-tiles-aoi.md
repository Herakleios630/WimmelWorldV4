# V4 Welt: 1-m-Tiles und AOI-Detail — Plan

Status: Entwurf 2026-11-27, keine Implementierung. Welt-Schritt **vor** den
Siedlungen. Ziel: 1-m-Detail on demand auf Basis der gebackenen 17–69-m-Welt,
mit visueller Abnahme durch den Nutzer pro Schritt.

## 1. Prinzip

- Globale Höhe bleibt 17–69 m (Basis, gebacken).
- 1-m-Details werden **deterministisch pro AOI** aus Seed + Koordinate erzeugt
  (Mikrorelief, Ufer, Geröll) und gecacht; keine globale 1-m-Heightmap.
- Die 1-m-Ebene ist kosmetisch/baulich, keine neue Hydrologie.
- Flüsse: 17/69-m-Ebene liefert Netz + Volume; 1-m-Ebene erzeugt Uferlinie,
  Breite, Mäander, Kiesbänke im sichtbaren Ausschnitt.

## 2. Tile-/Material-Architektur (Shader-Modell, keine Tile-Sets)

Bestehende POC-IDs (poc/terrain): 1 Gras, 2 Erde/Weg, 3 Stein, 4 Wasser,
5 Waldboden, 6 Sand, 7–13 Felder (Pflug/Bestellt/Wachsend/Reif/Abgeerntet/
Wiese/Weide). Diese werden zusammengeführt: **Basis-Material + Shader-
Overlays + Vegetations-Assets**.

### 2.1 Basis-Material-IDs (Grundfläche, Shader liest sie)
1. Wasser (Fluss/See/Meer; Tiefe als Attribut)
2. Gras
3. Waldboden
4. Erde (nackt/Weg)
5. Sand
6. Schlamm/Sumpf
7. Fels/Stein
8. Kies/Geröll (optional; Übergang zu Sand/Fels)

Das sind die **einzigen** Boden-Materialien. Kein Acker-, Schnee-, Eis- oder
Vegetations-Tile.

### 2.2 Shader-Overlays (kein eigenes Material)
- **Schnee/Eis:** Coverage/Depth im Shader aus Winter × Höhe × Feuchte ×
  Wear; Eis nur auf Wasserflächen. Keine Material-ID.
- **Felder/Acker:** Overlay-Typ (Pflug/Bestellt/Wachsend/Reif/Stoppel) auf
  Gras/Erde, gesteuert von Simulation/Nutzung; Shader-Parameter, kein Tile.
- **Grasbüschel/Blumen/Feinvegetation:** Shader-Instancing nach Material/
  Feuchte; keine Tiles.
- **Nässe/Matsch:** Shader-Zustand nach Regen/Wear.

### 2.3 Vegetation (Assets, keine Tiles)
- Baum-Assets (Laub/Nadel/Misch, 15 Varianten vorhanden) spawnen als
  Instanzen auf Gras/Waldboden, gesteuert von Temperatur/Feuchte/Baumgrenze:
  Waldboden → Nadel/Laub/Misch je Klima; Gras → vereinzelt Bäume.
- Büsche/Schilf/Steine als Scatter-Assets, nicht als Boden-Tile.

### 2.4 Simulations-Attribute pro Tile
- Begehbarkeit / Geschwindigkeit
- Baugrund (ja/nein, Tragfähigkeit)
- Fruchtbarkeit (Gras/Waldboden/Erde/Sumpf)
- Ressource (Holz, Stein, Ton, Erz, Wasser)
- Feuchte / Brandrisiko
- Pflegezustand (später)

### 2.5 Konsequenz
Ein Tile = **Basis-Material-ID + Shader-Layer + optionale Asset-Instanz**.
Damit bleibt die Welt kompatibel mit dem bestehenden Terrain-POC und den
vorhandenen Baum-/Scatter-Assets; es gibt keine Tile-Set-Texturen.

## 2.6 Abhängigkeiten (Reihenfolge)

Klima (Temperatur, Niederschlag, Feuchte) und Biome sind **Voraussetzung** für
Material-Klassifikation (D2) und Vegetation (D4), denn Material =
f(Höhe, Gefälle, Wasser, Feuchte, Temperatur) und Bäume = f(Biom, Feuchte,
Baumgrenze). D1 (Mikrorelief) braucht nur Höhe/Wasser und kann vorher laufen.

Empfohlene Reihenfolge:
1. Klima/Biome global (`v4-world-climate-biomes.md`)
2. D1 AOI-Detailhöhe
3. D2 Basis-Material (mit Klima/Feuchte)
4. D3 Wasser/Ufer
5. D4 Vegetation (mit Biom/Baumgrenze)
6. D5 Attribute, D6 Cache/Nähte

## 3. Schritte (klein, visuell abnehmbar)

| # | Schritt | Sichtbare Abnahme |
|---|---|---|
| D1 | AOI-Rahmen + deterministische Detailhöhe (Mikrorelief) | Höhenbild im Zoom, Seed-Varianten |
| D1b | Chunk-Inspektor: 69-m-Chunk + 8 Nachbarn (3×3) im 1-m-Detail; Höhenlinien-Overlay; biomabhängiges Mehrskalen-Noise (flach minimal, Gebirge klar) | 3×3-Chunk-Ansicht, Konturen, Flach↔Gebirge-Kontrast |
| D2 | Basis-Boden-Klassifikation (Gras/Waldboden/Erde/Sand/Kies/Fels/Schnee/Sumpf) | Farbkarte, Übergänge |
| D3 | Wasser-Tiles (Flachwasser/Fluss/See, Uferlinie) | Ufer, Breiten, Kiesbänke |
| D4 | Vegetations-Overlay (Bäume/Büsche/Schilf) | Dichte, Baumgrenze |
| D5 | Simulations-Attribute + Export | Attributkarte, Testabfragen |
| D6 | AOI-Cache + Naht zwischen AOIs | Zoomfahrt ohne Sprünge/Nahtfehler |

Jeweils: Gate „Übernehmen/Neu berechnen", Screenshots, Determinismus-Hash.

D1b ist umgesetzt (2026-11-27): 69²-Chunk im 3×3-Fenster (207² Samples),
Chunk-Grenzen/Metadaten, biom- und gefälleabhängiges Mehrskalen-Noise
(Fein/Mittel/Grat), Höhenlinien 1/5/10 m, Chunk-Inspektor in der POC-UI,
Selbsttests und Screenshots. Details, Parameter und Hashes stehen in
`poc/world/README.md`, Abschnitt „Step D1b". Die exakte Nachbar-Chunk-Kachelung
mit Cache bleibt D6.

## 3a. S-AOI-9: Flussbett-Carve + hartes Kreuzungs-Gate (festgehalten 2026-11-27)

Ausgangslage: Mäander wurden nachträglich in XY gelegt, ohne die Höhe
anzupassen → Flüsse fließen bergauf (bis ~10 m auf/ab). Zusätzlich sind trotz
„Kreuzungen 0"-Metrik reale Kreuzungen in der gezeichneten 1-m-Geometrie
sichtbar (Chunk-View ~640,530).

Regeln:
1. **Monotones Flussprofil**: Flusshöhe entlang der Polylinie Quelle→Mündung
   monoton fallend; kein Aufwärtssegment (Toleranz ~0).
2. **Falloff-Pinsel statt Kerbe**: Einschnitt mit weiter, weicher Wirkzone
   (6–10× Flussbreite, smoothstep/Gauß), Kernbett 1–3 m, Ufer/Tal sanft
   ansteigend bis zur unveränderten Höhe am Rand; keine schmalen V-Kerben.
3. **Höhenfeld folgt dem Fluss**: Konturen/Umgebung um die Polylinie anpassen
   (keine Sprünge zu Nachbarzellen); Bäche kleiner Pinsel, Hauptflüsse großer.
4. **Kreuzungs-Gate auf finaler Geometrie**: paarweise Segment-Intersection
   (Liang-Barsky) aller sichtbaren 1-m-Polylinien inkl. Breitenkorridor
   (Distanz ≥ halbe Breitensumme + Mindestabstand), im selben Chunk-/AOI-
   Fenster wie der Inspektor; bei Konflikt deterministisch Amplitude/Breite
   reduzieren bis 0.
5. **Regressionstest**: der konkrete Kreuzungsfall (~640,530 im Chunk-View,
   2026-11-27) wird als Testfall aufgenommen.

Abnahme: kein Aufwärtssegment, keine schmalen V-Kerben, Kreuzungen 0 auf der
gezeichneten Geometrie (inkl. Regression), Klippen erhalten, Determinismus,
Screenshots Profil vorher/nachher + Chunk.

## 4. Qualitätsziele

- Keine sichtbaren Kachelkanten/Nahtfehler beim Zoomen.
- Ufer und Wasser physikalisch plausibel (Wasser nur in Senken, Ufer folgt
  Höhenlinie).
- Vegetation folgt Biom/Baumgrenze, keine Bäume im Wasser/Fels.
- 1-m-Detail konsistent mit 17/69-m-Basis (keine Widersprüche).
- Performance: AOI-Detail < 50 ms pro 256²-Kachel, Cache-Hit < 5 ms.

## 5. Rolle von Jameson

Jameson (Voronoi-Planung, Straßenhierarchie, Distrikte, Burgage-Plots,
Validierung) dient als **Layout-Referenz für das Zielbild** der
Wachstumssimulation: Unsere Simulation wächst, bis sie die von Jameson
beschriebene Zielstruktur (Tier, Dichte, POIs, Mauern) erreicht. Kein Import
(TS/Deps), nur portierte Algorithmen.

## 6. Offene Entscheidungen

1. Tile-Granularität: ein Boden-Tile + Overlays vs. kombinierte Tiles.
2. Wasser: separates Tile-Set vs. Boden + Wasser-Layer.
3. Detailtiefe: Mikrorelief nur optisch vs. auch begehbar/baulich relevant.
4. AOI-Größe (z. B. 256²/512²) und Cache-Strategie.
5. Ob Landwirtschafts-Tiles schon im Natur-Bake als Potenzial markiert werden.
