# ADR 0005 — Accounting-Vertrag (begrenzter Kern)

Status: entschieden, 2026-11-08

## Kontext

V2-401 bis V2-403 brauchen einen deterministischen Abrechnungskern, bevor
Produktion, Löhne und Bestände konkret werden. Der Kern darf keine Welt-,
Pfad-, Wirtschafts-, UI- oder RNG-Logik enthalten und keine Produktions- oder
Lohnwerte erfinden. Arbeit, Produktion, Löhne und Bestand bleiben getrennte
Termine.

## Entscheidung

### Termine

- Der Default für Abrechnungstermine ist alle 30 Ticks: 30, 60, 90, …
- Die Termlänge ist reine Scheduling-Konfiguration und pro `WorkAccount`
  einstellbar (`term_ticks`, positive Ganzzahl, Default 30). Sie ist kein
  Balancewert und ändert weder Rotation, Pending, Intervalle noch Cursor.
- Ein Beitrag ist ein halboffenes Intervall `[start, end)` eines Teilnehmers.
- `materialize(term)` und `flush_until(time)` liefern ausschließlich fällige
  Beiträge. Zukünftige Intervalle werden nie emittiert.
- `flush_until(time)` materialisiert nur abgeschlossene Terme `<= time`; es
  gibt keinen Vorgriff auf den laufenden Term.

### Betriebskonto

- Ein `WorkAccount` ist genau ein Betriebskonto.
- Teilnehmer werden mit `enter(id, time)` aufgenommen, mit `exit(id, time)`
  beendet und mit `remove(id, time)` aus der Rotation entfernt.
- Offene Intervalle werden bei Austritt/Unterbrechung als Pending gesichert
  und im nächsten fälligen Termin genau einmal materialisiert.
- `remove` sichert ein offenes Intervall ebenfalls als Pending; bereits
  gesicherte Beiträge bleiben erhalten.

### Reihenfolge und Rotation

- Die Teilnehmergrundordnung ist ein stabiles `order`-Array in Eintrittsreihen-
  folge. Sie wird nicht nach ID sortiert.
- Innerhalb eines Termins werden zuerst Pending-Beiträge in der Reihenfolge
  ihrer Sicherung emittiert. Danach folgen aktive Beiträge in term-lokaler
  Rotation über das stabile `order`-Array.
- Der Cursor ist eine Teilnehmer-ID und zeigt auf den Startteilnehmer der
  Rotation des nächsten Termins. Nach einem Termin rückt er auf den Nachfolger
  des zuerst bedienten Teilnehmers.
- Dadurch gibt es keine dauerhafte Bevorzugung nach Eintrittsnummer oder
  Being-ID: Über mehrere Termine wird jeder aktive Teilnehmer einmal zuerst
  bedient, sofern er fällig ist.
- Keine Dictionary-Iteration definiert eine fachliche Ergebnisordnung. Alle
  Ergebnisordnungen stammen aus `order`, `pending` (Append-Reihenfolge) oder
  expliziten Termschritten.

### Materialisierung, Reservierung, Doppelbuchung

- Fällige Beiträge werden vor relevanten Zugriffen über `flush_until` oder
  `due_check` materialisiert. Die Term-Events tun dasselbe.
- Es gibt keine Reservierung und keine Doppelbuchung: Nach der Emission wird
  der offene Intervallstart auf den Termin gesetzt und Pending entfernt.
  Wiederholte Materialisierung desselben Termins liefert eine leere Liste.
- Ein obergrenzenloser Rückstand wird in Termschritten abgearbeitet, nie als
  ein einziger zusammengezogener Beitrag.

### Anbindung an den Kernel

- `AccountingRuntime` registriert pro Konto eigene `accounting_term`-Events auf
  dem bestehenden `(time, seq)`-Scheduler und hält pro Konto höchstens den
  nächsten Termin im Scheduler. Die Termprüfung und die nächste Termplanung
  verwenden die Termlänge des jeweiligen Kontos.
- Der Handler materialisiert nur fällige Beiträge und ruft für jedes Intervall
  `callback(id, start, end, account_id)` auf. Callbacks lösen Produktion/Lohn
  außerhalb dieses Kerns aus; der Kern kennt keine Werte.
- Ohne fällige Beiträge werden keine Callbacks ausgeführt.
- Der Runtime erzeugt keinen RNG-, Clock- oder Scheduler-Seitenzustand außer
  den geplanten Term-Events.

### Persistenz

- `WorkAccount.get_state()`/`set_state()` sind versioniert (`VERSION`). Der
  Zustand enthält `term_ticks`, `order`, `cursor_id`, offene Intervalle, Pending,
  `last_term` und die Beitragssequenz. Alte Zustände ohne `term_ticks` werden
  beim Laden mit dem Default 30 gelesen.
- Neue Accounting-Events und ihre Reihenfolge sind eine versionierte
  Verhaltensänderung, keine Referenzgleichheit mit älteren Pfaden.

## Alternativen

### Produktion/Lohn

1. **Globaler Tick-Settlement-Lauf:** alle Konten in einem Durchgang. Einfach,
   aber koppelt alle Konten an eine globale Reihenfolge und erschwert
   individuelle Intervalle sowie Zugriff vor dem Tick.
2. **Pro-Konto-Term-Events mit individuellen Intervallen (gewählt):**
   deterministisch, begrenzt, unabhängig pro Konto, mit explizitem
   Nachholen vor Zugriffen.
3. **Kontinuierliche Buchung bei jedem Event:** fachlich am genauesten, aber
   starke Ereignisvermehrung, hohe Ordnungsempfindlichkeit und höheres Risiko
   für Doppelbuchungen.

### Gleichzeitigkeit

1. **Materialisierung vor Zugriff ohne Reservierung (gewählt):** explizit,
   deterministisch, keine versteckten Reservierungen.
2. **Lazy Settlement beim Lesen mit Reservierung:** bequemer für Leser, aber
   Reservierungen und Freigabelogik nötig.
3. **Hintergrund-Settlement:** entkoppelt, aber schwerer replaybar und näher an
   verstecktem Zeitgewinn.

## Folgen und Grenzen

- Produktion, Löhne, Bestände, Knappheit und Bilanz sind nicht Teil dieses
  Kerns. V2-404 ergänzt dafür den getrennten `BusinessLedger` mit expliziten
  Mengen, Kapazitäten und Kasse; dieser Kern kennt weiterhin keine Werte.
- Negativbestände und negative Kasse werden im `BusinessLedger` verhindert;
  Überschuss, Fehlmenge und Kassenlücke werden getrennt ausgewiesen.
- Runtime-Persistenz (Scheduler/Eventdaten) ist nicht Teil dieser ADR.
- Tagesläufe dürfen eine größere Termlänge konfigurieren, um die Zahl der
  Term-Events pro Tag zu reduzieren; der Default bleibt 30.
- Laufzeit- oder M2-/M3-Aussagen werden hier nicht getroffen.
