import type { ReactNode } from 'react';

export const VERSION = '2.2';

/** Het beeldmerk: een afgevinkt rondje. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="var(--ink)" />
      <path
        d="m7 12.4 3.4 3.4L17 8.6"
        fill="none"
        stroke="var(--paper)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Lege staat: een leeg rondje (niets te doen) of een gevuld rondje (alles gedaan), met een regel tekst. */
export function Empty({
  title, children, action, done,
}: { title: string; children?: ReactNode; action?: ReactNode; done?: boolean }) {
  return (
    <div className="empty">
      <span className={`empty-mark${done ? ' done' : ''}`} aria-hidden="true">
        {done && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5.5 12.5 4.5 4.5 8.5-10" />
          </svg>
        )}
      </span>
      <p className="empty-title">{title}</p>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
