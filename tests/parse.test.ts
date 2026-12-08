import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from '../src/lib/parse';
import { describeRecurrence, formatDate, nextOccurrence } from '../src/lib/dates';

// Maandag 7 december 2026
const ctx = { today: '2026-12-07', projects: [{ id: 'w', name: 'Werk' }, { id: 'h', name: 'Huis en tuin' }] };
const p = (s: string) => parseQuickAdd(s, ctx);

describe('snel toevoegen', () => {
  it('laat gewone tekst met rust', () => {
    expect(p('Boodschappen doen')).toMatchObject({ content: 'Boodschappen doen', due: null, priority: null, projectId: null, labels: [] });
  });
  it('herkent relatieve dagen', () => {
    expect(p('Bellen vandaag').due).toEqual({ date: '2026-12-07' });
    expect(p('Bellen morgen').due).toEqual({ date: '2026-12-08' });
    expect(p('Bellen overmorgen').due).toEqual({ date: '2026-12-09' });
    expect(p('Bellen over 3 dagen').due).toEqual({ date: '2026-12-10' });
    expect(p('Bellen over 2 weken').due).toEqual({ date: '2026-12-21' });
    expect(p('Plannen volgende week').due).toEqual({ date: '2026-12-14' });
    expect(p('Opruimen dit weekend').due).toEqual({ date: '2026-12-12' });
  });
  it('herkent weekdagen', () => {
    expect(p('Rapport vrijdag')).toMatchObject({ content: 'Rapport', due: { date: '2026-12-11' } });
    expect(p('Rapport maandag').due).toEqual({ date: '2026-12-14' });
    expect(p('Rapport aanstaande woensdag')).toMatchObject({ content: 'Rapport', due: { date: '2026-12-09' } });
  });
  it('herkent kalenderdatums', () => {
    expect(p('Verjaardag 24 dec').due).toEqual({ date: '2026-12-24' });
    expect(p('Aangifte 1 maart').due).toEqual({ date: '2027-03-01' });
    expect(p('Aangifte 1 maart 2028').due).toEqual({ date: '2028-03-01' });
    expect(p('Tandarts 15-1').due).toEqual({ date: '2027-01-15' });
    expect(p('Tandarts 15/1/27').due).toEqual({ date: '2027-01-15' });
    expect(p('Iets 31-2').due).toBeNull();
  });
  it('herkent tijden', () => {
    expect(p('Overleg morgen 9:30')).toMatchObject({ content: 'Overleg', due: { date: '2026-12-08', time: '09:30' } });
    expect(p('Overleg morgen om 14 uur').due).toEqual({ date: '2026-12-08', time: '14:00' });
    expect(p('Overleg om 16:00').due).toEqual({ date: '2026-12-07', time: '16:00' });
    expect(p('2 uur sporten').due).toBeNull();
  });
  it('herkent herhalingen', () => {
    expect(p('Planten water geven elke dag').due).toEqual({ date: '2026-12-07', recurrence: { every: 1, unit: 'day' } });
    expect(p('Vuilnis elke donderdag').due).toEqual({ date: '2026-12-10', recurrence: { every: 1, unit: 'week', weekdays: [4] } });
    expect(p('Sporten elke maandag en donderdag').due).toEqual({ date: '2026-12-07', recurrence: { every: 1, unit: 'week', weekdays: [1, 4] } });
    expect(p('Factuur elke 2 weken').due).toEqual({ date: '2026-12-07', recurrence: { every: 2, unit: 'week' } });
    expect(p('Huur maandelijks 1 jan').due).toEqual({ date: '2027-01-01', recurrence: { every: 1, unit: 'month' } });
    expect(p('Stand-up elke werkdag om 9 uur').due).toEqual({ date: '2026-12-07', time: '09:00', recurrence: { every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] } });
  });
  it('herkent prioriteit, project en labels', () => {
    expect(p('Offerte sturen p1 #Werk @klant @Urgent morgen')).toMatchObject({
      content: 'Offerte sturen', priority: 1, projectId: 'w', labels: ['klant', 'Urgent'], due: { date: '2026-12-08' },
    });
    expect(p('Heg snoeien #huis en tuin zaterdag')).toMatchObject({ content: 'Heg snoeien', projectId: 'h', due: { date: '2026-12-12' } });
    expect(p('Issue #123 oplossen')).toMatchObject({ content: 'Issue #123 oplossen', projectId: null });
    expect(p('mail naar jan@voorbeeld.nl').labels).toEqual([]);
    expect(p('Stap1 voorbereiden').priority).toBeNull();
  });
  it('respecteert weggeklikte herkenning', () => {
    expect(parseQuickAdd('Goede morgen kaart', { ...ctx, ignore: new Set(['date']) })).toMatchObject({ content: 'Goede morgen kaart', due: null });
  });
  it('geeft posities van herkende stukken', () => {
    const r = p('Bel Piet morgen p2');
    expect(r.spans).toEqual([{ start: 9, end: 15, type: 'date' }, { start: 16, end: 18, type: 'priority' }]);
  });
});

describe('herhaling', () => {
  it('schuift door naar de volgende datum', () => {
    expect(nextOccurrence({ date: '2026-12-07', recurrence: { every: 1, unit: 'day' } }, '2026-12-07')).toBe('2026-12-08');
    expect(nextOccurrence({ date: '2026-12-01', recurrence: { every: 1, unit: 'day' } }, '2026-12-07')).toBe('2026-12-08');
    expect(nextOccurrence({ date: '2026-12-10', recurrence: { every: 1, unit: 'week' } }, '2026-12-07')).toBe('2026-12-17');
    expect(nextOccurrence({ date: '2026-12-07', recurrence: { every: 1, unit: 'week', weekdays: [1, 4] } }, '2026-12-07')).toBe('2026-12-10');
    expect(nextOccurrence({ date: '2026-12-10', recurrence: { every: 1, unit: 'week', weekdays: [1, 4] } }, '2026-12-10')).toBe('2026-12-14');
    expect(nextOccurrence({ date: '2026-12-11', recurrence: { every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] } }, '2026-12-11')).toBe('2026-12-14');
    expect(nextOccurrence({ date: '2026-12-07', recurrence: { every: 2, unit: 'week', weekdays: [1] } }, '2026-12-07')).toBe('2026-12-21');
    expect(nextOccurrence({ date: '2027-01-31', recurrence: { every: 1, unit: 'month' } }, '2027-01-31')).toBe('2027-02-28');
    expect(nextOccurrence({ date: '2028-02-29', recurrence: { every: 1, unit: 'year' } }, '2028-02-29')).toBe('2029-02-28');
  });
  it('beschrijft herhalingen', () => {
    expect(describeRecurrence({ every: 1, unit: 'day' })).toBe('Elke dag');
    expect(describeRecurrence({ every: 3, unit: 'month' })).toBe('Elke 3 maanden');
    expect(describeRecurrence({ every: 1, unit: 'year' })).toBe('Elk jaar');
    expect(describeRecurrence({ every: 1, unit: 'week', weekdays: [4, 1] })).toBe('Elke maandag en donderdag');
    expect(describeRecurrence({ every: 1, unit: 'week', weekdays: [1, 2, 3, 4, 5] })).toBe('Elke werkdag');
  });
  it('toont datums relatief', () => {
    expect(formatDate('2026-12-07', '2026-12-07')).toBe('Vandaag');
    expect(formatDate('2026-12-08', '2026-12-07')).toBe('Morgen');
    expect(formatDate('2026-12-06', '2026-12-07')).toBe('Gisteren');
    expect(formatDate('2026-12-11', '2026-12-07')).toBe('Vrijdag');
    expect(formatDate('2026-12-24', '2026-12-07')).toBe('24 dec');
    expect(formatDate('2027-03-01', '2026-12-07')).toBe('1 mrt 2027');
  });
});

describe('herhalingen per maand', () => {
  it('herkent de n-de weekdag van de maand', () => {
    // 7 december 2026 is een maandag; de 1e donderdag van december (3 dec) is al voorbij.
    expect(p('Foto’s cureren elke 1e donderdag').due).toEqual({ date: '2027-01-07', recurrence: { every: 1, unit: 'month', nth: { n: 1, weekday: 4 } } });
    expect(p('Dashboard elke 2e maandag').due).toEqual({ date: '2026-12-14', recurrence: { every: 1, unit: 'month', nth: { n: 2, weekday: 1 } } });
  });
  it('herkent een vaste dag van de maand', () => {
    expect(p('Administratie elke 1e').due).toEqual({ date: '2027-01-01', recurrence: { every: 1, unit: 'month' } });
    expect(p('Potjes verdelen elke 25e').due).toEqual({ date: '2026-12-25', recurrence: { every: 1, unit: 'month' } });
    expect(p('Afsluiten elke 31e', ).due).toEqual({ date: '2026-12-31', recurrence: { every: 1, unit: 'month' } });
  });
  it('herkent afkortingen en "volgende" binnen een herhaling', () => {
    expect(p('Input vragen elke volgende ma').due).toEqual({ date: '2026-12-07', recurrence: { every: 1, unit: 'week', weekdays: [1] } });
    expect(p('Nieuwsbrief elke volgend donderdag').due).toEqual({ date: '2026-12-10', recurrence: { every: 1, unit: 'week', weekdays: [4] } });
    expect(p('Ma bellen').due).toBeNull();
  });
  it('schuift de n-de weekdag door naar de volgende maand', () => {
    const r = { every: 1, unit: 'month' as const, nth: { n: 1, weekday: 4 } };
    expect(nextOccurrence({ date: '2026-12-03', recurrence: r }, '2026-12-03')).toBe('2027-01-07');
    expect(nextOccurrence({ date: '2026-12-03', recurrence: r }, '2027-02-20')).toBe('2027-03-04');
    expect(nextOccurrence({ date: '2026-12-01', recurrence: r }, '2026-11-30')).toBe('2026-12-03');
    expect(describeRecurrence(r)).toBe('Elke 1e donderdag');
    // een 5e maandag bestaat niet altijd: dan de laatste maandag
    expect(nextOccurrence({ date: '2026-11-30', recurrence: { every: 1, unit: 'month', nth: { n: 5, weekday: 1 } } }, '2026-11-30')).toBe('2026-12-28');
  });
});
