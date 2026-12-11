export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

/** Underlined tabs under a page title (pivots). */
export function Tabs<K extends string>({ items, value, onChange, label }: { items: TabItem<K>[]; value: K; onChange: (key: K) => void; label: string }) {
  return (
    <div className="pivots" role="tablist" aria-label={label}>
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={t.key === value} className={`pv${t.key === value ? ' on' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}
          {t.count !== undefined && <span className="ct">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
