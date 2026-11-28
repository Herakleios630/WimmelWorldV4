# Externe-KI-Prompt — Terrain-Generierung (zum Kopieren, selbsttragend)

Du bist Senior-Grafik-/Prozedural-Generierungs-Berater. Ich beschreibe ein
komplettes Terrain-System für ein 2:1-ISO-Wimmelbild-Aufbauspiel. Bitte bewerte
und verbessere **Optik und Performance** mit konkreten, umsetzbaren Rezepten.
Du bekommst keine Dateien — alle nötigen Infos stehen hier.

## 1. Projekt und Constraints

- Reines JavaScript, **keine Bibliotheken, kein Build-System**.
- **Deterministisch**: Seed-basiert, kein `Math.random`, kein `Date`;
  gleicher Seed + gleiche Parameter = bit-identisches Ergebnis.
- Welt: 71 km × 71 km „Inselchen" (kein Kontinent), 3 Nationen, ~100.000
  Einwohner. Später 1-m-Tiles; Siedlungen ab ~1000 n. Chr.
- Einmal backen (IndexedDB), danach nur lesen. Ladebalken, Build-Zeit
  akzeptabel bis ~60 s (AOI-wise deutlich weniger).
- Architektur: globales Höhenfeld (1024², ~69 m/Zelle) → AOI 1 km (1024²
  Samples à 1 m) → Chunk 69 m (69² à 1 m) → 3×3-Chunk-Inspektor.
- Ziel: glaubwürdige, ruhige Landschaft, lesbare Höhenlinien, echte Flüsse,
  keine prozeduralen Ripples/Streifen; später Städte auf flachem Grund.

## 2. Bestehende Pipeline (Ist-Zustand)

1. **Kontinent**: fBm (9 Oktaven, Domain-Warp, Soft-Edge) → Landmaske,
   ~40,7 % Land, eine Hauptlandmasse.
2. **Graph**: Poisson-Disk (Bridson) + Delaunay, 164k Nodes bei 1024².
3. **Flussnetz**: dandrino-artig (mündungsaufwärts, Merge-only, Volumen,
   Sinuosität), Stream-Power-Erosion, Seen via Priority-Flood, Alluvialdämme.
4. **Klima/Biome**: Temperatur (Breite/Höhe/Kontinentalität), Niederschlag
   (Luv/Lee/Küste), Feuchte, Whittaker-Biome, Baumgrenze.
5. **AOI (1 km, 1024² à 1 m)**:
   - Basis: 69-m-Höhenfeld bikubisch (Catmull-Rom) interpoliert.
   - Struktur: getrennte Terme fBm (720 m, 2 Oktaven), Ridge (150 m),
     Valley (190 m), Domain-Warp (320 m, Stärke 0,18), biom-/steilheits-
     abhängiger Ridge (Ebene 0 … Gebirge 1,9).
   - Erosion: Stream-Power (K 0,15 × 10 Iterationen), Diffusion, Talus,
     kapazitätsbegrenzte Deposition, Sedimentfeld.
   - Glättung: slope-aware Median+Gauß, Cutoff ~12 m (Energie unter ~12 m
     gedämpft), Talrand-Blend.
   - Flüsse: Mäander (Sinus-Halbwelle je Kante, 16 Segmente, Amplitude nach
     Volumen, Sinuosität 1,16–1,50), physikalische Breite 1–20 m
     (`volume·order³`-Proxy), Falloff-Carve (Wirkzone 8× Breite, Kernbett
     2,5 m), monotones Profil via Isotonic Regression, Kreuzungs-Gate
     (Liang-Barsky + Breitenkorridor, Amplituden-/Breitenhalbierung).
   - Darstellung: Höhen-Farbshader (Standard) + Hillshade (Normalen aus
     gefiltertem Feld), 1/5/10-m-Höhenlinien.
6. **Chunk (69 m, 3×3 = 207² à 1 m)**: sampleweise Kopie aus dem AOI
   (`aoi-copy-1m`), Material-IDs (Wasser, Sand/Kies, Gras, Waldboden, Erde,
   Schlamm/Sumpf, Fels) aus Höhe/Neigung/Biom/Wassernähe, nahtfrei.

## 3. Aktuelle Probleme (bitte priorisiert adressieren)

1. **Mäander vs. Konfluenz**: Kreuzungs-Gate halbiert bei Konflikt die
   Amplitude des ganzen Flusses → Flussverbindung wird eine **gerade Linie**
   (Bett bleibt eingeschnitten). Gewünscht: lokale Segment-/Seiten-Korrektur
   oder Bündelung am Zusammenfluss, nie global gerade.
2. **Kreuzungen**: an Konfluenzknoten kreuzen sich die letzten Mäander-
   Schlenker (z. B. 85 m vor dem Knoten, bei gemeinsamem Downstream). Der
   Gate lief zu breit (Ganz-Paar-Skip), jetzt punktbezogen — dennoch besteht
   Bedarf an einer robusten, einfachen Regel, die nie sichtbare X erzeugt.
3. **Wasseroberfläche vs. Bett**: Wasser wird aktuell auf der Bettfläche
   gerastert (blau auf geneigtem Gelände). Einfachste Lösung aus meiner Sicht:
   **Bett flach auffüllen** (flache Sohle = Wasserspiegel, Wasser-Tile auf der
   Sohle, Ufer mit Falloff). Bitte bewerten und ggf. besseres simples Modell.
4. **AOI-Struktur**: trotz getrennter Regler wirkt das Gelände teils
   „wellig/blobby" statt klar strukturiert (Rücken/Täler). Ridge/Warp/FBM-
   Mischung, Frequenzbänder und biomabhängige Kopplung bitte bewerten.
5. **Flussdichte/-breite/-tiefe**: sichtbar ~11 % der Kanten global, lokal bis
   ~37 %; Breiten 1–20 m; Tiefe 0,15× Default. Auf einer 71-km-Insel wirkt
   es teils zu wasserreich. Bitte Regeln für realistische Hierarchie
   (wenige Hauptflüsse, Bäche, Rinnsale) und Breiten-/Tiefen-Skalierung.
6. **Hillshade-Banding**: horizontale/vertikale Bänder aus Basis-Pixelkanten
   und Noise; aktuell über bikubische Basis + Cutoff + Dither entschärft,
   aber der Hillshade ist der unruhigste Teil. Höhen-Farbshader wirkt besser.
7. **Chunk erbt AOI-Unruhe**: Der Chunk ist eine 1:1-Kopie; jede AOI-Rauheit
   landet direkt im 1-m-Bild. Bitte Empfehlung: was gehört ins Heightfield,
   was in Shader/Detail-Normalen (Mikro-Relief)?
8. **Performance**: AOI 1024² ~1,6–1,7 s, 1725² ~4,3 s; Chunk ~0,16–0,23 s.
   Bitte Optimierungen (Algorithmen, Datenstrukturen, Caching) ohne Optik-
   Verlust; Ziel < 1 s für 1024².

## 4. Fragen an dich

1. **Mäander/Konfluenz**: Welche einfache, deterministische Regel verhindert
   Kreuzungen an Zusammenflüssen, ohne Flüsse gerade zu machen? (z. B.
   Phasen-/Seitenwechsel der letzten Segmente, Bündelung in gemeinsamen
   Korridor, lokale Amplitudenreduktion, Breitenreduktion?)
2. **Wasser**: Ist „flache Bettsohle = Wasserspiegel" die beste simple Lösung,
   oder empfiehlst du ein separates flaches Wasserband (mit Tiefe/Ufer)?
   Wie vermeidet man sichtbare Stufen zwischen Abschnitten?
3. **Struktur**: Welche Noise-Kombination und Frequenzbänder erzeugen bei
   1 m/px ruhige, lesbare Rücken/Täler? Wie viel Energie darf unter 16 m
   liegen (Heightfield vs. Shader)?
4. **Fluss-Hierarchie**: Konkrete Schwellen für sichtbare Flüsse (Strahler/
   Volumen/Feuchte) und Breiten/Tiefen, damit eine 71-km-Insel glaubwürdig
   wirkt (wenige Hauptflüsse, viele unsichtbare Rinnsale).
5. **Performance**: Wo würdest du bei 1024²/1725² AOI und 69²-Chunks am
   meisten Zeit sparen (Erosion, Glättung, Noise, Fluss-Carve, Rendering)?
6. **Rendering**: Wie sollte der Hillshade aus dem Höhenfeld abgeleitet
   werden, damit er ruhig bleibt (gefilterte Normalen, Mehrskalen-Shading,
   Detail nur im Shader)?
7. **Chunk-Ableitung**: Welche Details dürfen aus dem AOI ins 1-m-Heightfield,
   welche gehören ausschließlich in Shader/Normal Maps/Overlays?

## 5. Erwartete Ausgabe

- Priorisierte Liste (hoch/mittel/niedrig) mit **konkreten Algorithmen,
  Parametern und Trade-offs** (Optik vs. Performance vs. Komplexität).
- Für die Top-3: kurze Pseudo-Schritte, woran man das Ergebnis visuell prüft,
  und welche Metriken man messen sollte.
- Klare Empfehlung, was wir **nicht** tun sollten (Overengineering).
- Alles ohne externe Libraries, deterministisch und JS-tauglich.
