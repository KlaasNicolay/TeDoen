import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icons';
import { VERSION } from '../components/Empty';
import { flush, getState, importEntities, replaceAll } from '../lib/store';
import {
  createPairCode, disableSync, enableSync, getSyncKey, joinWithCode, joinWithKey, syncNow, useSyncStatus,
  type SyncError,
} from '../lib/sync';
import { getTheme, setTheme, type Theme } from '../lib/theme';
import type { Entity } from '../lib/types';
import { useUI } from '../lib/ui';

const ERRORS: Record<SyncError, string> = {
  full: 'Op deze server kunnen geen nieuwe sleutels meer worden aangemaakt. Koppel met een code van een apparaat dat al synchroniseert.',
  code: 'Deze code klopt niet of is verlopen. Vraag op het andere apparaat een nieuwe code aan.',
  limited: 'Te veel pogingen. Wacht tien minuten en probeer het opnieuw.',
  key: 'Deze sleutel is niet bekend.',
  network: 'De server is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.',
};

function PairCode() {
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!pair) return;
    const tick = () => {
      const s = Math.max(0, Math.round((pair.expiresAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setPair(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pair]);

  if (pair) {
    return (
      <div className="pair">
        <p>Open TeDoen op je andere apparaat, ga naar Instellingen en vul deze code in:</p>
        <output className="pair-code">
          {pair.code.slice(0, 4)}
          <span>–</span>
          {pair.code.slice(4)}
        </output>
        <p className="muted">
          Nog {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} geldig, eenmalig te gebruiken.
        </p>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        className="btn primary"
        onClick={async () => {
          const result = await createPairCode();
          setFailed(!result);
          setPair(result);
        }}
      >
        Koppel een ander apparaat
      </button>
      {failed && <p className="error">{ERRORS.network}</p>}
    </>
  );
}

function SyncSection() {
  const ui = useUI();
  const sync = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SyncError | null>(null);
  const [code, setCode] = useState('');
  const [showKey, setShowKey] = useState(false);

  const run = async (fn: () => Promise<SyncError | null>, success: string) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    setError(err);
    if (!err) ui.toast(success);
  };

  if (sync.enabled) {
    const key = getSyncKey() ?? '';
    return (
      <section className="card">
        <h2>Synchronisatie</h2>
        <p className={`sync-line ${sync.state}`}>
          <span className="sync-dot" />
          {sync.state === 'syncing' && 'Bezig met synchroniseren…'}
          {sync.state === 'idle' &&
            (sync.lastSync
              ? `Bijgewerkt om ${new Date(sync.lastSync).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`
              : 'Ingeschakeld')}
          {sync.state === 'offline' && `Offline. ${sync.pending} wijziging(en) worden verstuurd zodra je weer verbinding hebt.`}
          {sync.state === 'error' && 'Synchroniseren lukt niet. De sleutel is onbekend of de server is niet bereikbaar.'}
        </p>
        <div className="row">
          <PairCode />
          <button type="button" className="btn" onClick={() => void syncNow()}>
            <Icon name="sync" size={16} />
            Nu synchroniseren
          </button>
        </div>
        <details className="advanced">
          <summary>Sleutel en afmelden</summary>
          <p className="muted">
            Met de sleutel kun je altijd weer bij je gegevens, ook als je alle apparaten kwijt bent. Bewaar hem op een
            veilige plek en deel hem met niemand.
          </p>
          <div className="row">
            <code className="key">{showKey ? key : '•'.repeat(24)}</code>
            <button type="button" className="btn" onClick={() => setShowKey(!showKey)}>
              {showKey ? 'Verberg' : 'Toon'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(key);
                  ui.toast('Sleutel gekopieerd');
                } catch {
                  setShowKey(true);
                }
              }}
            >
              Kopieer
            </button>
          </div>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              disableSync();
              ui.toast('Synchronisatie gestopt op dit apparaat');
            }}
          >
            Stop synchronisatie op dit apparaat
          </button>
          <p className="muted">Je taken blijven op dit apparaat staan.</p>
        </details>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Synchronisatie</h2>
      <p>
        Je taken staan nu alleen op dit apparaat. Zet synchronisatie aan om ze ook op je iPhone of MacBook te zien. Je
        hebt geen account of wachtwoord nodig.
      </p>
      <div className="sync-options">
        <div>
          <h3>Eerste apparaat</h3>
          <button type="button" className="btn primary" disabled={busy} onClick={() => run(enableSync, 'Synchronisatie staat aan')}>
            Zet synchronisatie aan
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = code.trim();
            // Een lange invoer is de volledige sleutel, een korte de koppelcode.
            void run(() => (value.length > 20 ? joinWithKey(value) : joinWithCode(value)), 'Apparaat gekoppeld');
          }}
        >
          <h3>Tweede apparaat</h3>
          <div className="row">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Koppelcode"
              aria-label="Koppelcode of sleutel"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className="btn" disabled={busy || code.trim().length < 8}>
              Koppel
            </button>
          </div>
        </form>
      </div>
      {error && <p className="error">{ERRORS[error]}</p>}
    </section>
  );
}

function DataSection() {
  const ui = useUI();
  const file = useRef<HTMLInputElement>(null);

  const exportData = async () => {
    await flush();
    const entities = Object.values(getState().entities).filter((e) => !e.deleted);
    const blob = new Blob([JSON.stringify({ app: 'tedoen', version: 1, exportedAt: new Date().toISOString(), entities }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tedoen-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const [replace, setReplace] = useState(false);

  const importData = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as { app?: string; entities?: Entity[] };
      const entities = parsed.entities;
      if (parsed.app !== 'tedoen' || !Array.isArray(entities) || entities.some((e) => !e?.id || !e.kind)) {
        throw new Error('format');
      }
      const tasks = entities.filter((e) => e.kind === 'task').length;
      const projects = entities.filter((e) => e.kind === 'project').length;
      if (replace) {
        if (!confirm(`Hiermee vervang je alles in TeDoen door de ${entities.length} items uit dit bestand. Doorgaan?`)) return;
        replaceAll(entities);
        ui.toast('Reservekopie teruggezet');
      } else {
        importEntities(entities);
        ui.toast(`${tasks} taken en ${projects} projecten toegevoegd`);
      }
    } catch {
      ui.toast('Dit bestand is geen TeDoen-bestand');
    }
  };

  return (
    <section className="card">
      <h2>Reservekopie en importeren</h2>
      <p>
        Bewaar al je projecten en taken in één bestand. Een bestand importeren voegt de inhoud toe aan wat je al hebt;
        een reservekopie terugzetten vervangt alles.
      </p>
      <div className="row">
        <button type="button" className="btn" onClick={() => void exportData()}>
          Download reservekopie
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setReplace(false);
            file.current?.click();
          }}
        >
          Importeer bestand
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setReplace(true);
            file.current?.click();
          }}
        >
          Zet reservekopie terug
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importData(f);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
}

export function SettingsView() {
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;

  return (
    <div className="view">
      <header className="view-head">
        <h1>Instellingen</h1>
      </header>

      <SyncSection />

      <section className="card">
        <h2>Weergave</h2>
        <div className="segmented" role="radiogroup" aria-label="Thema">
          {(['system', 'light', 'dark'] as Theme[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={theme === t}
              className={theme === t ? 'active' : ''}
              onClick={() => {
                setTheme(t);
                setThemeState(t);
              }}
            >
              {t === 'system' ? 'Automatisch' : t === 'light' ? 'Licht' : 'Donker'}
            </button>
          ))}
        </div>
      </section>

      {!standalone && (
        <section className="card">
          <h2>Als app installeren</h2>
          <dl className="howto">
            <dt>iPhone</dt>
            <dd>Open deze pagina in Safari, tik op Deel en kies “Zet op beginscherm”.</dd>
            <dt>MacBook</dt>
            <dd>In Safari: Archief → “Voeg toe aan Dock”. In Chrome: klik op het installeer-icoon in de adresbalk.</dd>
          </dl>
        </section>
      )}

      <DataSection />

      <section className="card only-desktop">
        <h2>Sneltoetsen</h2>
        <dl className="keys">
          <dt><kbd>Q</kbd></dt><dd>Taak toevoegen</dd>
          <dt><kbd>/</kbd></dt><dd>Zoeken</dd>
          <dt><kbd>G</kbd> <kbd>V</kbd></dt><dd>Naar Vandaag</dd>
          <dt><kbd>G</kbd> <kbd>I</kbd></dt><dd>Naar Postvak In</dd>
          <dt><kbd>G</kbd> <kbd>B</kbd></dt><dd>Naar Binnenkort</dd>
          <dt><kbd>G</kbd> <kbd>P</kbd></dt><dd>Naar Projecten</dd>
          <dt><kbd>Esc</kbd></dt><dd>Venster sluiten</dd>
        </dl>
      </section>

      <p className="colophon">TeDoen {VERSION} · je gegevens staan op je eigen apparaten en je eigen server.</p>
    </div>
  );
}
