export const VERSION = '2.0';

/** Tegeltjeswijsheden: oude Nederlandse spreekwoorden over doen, uitstellen en rusten. */
export const SPREUKEN = [
  'Een goed begin is het halve werk.',
  'Uitstel is de dief van de tijd.',
  'Na gedane arbeid is het goed rusten.',
  'Al doende leert men.',
  'Rome is ook niet in één dag gebouwd.',
  'De aanhouder wint.',
  'Vele handen maken licht werk.',
  'Bezint eer ge begint.',
  'Haastige spoed is zelden goed.',
  'Eerst het zuur, dan het zoet.',
  'Wie A zegt, moet ook B zeggen.',
  'Wie het kleine niet eert, is het grote niet weerd.',
  'Oefening baart kunst.',
  'Zo gezegd, zo gedaan.',
  'Stel niet uit tot morgen wat je vandaag kunt doen.',
  'Eind goed, al goed.',
  'Beter ten halve gekeerd dan ten hele gedwaald.',
  'Geduld is een schone zaak.',
  'Wie niet waagt, die niet wint.',
  'Opgeruimd staat netjes.',
  'Morgen is er weer een dag.',
  'De morgenstond heeft goud in de mond.',
  'Gedane zaken nemen geen keer.',
  'Elk huisje heeft zijn kruisje.',
  'Waar een wil is, is een weg.',
  'Langzaam aan, dan breekt het lijntje niet.',
  'Men moet het ijzer smeden als het heet is.',
  'Wie goed doet, goed ontmoet.',
];

/** Wijsheden die passen bij het moment dat alles af is. */
export const KLAAR = [
  'Na gedane arbeid is het goed rusten.',
  'Eind goed, al goed.',
  'Opgeruimd staat netjes.',
  'Zo gezegd, zo gedaan.',
  'Morgen is er weer een dag.',
];

/** Korte uitroepen bij het afvinken van een taak. */
export const AFGEVINKT = [
  'Zo gezegd, zo gedaan.',
  'Dat is er weer één.',
  'Weer een zorg minder.',
  'Hup, afgevinkt.',
  'Opgeruimd staat netjes.',
  'Mooi zo.',
];

function dayNumber(date = new Date()): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
}

/** Elke dag een andere spreuk, de hele dag dezelfde. */
export function spreukVanDeDag(list = SPREUKEN, date = new Date()): string {
  return list[dayNumber(date) % list.length];
}

let last = -1;
/** Willekeurige uitroep, nooit twee keer dezelfde achter elkaar. */
export function afgevinkt(): string {
  let i = Math.floor(Math.random() * AFGEVINKT.length);
  if (i === last) i = (i + 1) % AFGEVINKT.length;
  last = i;
  return AFGEVINKT[i];
}

export function groet(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Nog wakker?';
  if (h < 12) return 'Goedemorgen';
  if (h < 18) return 'Goedemiddag';
  return 'Goedenavond';
}
