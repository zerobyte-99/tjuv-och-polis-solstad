# Release checks

A check passes only with actual evidence. Extend the starter tests as production is implemented. Use an injected clock, deterministic RNG and simulated player inputs for repeatable rules tests. Exercise real graphics, touch and production HTTP in separate browser runs. Never ship a debug shortcut, test-only reward button or bypass that completes a case. Do not substitute screenshots or a data validator for playthroughs.

## Required evidence

| ID | Exercise | Pass condition |
|---|---|---|
| G01 | Clean start, return after saving, switch character, walk to a door and use the main button | Always start inside the station. Free patrol works before accepting a case, including on foot, driving and flying. All three builds persist independently. |
| G02 | Traverse all 26 anchors, test boundaries, camera, trees, water and route alternatives | All districts connected and usable. Safe boarding, parking, assistance, takeoff and landing. No soft locks or flight through roofs. |
| G03 | Trigger a real spontaneous call by game time and use “Prova ett larm” separately | Live theft actor, loot, beacon, radio, rings, map, countdown and reopening. Markers track actor position after turns. No overlap with stories. |
| G04 | Accept, decline, ignore, time out after acceptance, reload, click twice and test a last-tick capture | From fresh state, catch gives 240/95/100, ignore gives 120/82/90, ordered as points/resources/safety. Confirm clamping, no duplicates, city feedback and recovery from zero. Test all ten variants. |
| G05 | On-foot and vehicle pursuits, distant and near arrests, road hazards, puff, strip and radio | Long-range arrest fails, fleeing car is first stopped, a colleague physically helps, bystanders stay safe. Damage, tow and checkpoint recovery all work. |
| G06 | At t=0, 9.999 and 10 active seconds after a fruit hit, then repeat, pause, board and exit | Walking speed recovers exactly at 10 s. Nonstacking repeat, countdown, trails, protection for car, bike and helicopter, no fruit injury. |
| G07 | All 18 combinations of vehicle × motor × armor, all colors and modules, extremes of accessories | More armor increases mass/HP and lowers speed/acceleration at equal settings. UI agrees with measured behavior. No rotor collisions, floating accessories or camera cropping. |
| G08 | All 20 stories from available state to reward, with a wrong attempt on each puzzle class | Exercise actual handlers in order for all 105 steps. Include interrupted saves, retry, return to patrol, replay and every unlock. Produce a per-case evidence table. |
| G09 | Collect, replay, upgrade station, mute, simulate bad save and refused storage | Verify 25 collectibles, five secrets, medals, ranks, records, station additions and playable recovery. Every displayed action has an effect. |
| G10 | Production browser playthrough with normal controls | Finish M01, M09 and M20 plus a spontaneous pursuit with full WebGL graphics. Seed legal prerequisite saves for later cases if necessary. Exercise steering plus a second simultaneous touch, cancellation, portrait-to-landscape transition, Swedish help, audio start/mute and reduced motion. |
| G11 | Inspect screenshots and measure a busy route for at least 60 seconds | Inspect station, alerts, map, workshop, each vehicle, foot chase, puzzle, durian, score and recovery. No clipping, unreadable prompts, console exceptions, missing resources or external runtime requests. Record device, resolution, renderer, frame times and limitations. |
| G12 | Clean Compose build and restart using the shipped files | Successful HTTP checks on port 4567 against the container, healthy status, static assets included, no dev server or bind mounts. Run browser suite against the running image. |

Use 360×800, 390×844, 844×390, 768×1024, 1366×768 and 1920×1080 at minimum for layout. Test Chromium and WebKit where available. Record physical devices separately. Add the missing viewports and scenarios to the starter configs. Retain the semantics of baseline assertions if markup changes. If a real device is unavailable, state that explicitly. Keep an unmodified production build for final browser tests. Check the browser request log, block third-party traffic and confirm fonts, assets and Rapier still load.

## Local and container commands

From project root, after npm install has generated and saved the dependency lock, run the following. On a clean checkout npm ci must work. Use the included multi-stage Node/Nginx build. The initial Dockerfile can create a lock inside its build if absent. Commit or deliver the resolved lock with the game so release builds use npm ci on it. If package scripts or build inputs change, update Dockerfile, .dockerignore, automation and this guide together.

```sh
npm ci
npx playwright install chromium
npm run check:content
npm run verify
docker compose config -q
docker compose build --no-cache
docker compose up -d --wait
docker compose ps
docker compose port solstad 4567
npm run smoke
BASE_URL=http://127.0.0.1:4567 npm run test:e2e
docker compose restart solstad
docker compose up -d --wait
npm run smoke
```

PowerShell for the container browser run uses `$env:BASE_URL='http://127.0.0.1:4567'`, then `npm run test:e2e`, then `Remove-Item Env:BASE_URL`. If Compose lacks --wait, explicitly poll health until ready with a bounded timeout. Inspect logs and fix the root cause of failures. Check host binding shows 0.0.0.0:4567. Use http://localhost:4567 on the host. A phone on the same permitted network can use the host LAN address with :4567. Respect host firewall policy.

REPORT.md should contain version, architecture changes, test names and results, a row per gate and per story, screenshots or relative evidence paths, performance data, container port/health output, known limitations and the exact restart command. Separate failed, blocked, untested and passed checks. Re-run affected gates after fixes.
