import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  /** De knop die de popover opent. */
  trigger: (props: { onClick: (e: React.MouseEvent) => void; 'aria-expanded': boolean }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'end';
  title?: string;
}

/** Zwevend paneel bij een knop; op een smal scherm een blad vanaf de onderkant. */
export function Popover({ trigger, children, align = 'start', title }: Props) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      {trigger({
        onClick: (e) => {
          e.stopPropagation();
          setAnchor(anchor ? null : e.currentTarget.getBoundingClientRect());
        },
        'aria-expanded': !!anchor,
      })}
      {anchor && (
        <Panel anchor={anchor} align={align} title={title} onClose={close}>
          {children(close)}
        </Panel>
      )}
    </>
  );
}

function Panel({
  anchor, align, title, onClose, children,
}: { anchor: DOMRect; align: 'start' | 'end'; title?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const sheet = window.matchMedia('(max-width: 640px)').matches;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || sheet) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 8;
    let left = align === 'end' ? anchor.right - width : anchor.left;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    let top = anchor.bottom + 6;
    if (top + height > window.innerHeight - margin) {
      const above = anchor.top - height - 6;
      top = above >= margin ? above : Math.max(margin, window.innerHeight - height - margin);
    }
    setPos({ left, top });
  }, [anchor, align, sheet]);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return createPortal(
    <div
      className={sheet ? 'pop-layer sheet' : 'pop-layer'}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={ref}
        className="pop"
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        style={sheet ? undefined : { left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        {sheet && title && <div className="pop-title">{title}</div>}
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function MenuItem({
  icon, children, onClick, danger, selected,
}: { icon?: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean; selected?: boolean }) {
  return (
    <button type="button" className={`menu-item${danger ? ' danger' : ''}${selected ? ' selected' : ''}`} onClick={onClick}>
      {icon && <span className="menu-icon">{icon}</span>}
      <span className="menu-label">{children}</span>
    </button>
  );
}
