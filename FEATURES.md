# V5 – Übungskatalog und Dialoge

Basis: V4. Kalender, Coaching, Statistik und historische Snapshots bleiben erhalten.

- F01–F12: Zentraler Katalog, Suche, Erstellen und Bearbeiten, Haupt-/Nebenmuskeln, mehrere Split-/Kraftart-Ziele mit individuellen Vorgaben, Namensprüfung, stabile IDs und Archivierung. Alte abweichende Plannamen bleiben bis zu einer ausdrücklichen zentralen Umbenennung erhalten.
- F13–F16: Statistik und Progression angebunden, V1–V5-Import, Katalog im Export. V4-Zuordnungen werden weiterhin berücksichtigt; eine neue zentrale Zuordnung hat Vorrang.
- F17–F20: Gemeinsame modale Dialoge, Hintergrundsperre, feststehende Kopf-/Fußbereiche und Wiederherstellung der Scrollposition.
- Ausschließlich der stabile LocalStorage-Schlüssel `progressive-training`. Kein Fallback auf frühere Schlüssel. Datenversion separat im JSON; ältere JSON-Sicherungen bleiben importierbar.
- Keine persönlichen Trainingsdaten oder JSON-Sicherungen im Repository.

Archivieren entfernt eine Übung aus zukünftigen Plänen. Reaktivieren ermöglicht ein erneutes Hinzufügen, stellt frühere Zuordnungen nicht automatisch wieder her. Gespeicherte Einheiten bleiben unverändert.

Vor Produktion: Tests mit echtem Browser (inkl. Smartphone), Import/Export, Dialogscroll und bestehende Funktionen prüfen.
