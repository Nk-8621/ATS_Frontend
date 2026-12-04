import type { ReactNode } from 'react';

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
