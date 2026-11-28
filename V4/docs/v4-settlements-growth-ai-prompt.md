# Externe-KI-Prompt — Siedlungswachstum (zum Kopieren)

Kontext:
Wir bauen einen prozeduralen mittelalterlichen Mini-Kontinent (3 Nationen,
~100.000 Einwohner) für ein Wimmelbild-/Aufbauspiel. Die Welt ist eine
realistische Heightmap (1 Kachel = 1 m im Spiel), deterministisch aus Seed,
einmal gebacken und später in einer Simulation weiterwachsend. Bisherige
Stadtgeneratoren (feste Quoten, BSP-Blöcke, starre POIs) lieferten keine
guten Ergebnisse. Neuer Ansatz: Siedlungen entstehen aus Bauplatzsuche +
Kern + simuliertem Wachstum.

Ist-Zustand:
- Gelände: Heightmap mit Erosion, Flüssen/Seen (dandrino-artig), Baugrund
  teils knapp.
- Siedlungen: Prototyp mit Tiers Weiler..Metropole, Häuserblöcken, POIs,
  Mauern, aber ohne echtes Wachstum.
- Technik: reines JavaScript, keine Libraries, deterministisch, Bake in
  IndexedDB, spätere Laufzeit-Simulation geplant.

Ziele:
- Realistische Gründungsorte (Wasser, Ebene, Furt/Brücke, Verkehr, Schutz,
  Umland) und plausible Hierarchie (Christaller).
- Alles startet als Weiler; Wachstum über Jahrhunderte bis Metropole.
  Zielgröße pro Ort als Potenzial/Deckel, Hauptstädte höher.
- Wachstumsregeln: Häuser siedeln um Kern/Platz/Wege, Werkstätten/Lager/
  Märkte/Kirchen ab Schwellen, nahe Dörfer werden eingemeindet.
- Stadtmauer ab Größe, danach Vorstadt/Höfe außen und Verdichtung/Abriss/
  Upgrade innen; alte Mauerzüge bleiben im Grundriss sichtbar.
- Historie pro Ort: Gründungsdatum, Gründer, Ereignisse (Marktrecht, Brand,
  Seuche, Krieg, Aufstieg/Abstieg).
- Gebackener Endzustand + mögliche spätere Simulation.

Fragen an dich:
1. Welches Wachstumsmodell empfiehlst du für ~100 Orte auf einer Heightmap:
   Haushalts-Agenten, Distrikt-/Zonenwachstum, Bedarfsbalken (SimCity) oder
   Hybrid? Begründe mit Rechenaufwand, Determinismus und Ergebnisqualität.
2. Welche Regeln/Schwellen sind historisch plausibel (Bevölkerung, Märkte,
   Kirchen, Werkstätten, Mauerbau, Eingemeindung)?
3. Wie modelliert man Mauerbau + Wachstum außen/innen sauber (Datenmodell,
   Zustandsübergänge)?
4. Wie hält man die Historie/Ereignisse deterministisch und simulierbar?
5. Welche Fallstricke siehst du (Compute, Tuning, hässliche Zwischenzustände,
   Save-Format)?
6. Skizziere eine konkrete Architektur (Datenstrukturen, Jahresschritt,
   Bake, spätere Simulation).

Erwartete Ausgabe:
- Empfehlung mit 2–3 Alternativen und Trade-offs.
- Konkrete Regel-/Schwellenliste.
- Architektur-Skizze (Datenmodell + Jahresschritt + Bake).
- Risiken und offene Punkte.
