import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

/**
 * ELB date picker: a drop-in for <input type="date"> whose calendar follows the design system
 * (the native popup cannot be styled). Values are plain calendar dates, 'YYYY-MM-DD', or ''.
 */
interface Props {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  /** Required fields hide "Clear". */
  required?: boolean;
  placeholder?: string;
  id?: string;
  'aria-label'?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const addDays = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n));
const addMonths = (d: Date, n: number) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d.getUTCDate(), last)));
};
const todayIso = () => {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};
const fmt = (s: string, opts: Intl.DateTimeFormatOptions) => fromIso(s).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });

export function DatePicker({ value, onChange, min, max, required, placeholder = 'Select date', id, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(() => value || clamp(todayIso(), min, max));
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const textId = useId();
  const today = todayIso();

  const inRange = (iso: string) => (!min || iso >= min) && (!max || iso <= max);

  // 6x7 grid for the month that contains the focused day.
  const weeks = useMemo(() => {
    const f = fromIso(focus);
    const first = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 1));
    const start = addDays(first, -first.getUTCDay());
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  }, [focus]);
  const month = fromIso(focus).getUTCMonth();

  const place = () => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const h = popRef.current?.offsetHeight ?? 360;
    const w = popRef.current?.offsetWidth ?? 300;
    const below = r.bottom + 6 + h <= window.innerHeight || r.top < h + 6;
    setPos({
      top: below ? r.bottom + 6 : r.top - h - 6,
      left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)),
    });
  };

  const openPicker = () => {
    setFocus(value || clamp(today, min, max));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const pick = (iso: string) => {
    if (!inRange(iso)) return;
    onChange(iso);
    close();
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const onMove = () => place();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open]);

  // Keep keyboard focus on the active day while navigating.
  useEffect(() => {
    if (open) gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${focus}"]`)?.focus();
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const onGridKey = (e: KeyboardEvent) => {
    const f = fromIso(focus);
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(f, -1),
      ArrowRight: () => addDays(f, 1),
      ArrowUp: () => addDays(f, -7),
      ArrowDown: () => addDays(f, 7),
      PageUp: () => addMonths(f, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(f, e.shiftKey ? 12 : 1),
      Home: () => addDays(f, -f.getUTCDay()),
      End: () => addDays(f, 6 - f.getUTCDay()),
    };
    if (moves[e.key]) {
      e.preventDefault();
      setFocus(toIso(moves[e.key]()));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(focus);
    }
  };

  const onPopKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation(); // don't also close a surrounding modal
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      // Keep Tab inside the calendar while it is open.
      const items = Array.from(popRef.current!.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])'));
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === items.length - 1 ? 0 : i + 1;
      e.preventDefault();
      items[next]?.focus();
    }
  };

  // Clicks on the calendar must not re-activate a wrapping <label>.
  const swallow = (e: MouseEvent) => {
    if (!(e.target as HTMLElement).closest('button')) e.preventDefault();
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`input date-trigger ${open ? 'is-open' : ''} ${value ? '' : 'is-empty'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={textId}
        aria-label={rest['aria-label'] ? `${rest['aria-label']}: ${value ? fmt(value, { dateStyle: 'long' }) : 'not set'}` : undefined}
        onClick={() => (open ? close() : openPicker())}
        onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), openPicker())}
      >
        <span className="date-trigger-text" id={textId}>{value ? fmt(value, { day: 'numeric', month: 'short', year: 'numeric' }) : placeholder}</span>
        <CalendarDays size={17} aria-hidden className="date-trigger-icon" />
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            className="datepicker"
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            onKeyDown={onPopKey}
            onClick={swallow}
          >
            <div className="dp-head">
              <button type="button" className="icon-btn" onClick={() => setFocus(toIso(addMonths(fromIso(focus), -1)))} aria-label="Previous month">
                <ChevronLeft size={18} />
              </button>
              <div className="dp-title" id={titleId} aria-live="polite">{fmt(focus, { month: 'long', year: 'numeric' })}</div>
              <button type="button" className="icon-btn" onClick={() => setFocus(toIso(addMonths(fromIso(focus), 1)))} aria-label="Next month">
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="dp-grid" role="grid" aria-labelledby={titleId} ref={gridRef} onKeyDown={onGridKey}>
              <div className="dp-row" role="row">
                {WEEKDAYS.map((d) => (
                  <span key={d} className="dp-dow" role="columnheader">{d}</span>
                ))}
              </div>
              {weeks.map((week, wi) => (
                <div className="dp-row" role="row" key={wi}>
                  {week.map((day) => {
                    const iso = toIso(day);
                    const disabled = !inRange(iso);
                    return (
                      <span role="gridcell" key={iso} aria-selected={iso === value}>
                        <button
                          type="button"
                          data-iso={iso}
                          tabIndex={iso === focus ? 0 : -1}
                          disabled={disabled}
                          className={[
                            'dp-day',
                            day.getUTCMonth() !== month && 'is-outside',
                            iso === value && 'is-selected',
                            iso === today && 'is-today',
                          ].filter(Boolean).join(' ')}
                          aria-current={iso === today ? 'date' : undefined}
                          aria-label={fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                          onClick={() => pick(iso)}
                        >
                          {day.getUTCDate()}
                        </button>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="dp-foot">
              {!required && value ? (
                <Button size="sm" variant="ghost" onClick={() => { onChange(''); close(); }}>Clear</Button>
              ) : <span />}
              <Button size="sm" variant="secondary" disabled={!inRange(today)} onClick={() => pick(today)}>Today</Button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function clamp(iso: string, min?: string, max?: string) {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}
