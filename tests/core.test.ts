import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error de interface is gewone JavaScript zonder typen
import { Repeat, parseQuick } from '../src/ui/core.js';

// Maandag 7 december 2026, 10:00 lokale tijd
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe('herhaling', () => {
  it('rekent de volgende keer uit, altijd na vandaag', () => {
    expect(Repeat.next('2026-12-07', 'elke dag')).toEqual({ due: '2026-12-08', time: null });
    expect(Repeat.next('2026-12-01', 'elke dag')).toEqual({ due: '2026-12-08', time: null });
    expect(Repeat.next('2026-12-07', 'elke maandag').due).toBe('2026-12-14');
    expect(Repeat.next('2026-12-11', 'elke werkdag').due).toBe('2026-12-14');
    expect(Repeat.next('2026-12-07', 'elke 2 weken').due).toBe('2026-12-21');
    expect(Repeat.next('2026-12-25', 'elke maand').due).toBe('2027-01-25');
    expect(Repeat.next('2026-12-01', 'elke 3 maanden').due).toBe('2027-03-01');
    expect(Repeat.next('2026-12-05', 'elk jaar').due).toBe('2027-12-05');
    expect(Repeat.next('2026-12-01', 'elke 15e').due).toBe('2026-12-15');
    expect(Repeat.next('2026-12-05', 'elke 1e zaterdag').due).toBe('2027-01-02');
    expect(Repeat.next('2026-12-07', 'laatste dag').due).toBe('2026-12-31');
    expect(Repeat.next('2026-12-07', 'elke dag om 06:15')).toEqual({ due: '2026-12-08', time: '06:15' });
  });
  it('begrijpt zinnen die uit Todoist in Notion zijn beland', () => {
    expect(Repeat.next('2026-12-07', 'elke volgende ma').due).toBe('2026-12-14');
    expect(Repeat.next('2026-12-07', 'elke volgend donderdag').due).toBe('2026-12-10');
    expect(Repeat.next('2026-12-07', 'Elke vr om 9:00')).toEqual({ due: '2026-12-11', time: '09:00' });
    expect(Repeat.next('2026-12-05', 'elke 1e za').due).toBe('2027-01-02');
    expect(Repeat.valid('elke mar')).toBe(false);
  });
  it('herkent wat geen herhaling is', () => {
    expect(Repeat.valid('elke maandag')).toBe(true);
    expect(Repeat.valid('')).toBe(true);
    expect(Repeat.valid('af en toe')).toBe(false);
    expect(Repeat.next('2026-12-07', 'elke maandag en donderdag')).toBeNull();
  });
});

describe('snel typen', () => {
  const ctx = { labels: ['ERRANDS'], projects: [{ id: 'w', name: 'Werk' }], baseline: '' };
  it('haalt datum, prioriteit, project en label uit de naam', () => {
    const p = parseQuick('Offerte nabellen morgen p1 #werk @errands', ctx);
    expect(p).toMatchObject({ title: 'Offerte nabellen', due: '2026-12-08', prio: 1, project: 'w', labels: ['ERRANDS'] });
  });
  it('herkent datums en herhalingen', () => {
    expect(parseQuick('Bellen vrijdag', ctx).due).toBe('2026-12-11');
    expect(parseQuick('Aangifte 1 maart', ctx).due).toBe('2027-03-01');
    expect(parseQuick('Tandarts 15-1', ctx).due).toBe('2027-01-15');
    expect(parseQuick('Vuilnis elke donderdag', ctx)).toMatchObject({ title: 'Vuilnis', rep: 'elke donderdag', due: '2026-12-10' });
    expect(parseQuick('Overleg morgen om 9:30', ctx)).toMatchObject({ due: '2026-12-08', time: '09:30' });
  });
  it('maakt van @wachten op een naam', () => {
    expect(parseQuick('@wachten op Jan mail sturen', ctx)).toMatchObject({ title: 'Wachten op Jan: mail sturen', labels: ['Wachten op'] });
  });
  it('laat bij een bestaande taak woorden met rust die er al stonden', () => {
    expect(parseQuick('Morgen bellen', { ...ctx, baseline: 'Morgen bellen' }).due).toBeUndefined();
  });
});
