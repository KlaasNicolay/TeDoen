# TeDoen

Een takenapp in GTD-stijl voor iPhone en MacBook die eruitziet en werkt als Todoist. De taken staan in je eigen Notion.

TeDoen is een web-app die je als gewone app installeert (een *PWA*). Hij leest en schrijft in dezelfde twee Notion-databases (taken en projecten) als het TeDoen-artifact in Claude, dus app, artifact en alles wat verder in Notion schrijft tonen dezelfde taken.

| MacBook | iPhone |
| --- | --- |
| ![Vandaag op de MacBook](docs/vandaag.jpg) | <img src="docs/iphone.jpg" alt="Vandaag op de iPhone" width="260"> |

![Een project als bord](docs/bord.jpg)

## Waar de interface vandaan komt

De interface is overgenomen uit het TeDoen-artifact in Claude. De pagina kent alleen een vast takenformaat en een vaste set functies; alles wat met Notion praat zit in één opslaglaag. Het artifact bereikt Notion via de koppeling in Claude; deze app doet dat via de Notion-API.

| Onderdeel | Bestand | Herkomst |
| --- | --- | --- |
| Hulpfuncties, herhaling, snel typen | `src/ui/core.js` | Artifact; afwijkingen zijn gemarkeerd met `TeDoen:` |
| Weergaven, zijbalk, taakvenster, bord | `src/ui/app.js` | Artifact; afwijkingen zijn gemarkeerd met `TeDoen:` |
| Vormgeving | `src/styles.css` | Artifact, met een blok toevoegingen onderaan |
| Opslaglaag (Notion) | `src/lib/notion.ts` | Nieuw |
| Doorgeefluik naar de Notion-API | `worker/notion.ts` | Nieuw |
| Server | `worker/index.ts` | Nieuw |

Wat er is toegevoegd: een project aanmaken en verwijderen, een taak verwijderen, en een venster *Notion* om een apparaat te verbinden.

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

## Verbinden met Notion

Dit doe je één keer per apparaat. Onderaan de zijbalk staat **Notion**.

1. Ga naar [notion.so/profile/integrations](https://www.notion.so/profile/integrations) en maak een nieuwe interne integratie met de naam TeDoen.
2. Zet bij de mogelijkheden (*capabilities*) aan: inhoud lezen, bijwerken en invoegen, en opmerkingen lezen en invoegen.
3. Open in Notion de database met je taken, kies rechtsboven de drie puntjes, dan **Verbindingen**, en voeg TeDoen toe. Doe hetzelfde bij de database met je projecten.
4. Kopieer het geheim (*secret*) van de integratie en plak het in de app.

Op je tweede apparaat plak je dezelfde sleutel; in het venster *Notion* van een verbonden apparaat kun je hem tonen en kopiëren.

**Hoe het werkt**

- De app vindt de twee databases zelf, aan hun kolommen. Er staan geen Notion-adressen in de code.
- De sleutel staat alleen op je apparaten. Een webpagina mag de Notion-API niet rechtstreeks aanroepen, dus verzoeken lopen via `/api/notion` op de eigen server. Die bewaart niets, laat alleen de handelingen toe die de app nodig heeft, en alleen vanaf de app zelf.
- Wie de sleutel heeft, kan bij deze twee databases. Deel hem met niemand. Intrekken doe je in Notion bij de integratie.
- De app ververst elke minuut en zodra hij weer naar voren komt. Bij het openen zie je eerst de laatst geladen stand en daarna de verse.
- Zonder internet zie je de laatst geladen lijst. Wijzigen kan dan niet.
- Verwijderen zet een taak of project in de prullenbak van Notion. Daar is het terug te zetten.

**Kolommen in Notion**

| Database | Kolommen |
| --- | --- |
| Taken | Taak, Beschrijving, Datum, Herhaling, Prioriteit (P1 t/m P4), Project, Sectie, Hoofdtaak, Labels, Deadline, Klaar, Afgerond op |
| Projecten | Naam, Map (Freelance, Persoonlijk, Areas), Volgorde, Secties (door komma's gescheiden), Gearchiveerd |

De mappen zijn de keuzelijst *Map*; in de app verschijnen ze als bovenliggend project. Een herhaling is een zin in de kolom *Herhaling*; bij afvinken schuift de app de datum door.

## Ontwikkelen

```bash
npm install
```

De hele app lokaal draaien op http://localhost:8787:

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
- Bij gelijktijdige wijzigingen aan hetzelfde veld van een taak blijft de laatste wijziging over.
- Opmaak en links in een omschrijving worden bij bewerken in de app platte tekst.
- Projecten kunnen alleen direct in een map staan, niet onder een ander project.
- De schermafbeeldingen hierboven zijn van voor de overstap op Notion; de app ziet er hetzelfde uit.
