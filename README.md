# TeDoen

Een takenlijst voor iPhone en MacBook waarmee je je projecten bijhoudt, met het karakter van een Delfts-blauw tegeltje. Geïnspireerd op Todoist, maar helemaal van jou: je gegevens staan op je eigen apparaten en je eigen server.

TeDoen is een web-app die je als gewone app installeert (een *PWA*). Hij werkt ook zonder internet en houdt je apparaten onderling gelijk.

| MacBook | iPhone |
| --- | --- |
| ![Vandaag op de MacBook](docs/vandaag.jpg) | <img src="docs/iphone-vandaag.jpg" alt="Alles gedaan, op de iPhone" width="260"> |

![Het projectenoverzicht](docs/projecten.jpg)

## Wat kan het

- **Postvak In, Vandaag en Binnenkort** — snel iets noteren, zien wat vandaag moet en wat eraan komt.
- **Projecten** met kleur, secties en een voortgangsbalk. Het overzicht *Projecten* laat per project zien hoe ver je bent en wat te laat is.
- **Taken** met datum en tijd, prioriteit (P1–P3), labels, een beschrijving en subtaken.
- **Herhalende taken**: elke dag, elke werkdag, elke maandag en donderdag, elke 2 weken, elke maand…
- **Snel toevoegen in gewoon Nederlands** (zie hieronder).
- **Slepen** om de volgorde te wijzigen, **ongedaan maken** na afronden of verwijderen, **zoeken**, licht en donker thema.
- **Synchronisatie** tussen apparaten zonder account of wachtwoord.
- **Werkt offline**; wijzigingen worden verstuurd zodra je weer verbinding hebt.
- **Reservekopie** downloaden en terugzetten als één bestand.

### Snel toevoegen

Typ de taak zoals je hem zou zeggen. TeDoen haalt datum, prioriteit, project en labels er zelf uit.

| Je typt | TeDoen begrijpt |
| --- | --- |
| `Offerte sturen morgen` | datum: morgen |
| `Overleg vrijdag 9:30` of `… om 14 uur` | datum en tijd |
| `Tandarts 24 dec`, `15-1`, `over 3 dagen`, `volgende week` | kalenderdatum |
| `Vuilnis buiten elke donderdag` | herhaalt elke donderdag |
| `Stand-up elke werkdag om 9 uur` | herhaalt op werkdagen om 09:00 |
| `Huur overmaken maandelijks 1 jan` | herhaalt elke maand, vanaf 1 januari |
| `Rapport afronden p1` | prioriteit 1 |
| `Heg snoeien #Huis en tuin` | in het project *Huis en tuin* |
| `Bellen met aannemer @bellen` | met het label *bellen* (wordt aangemaakt als het nog niet bestaat) |

Herkent TeDoen iets wat je niet bedoelde (bijvoorbeeld "morgen" in "Goede morgen kaart")? Klik dan op het kruisje bij dat onderdeel onder het invoerveld.

### Sneltoetsen (MacBook)

`Q` taak toevoegen · `/` zoeken · `G` dan `V` Vandaag · `G` `I` Postvak In · `G` `B` Binnenkort · `G` `P` Projecten · `Esc` sluiten

## Huisstijl: tegeltjeswijsheid

Sinds versie 2 heeft TeDoen een eigen gezicht, geleend van het tegeltje aan de keukenmuur.

- **Kleur**: kobaltblauw op glazuurwit, met oranje voor de ene knop waarmee je iets doet. Tekst is donkerblauw in plaats van zwart. Het donkere thema is nachtblauw.
- **Tegels**: zes met de hand getekende illustraties (vinkje, schip, tulp, gracht, fiets, molen) voor lege schermen en het app-icoon. Vinkjes zijn kleine tegeltjes, projectkaarten hebben tegelhoeken in de projectkleur.
- **Spreuken**: elke dag hangt er een ander tegeltje met een oud spreekwoord. Wie alles af heeft, krijgt er een voor bij de koffie.
- **Letters**: Fraunces voor koppen en spreuken, Instrument Sans voor al het andere.
- **Toon**: nuchter, warm en kort. "Hup, afgevinkt." in plaats van confetti.

De volledige huisstijl staat in de app zelf: *Instellingen → Over de huisstijl*. De tekeningen staan in `src/components/Tile.tsx`, de spreuken in `src/lib/spreuken.ts`, kleuren en vormen bovenaan `src/styles.css`.

## Online zetten

TeDoen draait op [Cloudflare Workers](https://workers.cloudflare.com); het gratis abonnement is ruim voldoende. Dit hoeft maar één keer.

1. Ga in het Cloudflare-dashboard naar **Workers & Pages** en kies **Create application**.
2. Kies **GitHub**, geef toegang tot deze repository en selecteer hem.
3. Laat de projectnaam op `tedoen` staan (die moet gelijk zijn aan de naam in `wrangler.jsonc`) en laat het build- en deploy-commando zoals ze zijn.
4. Kies **Save and Deploy**. Na een paar minuten staat de app op een adres als `https://tedoen.<jouw-naam>.workers.dev`.

Daarna wordt elke wijziging in de repository automatisch online gezet.

Liever vanaf je eigen computer? Dat kan ook:

```bash
npm install
```

```bash
npx wrangler login
```

```bash
npm run deploy
```

## Installeren als app

- **iPhone**: open het adres in Safari, tik op *Deel* en kies **Zet op beginscherm**.
- **MacBook**: in Safari via *Archief → Voeg toe aan Dock*; in Chrome via het installeer-icoon in de adresbalk.

## Synchroniseren

1. Open op je eerste apparaat **Instellingen → Zet synchronisatie aan**.
2. Kies **Koppel een ander apparaat**. Je krijgt een code van acht tekens die tien minuten geldig is.
3. Open TeDoen op het andere apparaat, ga naar **Instellingen** en vul de code in bij *Tweede apparaat*.

Wat er al op beide apparaten stond, wordt samengevoegd.

Onder *Sleutel en afmelden* vind je de volledige synchronisatiesleutel. Bewaar die op een veilige plek (bijvoorbeeld in je wachtwoordmanager): daarmee kun je altijd weer bij je gegevens, ook op een nieuw apparaat. Wie de sleutel heeft, kan je taken lezen en wijzigen, dus deel hem met niemand.

> Let op: op de iPhone hebben Safari en de app op je beginscherm elk hun eigen opslag. Koppel dus in de app zelf, nadat je hem op je beginscherm hebt gezet.

## Hoe het in elkaar zit

| Onderdeel | Waar |
| --- | --- |
| De app (React + TypeScript, gebouwd met Vite) | `src/` |
| Datums, herhalingen en het begrijpen van getypte taken | `src/lib/dates.ts`, `src/lib/parse.ts` |
| Opslag op het apparaat (IndexedDB) en alle bewerkingen | `src/lib/store.ts` |
| Synchronisatie vanuit de app | `src/lib/sync.ts` |
| Server: levert de app uit en bewaart de gesynchroniseerde gegevens | `worker/index.ts` |

**Opslag.** Alles staat eerst op het apparaat zelf, daardoor werkt de app direct en ook offline.

**Synchronisatie.** Elk project, elke sectie, taak en elk label is een los record met een tijdstempel. Apparaten sturen hun wijzigingen naar de server en halen op wat er sinds de vorige keer is veranderd; bij een botsing wint de laatste wijziging van dat record. Verwijderen gebeurt met een markering, zodat andere apparaten de verwijdering ook zien.

**Server.** Er zijn geen accounts. Het eerste apparaat maakt een lange willekeurige sleutel; de server bewaart de gegevens per sleutel in een eigen database (een Durable Object met SQLite). Een koppelcode is een tijdelijke, eenmalige manier om die sleutel naar een tweede apparaat te brengen.

Omdat het adres openbaar is, kan de server maximaal 10 sleutels aanmaken (instelbaar met `MAX_ACCOUNTS` in `wrangler.jsonc`). Elke keer dat je via *Zet synchronisatie aan* opnieuw begint, kost dat er één; een apparaat koppelen met een code of sleutel niet.

## Ontwikkelen

```bash
npm install
```

De hele app inclusief synchronisatie lokaal draaien op http://localhost:8787:

```bash
npm run preview
```

Alleen de interface, met direct verversen bij wijzigingen (synchronisatie werkt als `npm run preview` ernaast draait):

```bash
npm run dev
```

Tests en typecontrole:

```bash
npm test
```

```bash
npm run build
```

## Bekende beperkingen

- Slepen werkt binnen één lijst; een taak naar een andere sectie of een ander project verplaatsen doe je via het taakvenster.
- Er zijn geen herinneringen of meldingen.
- Bij gelijktijdige wijzigingen aan dezelfde taak op twee apparaten blijft de laatste wijziging over, niet een samenvoeging van beide.
