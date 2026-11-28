?# V4 Grid-City

Status: Spezifikation, Prototyp folgt (M3).
Bezug: D4-001/D4-002/D4-016, `v4-art.md`, POC `../../poc/housekit/`.

## 1. Prinzip

Die Stadt ist ein **rechteckiges Straßen-Lattice in einer polygonalen Hülle**.
Häuser sind achsenparallel, Straßen strikt H/V, Blöcke sind Rechtecke. Schrägen
gibt es nur an der Hülle/Mauer (später), am Fluss und an Randparzellen
(Garten/Schuppen, nie Häuser).

Das ist die Referenzoptik: Grid innen, Polygon außen.

## 2. Maße

1 Kachel = 1 m (1 m²), 16 px. 1 Geschoss = 2,4 Kacheln (2,4 m); Tür
0,9×2,0; Fenster 0,9×1,2 (D4-027).

| Element | Maße (Kacheln) | Anmerkung |
|---|---|---|
| Wohnhaus freistehend | 3×5 / 4×6 | tiefer als breit (Iso, D4-024) |
| L-Hauptflügel | 6×3 | 2 Geschosse, straßenlang |
| L-Ladenflügel | 3×3 | 1 Geschoss, Straßenfront |
| Hof im L | 3×3 | Esse/Ofen |
| Parzellenfront | 4–6 | aus Haustyp |
| Haustiefe | 5–7 | aus Haustyp |
| Garten hinten | 3–5 | Parzellentiefe 8–12 |
| Seitenabstand | 0–1 | 1 = Zaun/Hecke |
| Gasse | 2 | Wohnstraße |
| Hauptstraße | 3 | Achse zum Tor/Platz |
| Ringstraße innen | 2–3 | Abstand zur Mauer |
| Platz | 10–14 | am Kreuzungspunkt der Hauptachsen |
| Blocktiefe | 10–14 (1 Reihe) / 18–26 (2 Reihen) | Rücken an Rücken |
| Blockbreite | 24–48 | 4–8 Häuser |
| Mauer | 1 | H/V, Türme alle 8–10, Tore an Achsen |

## 3. Stadtgröße aus Bedarf (nicht aus Fenster)

| Profil | Häuser | Blöcke | bebaute Fläche |
|---|---:|---:|---:|
| Dorf | 30–50 | 6–10 | ~70×70 Kacheln |
| Kleinstadt | 80–140 | 12–20 | ~130×130 |
| Stadt (später) | 200–400 | 25–40 | – |

Der Footprint ist die Hülle des Lattice-Clusters, nicht ein festes 512²-Fenster.
Damit ist die Stadt innen dicht; V3 baute nur 2,2–2,3 % der Fläche.

## 4. Generator-Schritte

1. **Profil**: Hauszahl, POI-Set (Markt, Kirche/Kathedrale, Burg, Mühle, Hafen).
2. **Terrain**: buildable-Maske, Wasser, Flut, Hanglimit.
3. **Lattice**: Achsabstand aus Blocktyp (1-/2-Reihen), Achsen über die
   buildable-Maske legen.
4. **Cluster**: zusammenhängende Zellen nahe POIs/Wasser wählen; Zellenzahl aus
   Hausbedarf.
5. **Hülle**: Footprint = Cluster-Hülle; Mauer = Offset-Hülle (2–3 Tiles);
   Türme alle 8–10; Tore dort, wo Hauptachsen die Hülle treffen (Exits).
6. **Blöcke**: Lattice-Zellen minus Platz/POI-Zellen; Zeilentyp aus Tiefe.
7. **Parzellen**: Front wird per Largest-Remainder in 4–6 breite Streifen
   geteilt; Haus aus der Kit-Tabelle; Garten füllt die Resttiefe; 1-Tile-Lücke
   = Zaun.
8. **Höfe**: Rollen-Element (Schmiede, Bäckerei, Stall, Schuppen, Brunnen) in
   die Restfläche; Mindestfläche + Zugang zur Gasse, sonst Fallback Garten.
9. **POIs**: belegen ganze Zellen. Platz = 1 Zelle; Kathedrale = 1–2 Zellen
   (Footprint 8×14 zentriert); Burg = 2×2–3×3 Zellen; Mühle/Hafen am Rand.
10. **Außen**: Feldstreifen auf grobem 4–6-Raster, Fluss als Grenze, Brücken
    rechtwinklig, Weg zum Tor.

## 5. Harte Regeln

- Straßen nur H/V; Kreuzungen rechtwinklig; **keine Treppenstraßen**.
- Ein 1-Tile-Versatz pro Gasse ist erlaubt, gezeichnet als L, nie als Treppe.
- Häuser nie schräg, nie gedreht; 4 Orientierungen aus der Frontseite.
- Parzellenfront liegt **per Konstruktion** an einer Straße; keine
  Nachbarsuche, kein Fit-Suchlauf.
- Kein Haus auf dem Okklusionsband hinter einem Haus (begehbar, nicht bebaubar).
- Mauer läuft nie parallel zum Wasser; endet an jeder Wasserkante mit Turm
  (V3 D-159 bleibt gültig).
- Genau ein Hafen pro Siedlung.

## 6. L-Parzellen und Handwerkshöfe

| Typ | Form | Nutzung |
|---|---|---|
| Rechteck | w×d | Wohnhaus + Garten |
| L / Eckhaus | zwei Flügel, Hof im Innenwinkel | Wohnen, Ecklage |
| Handwerksparzelle | L + Hof, Straßenflügel mit Ladenfront | Schmiede, Bäckerei, Weberei |
| Anbau | offener Schuppen im Hof | Esse/Ofen, keine Shell-Variante |

Regeln:

- Der Hof ist begehbar und Teil der Parzelle; die Flügel sind es nicht.
- Zufahrt über den offenen Innenwinkel (zwei Seiten) oder ein Hoftor.
- Der Generator bevorzugt **Hof offen nach Süden**; sonst Dach-Fade.
- 1–2 Handwerksparzellen pro Block, bevorzugt an Ecken oder mit breiterer Front.
- Straßenfront = Laden-/Werkstattflügel; Hof = Produktion.
- Okklusionsband pro Flügel: nicht bebaubar, aber begehbar (Hof/Straße).
- Berufs-Datenblatt: Mindesthoffläche, Zugang, Wasser/Feuer, Elemente, Anker.

### Orientierung und Okklusion

- **Traufe (S/N, 100×132) ist der Standard**; Giebel (E/W, 96×174) nur für
  Ecken, schmale Parzellen und Werkstattbauten.
- Okklusion pro Ansicht: S/N **2,25 Tiles**, E/W **4,875 Tiles**. Der Generator
  nutzt den Wert der gewählten Ansicht; sonst überdeckt ein Giebelhaus fast
  5 Tiles nach hinten.
- Die Grundfläche bleibt in beiden Fällen 6×6; die Sprite-Höhe ist nur die
  Projektion von Wand und Dach.

## 7. KPIs (ersetzt die V3-Globalquote)

| KPI | Ziel |
|---|---|
| Parzellenfront bedeckt / gesamt | 100 % per Konstruktion |
| Straßen-Tiles pro Haus | 3–6 |
| Diagonale Wände innen | 0 |
| Bebaute Fläche / Hüllenfläche | ≥ 60 % |
| Blockfläche | 200–800 Tiles |
| Build-Zeit | < 100 ms |
| Determinismus | 2 Läufe, gleicher Hash |
| Handwerksparzellen | 10–20 % der Parzellen |
| Hofzugang | 100 % (offene Seite oder Tor) |
| Hoffläche | ≥ Berufsminimum |
| Bild | 1 PNG pro Profil |

Die alte Kennzahl „bedeckte Front / alle Straßenkanten" entfällt: sie zählte
Straßen durch Ackerland als unbesetzte Hausfront (Kleinstadt 708/3.480) und
machte Erfolg unmöglich.

## 8. Warum das alte Modell scheitert

| V3-Modell | Problem |
|---|---|
| Festes 512²-Fenster, 6–15 Blöcke | 2,2–2,3 % bebaut, Stadt wirkt leer |
| Globale Frontquote über alle Straßenkanten | Nenner enthält Straßen ohne Parzellen |
| 4×8-Reihenhaus-Fit, Tiefe 14–22 | widerspricht der Kunst (4×5–6×7) |
| Organische Kurven/Treppen (D-83/D-128/D-138/D-146) | genau die abgelehnte Optik |
| Blockband 400–1200, „nicht gelockert" | wiederholte MISS ohne Erkenntnis |

## 9. Offene Punkte

- Polygonale Mauer mit diagonalen Segmenten: neuer Bake (O4-004).
- 32-px-Kacheln für mehr Detail: später (O4-005).
- Burg/Kathedrale: Blockout-Umfang und Atlas-Seiten (O4-006).
- Kreuzungen mit 3 statt 2 Tiles: erst nach dem ersten Stadtbild entscheiden.

