# Build journal

## Milestone 1 (2026-12-25): baseline and dependency lock — done
- content check, vitest (8), build, starter e2e (desktop), Compose build/up/healthy/smoke all passed on the untouched starter.
- Compose uses `network_mode: bridge`, so the service needs no network of its own.
- Disk on this host is nearly full (~7.6 GB free): no `--no-cache` piling up, never prune globally.
- Reference v2 screenshotted with Playwright Chromium (SwiftShader).

## Milestone 2: deterministic simulation and campaign — done (headless)
- `src/world/layout.ts` (440 m city, 26 anchors), `src/world/nav.ts` (A*), `src/sim/*` (Rapier character controller, dispatch, tools, durian, traffic), `src/cases/*` (25 objective kinds, unlock table).
- `tests/campaign.test.ts` + `tests/bot.ts`: all 20 cases / 105 stages through real inputs, JSON reload during stages, wrong answer per puzzle class. 21/21 pass.
- Escape cars 7.8 m/s, scripted 8–8.5; slowest player car 9.1. Foot thieves 4.2.

## Next
Art/view (src/art, src/view), DOM UI (src/ui), audio, save, new src/main.ts; remove src/prototype; then e2e, gates, REPORT.md, container.

## Milestone 3: 3D view, UI, audio, save, review fixes — done
- src/art, src/view, src/ui, src/input, src/audio, src/save, new src/main.ts; prototype removed. Screenshots at 1366x768 verified station, patrol, offer, chase, map, garage.
- Review fixes: suspect hand-off between stages (`CaseState.at/car`), strip across road + live green zone, checkpoint on startCase, radio help in story chases, factory key opens a fruit store (crown), uniforms at 4/9 cases, persistent stick + keyed pad, map reuses guide route, curb gap, chevrons.
- vitest 30/30. Backup: backups/src-m3.tgz.

## Next
Browser playthroughs (M01/M09/M20, touch portrait), screenshots of all states, gate tests (rules, save, e2e), perf, REPORT.md, README.md, container.

## 2026-12-25 kväll: gate tests
- tests/gates.test.ts (G04-G07, G09) + campaign now reloads through persist/load and asserts suspect continuity: vitest 68/68.
- Written, not yet all run: tests/play.e2e.ts (M01/M09/M20 + spontaneous call, keyboard), layout.e2e.ts, touch.e2e.ts, perf.e2e.ts, helpers. Run with PW_GPU=nvidia in the background (they exceed 10 min foreground limit). Stop any orphaned `vite preview` on 4173 that you started before rerunning.
- WebKit: host (26.04) lacks system libs; plan: run webkit project inside local mcr.microsoft.com/playwright:v1.65.1-noble with its own browsers dir in scratch, against the built container.
- README.md rewritten; public/licenses/rapier.txt added. REPORT.md still to write.

## 2026-12-25: verifierad version pushad
- Chromium 40/40 mot containern, WebKit 4/4, vitest 89/89, ren klon OK. REPORT.md skriven. G11 delvis (återhämtningsskärm ej granskad, ingen mobil hårdvara).
- Publik kopia: github.com/zerobyte-99/tjuv-och-polis-solstad. Pusha bara när användaren ber om det.

## Nästa (användarens önskemål)
Klart 2026-12-25: tjuvar i bil, skåpbil, motorcykel och moped; spikmatta/vägspärr/spray/siren. Chromium 44/44, WebKit 4/4, vitest 114/114.
Kvar: mät 60 fps på dator på en ledig maskin; riktig mobil; återhämtningsskärmen i bild.

## Grafik och barnens önskemål (klart, 2026-12-26)
Grafikuppgradering (art/finish.ts, art/sky.ts), spray/durianprutt saktar in, stortjuvar (var 10–15:e larm + M14/M19/M20), fångstanimationer (art/party.ts).
vitest 139/139, Chromium 46/46, WebKit 4/4. Containern på 4567 kör denna version. Inte pushad: fråga användaren.
Kvar: 60 fps på dator (snitt ca 54), riktig mobil.
