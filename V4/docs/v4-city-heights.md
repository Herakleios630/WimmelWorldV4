# V4 Höhen in der Stadt — Plan

Status: Entwurf 2026-11-27, keine Implementierung. Wird nach D1–D3
(1-m-Terrain/Details) begonnen, vor dem Siedlungswachstum.

## 1. Ziel

Städte, Straßen, Mauern und Gebäude liegen auf der echten 1-m-Heightmap.
Gebäude werden geebnet, Straßen/Mauern folgen einem Höhenprofil mit Stufen.

## 2. Datenhoheit

- Die 1-m-Tile-Höhe ist die einzige Höhenquelle; Stadtgenerator, Straßen,
  Mauern, Simulation lesen dieselbe Höhe.
- Keine zweite „Stadt-Höhe"; keine geglättete Sonderwelt.
- Höhenableitung und Ebnung seed-deterministisch, save/load-fähig.

## 3. Gebäude

- Footprint wird geebnet (cut-and-fill); Hangseiten bekommen Stützmauern
  oder Böschungen, damit nichts schwebt.
- Eingänge an der tiefsten sinnvollen Ecke, Treppen bei Hanglage.
- Gebäudemodule bleiben unverändert, nur das Sockelniveau variiert.

## 4. Straßen

- Längsschnitt-Profil entlang jeder Straße; max. Längsneigung (Ziel 6–10 %).
- Überschreitung → Rampe, Stützmauer, Treppe oder Serpentine.
- Plätze/Märkte geebnet mit Böschungen zu den angrenzenden Straßen.
- Straßen- und Wegenetz teilt das Höhenprofil mit Mauern/Toren.

## 5. Mauern

- Fundamente folgen dem Gelände; zwischen zwei Modulen entsteht bei
  Höhenänderung eine Stufe (historisch korrekt, gestaffelte Mauer).
- Ergänzend neue Asset-Varianten: Treppen-, Rampen- und Stufensegmente,
  Torhaus auf Geländekante.
- Tore liegen auf Straßenhöhe.

## 6. Shader und Rendering

- Terrain-Shader wird vom simplen Nachbar-Relief zu echtem Heightmap-Shader
  umgebaut: Normalen aus 1-m-Höhenfeld, AO/Schatten aus Geometrie,
  Material-Splatting (Gras/Erde/Fels/Wasser/Vegetations-Overlay).
- Terrassenkanten/Stützmauern müssen sichtbar sein, nicht weichgezeichnet.
- Gebäude/Straßen/Mauern bekommen einen eigenen Mesh-Pfad mit echten
  Z-Werten und korrekter Tiefensortierung im 2:1-ISO.
- Wasser-Shader (Flüsse/Seen) mit Uferlinie/Tiefe, nicht nur Fläche.
- Performance: Chunk-Meshing, LOD nur im Rendering.

## 7. Abhängigkeiten

1. D1/D1b (AOI/Chunk-Detailhöhe)
2. D2 (Basis-Material), D3 (Wasser/Ufer)
3. Höhen in der Stadt (dieses Dokument)
4. Siedlungswachstum (Ziel-Spec + Simulation)

## 8. Risiken / Prüfpunkte

- Steile Bauplätze: Hangneigung als Kosten-/Ausschlussfaktor im Bauplatz-Score.
- Tiefensortierung/2:1-ISO mit echten Z-Werten (Überlappungen, Schatten).
- Performance bei 1-m-Meshes (Chunk-Meshing, Instancing).
- Konsistenz Straßen↔Mauern↔Tore (gleiches Profil, keine Stufen an Toren).
- Simulation: Höhe beeinflusst Bewegung, Wasser, Sichtlinien.
- Save/Load: Höhenprofil und Ebnungen müssen persistiert/rekonstruierbar sein.

## 9. Offene Entscheidungen

1. Maximale Straßensteigung (6 % vs. 10 %) und Stufenregel.
2. Stützmauern als eigenes Asset vs. Terrain-Shader-Kante.
3. Mauertreppen/-rampen als neue Assets vs. reine Stufung.
4. Ob Häuser pro Footprint oder pro Block geebnet werden.
5. Wann der Terrain-Shader-Umbau erfolgt (vor oder mit der Stadt-Höhe).
