import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { ProgressBar } from '../../shared/components/progress-bar/ProgressBar';
import { useToast } from '../../shared/components/toast/Toast';
import type { RecruiterKpi } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorText } from '../interviews/interviewUi';

/*
  Recruiter KPIs: monthly target (set by the HR Manager) against the month's actuals.
  Actuals: profiles added, shortlisted, interviews held (all scorecards in), offers made, joined.
*/

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const pct = (actual: number, target: number | null) => (target ? Math.round((actual / target) * 100) : null);

export default function KpisPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth());
  const [rows, setRows] = useState<RecruiterKpi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await insightsService.kpis(month));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const key = (r: number, k: string) => `${r}|${k}`;
  const startEdit = () => {
    setDraft(Object.fromEntries(rows.flatMap((r) => r.kpis.map((k) => [key(r.recruiterUserId, k.kpiCode), k.target === null ? '' : String(k.target)]))));
    setEditing(true);
  };
  const save = async () => {
    const targets = Object.entries(draft).map(([k, v]) => {
      const [r, code] = k.split('|');
      return { recruiterUserId: Number(r), kpiCode: code, targetValue: v.trim() === '' ? null : Number(v) };
    });
    if (targets.some((t) => t.targetValue !== null && (Number.isNaN(t.targetValue) || t.targetValue < 0 || t.targetValue > 9999))) {
      toast('Targets must be numbers from 0 to 9999.', 'error');
      return;
    }
    if (targets.some((t) => t.kpiCode === 'CONNECT_RATE' && t.targetValue !== null && t.targetValue > 100)) {
      toast('Connect rate must be 0 to 100 (%).', 'error');
      return;
    }
    setBusy(true);
    try {
      await insightsService.saveKpiTargets(targets);
      toast('KPI targets saved');
      setEditing(false);
      await load();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const names = rows[0]?.kpis.map((k) => [k.kpiCode, k.name] as const) ?? [];

  return (
    <div className="page">
      <PageHeader
        title={isHr ? 'Recruiter KPIs' : 'My KPIs'}
        crumbs={[{ label: 'Insights' }, { label: 'KPIs' }]}
        subtitle="Monthly target against actual"
        actions={
          <>
            {isHr &&
              (editing ? (
                <>
                  <button type="button" className="btn o" disabled={busy} onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                  <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
                    <Icon name="check" size={15} />
                    {busy ? 'Saving…' : 'Save targets'}
                  </button>
                </>
              ) : (
                <button type="button" className="btn" onClick={startEdit} disabled={!rows.length}>
                  <Icon name="target" size={15} />
                  Set targets
                </button>
              ))}
          </>
        }
      />
      <div className="cbar">
        <span className="mu" style={{ paddingLeft: 6 }}>
          <Icon name="calendar" size={15} />
        </span>
        <label className="mu" htmlFor="kpi-month" style={{ marginLeft: 6 }}>
          Month
        </label>
        <input id="kpi-month" className="fsel" type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      </div>
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {loading ? (
          <Loading />
        ) : !rows.length ? (
          <section className="sec">
            <div className="empty">
              <b>No KPIs to show</b>KPIs appear for active recruiters.
            </div>
          </section>
        ) : (
          <section className="sec">
            <div className="sc">
              <table className="dg">
                <thead>
                  <tr>
                    <th>Recruiter</th>
                    {names.map(([code, name]) => (
                      <th key={code}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.recruiterUserId} className="r">
                      <td>
                        <span className="person">
                          <Avatar name={r.recruiterName} />
                          {r.recruiterName}
                        </span>
                      </td>
                      {r.kpis.map((k) => {
                        const p = pct(k.actual, k.target);
                        return (
                          <td key={k.kpiCode} style={{ minWidth: 150 }}>
                            {editing ? (
                              <div className="icon-text">
                                <b className="num">{k.actual}</b>
                                <span className="mu">/</span>
                                <input
                                  className="inp"
                                  style={{ width: 80 }}
                                  inputMode="decimal"
                                  aria-label={`${r.recruiterName} ${k.name} target`}
                                  placeholder="No target"
                                  value={draft[key(r.recruiterUserId, k.kpiCode)] ?? ''}
                                  onChange={(e) => setDraft((d) => ({ ...d, [key(r.recruiterUserId, k.kpiCode)]: e.target.value }))}
                                />
                              </div>
                            ) : (
                              <>
                                <div className="num" style={{ textAlign: 'left' }}>
                                  <b>
                                    {k.actual}
                                    {k.kpiCode === 'CONNECT_RATE' ? '%' : ''}
                                  </b>
                                  <span className="mu">
                                    {' '}
                                    / {k.target ?? '–'}
                                    {k.kpiCode === 'CONNECT_RATE' && k.target !== null ? '%' : ''}
                                  </span>
                                  {p !== null && <span className={p >= 100 ? 'ok' : 'mu'}> · {p}%</span>}
                                </div>
                                <ProgressBar percent={p ?? 0} label={`${k.name}: ${p ?? 0}% of target`} />
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="h-note">
              Calls made and connect rate come from call-status changes in the month; shortlisted, selected and joined count candidates who reached
              that status in the month; interviews scheduled counts interviews set up in the month.
              {isHr ? ' A blank target means no target.' : ''}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
