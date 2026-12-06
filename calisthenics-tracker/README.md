# Training — Calisthenics

Ein responsives, lokales Trainingssystem ohne Framework, externe Abhängigkeiten oder Backend.

## Start

`index.html` in einem aktuellen Browser öffnen. Für zuverlässige lokale Speicherung und Zugriff vom Handy empfiehlt sich ein statischer HTTP-Server:

```bash
python -m http.server 8000
```

Dann `http://localhost:8000` auf dem Rechner öffnen. Im gleichen WLAN kann das Handy bei entsprechender Firewall-Freigabe die LAN-IP des Rechners mit Port 8000 aufrufen. Alternativ die Dateien auf einem privaten statischen Webspace bereitstellen. Die separate Training.html enthält alle drei Quelldateien inline und ist zum schnellen Ausprobieren gedacht.

## Bedienung

- Tag im Kalender wählen, Split und Kraftart auswählen, optional Sätze/Last dokumentieren.
- Planung oder Abschluss speichern; ein Eintrag pro Kalendertag.
- Die Rotation MK → KA → EK wird je Split separat aus abgeschlossenen Einträgen bestimmt. Bei zukünftigen Vorschlägen werden frühere geplante Einträge berücksichtigt. Geplante Einheiten können bei Bedarf verschoben werden, indem man den alten Eintrag löscht und einen neuen anlegt.
- „Monat vorplanen“ ergänzt freie passende Tage (So, Mo, Mi, Fr), ohne bestehende Einträge zu überschreiben. Es handelt sich um einen unverbindlichen Vorschlag, nicht um eine Pflicht oder einen automatischen Regenerationstest.
- Der Monatstracker zeigt neun Kombinationen aus Split und Kraftart. Der Druckmodus enthält ihn und alle Trainingskarten.
- Monatstests und Trainingsprotokoll zeigen die tatsächlichen Einträge. Keine Beispieldaten werden als echte Trainingseinheiten gespeichert.

## Dateistruktur

- `index.html` – semantische HTML-Struktur und Eingabedialog
- `styles.css` – responsives Layout und Druckdarstellung
- `training-plan.js` – zentrale Definition der Splits, Kraftarten, Übungen, Startwerte und Ziele
- `app.js` – Kalender, Rotation, Protokoll, Validierung, Local Storage, Datenimport/-export

## Daten

Die Daten bleiben im Local Storage des verwendeten Browsers und der jeweiligen Origin. Es gibt keine automatische Synchronisierung, Anmeldung oder Cloud-Sicherung. Das Verhalten bei lokal geöffneten `file:`-URLs kann je nach Browser abweichen. JSON-Export regelmäßig als Backup verwenden; Import ersetzt den bisherigen Datenbestand nach Bestätigung. Nicht dieselbe Datei gleichzeitig in mehreren Tabs bearbeiten.

Die Trainingswerte entsprechen den besprochenen Startvorgaben. Lasten und Wiederholungen bei Bedarf schmerzfrei anpassen. Nackentraining ist als Trapeztraining interpretiert; keine direkten Halsübungen. Die Monatsziele sind Richtwerte.

## Flexible Sätze (Version 2)

- Die Trainingsvorgabe bleibt unverändert. Jeder Satz kann hinzugefügt oder entfernt werden.
- Je Satz: Wiederholungen (bei Schlitten Distanz), Last in kg und optional RIR (bei Arbeitssätzen mit Wiederholungen). Für reines Körpergewicht 0 kg Zusatzlast eintragen; bei Geräten die verwendete Last. RIR = geschätzte Wiederholungen in Reserve, 0 bedeutet keine.
- Aufwärmsätze werden separat erfasst. Die Übersicht zählt nur Arbeitssätze mit ausgefülltem gültigem Wiederholungs-/Distanzwert und summiert deren Wiederholungen bzw. Meter. Leere Eingabefelder zählen nicht als absolviert.
- Datenformat v2: `sets` enthält Objekte mit `type`, `repetitions`, `weight`, `rir`. Alte v1-Daten werden beim Laden oder Import übernommen; die bisherige gemeinsame Last wird pro Satz übernommen. Die alte Version kann v2-Sicherungen nicht lesen. Vor dem Wechsel JSON exportieren und bei Bedarf in die neue Version importieren (vor allem bei geänderter Datei-URL).
