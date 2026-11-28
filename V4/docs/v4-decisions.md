?# V4 Entscheidungen

Status: fortlaufendes Protokoll. Jede Entscheidung nennt Status, Begründung und
Beleg. Offene Punkte stehen am Ende.

## Final

| ID | Entscheidung | Begründung / Beleg |
|---|---|---|
| **D4-001** | Stadtform **Grid-City**: orthogonale Straßen, achsenparallele Häuser, keine schrägen Wände, keine Treppenstraßen. Ersetzt V3 D-83/D-128/D-138/D-146. | Nutzerentscheidung 2026-11-25; V3-Dokumente erzeugen genau die abgelehnten Treppen (`stair_1_1 = 121/174`). |
| **D4-002** | **Stadt füllt die Hülle**: Blockbedarf aus Hauszahl, Footprint = zusammenhängender Lattice-Cluster, Mauer = Offset-Hülle. Kein festes 512²-Fenster. | V3 baute nur 2,2–2,3 % der Fläche; Referenzstädte sind innen fast voll bebaut. |
| **D4-003** | Mauer v1: **H/V-Rechteck mit Ecktürmen**. Polygonale/abgeschrägte Mauer später, braucht neuen Bake (heute 16 H/V-Masken, 4 Tore, 4 Türme). | `assets/generated/wg4/walls.json`; Nutzerentscheidung. |
| **D4-004** | Haus-Typologie: **freistehend + Garten**, einzelne Reihenhäuser erlaubt. Footprints **4×4, 5×5, 6×6**; Front 4–6, Haustiefe 5–7, Garten 3–5. | Referenzbilder; Bake hat 4×5/5×6/6×7. Quadratisch hält das Dach maßhaltig. |
| **D4-005** | **Eine Palette pro Gebäude** aus einem Pool; Palette deckt alle Materialbänder; Bezirks-Palettenfamilien für kohärente Straßenzüge. | Nutzerentscheidung; verhindert bunten Farbwürfel. |
| **D4-006** | Art ist **Index-Art**: R = Material-Index, A = Deckung; 8 Stufen pro Material (5 + 3 Reserve); 1-Bit-Alpha, keine Kantenglättung, keine Mipmaps, keine VRAM-Kompression. | Nutzerkonzept; technisch nötig für exakte Paletten-LUT. |
| **D4-007** | Index-Bänder: 0 transparent; 1–7 Kontur; 8–15 Holz; 16–23 Stein; 24–31 Metall; 32–39 Putz; 40–47 Dachziegel; 48–55 Stroh; 56–63 Glas; 64–71 Laub; 72–79 Erde; 80–87 Tuch; 88–95 Schattendetail; 96–103 Fachwerkbalken; 104–255 Reserve. | `poc/housekit/core.js`; Paletten-LUT 256×N. |
| **D4-008** | Modul-Kit: 4 Bauweisen (Holz, Fachwerk, Stein, gemischt), 3 Fronten/Größe, 4 Dachformen (Sattel H/V, Walm, Krüppelwalm), 2 Geschosse, Naht-Modi (frei/links/rechts/beid), Höfe (Garten ×3, Schmiede, Bäckerei, Stall, Schuppen, Brunnen). | Nutzerentscheidung; Rollen entstehen aus Haus + Hof-Element, nicht aus eigenen Gebäudetypen. |
| **D4-009** | Der Browser-POC ist **Kunstquelle**: er exportiert `kit.json` + Index-Atlas + `palettes.json`; Godot liest und batcht, keine zweite Zeichenlogik. | Nutzerentscheidung; verhindert Divergenz Browser/Godot. |
| **D4-010** | Projektion: **2,5D Kabinett** (`x_s = x`, `y_s = y − k·z`), **k = 0,5625 (9/16)**; Wand 18 px/Geschoss; Sprite reicht H über den Footprint; `occluded_rows = H/16`; Y-Sort an der Footprint-Unterkante. Isometrie verworfen. | 2:1-Iso hätte den Weltumbau (Boden, Sortierung, Agenten 8-dir, alle Atlanten) bedeutet und die 6×6-Basis auf 6×3 gestaucht. |
| **D4-011** | Dachneigung **~56°**, sichtbare Fernschräge **~7,5 px**; Dachfläche = D; **kein Downsampling**, stattdessen Silhouette + Face-IDs + **1:1 Index-Painter**. | Rechnung: Fernschräge = D/2 − k·Dachhöhe; 45°-Render-Downsample erzeugt Pixel-Shimmer. |
| **D4-012** | **3D-Blockout** als Geometrie-Orakel: 1 Kachel = 1 Einheit, 1 Geschoss = 2 Einheiten, Shear **nach** Rotation, Top-Ortho, 16 px/Einheit, kein AA, deterministisch; Ausgabe Silhouette + Face-IDs + Anker + Okklusionsband. | Löst Dachflächen, Giebel, Walm, Gauben, Schornsteine, später Burgen. |
| **D4-013** | **Hand-Override später**: pro Modul ein Graustufen-/Index-PNG als Vorlage; `hand/<id>.png` schlägt `generated/<id>.png`; granular pro Slot/Größe/Geschoss/Material/Orientierung; Validator prüft Canvas, Alpha, Bänder, Anker. | Nutzerwunsch: generierte Sachen nach und nach durch Handarbeit ersetzen. Priorität erst nach „halbwegs gut" generierter Art. |
| **D4-014** | **V4 ist ein eigener Ordner**. Der Simulationskern wird aus dem V3-Pin unverändert kopiert (Parity-Test), Weltgen/Art/Render werden neu gebaut. | Nutzerentscheidung 2026-11-25; Pin `v3-pin-v4` = `0d97fc0…`, clean tree, `v4-pin.md`. |
| **D4-015** | Prozess-Hygiene: **ein Produktionspfad**, Altgeneratoren nach `attic/`, Dateien ≤ 1.000 Zeilen, eine Suite pro Modul, keine „OPEN"-Zwischenstände, Budgets einmal. | V3-Befund: 5 Generatoren, 13 Monolithen, 386 Szenen, kein grüner Stand. |
| **D4-016** | KPIs: Parzellenfront bedeckt/gesamt, **Straßen-Tiles pro Haus 3–6**, 0 diagonale Wände innen, Blockzahl aus Hausbedarf. Globale Frontabdeckung über alle Straßenkanten entfällt. | V3-KPI machte Erfolg unmöglich (708/3.480). |
| **D4-017** | Performance: Stadtbuild < 100 ms, Art-Bake < 5 s, Draws ≤ 3, Sim unverändert (12,5 µs/Event, p95 2,4 ms); nur neu messen, wenn das Rendering betroffen ist. | V3-G5a-Messwerte; Stadtbuild war 0,67–1,17 s wegen Graph/Shaping/Fit-Suche. |
| **D4-018** | **L-Shells** für Eck-/Handwerkshäuser: zwei Flügel, zwei Satteldächer, Kehle; Footprint als Kachelmaske (Gebäude/Hof/Außen); Okklusionsband pro Flügel; Face-Rollen pro Neigungsfläche mit Achse. | Screenshots 2026-11-25; die Blockout-Pipeline trägt beliebiges Massing, nur Datenmodell und Face-Schema werden erweitert. |
| **D4-019** | Hof-Sichtbarkeit: Generator bevorzugt **Hof offen nach Süden**, sonst vorhandene Dach-Fade; keine Sichtbarkeitsfilter. | Nutzerentscheidung; vermeidet unsichtbare Berufsrequisiten ohne Geometrieverbiegung. |
| **D4-020** | Handwerkshäuser = **generische Shell + Front-Override + Dach-Addon + Hof-Requisiten**; Berufe sind Daten, keine eigenen Shells. | Nutzerentscheidung; ~40 Props statt 40 Gebäudevarianten, Atlas bleibt klein. |
| **D4-021** | Schmiede-Anbau als **offener Schuppen/Lean-to als Prop** im Hof, nicht als angebauter Flügel. | Nutzerentscheidung; kein Wandanschluss, keine neuen Shell-Varianten. |
| **D4-022** | Einstöckige Variante mit **gleicher Dachneigung (~56°)**, nur geringere Wandhöhe. | Nutzerentscheidung; keine zweite Dachgeometrie, Referenzwirkung (großes Dach) bleibt. |
| **D4-023** | **2:1-Projektionsexperiment** (orthographisch, nicht-quadratische Grundfläche) zur besseren Tiefenwirkung. **Bindend: Logik, Wegfindung, Events, RNG, Save/Load und Determinismus bleiben unverändert**; die Simulation arbeitet weiter in Kachelkoordinaten. Geändert werden nur Screen-Transform, Sortierschlüssel, Maus→Kachel, Anker, Okklusionsbänder und Atlas. | Nutzerentscheidung 2026-11-25; ISO (Diamant) im Vergleich vorne, Entscheidung final nach dem L-/Shop-Test. |
| **D4-024** | **Freistehende Wohnhäuser sind tiefer als breit** (z. B. 3×5, 4×6, 4×5), nicht quadratisch/breit; in der Iso-Perspektive wirken quadratische Häuser zu breit. Der **L-Ladenflügel bleibt 3×3**, der L-Hauptflügel 6×3. | Nutzerkorrektur 2026-11-25; die „rechteckig"-Notiz betraf Wohnhäuser, nicht den L-Shop. Ergänzt D4-004. |
| **D4-025** | **Berufs-Requisiten groß, simpel und klar erkennbar** (Esse, Ofen, Amboss als Benchmark), keine kleinen Streuteile. | Nutzerfeedback 2026-11-25; Lesbarkeit im Straßenbild vor Detailreichtum. |
| **D4-027** | **Geschosshöhe 2,4 m, Tür 0,9×2,0 m, Fenster 0,9×1,2 m**; 1 Kachel = 1 m (1 m²). | Nutzerentscheidung 2026-11-25; Blockout/Masken/Sprite-Bounds/Selftest noch auf 2,4/4,8 m (43 px pro 2-Geschoss-Wand) umzustellen. |
| **D4-026** | **Gemischt nur bei 2+ Geschossen**: unteres Geschoss Stein, oberes Fachwerk. Einstöckige Bereiche (z. B. Ladenflügel) erhalten ein Material, hier Stein. Giebel bleiben Fachwerk (oberer Abschluss). | Nutzerentscheidung 2026-11-25; umgesetzt in `paint_l_iso.js` (`wallIndex`). |
| **D4-028** | **2:1-ISO (Diamant) ist bindend für V4**; ersetzt die Kabinett-Projektion aus D4-010. Die Simulation bleibt in Kachelkoordinaten. Geändert werden Screen-Transform, Y-Sort, Maus→Kachel, Anker, Okklusionsbänder und Atlanten. | Nutzerentscheidung 2026-11-25 nach dem L-/Shop-POC; „Ja 2:1 Iso festschreiben". |
| **D4-029** | **Fenster pro Geschoss eigene, seedbare Verteilung** (nicht identisch); 2-Geschosser erhalten eine untere Reihe. Nur vollständig sichtbare Fenster werden gesetzt (Prüfung gegen die finale ID-Maske); halb verdeckte Fenster entfallen. Türen bleiben gemalt, Tür-Anker folgen. | Nutzerentscheidung 2026-11-25; umgesetzt in `paint_l_iso.js` (`wallWindowsFor`/`wallWindowVisible`), 28 Checks. |

## Verworfene Alternativen

| Alternative | Warum verworfen |
|---|---|
| Organische Stadt (V3 D-83), Treppenstraßen (D-128), Waypoint-Kurven (D-138/D-146) | Widerspricht dem Grid-Ziel; erzeugt genau die abgelehnten Straßen. |
| Festes 512²-Fenster mit 6–15 Blöcken | 2,2–2,3 % bebaut, globale Front-KPI unerfüllbar. |
| 4×8-Reihenhaus-Fit mit Tiefe 14–22 | Passt nicht zur Kunst (4×5–6×7) und erzeugt unbesetzte Fronten. |
| 2:1-Isometrie (D4-010) | Historisch: Weltumbau (Boden, Sortierung, Input, Agenten 8-dir, alle Atlanten), 4× Pixel bei 32×16. **Durch D4-028 aufgehoben** – 2:1-ISO ist jetzt bindend. |
| Iso-Häuser auf quadratischem Boden | Rautenbasis passt an keiner Kante. |
| 3D-Render hochauflösend + Downsample | Pixel-Shimmer, ungleichmäßige Dichte, gebrochene 1-px-Linien. |
| Kombinationen backen statt Elemente | ~24.000 Bilder, Atlas-Explosion; Elemente + Runtime-Assembly sind gratis. |
| Zwei Materialien vermeiden (Index in sRGB-Atlas) | `source_color` verbiegt Indizes; getrennte Textur/Material nötig (+1 Draw). |
| Handmal sofort | Nutzerpriorität: erst generierte Art „halbwegs gut", dann ersetzen. |

## Offen

| ID | Frage | Optionen |
|---|---|---|
| **O4-002** | Bleibt der POC unter `poc/housekit/` oder zieht er nach `V4/tools/housekit/`? | Nach M2 entscheiden. |
| **O4-003** | Blender-Blockouts manuell oder parametrischer Generator (JSON → Blockout)? | Manuell für M1, Generator ab M2/M6. |
| **O4-004** | Polygonale Mauer mit diagonalen Segmenten (neuer Bake) — wann? | Nach M3, eigener Art-Auftrag. |
| **O4-005** | 32-px-Kacheln für mehr Detail (4× Pixel/Atlas) — jetzt oder später? | Später; 16 px ist für M1–M3 gesetzt. |
| **O4-006** | Burg/Kirche/Rathaus: eigene Atlas-Seiten und Blockout-Umfang? | M6, Budget pro Bau prüfen. |
| **O4-007** | V3-Testsuite (386 Szenen) übernehmen oder kleine V4-Suite neu? | Kleine Suite neu, V3-Suite nur als Referenz. |
| **O4-008** | L-Shell-Varianten: welche Flügelproportionen (6×6 + 4×3, 8×6 + 3×4 …)? | 2–3 Shells, Maße aus dem Parzellenraster. |
| **O4-009** | Hof-Mindestfläche je Beruf und Zugangsregel (offene Seiten/Hoftor)? | Tabelle pro Beruf, Validator. |
| **O4-010** | Welche Berufe in v1? | Schmiede, Bäckerei, Weberei. |
| **O4-011** | L-Parzellen nur an Ecken oder auch mitten im Block? | Ecken plus 1 Handwerksparzelle pro Block. |

| **O4-012** | Globale Perspektivkorrektur der Höhen? | Ersetzt durch D4-023: 2:1-Projektionsexperiment; Logik unverändert. Offen bleiben A/B und Kachelauflösung. |
| **O4-014** | Terrain-Renderer: Tile-ID-Shader (Cursed Beyond) oder Tileset? | Shader empfohlen (ID-Grid + 2×2-Gewichte + Schnee-/Wear-Masken); Tilesets nur für Objekte/Props; ISO-POC offen. |

