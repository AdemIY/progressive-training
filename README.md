# Training — Calisthenics

Ein responsives, lokales Trainingssystem mit Vanilla JavaScript für Fachlogik und Alpine.js (CSP-Build) für interaktive Komponenten. Ohne Backend, externe Laufzeitverbindungen oder serverseitigen Build.

## Start

`index.html` in einem aktuellen Browser öffnen. Für zuverlässige lokale Speicherung und Zugriff vom Handy empfiehlt sich ein statischer HTTP-Server:

```bash
python -m http.server 8000
```

Dann `http://localhost:8000` auf dem Rechner öffnen. Im gleichen WLAN kann das Handy bei entsprechender Firewall-Freigabe die LAN-IP des Rechners mit Port 8000 aufrufen. Alternativ die Dateien auf einem privaten statischen Webspace bereitstellen.

## Navigation

Die vier Ansichten **Heute**, **Kalender**, **Plan** und **Verlauf** sind über die feste Navigation erreichbar. Der Bereich **Verlauf** enthält Leistung, Protokoll, Muskeln und Monatstest. Über die Regler neben **Hilfe** öffnest du Einstellungen, Datensicherung und Druck. Der heutige Eintrag bleibt unabhängig vom gewählten Auswertungsmonat erreichbar.

Die Ansichten nutzen die URL-Fragmente `#overview`, `#month`, `#plan`, `#progress`, `#log`, `#muscles`, `#tests` und `#settings`. Direkte Links und der Zurück-Knopf funktionieren ohne Server-Routing. Ein Wechsel innerhalb der Seite behält den aktuellen Zustand im Arbeitsspeicher.

## Hilfe und Geschäftsregeln

Öffne in der App **Hilfe** oder lies das [Handbuch auf GitHub](FEATURES.md). Die Suche umfasst Überschriften, Erklärungen, Tabellen und Regelnummern. Mehrere Wörter grenzen die Auswahl ein. „Filter löschen“ zeigt wieder alle Kapitel.

| Frage | Einstieg im Handbuch |
| --- | --- |
| Wie plane ich einen Monat? | [Kalender und Planung](FEATURES.md#kalender-und-planung) |
| Was bedeuten Last und RIR? | [Training eintragen](FEATURES.md#training-eintragen) |
| Warum soll ich das Gewicht halten? | [Progression](FEATURES.md#progression) |
| Warum fehlt mein Rekord? | [Bestleistungen und Rekorde](FEATURES.md#bestleistungen-und-rekorde) |
| Wie ändere ich Übungen? | [Trainingsplan und Katalog](FEATURES.md#trainingsplan-und-katalog) |
| Wie übertrage ich meine Daten? | [Daten und Sicherung](FEATURES.md#daten-und-sicherung) |

## Dateistruktur

```text
progressive-training/
├── index.html
├── assets/
│   ├── dumbbell.svg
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
│       │   ├── handbook.js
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
├── scripts/sync-handbook.cjs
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

## Von der Regel zum Code

Die folgenden Modulpfade beginnen unter [assets/js](assets/js). Die Tests stehen unter [tests](tests). Der Browsertest deckt die wichtigsten Abläufe über die Modulgrenzen hinweg ab.

| Bereich | Einstieg in den Code | Prüfungen |
| --- | --- | --- |
| BR-001 bis BR-006 · Tagesplanung | app.js → nextPhase, suggestMonth und components/training-calendar.js | browser-smoke.cjs |
| BR-007 bis BR-009 · Einträge | components/training-session.js → setSummary, save und app.js → normalizeSet | numeric-persistence.test.cjs, browser-smoke.cjs |
| BR-010 und BR-011 · Tagesvorschlag | domain/coaching.js → rankTrainingOptions und ui/ui.js → renderRecommendation | coaching.test.cjs, browser-smoke.cjs |
| BR-012 bis BR-018 · Leistung | domain/coaching.js → comparableExerciseHistory, progressionAdvice und components/training-session.js → exerciseAdvice | coaching.test.cjs, handbook.test.cjs |
| BR-019 bis BR-022 · Verlauf | domain/analytics.js → analyticsSeries, analyticsMuscleVolume und components/training-analytics.js | analytics.test.cjs, browser-smoke.cjs |
| BR-023 bis BR-026 · Plan und Katalog | domain/training-plan.js, domain/coaching.js → applySharedEdits, domain/exercise-catalog.js und components/plan-editor.js | coaching.test.cjs, catalog-migration.test.cjs |
| BR-027 und BR-028 · Bedienung | ui/ui.js → applyTheme, ui/dialog-manager.js und app.js → renderPrintPlan | browser-smoke.cjs |
| BR-029 bis BR-031 · Speicherung | storage.js, app.js → sanitizeState, persistState | storage.test.cjs, numeric-persistence.test.cjs |
| BR-032 · Handbuch | ui/handbook.js und [Generator](scripts/sync-handbook.cjs) | handbook.test.cjs, browser-smoke.cjs |
| BR-033 · Maximalkraft | domain/coaching.js → groupWorkSets, strengthComparison, strengthAdvice und domain/analytics.js → analyticsSeries | coaching.test.cjs, analytics.test.cjs, browser-smoke.cjs |
| BR-034 · Plansätze und Zusatzsätze | domain/coaching.js → groupWorkSets, progressionAdvice, domain/analytics.js → analyticsRecords und components/training-session.js → setSummary | coaching.test.cjs, analytics.test.cjs, browser-smoke.cjs |
| BR-035 · Last bei Körpergewichtsübungen | domain/training-plan.js → initialSetWeight und components/training-session.js → makeNewSet, loadExercises, addSet | numeric-persistence.test.cjs, browser-smoke.cjs |
| BR-036 · Protokoll bei fehlender Last | domain/analytics.js → documentedSeries, components/training-analytics.js → refreshPerformance und ui/analytics-chart.js → analyticsChartModel | analytics.test.cjs, browser-smoke.cjs |
| BR-037 · Navigation und Monatsbezug | ui/ui.js → initializeNavigation, renderRecommendation, components/training-calendar.js und components/training-analytics.js | browser-smoke.cjs |
| BR-038 · Übungsauswahl und Fortschritt | components/training-session.js → goToExercise, planProgress, save und domain/coaching.js → groupWorkSets | browser-smoke.cjs, coaching.test.cjs |

## Datenformat und Migration

Der einzige LocalStorage-Schlüssel ist `progressive-training` unter der jeweiligen Origin. Es gibt keinen Rückgriff auf alte Schlüssel. Bei lokal geöffneten Dateien hängt die Speicherung vom Browser ab. Vor Updates eine JSON-Sicherung anlegen und private Daten außerhalb des Repositorys aufbewahren.

- V1 speicherte Satzwerte als Zeichenketten mit gemeinsamer Last. Beim Import wird die Last einzelnen Sätzen zugeordnet.
- V2 speichert je Satz `type`, `repetitions`, `weight` und `rir`.
- V3 ergänzt `planOverrides`, `settings`, `readiness` und `planSnapshot`. Bei alten Abschlüssen ohne Snapshot rekonstruiert der Import den Standardplan. Lokale Änderungen am früheren Quelltext lassen sich daraus nicht ableiten.
- V4 ergänzt Muskelzuordnungen. V5 führt den Übungskatalog mit stabilen IDs ein. Zentrale Zuordnungen haben Vorrang vor früheren Einzelwerten. Der Import akzeptiert V1 bis V5. Ältere Clients können neuere Datenformate möglicherweise nicht lesen.

## Handbuch pflegen

1. Ändere [FEATURES.md](FEATURES.md) im gleichen Branch wie die Funktion. Verwende eine H1, H2 für Kapitel und H3 im Format `### BR-039 · Frage`. Trenne Absätze und Tabellen durch Leerzeilen. Pro Absatz eine Quellzeile. Entscheidungstabellen haben zwei Spalten mit senkrechten Strichen an beiden Rändern. Im Artikeltext ist nur Klartext vorgesehen.
2. Erzeuge die eingebettete Hilfe mit `node scripts/sync-handbook.cjs`. Der Generator ersetzt nur den markierten Abschnitt in index.html. Das Deployment liefert die fertige Datei aus. Die Suche braucht keinen Netzwerkzugriff.
3. Aktualisiere betroffene Tests und die Zuordnung oben. Bei Änderungen an CSS oder JavaScript erneuere die jeweilige Ressourcenkennung in index.html.
4. Führe `node --test tests/*.test.cjs` aus. Die Tests erkennen unter anderem veraltete Hilfetexte und doppelte Regelnummern. Ob der Text eine fachliche Änderung korrekt beschreibt, bleibt Teil der Prüfung im Pull Request.
5. Für den mobilen Browsertest installiere wie in [Verification](.github/workflows/verification.yml) Playwright und Chromium und starte `node tests/browser-smoke.cjs`. Teste vor der Freigabe auf dem Zielgerät, wenn ein Problem nur dort auftritt.

## Entwicklungskonventionen

Dateinamen bleiben versionsunabhängig. Commit-Nachrichten folgen Conventional Commits (`feat`, `fix`, `refactor`, `docs`, `test`, `ci`, `chore` usw.). Verbindliche Regeln und Beispiele stehen in [AGENTS.md](AGENTS.md).

## Alpine.js

Der Planeditor, Übungskatalog, Trainingsdialog und Kalender mit Monatsübersicht, Monatstracker und Split-Auswahl sowie Statistikansichten mit Filtern und Muskelgruppenverwaltung nutzen deklarative Templates in `index.html` und `Alpine.data()`-Komponenten. Die bestehende Fachlogik, LocalStorage-Struktur und native Dialogsteuerung bleiben unverändert. Alpine CSP 3.17.5 liegt lokal im Repository, benötigt kein `unsafe-eval`, kein CDN und keinen Build auf dem Server. Die Distribution stammt aus `@alpinejs/csp@3.17.5` (`dist/cdn.min.js`). Bei Updates die offizielle npm-Distribution und Lizenz übernehmen, Prüfsumme (`sha256sum assets/js/vendor/alpine.min.js > assets/js/vendor/alpine.sha256`) und Ressourcenkennung erneuern und den Browsertest ausführen. Die bestehenden Vanilla-Ansichten für Einstellungen, Empfehlungen, Trainingsplan und Druck bleiben bewusst erhalten. Neue Funktionen nutzen den jeweils einfachsten Ansatz; eine vollständige Framework-Migration ist kein Projektziel. Änderungen müssen einen konkreten Vorteil für Zuverlässigkeit, Wartbarkeit oder Erweiterbarkeit bringen. Keine Tailwind-Migration.
