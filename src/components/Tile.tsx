import type { ReactNode } from 'react';

/**
 * De tegels van TeDoen: Delfts-blauwe illustraties, met de hand getekend in SVG.
 * Lijnen zijn 'geschilderd' (ronde uiteinden), vlakken krijgen een dunne wassing.
 */

export type Motif = 'molen' | 'tulp' | 'schip' | 'fiets' | 'gracht' | 'vink';

/** Hoekornament, getekend voor de hoek linksboven van een vlak van 120 × 120. */
function Corner({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <path d="M8 33C21 31 31 21 33 8" />
      <path className="wash" d="M9 9c9 1.5 13.5 6.5 13.5 13.5C15.5 22 10.5 18 9 9Z" />
      <circle className="ink" cx="25" cy="9.5" r="1.7" />
      <circle className="ink" cx="9.5" cy="25" r="1.7" />
    </g>
  );
}

/** De vier hoekornamenten van een tegel. */
export function Corners() {
  return (
    <svg className="tile-art" viewBox="0 0 120 120" aria-hidden="true">
      <Corner />
      <Corner transform="translate(120 0) scale(-1 1)" />
      <Corner transform="translate(0 120) scale(1 -1)" />
      <Corner transform="translate(120 120) scale(-1 -1)" />
    </svg>
  );
}

/** Dezelfde hoeken voor een kaart die niet vierkant hoeft te zijn: elke hoek is een los ornament. */
export function CardCorners() {
  return (
    <>
      {['tl', 'tr', 'bl', 'br'].map((k) => (
        <svg key={k} className={`tile-art corner ${k}`} viewBox="0 0 36 36" aria-hidden="true">
          <Corner />
        </svg>
      ))}
    </>
  );
}

const MOTIFS: Record<Motif, ReactNode> = {
  molen: (
    <>
      {/* wieken */}
      {[28, 118, 208, 298].map((a) => (
        <g key={a} transform={`rotate(${a} 60 50)`}>
          <path d="M60 50V19" />
          <path className="wash" d="M60 22h7.5v21H60" />
          <path d="M60 29h7.5M60 36h7.5" />
        </g>
      ))}
      {/* romp */}
      <path className="wash" d="M52.5 54h15l5 42h-25z" />
      <path className="ink" d="M52 54q8-9 16 0z" />
      <path d="M48 76h24" />
      <path d="M56.5 96v-8a3.5 3.5 0 0 1 7 0v8" />
      <path d="M58.5 63.5h3v4.5h-3z" />
      <circle className="ink" cx="60" cy="50" r="2.2" />
      {/* land en lucht */}
      <path d="M24 96h72M30 96q1.5-5 3 0M84 96q1.5-5 3 0M90 96q1-3.5 2 0" />
      <path d="M24 37q3-3 5 0q2-3 5 0M86 30q3-3 5 0q2-3 5 0" />
    </>
  ),
  tulp: (
    <>
      <path d="M60 99C60 86 59.5 77 60 64" />
      <path className="wash" d="M60 96C50 92 43.5 82 41.5 67C52 72.5 58.5 83 60 96Z" />
      <path className="wash" d="M60 98C69 93.5 77 85 80 72C70 76.5 63 85.5 60 98Z" />
      <path
        className="wash"
        d="M47 41C46 56 52.5 64.5 60 64.5S74 56 73 41C69.5 46 66.5 47.5 64 46L60 34L56 46C53.5 47.5 50.5 46 47 41Z"
      />
      <path d="M60 34C55.5 44 55.5 55 60 64.5M60 34C64.5 44 64.5 55 60 64.5" />
      <path d="M38 99h44" />
      <circle className="ink" cx="31" cy="46" r="1.5" />
      <circle className="ink" cx="88" cy="52" r="1.5" />
      <circle className="ink" cx="84" cy="32" r="1.5" />
      <circle className="ink" cx="36" cy="28" r="1.5" />
    </>
  ),
  schip: (
    <>
      <path d="M58 77V24" />
      <path className="wash" d="M61 29C76 41 81 56 81 71H61Z" />
      <path d="M55 33L37 71H55Z" />
      <path className="ink" d="M58 24l9 3-9 3.5z" />
      <path className="wash" d="M27 76C36 80 84 80 95 76C93 86 87 91 80 91H42C35 91 29 86 27 76Z" />
      <path d="M22 98q5-5 10 0t10 0t10 0t10 0t10 0t10 0t10 0t6-2" />
      <path d="M30 105q5-5 10 0t10 0t10 0t10 0t10 0t10 0" />
      <path d="M82 36q3-3 5 0q2-3 5 0M24 44q3-3 5 0q2-3 5 0" />
    </>
  ),
  fiets: (
    <>
      <circle className="wash" cx="38" cy="78" r="15.5" />
      <circle className="wash" cx="83" cy="78" r="15.5" />
      <circle className="ink" cx="38" cy="78" r="2" />
      <circle className="ink" cx="83" cy="78" r="2" />
      <path d="M38 78H59L76 57H51.5L59 78M51.5 57L49.5 51M38 78L51.5 57M76 57L83 78M76 57L74 47" />
      <path d="M44 51h11M66 45.5C68 44 71 44 74 47" />
      <circle className="ink" cx="59" cy="78" r="2.5" />
      <path d="M18 98h84" />
      <path d="M88 32q3-3 5 0q2-3 5 0M22 38q3-3 5 0q2-3 5 0" />
    </>
  ),
  gracht: (
    <>
      <path className="wash" d="M25 90V56h4.5v-5.5H34V45h7v5.5h4.5V56H50v34Z" />
      <path d="M50 90V49C54 49 54.5 43 56.5 38h9C67.5 43 68 49 72 49V90" />
      <path className="wash" d="M72 90V58L83.5 43L95 58V90Z" />
      <path d="M20 90H100" />
      {/* ramen en deuren */}
      <path d="M31 62h4v6h-4zM40 62h4v6h-4zM31 74h4v6h-4zM56 54h4v7h-4zM62 54h4v7h-4zM56 67h4v7h-4zM62 67h4v7h-4zM78 62h4v6h-4zM86 62h4v6h-4zM78 74h4v6h-4z" />
      <path d="M40 90V79a2.5 2.5 0 0 1 5 0V90M58.5 90V81h5V90M86 90V77a2.5 2.5 0 0 1 5 0V90" />
      <circle className="ink" cx="83.5" cy="52" r="1.6" />
      <circle className="ink" cx="61" cy="45" r="1.6" />
      <path d="M22 98q5-5 10 0t10 0t10 0t10 0t10 0t10 0t10 0t6-2" />
      <path d="M30 105q5-5 10 0t10 0t10 0t10 0t10 0t10 0" />
    </>
  ),
  vink: <path className="brush" d="M39 62L54 77L83 43" />,
};

/** Een tegel met een illustratie. */
export function Tile({ motif, size = 132, tilt = -2.5 }: { motif: Motif; size?: number; tilt?: number }) {
  return (
    <div className="tile" style={{ width: size, height: size, transform: `rotate(${tilt}deg)` }} aria-hidden="true">
      <svg className="tile-art" viewBox="0 0 120 120">
        <Corner />
        <Corner transform="translate(120 0) scale(-1 1)" />
        <Corner transform="translate(0 120) scale(1 -1)" />
        <Corner transform="translate(120 120) scale(-1 -1)" />
        {MOTIFS[motif]}
      </svg>
    </div>
  );
}

/** Een tegeltje met een spreuk. */
export function Tegeltje({ children, size, tilt = 1.5 }: { children: string; size?: number; tilt?: number }) {
  return (
    <figure className="tile saying" style={{ width: size, transform: `rotate(${tilt}deg)` }}>
      <Corners />
      <blockquote>{children}</blockquote>
    </figure>
  );
}

/** Lege staat: tegel naast een titel en een regel tekst. */
export function EmptyTile({
  motif, title, children, action,
}: { motif: Motif; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Tile motif={motif} />
      <div className="empty-text">
        <p className="empty-title">{title}</p>
        {children && <p>{children}</p>}
        {action}
      </div>
    </div>
  );
}
