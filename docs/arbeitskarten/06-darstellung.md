# WW-06 – Darstellung, Heatmaps und Beobachtung

**Priorität:** P1 · **Status:** offen · **Voraussetzungen:** Planung unabhängig;
für Simulationsgleichheit Vergleichstests aus WW-01 nutzen.

## Ziel

Die Welt bleibt lesbar und lebendig, ohne dass Zoom, Sichtbarkeit oder
Darstellung ihre Simulation verändern. Eine Heatmap soll immer zuschaltbar
sein und ab Geschwindigkeitstaste 5 vorläufig standardmäßig die Figuren
ersetzen; eine manuelle Umschaltung ist gewünscht.

## Aufgaben

- [ ] Ist-Verhalten bei allen Zoomstufen und Geschwindigkeitstasten prüfen:
      Bewohner, Tiere, Untote und Karawanen einschließlich Kamerasprung,
      Bewegung durchs Sichtfeld und getrennten Fast-Forward-Pfaden.
- [ ] Widerspruch zwischen Fern- und Nahzoom beim Ausblenden hoher
      Geschwindigkeiten reproduzieren und eine konsistente Darstellung planen.
      Ein Marker darf nicht mit vollständiger individueller Sichtbarkeit
      verwechselt werden; tote und in Gebäuden befindliche Akteure gesondert
      behandeln.
- [ ] Immer verfügbare Heatmap-Umschaltung und verständliche Legende planen;
      bei Taste 5 zunächst Figuren ersetzen, manuelles Übersteuern ermöglichen.
      Taste 5 ist nicht der heutige Makromodus ab Taste 6.
- [ ] Zuerst Einwohner-/Tierdichte aus tatsächlichen Zuständen darstellen.
      Aktualisierungsfrequenz, räumliche Auflösung, sichtbare Verzögerung,
      Zoom, Überlagerung und Farben dokumentieren.
- [ ] Testen, dass aggregierte Zellen im definierten Kartenausschnitt zur
      gezählten Datenmenge passen; tote, verborgene und in Gebäuden befindliche
      Akteure nach dokumentierten Regeln zählen.
- [ ] Spätere Layer für Verkehr, Gefahr, Versorgung und Fraktionseinfluss
      priorisieren, ohne simulierte Werte zu erfinden.
- [ ] Bewohner verfolgen, Ereignisdetails/-filter und Erklärungen für
      Karawanen/Embargos als UX-Folgeschritte planen.
- [ ] Simulationszustand mit aktivierter/deaktivierter Heatmap und
      unterschiedlichen Zoomstufen bei gleichen Eingaben vergleichen.
- [ ] Darstellungs-Skalierung bei 1.000 bis 10.000 Bewohnern im
      WW-11-Szenario messen. Räumliches Sichtbarkeits-Culling, gebündelte
      Zeichenaufrufe und `MultiMeshInstance2D` nur bei nachgewiesenem Nutzen
      prüfen; der bestehende gemeinsame Renderer ist der Vergleich.

## Abnahme

- [ ] In einem kontrollierten Szenario sind lebende relevante Akteure und
      Karawanen im Fernzoom gemäß den dokumentierten Sichtbarkeitsregeln
      dargestellt; Kamerabewegung beeinflusst keine Ereignisse.
- [ ] Heatmap ist unabhängig von der Geschwindigkeit einschaltbar; bei Taste 5
      ist die definierte Voreinstellung aktiv und manuell umschaltbar.
- [ ] Heatmap-Aggregate und Legende sind überprüft; Zustandsvergleich mit und
      ohne Darstellung ist gleich. Performance wird für beide Ansichten
      gemessen, sofern implementiert.
- [ ] Die 10.000er-Messung trennt sichtbare/geprüfte Akteure und
      Rendering-/Simulationskosten; Darstellungsvereinfachungen deaktivieren
      keine Simulationsereignisse.

## Fortschritt

- 2026-11-06: Wunsch und Ausgangslage dokumentiert; Heatmap noch nicht umgesetzt.
