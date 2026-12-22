# Backlog

## Gedaan: de app werkt op Notion

Sinds versie 4 leest en schrijft de app in dezelfde Notion-databases als het TeDoen-artifact in Claude. Wat de
scan in Notion zet, verschijnt daardoor vanzelf in de app. De eerdere vraag hoe de scan aan de app te koppelen
is daarmee vervallen.

## Open punten

- **Oude synchronisatie opruimen.** De server heeft nog de opslag en de adressen van de vroegere eigen
  synchronisatie (`/api/account`, `/api/sync`, `/api/pair` en de twee Durable Objects in `worker/index.ts`).
  De app gebruikt ze niet meer. Ze zijn blijven staan zodat de oude gegevens niet ongemerkt verdwijnen;
  weghalen vraagt een migratie in `wrangler.jsonc`.
- De geautomatiseerde tests draaien tegen een nagebootste Notion (`tests/fake-notion.mjs`). Op 22 december 2026
  is de opslaglaag daarnaast eenmalig met de hand tegen de echte Notion-API gecontroleerd (lezen en schrijven).
- Nog niet getest in Safari en op een echte iPhone; slepen is daar ook ongetest.
- Wijzigen zonder internet kan niet. Een wachtrij die wijzigingen later verstuurt is mogelijk.
- Chat met je taken werkt alleen binnen Claude. Hier zou het een eigen koppeling met een taalmodel vragen.
- Secties hernoemen en verwijderen.
- Afgeronde taken terugzien.
- Geen herinneringen of meldingen.
- De hoofdbranch van de repository heet nog `claude/epic-wright-rodo44`; Cloudflare zet vanaf die branch online.
