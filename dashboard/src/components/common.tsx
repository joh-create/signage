import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Inbox, MonitorPlay, type LucideIcon } from 'lucide-react';

/** ELB brand: change the name here to rename the whole product. */
export const BRAND = 'ELB';
export const BRAND_TAGLINE = 'Digital screen advertising';

export function BrandMark({ sub = BRAND_TAGLINE, to = '/', className = '' }: { sub?: string; to?: string; className?: string }) {
  return (
    <Link to={to} className={`brand-mark ${className}`} aria-label={`${BRAND} home`}>
      <span className="brand-logo" aria-hidden><MonitorPlay size={24} strokeWidth={2} /></span>
      <span className="brand-text">
        <span className="brand-name">{BRAND}</span>
        <span className="brand-sub">{sub}</span>
      </span>
    </Link>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="back-link">
      <ArrowLeft size={15} aria-hidden /> {children}
    </Link>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden /> {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: string | null | undefined; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div className="alert alert-error" role="alert">
      <span className="alert-body"><AlertCircle size={17} aria-hidden /> <span>{error}</span></span>
      {onRetry && <button className="btn btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ children, icon: Icon = Inbox, title }: { children?: ReactNode; icon?: LucideIcon; title?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden><Icon size={22} /></span>
      <div>
        {title && <strong className="empty-title">{title}</strong>}
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/**
 * KPI tile. Structure from the 21st chatcn Stat Card: label + icon, a tabular figure, then one quiet
 * line (hint / trend). Tone colours the icon and figure, and the hint text always restates it.
 */
export function Stat({
  label, value, tone, icon: Icon, hint, to, children,
}: {
  label: string; value: ReactNode; tone?: 'ok' | 'bad' | 'warn'; icon?: LucideIcon; hint?: ReactNode; to?: string; children?: ReactNode;
}) {
  const body = (
    <>
      <div className="stat-head">
        <span className="stat-label">{label}</span>
        {Icon && <span className="stat-icon" aria-hidden><Icon size={22} strokeWidth={1.9} /></span>}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
      {children}
    </>
  );
  const cls = `stat ${tone ? `stat-${tone}` : ''}`;
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Card. Optional `icon` renders the tinted icon tile and promotes the title to a section heading. */
export function Card({
  title, subtitle, actions, children, className = '', icon: Icon,
}: { title?: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; icon?: LucideIcon }) {
  const heading = (
    <div className="card-title">
      {title && <h2>{title}</h2>}
      {subtitle && <p className="card-subtitle">{subtitle}</p>}
    </div>
  );
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-header">
          {Icon ? (
            <div className="card-heading">
              <span className="card-icon" aria-hidden><Icon size={22} strokeWidth={1.9} /></span>
              {heading}
            </div>
          ) : heading}
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tiny dependency-free sparkline (21st Stat Card pattern): non-scaling stroke, end dot, soft area. */
export function Sparkline({ values, color = 'var(--primary)', label }: { values: number[]; color?: string; label?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 96 + 2, 30 - ((v - min) / span) * 26] as const);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className="sparkline" viewBox="0 0 100 32" preserveAspectRatio="none" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={`${d}L${lx},32L2,32Z`} fill={color} opacity="0.1" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d={`M${lx},${ly}h0`} stroke={color} strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Shared Recharts tooltip in the ELB style (dark chip, tabular values, every series listed). */
export function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string }[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div style={{ opacity: 0.7, marginBottom: 2 }}>{label}</div>
      {payload.map((p) => (
        <strong key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="swatch" style={{ background: p.color }} aria-hidden />
          {typeof p.value === 'number' ? p.value.toLocaleString() : p.value} {p.name}
        </strong>
      ))}
    </div>
  );
}

/** Shared axis/cursor props so every chart matches. */
export const chartAxis = { tickLine: false, axisLine: false, fontSize: 13 } as const;
export const chartCursor = { fill: 'var(--primary-softer)' };
