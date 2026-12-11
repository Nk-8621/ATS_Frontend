/** Small number card (Dashboard KPIs, pipeline stage counts, status tracker counts). Optional tone colours the top edge. */
export function KpiTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: 'ok' | 'er' | 'ac' | 'in' | 'mu';
}) {
  return (
    <div className={`card kpi${tone ? ` kpi-${tone}` : ''}${value === 0 ? ' kpi-zero' : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
