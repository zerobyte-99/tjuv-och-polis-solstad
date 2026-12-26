# Rapport: Tjuv och Polis • Solstad

Version 0.2.0, verifierad 2026-12-25. Testad i emulering och på en stationär dator. **Ingen fysisk telefon eller platta har testats.**

## Resultat i korthet

| Körning | Resultat |
|---|---|
| `npm ci` i en ren klon, `npm run test`, `npm run build` | 139 av 139 enhetstester, innehållskontroll, typkontroll och bygge gick igenom |
| `docker compose build`, `up --wait`, `smoke`, `restart`, `smoke` | Godkänt: frisk, 0.0.0.0:4567, `OK /healthz, Swedish index and 2 linked assets` före och efter omstart |
| Webbläsartester i Chromium mot containern | 46 av 46 på 1366×768, 390×844, 844×390, 360×800, 768×1024 och 1920×1080, inklusive M01, M09, M20, larm, biljakt på bil, skåpbil, motorcykel och moped, stortjuv till fots och på motorcykel, touch och prestanda |
| WebKit (start och layout, i Playwright-containern v1.65.1) | 4 av 4 |

## Arkitektur

Prototypen är ersatt. En deterministisk simulering i 60 Hz (`src/sim`, `src/cases`) är skild från rendering (`src/view`, `src/art`), svenskt DOM-gränssnitt (`src/ui`), inmatning, ljud och sparning. En enda ingång: `src/main.ts`. Samma layoutfil styr scen, kollision, vägsökning och karta. Kollision använder Rapier. Sparningen är versionshanterad och valideras vid inläsning.

## Kontrollpunkter (docs/ACCEPTANCE.md)

| ID | Status | Underlag och vad som inte täcks |
|---|---|---|
| G01 | Godkänd | `flows.e2e` (ut genom dörren till fots, figur och tre byggen sparas), `play.e2e` |
| G02 | Godkänd i simulering | `world.test`: alla 26 platser nås till fots i en följd med riktig kollision, helikoptern landar vid var och en, gränserna håller. `nav.test`: körnätet hänger ihop. Alla platser har inte besökts med bil i webbläsare |
| G03 | Godkänd | Spontant larm (`play.e2e`, tidsräknaren förkortad i ett förberett sparat spel), ”Prova ett larm” (`start.e2e`), hopfällning och återöppning (`flows.e2e`), markören följer tjuven (`world.test`) |
| G04 | Godkänd | `gates.test`, `world.test`: alla tio larm, 240/95/100 och 120/82/90, omladdning, dubbelklick, sista tick, återhämtning från noll |
| G05 | Godkänd | `chase.test`: varje flyende fordon stoppas av spikmatta och av vägspärr, den långsammaste polisbilen hinner fånga inom 125 s, spray mot förare på två hjul, omladdning mitt i jakten. `boss.test`: spray och durianprutt saktar in, stortjuv var 10–15:e larm, slingrar sig loss en gång även efter omladdning, dubbla poäng. `play.e2e`: fyra fordonsjakter och två stortjuvar i webbläsare. Att förbipasserande aldrig skadas har inget eget test |
| G06 | Godkänd i simulering | 0 / 9,999 / 10 s, ingen stapling, fordonsskydd, paus, i och ur bilen. Nedräkningsmärket har inte granskats i bild |
| G07 | Godkänd för värden, delvis för bild | Alla 18 kombinationer i `gates.test`. Verkstaden med all utrustning fotograferad för tre fordon (`flows.e2e`). Varje färg och del har inte granskats var för sig |
| G08 | Godkänd | Alla 20 fall i `campaign.test`, tabell nedan. M01, M09 och M20 dessutom i webbläsare |
| G09 | Godkänd | 25 märken, 5 hemligheter, medaljer, trasig och nekad lagring, import av förlagans val, stationens tillägg |
| G10 | Godkänd i emulering | M01, M09, M20 och ett spontant larm med tangentbord; M01 med en tumme; två samtidiga fingrar, avbruten touch, rotation, hjälp, ljud, lugnare rörelser |
| G11 | Delvis | Skärmbilder granskade och fel rättade. Bildtider mätta, se nedan: målet 60 bilder/s på dator är inte visat på den belastade testmaskinen. Återhämtningsskärmen (”Vi provar igen!”) har inte granskats i bild. Ingen mobil hårdvara |
| G12 | Se körningarna ovan | Port 4567 på 0.0.0.0, frisk status, inga bind-mounts, ingen utvecklingsserver |

## Uppdragen

| Fall | Titel | Steg | Spelade mål (speltid) | Omladdningar | Fel svar prövat | Poäng | Belöning | Resultat |
|---|---|---|---|---|---|---|---|---|
| M01 | Den försvunna guldtårtan | 5 | inspect 2s, print 1s, trail 31s, collect 0s, return 29s | 4 | ja | 80 | Guldstjärnor på bilen | PASS |
| M02 | Katten på taket | 5 | talk 17s, listen 10s, radio 5s, rescue 0s, return 9s | 4 | – | 80 | Kattöron till hjälmen | PASS |
| M03 | En hel sjö av ankor | 5 | inspect 30s, trail 12s, count 0s, chaseFoot 90s, cuff 0s | 3 | ja | 80 | Anksignal | PASS |
| M04 | Post på vift | 5 | talk 16s, match 1s, collect 21s, collect 23s, return 29s | 4 | ja | 80 | Brevbärarväska till motorcykeln | PASS |
| M05 | Den rullande bion | 5 | inspect 30s, tread 1s, chaseCar 20s, radio 21s, cuff 3s | 4 | ja | 80 | Stjärnfälgar | PASS |
| M06 | Det gröna molnet | 5 | inspect 20s, trail 5s, sequence 1s, dodge 7s, collect 8s | 4 | ja | 100 | Limegrön lack | PASS |
| M07 | Ljus i fyren | 5 | talk 66s, collect 6s, heliScan 12s, land 3s, circuit 5s | 5 | – | 100 | Sökarljus till helikoptern | PASS |
| M08 | Bokboven | 5 | inspect 19s, fingerprint 1s, code 12s, collect 1s, return 11s | 3 | ja | 100 | Bokmönster på uniformen | PASS |
| M09 | Snabbare än glassen | 5 | talk 18s, chaseCar 30s, mat 30s, cuff 1s, return 12s | 4 | – | 100 | Körsbär på taket | PASS |
| M10 | Trumman är borta | 5 | listen 76s, bikeTrail 12s, sequence 8s, chaseFoot 65s, cuff 0s | 4 | ja | 100 | Trumvirvel som tutljud | PASS |
| M11 | Vimplar i vinden | 5 | heliScan 32s, airCollect 8s, airCollect 8s, airCollect 12s, land 20s | 5 | – | 120 | Regnbågsvimpel | PASS |
| M12 | Hjulspår i sanden | 5 | tread 14s, trail 19s, bikeTrail 11s, radio 4s, cuff 1s | 4 | ja | 120 | Cykelklocka till motorcykeln | PASS |
| M13 | Mysteriet med statyn | 6 | fingerprint 67s, match 1s, heliScan 19s, land 8s, code 9s, collect 1s | 4 | ja | 120 | Silverhjälm | PASS |
| M14 | Vem släckte torget? | 5 | inspect 14s, circuit 14s, chaseCar 30s, mat 54s, cuff 5s | 5 | – | 120 | Ljusramp med stjärnor | PASS |
| M15 | Radio Rabarber | 5 | listen 47s, heliScan 17s, land 6s, sequence 7s, cuff 6s | 5 | ja | 120 | Teleskopantenn | PASS |
| M16 | Rädda picknicken | 5 | talk 11s, radio 19s, rescue 6s, collect 13s, return 17s | 5 | – | 150 | Picknickkorg på hojen | PASS |
| M17 | Det klibbiga kuvertet | 5 | inspect 16s, fingerprint 1s, dodge 18s, code 7s, collect 1s | 3 | ja | 150 | Fruktradarn | PASS |
| M18 | Kartan i molnen | 6 | heliScan 9s, land 7s, chaseCar 20s, radio 4s, cuff 0s, collect 1s | 4 | – | 150 | Lila vindstrimmor | PASS |
| M19 | Hemliga gången | 5 | match 23s, bikeTrail 6s, code 2s, chaseFoot 69s, cuff 5s | 5 | ja | 150 | Fabriksnyckel | PASS |
| M20 | Den stora durianjakten | 8 | circuit 2s, dodge 27s, heliScan 23s, land 11s, chaseCar 37s, mat 36s, cuff 5s, return 7s | 8 | – | 150 | Gyllene polismärke | PASS |

Simulerad speltid totalt: 1733 s, tidssteg 0.0167 s.

## Prestanda

Körningar på cirka 68 sekunder. Intel UHD Graphics 630 (Mesa, OpenGL ES 3.2). Grafikuppgraderingen jämfördes omväxlande med förra versionen (`9c8a9e4`) på en mindre belastad maskin (load average 2–5).

| Vy och tillfälle | Bilder/s | Median | p95 |
|---|---|---|---|
| 1366×768, förra versionen, sex körningar | 59–60 | 16,7 ms | 17 ms |
| 1366×768, ny grafik, sex körningar | 45–58 (snitt ca 54) | 17 ms | 17–33 ms |
| 1366×768, slutlig version, i hela sviten | 49,5 | 17 ms | 33 ms |
| 390×844, slutlig version, i hela sviten | 60 | 17 ms | 17 ms |

**Den nya grafiken kostar bildfrekvens på den här datorn: målet 60 bilder/s hålls inte jämnt i 1366×768.** Den största kostnaden var himmelsreflektionerna; i staden speglar därför bara fordonen. Spelet sänker själv kvaliteten på långsamma enheter. Mobilraden är samma dator med mobil skärmstorlek, inte mobil hårdvara.

## Grafik, stortjuvar och fångstanimationer

Ny ljussättning, tonmappning, tegel, puts, beläggning, kantstenar, fönsterdetaljer och yvigare träd. Skärmbilder före och efter granskade, även på lägre kvalitetsnivåer. Fem fångstanimationer och stortjuven granskade i bild; de sju knapparna får plats på alla testade storlekar. Uppdragen M14, M19 och M20 har stortjuv. Bilden efter återhämtning från tappad grafikkontext är granskad.

## Minne

JavaScript-heapen i prestandakörningen växte med den nya versionen: 202 → 302 MB på dator och 215 → 315 MB i telefonstorlek. I ett särskilt prov med 60 fångster i rad låg heapen stilla på 282–283 MB. Antalet geometrier planade ut (460, 474, 480 efter 40, 50 och 60) och texturerna stannade på 23, så inget tyder på en läcka. Minnet är inte provat på en riktig telefon eller platta.

## Fel som testerna hittade och som är rättade

Tjuvar som hoppade mellan uppdragssteg, spikmattan lagd längs vägen, styrningen som kunde fastna, kontroller under 48 px på mobil, profilknappen utan tillgängligt namn i porträttläge, stationens dörr som skymde figuren, meddelanden över fordonet, saknad favicon, komradion som kunde stoppa en bil på långt håll, bilar som stannade bara av att man körde efter, och spikmattetestet som aldrig körde mot en bil.

## Kända begränsningar

- Biljakter med motorcykel och moped finns i larmen. Uppdragens jakter använder bilar och skåpbilar som förut.
- Navkapslar lossnar inte vid krock; skadan syns som bucklor och stötta föremål välter.
- ”Fortsätt” sätter figuren i fordonet, även om hen var till fots när spelet sparades.
- Med Vulkan på ett nästan fullt grafikminne (NVIDIA RTX 3050, 161 MiB ledigt) tappades grafikkontexten. Spelet visar då sitt svenska meddelande. Testerna kördes därför på Intel-kretsen.
- Belöningsballongen svävar högt och når bildens överkant för motorcykeln i verkstaden.
- Projektet har ingen licensfil.

## Skärmbilder

Skapas lokalt i `evidence/` av testerna (ingår inte i arkivet).

## Starta om

```bash
docker compose restart solstad && docker compose up -d --wait
```

Adress: `http://localhost:4567`. Stoppa med `docker compose down`.
