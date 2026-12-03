import type { ReactNode } from 'react';

export function KpiTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="card kpi">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <i style={{ width: `${clamped}%` }} />
    </div>
  );
}

type BannerKind = 'success' | 'error' | 'info';

export function Banner({ kind, children, onClose }: { kind: BannerKind; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`banner banner-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && (
        <button type="button" className="banner-close" aria-label="Dismiss" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children && <p className="mu">{children}</p>}
    </div>
  );
}

export function Loading({ text = 'Loading…' }: { text?: string }) {
  return <p className="mu" aria-live="polite">{text}</p>;
}
