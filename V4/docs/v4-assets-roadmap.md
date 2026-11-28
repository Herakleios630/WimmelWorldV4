# V4 Asset-Roadmap — fehlende Objekte, POIs, Prioritäten

Stand: 2026-11-26. Ergänzt `v4-assets.md` (Pipeline-Vertrag) und `v4-next.md`.
Dieses Dokument ist der aktuelle Backlog; die älteren Docs haben teils noch
Mojibake und werden separat bereinigt.

Master-Roadmap und Scope-Freeze: `v4-roadmap.md`.

## Entscheidungen 2026-11-26

- **POI-Modell:** Identität + Wiederholungen. Ein Primär-POI (Markt, Burg,
  Kathedrale, Kloster, Hafen) ist der Anker; der Markt ist ab Kleinstadt
  garantiert vorhanden, aber nicht automatisch primär. Märkte, Kirchen/Tempel,
  Klöster sind mehrfach und nach Tier skaliert.
- **Höhe (Z):** als Daten vorhanden (Höhengitter + Klassen + Steilheit +
  Baubarkeit), Darstellung vorerst flach. Burg/Kathedrale auf die höchste
  bebaubare Zelle, Markt zentral-hoch, Wasser/Mühlen tief, Mauer folgt der
  Kontur. Sichtbares Z (Terrassen, Slope-Tileset, Mesh) ist ein späterer
  Darstellungsschritt auf denselben Daten.
- **Stadt-Mix:** primär S/M; L/XL selten und einzeln an Plätzen/Hauptstraßen;
  Kern 3–4 Geschosse, Mitte 2–3, Rand 2; 1 Geschoss 2–3 % am Rand; Tiefen
  überwiegend kurz; freie Lots 5–10 %; Scatter clusterweise.
- **Burg:** Hybrid. Stadtmauer/Türme als Ring wiederverwenden; neu Keep 5×5,
  Palas 8×12, Torhaus 4×2 mit Zugbrücke/Portcullis, Burgkapelle, Hofbrunnen.
- **Kirchen:** drei Kits (Kapelle, Pfarrkirche, Stadtkirche/Kathedrale) plus
  gemeinsame Bauteile; Nation/Glaube wählt Kirche/Tempel/Schrein; Klöster
  separat.

## Bestand (fertig oder in Arbeit)

| Bereich | Stand |
|---|---|
| L-Haus | 6×6 L-Shell, Shop/Hof, 28 Tests |
| Reihenhaus | S 3×5/6, M 4×6/8, L 4×7/9, XL 5×9/12; Geschosse S 1–3, M 1–4, L 2–4, XL 3–5; 26 Varianten, 104 Ansichten |
| Farm2 | Hütte 3×4, Bauernhaus S 4×6, Scheune S 4×6, Stall 4×6, Bauernhaus L 5×8, Scheune L 5×8, Langhaus 5×9; L-/U-Hof in Arbeit |
| Props | 49 Assets: 15 Baumvarianten, 4 Zaun-, 4 niedrige Mauer-, 4 Stadtmauer-Module, Tor, 4 Türme, 12 Scatter, 5 Brückensegmente |
| Terrain | Tile-ID-Shader, Schnee/Wear; Höhenfeld + Shader-Relief in Arbeit |
| Stadt-POCs | city, cityplan, POI-Planer, Settlement-Map, Chunk-City; neues POI-/Höhenmodell in Arbeit |

## Fehlende Assets

### P0 — für die erste spielbare Stadt

**Sakral**
- Kapelle 3×6 (Glocke optional), Pfarrkirche 5×10 + Turm 3×3 mit Spitze,
  Stadtkirche 7×14 + Turm, Kathedrale 12×24 + zwei Türme/Rosette.
- Gemeinsame Teile: Schiff-Joch, Turm, Spitze, Portal, Apsis, Strebepfeiler.
- Nation/Glaube: Tempel-/Schrein-Varianten zum selben Baukasten.
- Kloster/Konvent 12×16 mit Kreuzgang, Kirche, Garten; Friedhof mit
  Grabsteinen, Kreuzen, Mauer; Schrein; Glocke.

**Burg (Hybrid)**
- Keep 5×5, 12–15 m, offen oder mit Dach; Palas/Halle 8×12; Torhaus 4×2 mit
  Zugbrücke und Portcullis; Burgkapelle; Hofbrunnen; Fahnen.
- Stadtmauer-/Turm-Module bleiben der äußere Ring.

**Öffentliche POIs**
- Rathaus 8×10 (Arkade, Turm/Uhr), Gildenhaus 6×8, Markthalle 8×12,
  Inn/Taverne 6×8 (+ Stall/Schild), Spital 8×12 (+ Kapelle), Badstube 5×7,
  Kornspeicher 6×8, Lagerhaus 8×12, Schule, Zeughaus.
- Wassermühle, Windmühle; Hafen mit Steg, Kran, Booten.

**Markt und Straße**
- Marktstände 1×2/2×2 mit Markise, Tische, Waage, Körbe, Gemüse/Fisch/Brot,
  Marktkreuz, Brunnen als Prop, Pranger, Wegweiser, Hängeschilder.
- Fahnen/Banner an Mauer und Toren, Portcullis, Maueraufgang/Treppe,
  Kohlebecken, Wachposten.
- Laternen/Wandfackeln, Pflastersteine, Pfützen, Stroh/Dung, Wäscheleinen,
  Blumenkästen/Wein.

**Handwerk**
- 6×6-Werkstatthüllen (L-Haus-Shell): Schmiede, Bäckerei, Weberei, Brauerei,
  Böttcherei, Tischlerei, Gerberei (am Wasser), Töpferei, Metzgerei/Fisch,
  Apotheke/Schreiber.
- Berufsprops: Amboss, Esse, Backofen, Webstuhl, Böttcherfässer, Gerbergruben,
  Töpferofen, Fleischblock, Werkzeuge, Heu.
- 4×6-Kleinwerkstatt (Schneider/Schuhmacher) + Storefront-Overrides für S/M
  (Ladenfenster, Markise, Schild).

### P1 — Ausbau

- Kathedralen-Ausbau, Klosteranlage, Spital-/Badstuben-Details.
- Hafen: Kähne, Boote, Netze, Fischgestelle, Wasserkran, Wasserstufen.
- Tiere: Pferd, Ochse, Kuh, Schwein, Schaf, Huhn, Hund, Katze, Vögel.
- Vegetation: Büsche, Hecken, Stümpfe, Holzstapel, Obstgärten, Felder, Beete.
- Fahrzeuge: Schubkarre, Schlitten, weitere Karren/Wagen.
- Bau/Verfall: Gerüste, Stein-/Holzstapel, Ruinen.
- Sichtbares Z: Terrassen, 2:1-Slope-Tileset, Terrain-Mesh (Darstellung auf
  den vorhandenen Höhendaten).

## Stadtplan-Anpassung an die Asset-Maße

Der Stadtplan (Chunk-City, cityplan, tier_map) muss die echten Footprints
nutzen, nicht die Platzhalter 4–6×8–10.

**Haus-Slots**

| Typ | Breite × Tiefe | Geschosse | Einsatz |
|---|---|---|---|
| S | 3 × 5–6 | 1–3 | Reihen, Gassen, Rand |
| M | 4 × 6–8 | 1–4 | Standard, Hauptstraßen |
| L | 4 × 7–9 | 2–4 | einzeln an Plätzen/Hauptstraßen/Ecken |
| XL | 5 × 9–12 | 3–5 | Markt/Rathaus/Gilde, sehr selten |
| L-Haus/Werkstatt | 6 × 6 | 1–2 | Werkstatt-Slot mit Hof |
| Farm2 | Hütte 3×4, Haus 4×6/5×8, Scheune 4×6/5×8, Stall 4×6, Langhaus 5×9, L-/U-Hof 9×9/10×10 | 1–2 | Außenbereich/Stadtrand |

- Reihenhaus-Tiefe steht senkrecht zur Straße; Back-to-back: 4-m-Gasse +
  Reihe 5–12 m + 2–4 m Garten + Reihe. Blocktiefe 20–60 m; kurze Tiefen
  überwiegen, lange nur wo der Block es hergibt.
- Geschossauswahl nach Ring: Kern 3–4, Mitte 2–3, Rand 2, 1 Geschoss 2–3 %
  am äußersten Rand. L/XL nie in einer Reihe, sondern als Einzelparzelle.
- Werkstatt 6×6 + 2 m Hof; 8–12 Slots, vor der Reihenhausfüllung reserviert;
  Front zur Gasse/Hauptstraße.
- Freie Lots 5–10 % (Garten/Hof) bleiben; Scatter nur dort und an Plätzen.

**POI-Footprints (geplante Assets, ersetzt die alten Katalogwerte)**

| POI | Footprint | Anhang |
|---|---|---|
| Hauptmarkt | 20×20–30×30 | Marktring + Stände |
| Nebenmarkt | 10×10–14×14 | Stände, kleinere Platzfläche |
| Kapelle | 3×6 | kleiner Platz |
| Pfarrkirche | 5×10 + Turm 3×3 | Friedhof/Close |
| Stadtkirche | 7×14 + Turm | Close |
| Kathedrale | 12×24 + zwei Türme | großer Close/Friedhof |
| Kloster | 12×16 | Kreuzgang, Garten |
| Burg | Keep 5×5, Palas 8×12, Torhaus 4×2 | Vorplatz, Kurtine 30–50 |
| Rathaus | 8×10 | Marktfront, Arkade |
| Gildenhaus | 6×8 | Marktnähe |
| Markthalle | 8×12 | Markt |
| Inn/Taverne | 6×8 + Stall/Schild | Hauptstraße/Tor |
| Spital | 8×12 + Kapelle | Rand |
| Badstube | 5×7 | Gasse/Wasser |
| Kornspeicher | 6×8 | Rand/Hafen |
| Lagerhaus | 8×12 | Hafen/Hauptstraße |
| Mühle | Wasser 4×6 + Rad, Wind 4×4 | Wasser/Rand |

- POI-Footprints + Close/Platz vor der Hausfüllung reservieren; Platzfronten
  zuerst bebauen; Kirche/Burg/Rathaus an Hauptstraßen.
- Die alten Katalogwerte (Kathedrale 18×30, Burg 15×15–30×30, Markt
  12×12–20×20) werden durch die tatsächlichen Kit-Maße ersetzt.

**Straßen, Blöcke, Metriken**

- Hauptstraße 7 m, Gasse 4 m; Blöcke 20–60 m; Häuser fronten die Straße,
  Rückseiten 2–4 m Garten.
- Mit den echten Tiefen prüfen: built 50–70 %, Garten 18–30 %, Front ≥92 %,
  keine Überlappung, L/XL-Einzelparzellen, Werkstatt-Slots, Türen auf
  ROAD/PLAZA.
- Hausanzahl pro Fläche neu messen (die tiefen/kurzen Varianten ändern die
  Dichte); die 100k-Tabelle bleibt Referenz, nicht Vorgabe.

**Code-Folgen**

- `poc/chunks/chunks.js`: Platzhalter-Katalog (4–6×8–10) durch die Kit-Tabelle
  ersetzen; POIs mit den neuen Footprints; Werkstätten 6×6; Tests für
  Footprint-Passung, Frontage, L/XL einzeln, Werkstätten.
- `poc/cityplan/poi_core.js` / `poi_plan.js` / `tier_map.js`: Katalog-Footprints
  aktualisieren; POI-Platzierung mit Close/Platz; Höhe.
- `poc/city/`: alter Referenz-POC, nicht mehr maßgeblich.
- Eine gemeinsame Footprint-Tabelle (Kit-Metadaten) als Single Source of Truth
  für Stadt/POI/Assets; keine doppelten Größenlisten.

## POI-Anzahlen (Vorschlag)

| Tier | Primär-Kandidaten | Märkte (Haupt+Neben) | Kirchen/Kapellen | Klöster | Burg | Kathedrale |
|---|---|---|---|---|---|---|
| Weiler | Kapelle, Dorfplatz | 0 | 1 | 0 | 0 | 0 |
| Dorf | Kirche, Dorfplatz, Mühle | 0–1 | 1 | 0 | 0 | 0 |
| Kleinstadt | Markt, Burg, Kloster | 1 + 0–1 | 2–3 | 0–1 | 0–1 | 0 |
| Stadt | Markt, Burg, Kathedrale | 1 + 1–2 | 3–5 | 1–2 | 0–1 | 0–1 (Bischof) |
| Großstadt | Markt, Kathedrale, Burg, Hafen | 1 + 2–4 | 5–8 | 1–3 | 0–1 | 0–1 |

Der Markt bleibt ab Kleinstadt Pflicht; die Kathedrale nur am Bischofssitz.
Die Anzahlen skalieren mit der Häuserzahl; die Nation/Glaube bestimmt den
Sakralstil.

## Stadt-Mix (Vorschlag)

| Anteil | Typ | Einsatz |
|---|---|---|
| 38–42 % | S 3×5/6 | Reihenhäuser, Gassen, Rand |
| 43–47 % | M 4×6/8 | Standard, Hauptstraßen |
| 8–10 % | L 4×7/9 | einzeln an Plätzen/Hauptstraßen/Ecken |
| 2–3 % | XL 5×9/12 | Markt, Rathaus-/Gildennähe |
| ~3 % | Sonderbauten | POIs, Werkstätten, Kirche, Burg |

- Kern 3–4 Geschosse, Mitte 2–3, Rand 2; 1 Geschoss 2–3 % am äußersten Rand.
- L/XL nie in Reihen; Tiefen 2/3 kurz, 1/3 lang.
- 8–12 Werkstatt-Slots (6×6), vor der Reihenhausfüllung reserviert.
- Freie Lots 5–10 % (Garten/Hof), Scatter clusterweise (Markt, Taverne,
  Schmiede, Stall, Brunnen, Tore, Gärten, Fluss).

## Höhe und Shader

- Höhengitter 0–4 (10-m-Zellen): Wasser, Sumpf, Ebene, Hügel, Fels/Klippe;
  Steilheit, Baubarkeit; deterministisch pro Seed.
- Nutzung: Terraingenerierung (Sumpf, Fels, Klippen), POI-Platzierung
  (Burg/Kathedrale hoch, Markt zentral-hoch), Mauer/Tore an Übergängen.
- Darstellung flach: der bestehende Terrain-Shader sampelt eine Height-Textur,
  berechnet die Normale aus den Nachbarn, dazu Slope-Shading, Klippenmasken,
  Wasser/Sumpf/Fels-Farben, Höhen-Konturen und Schnee. Keine Geometrie,
  keine Okklusionsänderung; eine Extra-Textur + vier Fetches.
- Sichtbares Z später: Terrassen (Tile-Z) oder 2:1-Slope-Tileset oder
  Terrain-Mesh; alle nutzen dasselbe Höhenfeld.

## Produktionsreihenfolge

1. Höhenfeld + Shader-Relief (Terrain-POC) und POI-/Höhenmodell (Planer).
2. Chunk-Stadt: neues POI-Modell, Höhenplatzierung, offene Layout-Korrektur
   (nur 4 Haupt-Routen, gröbere Blöcke, schmaler Wandstreifen).
3. Kirchen-Kits (Kapelle/Pfarrkirche/Stadtkirche/Kathedrale + Shared Parts).
4. Burg-Hybrid (Keep, Palas, Torhaus, Kapelle, Brunnen).
5. Öffentliche POIs (Rathaus, Gildenhaus, Markthalle, Inn, Spital, Badstube,
   Kornspeicher, Lagerhaus, Kloster).
6. Marktstände, Fahnen, Schilder, Scatter-Erweiterung.
7. Werkstatthüllen + Berufsprops + Storefronts.
8. Tiere, Vegetation, Wasser-/Straßen-Kleinkram.
9. Sichtbares Z (Terrassen oder Slope-Tileset), nur auf den vorhandenen Daten.

## Offen

- Sichtbare Z-Stufe: Terrassen vs. Slope-Tileset vs. Mesh (nach der flachen
  Stadt entscheiden).
- Sakralstil pro Nation (Kirche/Tempel/Schrein) und Klosterregeln.
- Genaue Anzahlen/Budget pro Tier nach der ersten 100k-Messung.
- Die alten Docs (`v4-assets.md`, `v4-decisions.md`, `v4-next.md`) sind teils
  encoding-beschädigt; Inhalt dieser Roadmap ist sauber und maßgeblich für
  den Backlog.
