# Backlog

## 1. Koppeling met de scan die nu naar Notion schrijft

**Situatie.** Er draait een scan die taken verzamelt uit mail, agenda en andere bronnen. Die taken komen in
Notion terecht, in de databases "Taken" en "Projecten" waar het oude TeDoen-artifact op draait. De app in deze
repository heeft een eigen opslag en ziet die nieuwe taken dus niet. Op 8 december 2026 zijn alle open taken
één keer met de hand overgezet; sindsdien lopen Notion en de app uit elkaar.

**Doel.** Wat de scan vindt, moet zonder handwerk in de app verschijnen, zonder dubbelen.

**Wat er al ligt**

- De app gebruikt sinds versie 3 dezelfde interface als het artifact; alleen de opslaglaag verschilt
  (`src/lib/adapter.ts` hier, `NotionStore` daar). Het takenformaat aan weerszijden is dus gelijk.
- `scripts/notion-naar-tedoen.py` zet een Notion-export om naar een importbestand, inclusief mappen, secties,
  subtaken, deadlines, labels en herhalingen.
- *Synchronisatie → Importeer bestand* voegt zo'n bestand toe aan wat er al staat.
- De id's zijn afgeleid van de Notion-pagina (`n-<pagina-id>`), dus opnieuw importeren werkt bij in plaats van
  te verdubbelen.
- De server heeft een sync-API (`worker/index.ts`) die records per sleutel opslaat; de nieuwste wijziging wint.

**Richtingen om uit te kiezen**

| | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A | De scan schrijft rechtstreeks naar de app, via een nieuw "inbox"-adres op de server met een eigen toegangscode | Notion kan ertussenuit; één plek voor taken | De scan moet worden aangepast; nieuw stuk server met eigen beveiliging |
| B | De server haalt zelf op vaste tijden nieuwe taken uit Notion op | De scan blijft zoals hij is | De server heeft een Notion-sleutel nodig; Notion blijft een tussenstation |
| C | Af en toe met de hand exporteren en importeren | Werkt nu al | Blijft handwerk |

Mijn voorkeur is A als Notion verder niet meer nodig is, en B als de scan of andere dingen op Notion blijven
leunen. Dat is nog geen besluit.

**Vragen om eerst te beantwoorden**

1. Blijft Notion bestaan als plek voor taken, of mag de app de enige plek worden?
2. Waar draait de scan, en wat kan hij aanroepen: alleen koppelingen zoals Notion, of ook een eigen webadres?
3. Eén richting (scan → app) of twee (afvinken in de app ook terug naar Notion)?
4. Hoe herkennen we dubbelen? Notion heeft per taak een kolom "Bron-id" (bijvoorbeeld een mailthread). Die is
   bij de eerste import niet meegenomen en is hiervoor wel nodig.
5. Wat gebeurt er met een taak die in de app is aangepast en daarna opnieuw uit de scan komt?

**Eerste stap.** Vraag 1 en 2 beantwoorden; daarmee valt de keuze tussen A en B. Daarna "Bron-id" als veld op
een taak toevoegen, omdat elke richting dat nodig heeft.

## 2. Kleinere punten

- Nog niet getest in Safari en op een echte iPhone; slepen is daar ook ongetest.
- Chat met je taken werkt alleen binnen Claude. Hier zou het een eigen koppeling met een taalmodel vragen.
- Secties hernoemen en verwijderen.
- Afgeronde taken terugzien.
- Geen herinneringen of meldingen.
- De taken staan leesbaar op de server. Versleuteling op het apparaat kan worden toegevoegd.
- De hoofdbranch van de repository heet nog `claude/epic-wright-rodo44`; Cloudflare zet vanaf die branch online.
