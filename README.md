# Training — Calisthenics

Ein responsives, lokales Trainingssystem mit Vanilla JavaScript für Fachlogik und Alpine.js (CSP-Build) für interaktive Komponenten. Ohne Backend, externe Laufzeitverbindungen oder serverseitigen Build.

## Start

`index.html` in einem aktuellen Browser öffnen. Für zuverlässige lokale Speicherung und Zugriff vom Handy empfiehlt sich ein statischer HTTP-Server:

```bash
python -m http.server 8000
```

Dann `http://localhost:8000` auf dem Rechner öffnen. Im gleichen WLAN kann das Handy bei entsprechender Firewall-Freigabe die LAN-IP des Rechners mit Port 8000 aufrufen. Alternativ die Dateien auf einem privaten statischen Webspace bereitstellen.

## Bedienung

- Tag im Kalender wählen, Split und Kraftart auswählen, optional Sätze/Last dokumentieren.
- Planung oder Abschluss speichern; ein Eintrag pro Kalendertag.
- Die Rotation MK → KA → EK wird je Split separat aus abgeschlossenen Einträgen bestimmt. Bei zukünftigen Vorschlägen werden frühere geplante Einträge berücksichtigt. Geplante Einheiten können bei Bedarf verschoben werden, indem man den alten Eintrag löscht und einen neuen anlegt.
- „Monat vorplanen“ ergänzt freie passende Tage (So, Mo, Mi, Fr), ohne bestehende Einträge zu überschreiben. Es handelt sich um einen unverbindlichen Vorschlag, nicht um eine Pflicht oder einen automatischen Regenerationstest.
- Der Monatstracker zeigt neun Kombinationen aus Split und Kraftart. Der Druckmodus enthält ihn und alle Trainingskarten.
- Monatstests und Trainingsprotokoll zeigen die tatsächlichen Einträge. Keine Beispieldaten werden als echte Trainingseinheiten gespeichert.

## Dateistruktur

```text
progressive-training/
├── index.html
├── assets/
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── app.js
│       ├── storage.js
│       ├── domain/
│       │   ├── analytics.js
│       │   ├── coaching.js
│       │   ├── exercise-catalog.js
│       │   └── training-plan.js
│       ├── ui/
│       │   ├── analytics-chart.js
│       │   ├── dialog-manager.js
│       │   └── ui.js
│       ├── components/
│       │   ├── exercise-catalog.js
│       │   ├── plan-editor.js
│       │   ├── training-session.js
│       │   ├── training-calendar.js
│       │   └── training-analytics.js
│       └── vendor/
│           ├── alpine.min.js
│           ├── alpine-license.md
│           └── alpine.sha256
├── tests/
├── .github/workflows/
├── AGENTS.md
├── FEATURES.md
└── README.md
```

- `assets/js/domain/`: Trainingsvorgaben, fachliche Regeln, Statistik und Übungskatalog.
- `assets/js/ui/`: bisherige Vanilla-Ansichten und gemeinsame Dialogverwaltung.
- `assets/js/components/`: reaktive Alpine-Komponenten für Planeditor, Übungskatalog, Trainingseinheiten, Monatsübersicht und Statistiken.
- `assets/js/vendor/`: fest eingebundene, offizielle Alpine-CSP-Distribution inklusive MIT-Lizenz und SHA-256-Prüfsumme.
- `assets/js/app.js`: Einstiegspunkt, Monatsauswahl, Trainingsprotokoll und Anwendungszustand.
- `assets/js/storage.js`: LocalStorage-Zugriff.
- `assets/css/`: Stylesheet für Layout, Themes und Druck.
- `tests/`: automatisierte Fachlogik- und Browsertests.
- `index.html` bleibt im Hauptverzeichnis; kein Build-Schritt und keine neue Serverkonfiguration erforderlich.

## Daten

Die Daten bleiben unter dem einzigen LocalStorage-Schlüssel `progressive-training` im verwendeten Browser und der jeweiligen Origin. Eine automatische Übernahme aus früheren Speicherschlüsseln findet nicht mehr statt. Es gibt keine automatische Synchronisierung, Anmeldung oder Cloud-Sicherung. Das Verhalten bei lokal geöffneten `file:`-URLs kann je nach Browser abweichen. JSON-Export regelmäßig als Backup verwenden; Import ersetzt den bisherigen Datenbestand nach Bestätigung. Nicht dieselbe Datei gleichzeitig in mehreren Tabs bearbeiten.

Die Trainingswerte entsprechen den besprochenen Startvorgaben. Lasten und Wiederholungen bei Bedarf schmerzfrei anpassen. Nackentraining ist als Trapeztraining interpretiert; keine direkten Halsübungen. Die Monatsziele sind Richtwerte.

## Flexible Sätze (Version 2)

- Die Trainingsvorgabe bleibt unverändert. Jeder Satz kann hinzugefügt oder entfernt werden.
- Je Satz: Wiederholungen (bei Schlitten Distanz), Last in kg und optional RIR (bei Arbeitssätzen mit Wiederholungen). Für reines Körpergewicht 0 kg Zusatzlast eintragen; bei Geräten die verwendete Last. RIR = geschätzte Wiederholungen in Reserve, 0 bedeutet keine.
- Aufwärmsätze werden separat erfasst. Die Übersicht zählt nur Arbeitssätze mit ausgefülltem gültigem Wiederholungs-/Distanzwert und summiert deren Wiederholungen bzw. Meter. Leere Eingabefelder zählen nicht als absolviert.
- Datenformat v2: `sets` enthält Objekte mit `type`, `repetitions`, `weight`, `rir`. Alte v1-Daten werden beim Laden oder Import übernommen; die bisherige gemeinsame Last wird pro Satz übernommen. Die alte Version kann v2-Sicherungen nicht lesen. Vor dem Wechsel JSON exportieren und bei Bedarf in die neue Version importieren (vor allem bei geänderter Datei-URL).

## Version 3

Die Standardvorgaben aus V2 (Übungen, Sätze, Wiederholungen, Pausen, Ziele) sind unverändert. Geplante Änderungen am persönlichen Trainingsplan sind ausdrücklich nicht Bestandteil dieses Releases.

### Trainingsplan bearbeiten

Im jeweiligen Split und der Kraftart auf „Trainingsplan bearbeiten“ klicken. Übungen hinzufügen, entfernen, umsortieren, Name, Satzanzahl, Wiederholungsbereich, Einheit (Wdh./m/s), Pause oder Hinweis ändern. Nur die aktuelle Kraftart oder alle Kraftarten des Splits auswählen. Bei gemeinsamer Übernahme werden Änderungen an vorhandenen Übungen feldweise angewandt; reine Phasenübungen bleiben erhalten. Zur Wiederherstellung „Standard wiederherstellen“ wählen. Die speziellen Standardhinweise (z. B. Dips als Alternative) bleiben Teil der ursprünglichen Trainingsdaten.

Gespeicherte Einheiten behalten einen Snapshot ihrer Trainingsvorgaben. Beim Öffnen historischer Einheiten wird dieser Snapshot geladen; auch inzwischen entfernte Übungen sind weiterhin sichtbar. Automatisch vorgeplante, noch leere Tage nutzen den aktuellen Plan. Manuell gespeicherte Einheiten behalten ihren Snapshot.

### Empfehlung und Progression

- Die Tagesempfehlung berücksichtigt den Abstand seit der letzten abgeschlossenen Einheit pro Split, den Fortschritt zum Monatsziel und die dokumentierten Arbeitssätze der vergangenen sieben Tage. Die Last der letzten sieben Tage wirkt nur schwach auf die Rangfolge. Unter zwei Kalendertagen Abstand wird ein Split zurückgestellt. Bei fehlenden Daten kann die Empfehlung nicht auf tatsächliche Erholung schließen.
- Optional die heutige Trainingsbereitschaft angeben. Bei Müdigkeit oder Schmerzen wird keine schwere Einheit empfohlen; die manuelle Wahl bleibt möglich. Es gibt keinen Schlaftracker und keine physiologische Regenerationsmessung. Überschneidungen zwischen Splits werden nicht modelliert. Die unabhängige Kraftrotation und der unverbindliche Monatsvorschlag aus V2 bleiben bestehen.
- Letzte Arbeitssätze erscheinen in der Trainingseinheit und im Leistungsvergleich unter dem Plan. Vergleiche erfolgen pro Übungs-ID, Variante und Kraftart. Automatische Last-/Wiederholungsvorschläge setzen vergleichbare Vorgaben, explizite Lasten (0 für Körpergewicht) und gleiche Satzanzahl voraus. Laststeigerungen nur bei erreichter Obergrenze und dokumentierter Reserve von mindestens einer Wiederholung in jedem Arbeitssatz; Technik und Schmerzfreiheit müssen selbst geprüft werden. Keine automatische Laststeigerung für Distanz- oder Explosivübungen. Geschwindigkeit wird nicht gemessen.
- Ein Wiederholungsrekord wird nur bei höherer Gesamtzahl unter gleichen dokumentierten Bedingungen erkannt. Drei vergleichbare Einheiten mit gleicher Gesamtwiederholungszahl gelten als Hinweis auf mögliche Stagnation, nicht als Diagnose. Gewichte und Pläne werden durch Empfehlungen niemals automatisch geändert.
- Hell, Dunkel und Systemeinstellung im Abschnitt Einstellungen & Daten. Die Präferenz wird lokal gespeichert. Die mobile Trainingskarte zeigt Ausführungshinweise unter dem Übungsnamen statt in einer zusätzlichen scrollbaren Spalte. Der breite Monatsraster bleibt bewusst horizontal scrollbar.

### Architektur und Migration

`assets/js/domain/coaching.js` enthält die reinen Regeln und Validierung, `assets/js/ui/ui.js` die Ansichten für Theme, Empfehlung und Progression; der Planeditor befindet sich inzwischen in `assets/js/components/plan-editor.js`. `assets/js/domain/training-plan.js` behält die ursprüngliche Definition; `assets/js/app.js` verwaltet weiterhin Kalender und Speicherung; der Trainingsdialog befindet sich in `assets/js/components/training-session.js`. `tests/coaching.test.cjs` prüft die Regeln mit Node ohne zusätzliche Pakete (`node --test tests/coaching.test.cjs`).

Die Anwendung nutzt ausschließlich den Schlüssel `progressive-training`. Ältere JSON-Sicherungen bleiben importierbar. Die V3-Datenstruktur ergänzt `planOverrides`, `settings`, `readiness` und `planSnapshot` pro gespeicherter Einheit. Bei Alt-Einträgen ohne Snapshot wird die unveränderte Standardvorgabe rekonstruiert. Selbst geänderte V2-Quelldateien sind daher nicht automatisch rekonstruierbar. V2 kann das neue Datenformat nicht lesen. Vor dem Austausch der Dateien ein V2-JSON-Backup herunterladen. Gleiche Domain, Protokoll und Port behalten; andernfalls die Sicherung importieren. V3-Export enthält auch Planänderungen und Einstellungen.

Getestet: Chromium mit eingebetteten Quelldateien und simulierter LocalStorage-Schnittstelle, da Datei- und Netzwerkaufrufe der Testumgebung blockiert waren. Echte Browser-LocalStorage-Persistenz, iOS/Safari und Android/Chrome auf physischen Geräten wurden nicht getestet.


## Version 4 – Auswertungen

- Verlauf: Übung, Kraftart und Zeitraum (1, 3 oder 12 Kalendermonate bis zum gewählten Monat bzw. heute) auswählen. Nur abgeschlossene Einheiten, keine Aufwärmsätze.
- MK: höchstes dokumentiertes Zusatz-/Trainingsgewicht pro Einheit bei gleicher Wiederholungszahl, RIR und Planvorgabe. Andere Kraftarten: Summe der Wiederholungen, Meter oder Sekunden bei gleicher Last, vorgegebener Satzanzahl und Planvorgabe. Unterschiedliche Vergleichsgruppen sind getrennt auswählbar. Bei explosiven Hauptübungen keine künstliche Leistungskennzahl.
- Rekorde: strikt höherer Wert gegenüber allen früheren Einheiten derselben Vergleichsgruppe, nicht nur innerhalb des sichtbaren Zeitraums.
- Trainingshäufigkeit: Ist/Soll pro Split im gewählten Monat. Muskelgruppen: dokumentierte Arbeitssätze im siebentägigen Fenster bis zum Ende des ausgewählten Monats bzw. heute; Haupt- und Nebenbeanspruchung getrennt. Zuordnungen für eigene Übungen sind unter Verlauf bearbeitbar. Geänderte Zuordnungen gelten rückwirkend. Keine Messung der tatsächlichen Muskelbelastung; Gewicht, Technik, Bandunterstützung und tatsächliche Pausendauer können Vergleiche beeinflussen.
- `assets/js/domain/analytics.js` enthält die reine Auswertungslogik, `assets/js/components/training-analytics.js` die reaktive Darstellung und `assets/js/ui/analytics-chart.js` die Diagrammgeometrie und sichere SVG-Ausgabe über eine Alpine-Direktive (kein x-html). Die allgemeine UI liegt in `assets/js/ui/ui.js`.
- Datenformat 4 ergänzte die Auswertungen. Ältere JSON-Sicherungen werden weiterhin unterstützt. Vor Updates JSON exportieren.
- Ressourcen-URLs mit `?v=4.0.0` für Cache Busting. Bei jedem Release die Versionskennung in `index.html` aktualisieren.
- Tests: `node --test tests/*.cjs` (keine npm-Abhängigkeiten).

## Entwicklungskonventionen

Dateinamen bleiben versionsunabhängig. Commit-Nachrichten folgen Conventional Commits (`feat`, `fix`, `refactor`, `docs`, `test`, `ci`, `chore` usw.). Verbindliche Regeln und Beispiele stehen in [AGENTS.md](AGENTS.md).

## Alpine.js

Der Planeditor, Übungskatalog, Trainingsdialog und Kalender mit Monatsübersicht, Monatstracker und Rotationskarten sowie Statistikansichten mit Filtern und Muskelgruppenverwaltung nutzen deklarative Templates in `index.html` und `Alpine.data()`-Komponenten. Die bestehende Fachlogik, LocalStorage-Struktur und native Dialogsteuerung bleiben unverändert. Alpine CSP 3.17.5 liegt lokal im Repository, benötigt kein `unsafe-eval`, kein CDN und keinen Build auf dem Server. Die Distribution stammt aus `@alpinejs/csp@3.17.5` (`dist/cdn.min.js`). Bei Updates die offizielle npm-Distribution und Lizenz übernehmen, Prüfsumme (`sha256sum assets/js/vendor/alpine.min.js > assets/js/vendor/alpine.sha256`) und Ressourcenkennung erneuern und den Browsertest ausführen. Die bestehenden Vanilla-Ansichten für Einstellungen, Empfehlungen, Trainingsplan und Druck bleiben bewusst erhalten. Neue Funktionen nutzen den jeweils einfachsten Ansatz; eine vollständige Framework-Migration ist kein Projektziel. Änderungen müssen einen konkreten Vorteil für Zuverlässigkeit, Wartbarkeit oder Erweiterbarkeit bringen. Keine Tailwind-Migration.
