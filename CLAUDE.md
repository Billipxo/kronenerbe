# Kronenerbe

Die vollständige Vorgabe steht in [docs/DESIGN.md](docs/DESIGN.md). Lies sie vor jeder Arbeit.

## Arbeitsregeln

- Baue in den Etappen aus `docs/DESIGN.md`, in dieser Reihenfolge. Jede Etappe endet spielbar: Tests grün (`npm test`), Build klappt (`npm run build`), veröffentlicht auf GitHub Pages oder bereit dafür.
- Nach jeder Etappe: Adresse des Spiels nennen, drei bis fünf Dinge zum Ausprobieren, dann warten, bis „weiter“ kommt.
- Der Nutzer arbeitet und testet am Handy: kurz schreiben, einfaches Deutsch, keine Fachbegriffe. Schritte auf GitHub (z. B. Pull Request zusammenführen, Pages einschalten) so erklären, dass sie am Handy gehen.
- Was die Vorgabe nicht festlegt, selbst entscheiden und in `docs/DESIGN.md` unter „Entscheidungen“ mit einem Satz Begründung eintragen.
- Neue Funktionen oder größere Abweichungen nur nach Rückfrage. Ideen als Liste in `docs/IDEEN.md` sammeln.
- Der Hauptzweig bleibt immer spielbar. Spielstände müssen jedes Update überleben: bei Änderungen am Spielstand `SAVE_VERSION` erhöhen und eine Migration in `src/save/migrate.ts` mit Test schreiben.

## Aufbau

- `src/game/` – reine Spiellogik ohne Darstellung (Simulation, Welt und Land, Forschung, Aufträge, Offline-Nachrechnung). Gebäude-Daten in `buildings.ts`, Truppen, Helden, Schmiede und Lager in `military.ts`, Kampf in `battle.ts`. Dynastien (Erben, Segen, Ruhm, Vermächtnis) in `dynasty.ts` mit Daten in `dynastyData.ts`, Ereignisse in `events.ts`, die vier Spielwege (Meisterschaft, Markt, Karawanen, Zauber, verfluchtes Land) in `paths.ts`, Landschaft, Gegnervolk, Jahreszeit, Tag/Nacht und Wetter in `world.ts`, Expeditionen, Artefakte, Feste und Turniere in `adventure.ts`, Herausforderungen und Erfolge in `feats.ts`, alle Boni gesammelt in `effects.ts`.
- `src/render/` – Pixel-Grafik aus Code (Palette, Sprites, Insel, Renderer, Porträts und Wappen in `portraits.ts`, Nacht, Wetter und laufende Bürger in `atmosphere.ts`).
- `src/audio/sound.ts` – Geräusche und Musik mit WebAudio.
- `src/save/` – Speichern (IndexedDB), Migration, Sicherungscode.
- `src/ui/` – Oberfläche; alle Spieltexte in `src/ui/texts.ts`; Dynastie-Fenster in `dynastyUi.ts`, Spielwege-Bausteine in `pathsUi.ts`, Abenteuer-Fenster in `adventureUi.ts`, Lanzenstechen in `tourneyView.ts`.
- `tests/` – Unit-Tests (Vitest). `scripts/zeitraffer.ts` – Balancing im Zeitraffer mit Leitplanken (`npm run zeitraffer`, `npm run zeitraffer -- aktiv`, `-- dynastie`, `-- vermaechtnis`, `-- wege`; Landschaft und Gegner mit `BIOME=desert FACTION=orcs`). Tests für Etappe 6 setzen `worldClock.on = true`; ältere Tests laufen ohne Jahreszeiten (`tests/setup.ts`).
- `.github/workflows/pages.yml` – veröffentlicht jeden Push auf `main` auf GitHub Pages.
