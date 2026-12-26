# Tjuv och Polis • Solstad

Ett svenskt 3D-spel för barn runt sju år. Du är polis i Solstad: patrullera fritt, jaga busiga tjuvar, lös 20 uppdrag, bygg om dina fordon och samla stjärnmärken. Ingen reklam, inga konton, inga externa anrop.

## Starta

```bash
docker compose up -d --build --wait
```

Öppna sedan `http://localhost:4567`. På en telefon eller platta i samma nätverk använder du datorns lokala IP-adress och port 4567. Porten är öppen på alla IPv4-gränssnitt, så använd ett betrott nätverk.

| Vad | Kommando |
|---|---|
| Läge | `docker compose ps` |
| Starta om | `docker compose restart solstad` |
| Stoppa | `docker compose down` |
| Snabbkontroll | `npm run smoke` |

## Så spelar man

Spelet börjar alltid inne på polisstationen. **Fri patrull** (den gula knappen) är huvudläget, och man behöver aldrig ta ett uppdrag.

| Gör så här | Pekskärm | Tangentbord |
|---|---|---|
| Gå och köra | Dra i spaken nere till vänster | WASD eller pilar |
| Bromsa och backa | Håll **Broms** | Skift |
| Kliva i och ur | **Kör**, **Flyg**, **Gå ur**, **Landa** | E |
| Göra det som föreslås | Den gula knappen | F |
| Siren och tuta | **Siren**, **Tuta** | Mellanslag, H |
| Radio och karta | **Radio**, lilla kartan | R, M |
| Titta runt och zooma | Dra i bilden | Dra med musen, rulla |
| Paus och meny | Menyknappen uppe till höger | Esc |

### Biljakt

Flera tjuvar flyr med bil, skåpbil, motorcykel eller moped. Då får man fler knappar även när man kör:

- **Spikmatta:** en kollega lägger ut den längre fram på tjuvens väg.
- **Vägspärr:** en andra polisbil ställer sig tvärs över vägen.
- **Spraya:** nära en motorcykel eller moped.
- **Siren:** håll dig nära med sirenen på, så ger tjuven till slut upp. ”Stopp %” visar hur långt det är kvar.

När fordonet har stannat går man fram och trycker **Fånga**.

### Sakta ner, stortjuvar och fira

- **Spraya** och **Prutt** (durianprutt) gör en flyende tjuv långsam, till fots och i biljakt. Tangenterna X och Q.
- Var tionde till femtonde larm kommer en **stortjuv**: stor, snabb och med krona. Den slingrar sig loss en gång, så man måste fånga två gånger. Dubbla poäng.
- Uppdrag 14, 19 och 20 har också stortjuvar.
- Varje tjuv har en egen rolig animation när den åker fast.

Tips till vuxna:

- **Larm** kommer ibland av sig själva. Fångar man tjuven får man 120 poäng. Avstår man, eller låter larmet gå ut, sjunker Resurser och Trygghet lite. Inget går sönder på riktigt, och allt går att ta igen.
- **Uppdrag** väljs på tavlan på stationen. De låser upp varandra i ordning. Efter två fel visas en ledtråd, efter tre fel pekar spelet ut svaret.
- **Verkstaden** ändrar färg, delar och körkänsla. Pansar och motor påverkar fart och tålighet, resten är utseende.
- Om man fastnar: meny → **Hjälp mig loss**.
- **Ljud** stängs av med högtalarknappen. Under Inställningar finns musik, effekter, uppläsning och **Lugnare rörelser**.

## Sparning

Spelet sparas automatiskt i webbläsaren. Varje webbadress och webbläsarprofil har sitt eget sparade spel, så telefon och dator delar inte framsteg. Privat läge eller blockerad lagring går bra att spela i, men då sparas inget (spelet säger till). **Börja om från början** finns under Inställningar och frågar först.

Har man spelat den gamla förlagan på samma adress följer fordonsval, figur och ljudinställning med. Poäng och uppdrag börjar om.

## För utvecklare

Kräver Node 22 eller nyare.

```bash
npm ci
npm run dev            # utveckling på 127.0.0.1
npm run build          # datakontroll, typkontroll och produktionsbygge
npm test               # regler, sparning, navigation och alla 20 uppdrag i simulering
npx playwright install chromium webkit
npm run test:e2e       # webbläsartester mot ett lokalt förhandsbygge
BASE_URL=http://127.0.0.1:4567 npm run test:e2e   # mot containern
```

`PW_GPU=nvidia` eller `PW_GPU=intel` kör webbläsartesterna på grafikkortet i stället för i mjukvara.

| Mapp | Innehåll |
|---|---|
| `src/sim/` | Deterministisk simulering i 60 Hz, utan DOM och Three.js |
| `src/cases/` | En hanterare per uppdragsmoment, upplåsningar |
| `src/world/` | Stadens layout och vägsökning |
| `src/view/`, `src/art/` | 3D-rendering och procedurella modeller |
| `src/ui/`, `src/input/`, `src/audio/`, `src/save/` | Gränssnitt, styrning, ljud, sparning |
| `src/content/` | Uppdrag, larm, platser och balansvärden (data) |
| `reference/` | Den godkända förlagan. Ingår inte i produktionsbygget |

Testresultat, mätningar och kända begränsningar står i [REPORT.md](REPORT.md). Spelet är testat i emulering, inte på fysiska telefoner. Typsnitt och bibliotek har sina licenser i `public/`.
