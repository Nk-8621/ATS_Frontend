import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../shared/models/api-error';
import { dashboardService } from '../../shared/services/api/dashboard.service';
import type { FunnelRow, RecruiterDashboard } from '../../shared/models/common';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { KpiTile } from '../../shared/components/kpi-tile/KpiTile';
import { Loading } from '../../shared/components/loading/Loading';
import { ProgressBar } from '../../shared/components/progress-bar/ProgressBar';

/*
  Recruiter Dashboard - UI only. Data comes from GET /api/dashboard/recruiter (Sameer, T24).
  Until that API exists the page shows zeros and an empty funnel.
*/

const FUNNEL_COLUMNS: { key: keyof FunnelRow; label: string }[] = [
  { key: 'profiles', label: 'Profiles' },
  { key: 'screened', label: 'Screening' },
  { key: 'called', label: 'Calling' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'selected', label: 'Selected' },
  { key: 'offered', label: 'Offered' },
  { key: 'onboarded', label: 'Onboarded' },
  { key: 'rejected', label: 'Rejected' },
];

const filledPercent = (onboarded: number, openings: number) =>
  openings > 0 ? Math.round((onboarded / openings) * 100) : 0;

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function RecruiterDashboardPage() {
  const [data, setData] = useState<RecruiterDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ text: string; notReady: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await dashboardService.getRecruiterDashboard());
    } catch (e) {
      const notReady = e instanceof ApiError && (e.status === 404 || e.status === 0);
      setError({
        text: notReady
          ? 'Dashboard data is not available yet. The dashboard service may not be running.'
          : e instanceof Error
            ? e.message
            : 'Could not load the dashboard.',
        notReady,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading)
    return (
      <>
        <PageHeader title="Dashboard" />
        <Loading text="Loading dashboard…" />
      </>
    );

  if (error || !data) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Banner kind={error?.notReady ? 'info' : 'error'}>
          {error?.text ?? 'Could not load the dashboard.'}{' '}
          <button type="button" className="link" onClick={() => void load()}>
            Try again
          </button>
        </Banner>
      </>
    );
  }

  const { kpis, funnel, dailyCallTarget } = data;
  const callPercent = dailyCallTarget > 0 ? Math.round((kpis.callsToday / dailyCallTarget) * 100) : 0;

  const totals = funnel.reduce(
    (acc, r) => {
      acc.openings += r.openings;
      FUNNEL_COLUMNS.forEach((c) => {
        acc[c.key] = (acc[c.key] as number) + (r[c.key] as number);
      });
      return acc;
    },
    { openings: 0, profiles: 0, screened: 0, called: 0, scheduled: 0, selected: 0, offered: 0, onboarded: 0, rejected: 0 } as Record<string, number>,
  );

  return (
    <>
      <PageHeader title="Dashboard" subtitle={<>As of {formatDate(data.asOfDate)} · showing your requisitions only</>} />

      <div className="grid">
        <KpiTile label="Open requisitions" value={kpis.openRequisitions} />
        <KpiTile label="Profiles" value={kpis.profiles} />
        <KpiTile label="Calls today" value={kpis.callsToday} />
        <KpiTile label="Connected" value={kpis.connected} />
        <KpiTile label="Shortlisted" value={kpis.shortlisted} />
        <KpiTile label="Interviews" value={kpis.interviews} />
        <KpiTile label="Selected" value={kpis.selected} />
        <KpiTile label="Offered" value={kpis.offered} />
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Today’s calling status</h2>
        </div>
        <div className="row">
          <span>
            {kpis.callsToday} of {dailyCallTarget} calls
          </span>
          <span className="mu">({callPercent}%)</span>
        </div>
        <ProgressBar percent={callPercent} label="Calls made today against the daily target" />
      </section>

      <section className="card sc">
        <div className="card-head">
          <h2>Requisition status: screening to onboarding</h2>
        </div>
        {funnel.length === 0 ? (
          <EmptyState title="No requisition data yet">
            Requisitions assigned to you will appear here with their candidate counts.
          </EmptyState>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Requisition</th>
                  <th className="num">Openings</th>
                  {FUNNEL_COLUMNS.map((c) => (
                    <th key={c.key} className="num">
                      {c.label}
                    </th>
                  ))}
                  <th className="num">Filled %</th>
                </tr>
              </thead>
              <tbody>
                {funnel.map((r) => (
                  <tr key={r.requisitionId}>
                    <td>
                      {r.reqCode} · {r.title}
                    </td>
                    <td className="num">{r.openings}</td>
                    {FUNNEL_COLUMNS.map((c) => (
                      <td key={c.key} className="num">
                        {r[c.key]}
                      </td>
                    ))}
                    <td className="num">{filledPercent(r.onboarded, r.openings)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total</th>
                  <th className="num">{totals.openings}</th>
                  {FUNNEL_COLUMNS.map((c) => (
                    <th key={c.key} className="num">
                      {totals[c.key]}
                    </th>
                  ))}
                  <th className="num">{filledPercent(totals.onboarded, totals.openings)}%</th>
                </tr>
              </tfoot>
            </table>
            <p className="mu card-note">
              Counts show how many candidates reached each stage. Filled % = onboarded against openings.
            </p>
          </>
        )}
      </section>
    </>
  );
}
