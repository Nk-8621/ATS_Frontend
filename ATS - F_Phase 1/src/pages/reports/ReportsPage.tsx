import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { todayIso } from '../../shared/helpers/dates';
import type { UserSummary } from '../../shared/models/common';
import type { CountItem, Report } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorText } from '../interviews/interviewUi';

/* Reports: profiles added in a period and how far they got, by source, requisition, interview round and recruiter. */

const rate = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–');

export function FunnelBars({ funnel }: { funnel: CountItem[] }) {
  const max = Math.max(1, ...funnel.map((f) => f.count));
  return (
    <div>
      {funnel.map((f, i) => (
        <div key={f.label} className="lrow" style={{ gridTemplateColumns: '110px minmax(0,1fr) 48px 48px' }}>
          <span>{f.label}</span>
          <div className="lb">
            <i style={{ width: `${(f.count / max) * 100}%` }} />
          </div>
          <b className="num" style={{ textAlign: 'right' }}>
            {f.count}
          </b>
          <span className="mu num" style={{ textAlign: 'right' }}>
            {i === 0 ? '' : rate(f.count, funnel[0].count)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const [from, setFrom] = useState(todayIso(-29));
  const [to, setTo] = useState(todayIso());
  const [recruiter, setRecruiter] = useState('');
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await insightsService.report({ from, to, recruiterUserId: recruiter ? Number(recruiter) : undefined }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [from, to, recruiter]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  // Reports are for the HR Manager only; a recruiter opening the address directly goes to the dashboard.
  if (user && !isHr) return <Navigate to="/dashboard" replace />;

  return (
    <div className="page">
      <PageHeader
        title="Reports"
        crumbs={[{ label: 'Insights' }, { label: 'Reports' }]}
        subtitle="Profiles added in the period and how far they got"
        actions={
          <PlannedButton icon="download" variant="btn">
            Export
          </PlannedButton>
        }
      />
      <div className="cbar">
        <span className="mu" style={{ paddingLeft: 6 }}>
          <Icon name="calendar" size={15} />
        </span>
        <label className="mu" htmlFor="rp-from" style={{ marginLeft: 6 }}>
          From
        </label>
        <input id="rp-from" className="fsel" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <label className="mu" htmlFor="rp-to" style={{ marginLeft: 6 }}>
          To
        </label>
        <input id="rp-to" className="fsel" type="date" value={to} min={from} max={todayIso()} onChange={(e) => e.target.value && setTo(e.target.value)} />
        {isHr && (
          <select className="fsel" aria-label="Recruiter" value={recruiter} onChange={(e) => setRecruiter(e.target.value)}>
            <option value="">All recruiters</option>
            {recruiters.map((r) => (
              <option key={r.userId} value={r.userId}>
                {r.fullName}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {loading || !data ? (
          !error && <Loading />
        ) : (
          <>
            <div className="stack16" style={{ marginBottom: 16 }}>
              <section className="sec">
                <div className="sec-h">
                  <h3>Hiring funnel</h3>
                  <span className="mu" style={{ marginLeft: 4 }}>
                    profiles added in the period
                  </span>
                </div>
                <div className="sec-b">{data.funnel.length ? <FunnelBars funnel={data.funnel} /> : <div className="empty">No data.</div>}</div>
              </section>
              <section className="sec">
                <div className="sec-h">
                  <h3>Interview rounds</h3>
                  <span className="mu" style={{ marginLeft: 4 }}>
                    held in the period
                  </span>
                </div>
                <div className="sc">
                  <table className="dg">
                    <thead>
                      <tr>
                        <th>Round</th>
                        <th className="rt">Scheduled</th>
                        <th className="rt">Completed</th>
                        <th className="rt">Cancelled</th>
                        <th className="rt">No-show</th>
                        <th className="rt">Selected</th>
                        <th className="rt">Rejected</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.interviews.map((r) => (
                        <tr key={r.roundName} className="r">
                          <td>{r.roundName}</td>
                          <td className="rt num">{r.scheduled}</td>
                          <td className="rt num">{r.completed}</td>
                          <td className="rt num">{r.cancelled}</td>
                          <td className="rt num">{r.noShow}</td>
                          <td className="rt num">{r.selected}</td>
                          <td className="rt num">{r.rejected}</td>
                        </tr>
                      ))}
                      {!data.interviews.length && (
                        <tr>
                          <td colSpan={7}>
                            <div className="empty">No interviews in the period.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
            <section className="sec" style={{ marginBottom: 16 }}>
              <div className="sec-h">
                <h3>By requisition</h3>
              </div>
              <div className="sc">
                <table className="dg">
                  <thead>
                    <tr>
                      <th>Requisition</th>
                      {isHr && <th>Recruiter</th>}
                      <th>Status</th>
                      <th className="rt">Openings</th>
                      <th className="rt">Profiles</th>
                      <th className="rt">Shortlisted</th>
                      <th className="rt">Interviewed</th>
                      <th className="rt">Offered</th>
                      <th className="rt">Joined</th>
                      <th className="rt">Filled</th>
                      <th className="rt">Age (days)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byRequisition.map((r) => (
                      <tr key={r.requisitionId} className="r">
                        <td>
                          {r.title}
                          <div className="sub">{r.reqCode}</div>
                        </td>
                        {isHr && <td>{r.recruiterName}</td>}
                        <td>{r.status}</td>
                        <td className="rt num">{r.openings}</td>
                        <td className="rt num">{r.profiles}</td>
                        <td className="rt num">{r.shortlisted}</td>
                        <td className="rt num">{r.interviewed}</td>
                        <td className="rt num">{r.offered}</td>
                        <td className="rt num">{r.joined}</td>
                        <td className="rt num">{rate(r.joined, r.openings)}</td>
                        <td className={`rt num${r.ageDays > 30 && r.status !== 'Closed' ? ' days-warn' : ''}`}>{r.ageDays}</td>
                      </tr>
                    ))}
                    {!data.byRequisition.length && (
                      <tr>
                        <td colSpan={11}>
                          <div className="empty">No requisitions.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="h-note">Counts are for profiles added in the period. Age is days since the requisition started (to its end date when closed).</div>
            </section>
            <div className="stack16">
              <section className="sec">
                <div className="sec-h">
                  <h3>By source</h3>
                </div>
                <div className="sc">
                  <table className="dg">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th className="rt">Profiles</th>
                        <th className="rt">Shortlisted</th>
                        <th className="rt">Interviewed</th>
                        <th className="rt">Joined</th>
                        <th className="rt">Shortlist rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bySource.map((s) => (
                        <tr key={s.sourceName} className="r">
                          <td>{s.sourceName}</td>
                          <td className="rt num">{s.profiles}</td>
                          <td className="rt num">{s.shortlisted}</td>
                          <td className="rt num">{s.interviewed}</td>
                          <td className="rt num">{s.joined}</td>
                          <td className="rt num">{rate(s.shortlisted, s.profiles)}</td>
                        </tr>
                      ))}
                      {!data.bySource.length && (
                        <tr>
                          <td colSpan={6}>
                            <div className="empty">No profiles added in the period.</div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
              {isHr && !recruiter && (
                <section className="sec">
                  <div className="sec-h">
                    <h3>By recruiter</h3>
                  </div>
                  <div className="sc">
                    <table className="dg">
                      <thead>
                        <tr>
                          <th>Recruiter</th>
                          <th className="rt">Open reqs</th>
                          <th className="rt">Profiles</th>
                          <th className="rt">Shortlisted</th>
                          <th className="rt">In interview</th>
                          <th className="rt">Offered</th>
                          <th className="rt">Joined</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.byRecruiter.map((r) => (
                          <tr key={r.recruiterUserId} className="r">
                            <td>{r.recruiterName}</td>
                            <td className="rt num">{r.openRequisitions}</td>
                            <td className="rt num">{r.profiles}</td>
                            <td className="rt num">{r.shortlisted}</td>
                            <td className="rt num">{r.interviewing}</td>
                            <td className="rt num">{r.offered}</td>
                            <td className="rt num">{r.joined}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
