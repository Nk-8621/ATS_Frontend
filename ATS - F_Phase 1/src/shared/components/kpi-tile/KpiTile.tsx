export function KpiTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="card kpi">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
