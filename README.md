# TeDoen

Een takenapp in GTD-stijl voor iPhone en MacBook die eruitziet en werkt als Todoist. Je gegevens staan op je eigen apparaten en je eigen server.

TeDoen is een web-app die je als gewone app installeert (een *PWA*). Hij werkt ook zonder internet en houdt je apparaten onderling gelijk.

| MacBook | iPhone |
| --- | --- |
| ![Vandaag op de MacBook](docs/vandaag.jpg) | <img src="docs/iphone.jpg" alt="Vandaag op de iPhone" width="260"> |

![Een project als bord](docs/bord.jpg)

## Waar de interface vandaan komt

De interface is overgenomen uit het TeDoen-artifact in Claude, dat op Notion draaide. De pagina kent alleen een vast takenformaat en een vaste set functies; alles wat met de database praat zit in één opslaglaag. Voor deze app is alleen die opslaglaag opnieuw geschreven.

| Onderdeel | Bestand | Herkomst |
| --- | --- | --- |
| Hulpfuncties, herhaling, snel typen | `src/ui/core.js` | Artifact, ongewijzigd |
| Weergaven, zijbalk, taakvenster, bord | `src/ui/app.js` | Artifact; afwijkingen zijn gemarkeerd met `TeDoen:` |
| Vormgeving | `src/styles.css` | Artifact, met een blok toevoegingen onderaan |
| Opslaglaag | `src/lib/adapter.ts` | Nieuw |
| Opslag op het apparaat en synchronisatie | `src/lib/store.ts`, `src/lib/sync.ts` | Nieuw |
| Server | `worker/index.ts` | Nieuw |

Wat er is toegevoegd, omdat je dat in het artifact in Notion zelf deed: een project aanmaken en verwijderen, een taak verwijderen, en een venster *Synchronisatie* met koppelen en reservekopie.

## Weergaven

| Weergave | Toont |
| --- | --- |
| Inbox | Taken zonder project. Slepen naar een project verwerkt ze |
| Vandaag | Te laat en vandaag, te filteren per project |
| Aankomend | Te laat, dan 14 dagen per dag, dan Later; met een weekstrook bovenaan |
| Wachten op | Label `WAITING_FOR` of *Wachten op*, of een naam die begint met "Wachten op" |
| Geen datum | Taken met project maar zonder datum |
| Prioriteit 1 | Alle P1-taken |
| Labels | Per label een weergave |
| Projecten | Per project, met secties en subtaken; mijlpalen (label `DEADLINE`) apart |
| Zoeken | Taken en projecten op titel, notities, label of project |

Elke weergave heeft een lijst en een bord. Projecten staan in een boom en zijn te verslepen; de kleur volgt de map (Freelance oranje, Areas blauw, de rest groen).

## Snel typen

Alles wat je in de taaknaam typt wordt herkend, gekleurd en bij opslaan uit de naam gehaald.

| Je typt | Wordt |
| --- | --- |
| `vandaag`, `morgen`, `overmorgen`, `vrijdag`, `volgende week` | Datum |
| `3 december`, `3 dec 2027`, `3-12`, `15-1-2027` | Die datum, volgend jaar als hij voorbij is |
| `om 14:00` | Tijd |
| `elke week`, `elke 2 weken`, `elke maandag`, `elke 1e`, `elke 1e zaterdag`, `elke 3 maanden`, `laatste dag`, `elk jaar` | Herhaling |
| `p1` t/m `p4` | Prioriteit |
| `#project` | Project |
| `@label` | Label |
| `@wachten op Jan mail sturen` | Label *Wachten op*, naam "Wachten op Jan: mail sturen" |

Toets `q` opent het toevoegvenster, `/` zet de cursor in het zoekveld.

## Online zetten

TeDoen draait op [Cloudflare Workers](https://workers.cloudflare.com); het gratis abonnement is ruim voldoende. Dit hoeft maar één keer.

1. Ga in het Cloudflare-dashboard naar **Workers & Pages** en kies **Create application**.
2. Kies **GitHub**, geef toegang tot deze repository en selecteer hem.
3. Laat de projectnaam op `tedoen` staan (die moet gelijk zijn aan de naam in `wrangler.jsonc`) en laat het build- en deploy-commando zoals ze zijn.
4. Kies **Save and Deploy**.

Daarna wordt elke wijziging in de repository automatisch online gezet.

## Installeren als app

- **iPhone**: open het adres in Safari, tik op *Deel* en kies **Zet op beginscherm**.
- **MacBook**: in Safari via *Archief → Voeg toe aan Dock*; in Chrome via het installeer-icoon in de adresbalk.

## Synchroniseren

Onderaan de zijbalk staat **Synchronisatie**.

1. Kies op je eerste apparaat **Zet synchronisatie aan**.
2. Kies **Toon koppelcode**. Je krijgt een code van acht tekens die tien minuten geldig is.
3. Open op het andere apparaat **Synchronisatie** en vul de code in bij *Tweede apparaat*.

In hetzelfde venster staat de volledige sleutel. Bewaar die op een veilige plek: daarmee kun je altijd weer bij je gegevens. Wie de sleutel heeft, kan je taken lezen en wijzigen.

Er zijn geen accounts. De server bewaart de gegevens per sleutel in een eigen database (een Durable Object met SQLite). Elk project, elke sectie, taak en elk label is een los record met een tijdstempel; bij een botsing wint de laatste wijziging van dat record. Omdat het adres openbaar is, kan de server maximaal 10 sleutels aanmaken (`MAX_ACCOUNTS` in `wrangler.jsonc`).

## Gegevens overzetten

- **Reservekopie**: in het venster *Synchronisatie* download je alles als één bestand, importeer je een bestand (voegt toe) of zet je een kopie terug (vervangt alles).
- **Uit Notion**: `scripts/notion-naar-tedoen.py` zet een export van de Notion-databases "Taken" en "Projecten" om naar een importbestand. Opnieuw importeren werkt bestaande taken bij in plaats van ze te verdubbelen.

## Ontwikkelen

```bash
npm install
```

De hele app inclusief synchronisatie lokaal draaien op http://localhost:8787:

```bash
npm run preview
```

Tests en typecontrole:

```bash
npm test
```

```bash
npm run build
```

## Bekende beperkingen

- **Chat met je taken** uit het artifact werkt alleen binnen Claude en is hier niet beschikbaar.
- Secties hernoemen en verwijderen kan nog niet, net als in het artifact.
- Afgeronde taken zijn niet terug te zien; alleen direct ongedaan te maken.
- Slepen gebruikt de sleepfunctie van de browser. Op de iPhone is dat niet getest.
- Bij gelijktijdige wijzigingen aan dezelfde taak op twee apparaten blijft de laatste wijziging over.
