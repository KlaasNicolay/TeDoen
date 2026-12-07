import { Tegeltje, Tile, type Motif } from '../components/Tile';
import { SPREUKEN } from '../lib/spreuken';
import { COLORS } from '../lib/types';

const HOOFDKLEUREN: { name: string; value: string; note: string }[] = [
  { name: 'Kobalt', value: 'var(--accent)', note: 'Lijnen, tegels, alles wat je kunt aanklikken' },
  { name: 'Glazuurwit', value: 'var(--tile)', note: 'Het vlak waar alles op staat' },
  { name: 'Oranje', value: 'var(--cta)', note: 'Eén ding per scherm: de knop om iets te doen' },
  { name: 'Inkt', value: 'var(--ink)', note: 'Tekst, donkerblauw in plaats van zwart' },
];

const TEGELS: { motif: Motif; name: string; where: string }[] = [
  { motif: 'vink', name: 'Het vinkje', where: 'Beeldmerk' },
  { motif: 'schip', name: 'Het schip', where: 'Een lege dag' },
  { motif: 'tulp', name: 'De tulp', where: 'Leeg postvak' },
  { motif: 'gracht', name: 'De gracht', where: 'Nog geen projecten' },
  { motif: 'fiets', name: 'De fiets', where: 'Niets gevonden' },
  { motif: 'molen', name: 'De molen', where: 'Voor als het waait' },
];

export function HuisstijlView() {
  return (
    <div className="view wide huisstijl">
      <header className="view-head">
        <p className="overline">De huisstijl van TeDoen</p>
        <h1>Tegeltjeswijsheid</h1>
        <p className="view-sub">
          Een takenlijst hoeft niet kil te zijn. TeDoen leent zijn karakter van het Delfts-blauwe tegeltje aan de
          keukenmuur: met de hand geschilderd, nuchter, en met een spreuk voor wie even stilstaat.
        </p>
      </header>

      <section className="brand-block">
        <h2>Kleur</h2>
        <div className="brand-colors">
          {HOOFDKLEUREN.map((c) => (
            <div key={c.name} className="brand-color">
              <span style={{ background: c.value }} />
              <strong>{c.name}</strong>
              <small>{c.note}</small>
            </div>
          ))}
        </div>
        <p className="brand-note">Projecten krijgen hun eigen kleur uit een Hollands palet:</p>
        <div className="brand-palette">
          {COLORS.map((c) => (
            <span key={c.id} style={{ background: c.hex }} title={c.name}>
              {c.name}
            </span>
          ))}
        </div>
      </section>

      <section className="brand-block">
        <h2>Letters</h2>
        <p className="brand-display">Een goed begin is het halve werk</p>
        <p className="brand-note">
          Koppen en spreuken in Fraunces, zacht en een tikje eigenwijs. Al het andere in Instrument Sans: rustig, goed
          leesbaar, ook als de lijst lang is.
        </p>
      </section>

      <section className="brand-block">
        <h2>Tegels</h2>
        <div className="brand-tiles">
          {TEGELS.map((t, i) => (
            <figure key={t.motif}>
              <Tile motif={t.motif} size={128} tilt={i % 2 ? 2 : -2} />
              <figcaption>
                <strong>{t.name}</strong>
                <small>{t.where}</small>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="brand-block">
        <h2>Spreuken</h2>
        <p className="brand-note">
          Elke dag hangt er een ander tegeltje. Wie alles af heeft, krijgt er een voor bij de koffie.
        </p>
        <div className="brand-tiles">
          {[SPREUKEN[0], SPREUKEN[2], SPREUKEN[1], SPREUKEN[13]].map((s, i) => (
            <Tegeltje key={s} size={170} tilt={i % 2 ? -1.5 : 1.5}>
              {s}
            </Tegeltje>
          ))}
        </div>
      </section>

      <section className="brand-block">
        <h2>Toon</h2>
        <dl className="brand-tone">
          <dt>Nuchter</dt>
          <dd>“Taak verwijderd.” Geen uitroeptekens, geen confetti.</dd>
          <dt>Warm</dt>
          <dd>“Goedemorgen.” “Mooi werk. De rest van de dag is van jou.”</dd>
          <dt>Kort</dt>
          <dd>“Hup, afgevinkt.” Eén zin is genoeg.</dd>
        </dl>
      </section>
    </div>
  );
}
