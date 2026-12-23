import { useCallback, useEffect, useMemo, useState } from 'react';
import { stageStep } from '../../shared/constants/stages';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon, type IconName } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { PlannedButton } from '../../shared/components/planned/Planned';
import type { CandidateListItem, Dashboard } from '../../shared/models/insights';
import type { Requisition } from '../../shared/models/common';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { daysOpen } from '../requisitions/RequisitionsPage';
import { AddCandidatePanel } from '../add-candidate/AddCandidatePanel';
import { insightsService } from '../../shared/services/api/insights.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { InterviewActionHost, type IvAction } from '../interviews/InterviewActions';
import { AvatarStack, ModeLine, StatusPill, dayLabel, errorText, ivTitle, parseLocal, whenLabel } from '../interviews/interviewUi';

/*
  Dashboard (recruiter) / Recruitment overview (HR Manager), from GET /api/dashboard.
  Headline numbers, today's to-dos, upcoming interviews and, per requisition, how far its candidates got
  (recruiter: a table from screening to onboarding; HR Manager: stacked bars and what needs attention).
*/

const AGEING_DAYS = 30;
/** Per-requisition counts from its candidates (stages: 1 Shortlisted … 9 Joined, 10 Rejected). */
function reqFunnel(cs: CandidateListItem[]) {
  const rej = (c: CandidateListItem) => c.screeningStatus === 'Rejected' || c.stageId === 10;
  // Pipeline step, so a client stage counts like the stage it pairs with (Client Round 1 = Round 1).
  const st = (c: CandidateListItem) => (rej(c) ? 0 : c.stageId != null ? stageStep(c.stageId) : 0);
  return {
    profiles: cs.length,
    called: cs.filter((c) => c.callStatus !== 'Not called').length,
    screened: cs.filter((c) => c.screeningStatus !== 'Pending').length,
    scheduled: cs.filter((c) => st(c) >= 3).length,
    selected: cs.filter((c) => st(c) >= 7).length,
    offered: cs.filter((c) => st(c) >= 8).length,
    joined: cs.filter((c) => st(c) === 9).length,
    rejected: cs.filter(rej).length,
    // stacked bar buckets (current position)
    bScreen: cs.filter((c) => c.screeningStatus === 'Pending').length,
    bShort: cs.filter((c) => !rej(c) && (st(c) === 1 || st(c) === 2)).length,
    bIvw: cs.filter((c) => st(c) >= 3 && st(c) <= 6).length,
    bOffer: cs.filter((c) => st(c) === 7 || st(c) === 8).length,
    bJoin: cs.filter((c) => st(c) === 9).length,
  };
}
const BUCKETS: [keyof ReturnType<typeof reqFunnel>, string, string][] = [
  ['bScreen', 'Screening', '#B8C2CE'],
  ['bShort', 'Shortlisted', '#7FB0E6'],
  ['bIvw', 'Interviews', '#0F6CBD'],
  ['bOffer', 'Offer', '#0B7A75'],
  ['bJoin', 'Joined', '#107C41'],
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function RecruiterDashboardPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [adding, setAdding] = useState(false);
  const [cands, setCands] = useState<CandidateListItem[]>([]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await insightsService.dashboard());
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (!user) return;
    requisitionsService.list().then(setReqs).catch(() => setReqs([]));
    insightsService.candidates().then(setCands).catch(() => setCands([]));
  }, [user]);

  const openReqs = useMemo(() => reqs.filter((r) => r.status !== 'Closed'), [reqs]);
  const perReq = useMemo(() => openReqs.map((r) => ({ r, f: reqFunnel(cands.filter((c) => c.requisitionId === r.requisitionId)) })), [openReqs, cands]);

  const tiles: [string, number, string, string, string?][] = data
    ? [
        ['Open positions', data.openPositions, `in ${data.openRequisitions} requisition${data.openRequisitions === 1 ? '' : 's'}`, '/requisitions'],
        ['To call', data.toCall, 'new profiles not called yet', '/screening-calling'],
        ['Callbacks due', data.callbacksDue, 'today or earlier', '/screening-calling', data.callbacksDue ? 'warn' : ''],
        ["Today's interviews", data.interviewsToday, 'all rounds', '/interviews?tab=cal'],
        ['Pending feedback', data.pendingFeedback, 'interviews waiting for scorecards', '/interviews?tab=fb', data.pendingFeedback ? 'warn' : ''],
        ['Offers out', data.offersOut, `${data.joinedThisMonth} joined this month`, '/offers'],
      ]
    : [];

  const tasks: { icon: IconName; bg: string; text: JSX.Element; due: string; late?: boolean; go: () => void }[] = data
    ? [
        ...(data.toCall
          ? [{ icon: 'phone' as IconName, bg: 'gray', text: <>Make the first call to <b>{data.toCall} new candidate{data.toCall > 1 ? 's' : ''}</b></>, due: 'Today', go: () => navigate('/screening-calling') }]
          : []),
        ...data.callbacksToday.map((c) => {
          const at = c.callbackAt ? parseLocal(c.callbackAt) : null;
          return {
            icon: 'calendar-clock' as IconName,
            bg: 'info',
            text: (
              <>
                Call back <b>{c.fullName}</b> <span className="mu">· {c.title}</span>
              </>
            ),
            due: at ? `Due ${whenLabel(at)}` : 'Today',
            late: at ? at < new Date() : false,
            go: () => navigate('/screening-calling'),
          };
        }),
        ...(data.pendingFeedback
          ? [{ icon: 'message' as IconName, bg: 'vio', text: <>Record feedback for <b>{data.pendingFeedback} interview{data.pendingFeedback > 1 ? 's' : ''}</b></>, due: 'Overdue', late: true, go: () => navigate('/interviews?tab=fb') }]
          : []),
        ...(data.offersOut
          ? [{ icon: 'user-check' as IconName, bg: 'teal', text: <>Confirm joining for <b>{data.offersOut} offered candidate{data.offersOut > 1 ? 's' : ''}</b></>, due: 'This week', go: () => navigate('/offers') }]
          : []),
      ]
    : [];

  return (
    <div className="page">
      <PageHeader
        title={isHr ? 'Recruitment overview' : `${greeting()}, ${user?.fullName.split(' ')[0] ?? ''}`}
        crumbs={[{ label: 'Home' }]}
        subtitle={`${dayLabel(new Date())} · ${isHr ? 'all recruiters' : 'your requisitions only'}`}
        actions={
          isHr ? (
            <PlannedButton icon="download" variant="btn">
              Export
            </PlannedButton>
          ) : (
            <>
              <button type="button" className="btn o" onClick={() => setAction({ kind: 'schedule' })}>
                <Icon name="calendar-plus" size={15} />
                Schedule interview
              </button>
              <button type="button" className="btn" onClick={() => setAdding(true)}>
                <Icon name="user-plus" size={15} />
                Add candidate
              </button>
            </>
          )
        }
      />
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            <div className="sstrip six">
              {tiles.map(([l, n, s, to, t]) => (
                <button key={l} type="button" className={t || ''} onClick={() => navigate(to)}>
                  <small>{l}</small>
                  <b className="num">{n}</b>
                  <span className="d">{s}</span>
                </button>
              ))}
            </div>
            <div className="ov-row" style={{ marginBottom: 16 }}>
              {isHr ? (
                <section className="sec">
                  <div className="sec-h">
                    <h3>Recruiter-wise status</h3>
                    <span className="sp" />
                    <button type="button" className="cb" onClick={() => navigate('/kpis')}>
                      Recruiter KPIs <Icon name="arrow-right" size={14} />
                    </button>
                  </div>
                  <div className="sc">
                    <table className="dg">
                      <thead>
                        <tr>
                          <th>Recruiter</th>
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
                            <td>
                              <span className="person">
                                <Avatar name={r.recruiterName} size="xs" />
                                <span>
                                  {r.recruiterName}
                                  <div className="sub">{r.openRequisitions} open reqs</div>
                                </span>
                              </span>
                            </td>
                            <td className="rt num">{r.profiles}</td>
                            <td className="rt num">{r.shortlisted}</td>
                            <td className="rt num">{r.interviewing}</td>
                            <td className="rt num">{r.offered}</td>
                            <td className="rt num">{r.joined}</td>
                          </tr>
                        ))}
                        {!data.byRecruiter.length && (
                          <tr>
                            <td colSpan={6}>
                              <div className="empty">No requisitions yet.</div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : (
                <section className="sec">
                  <div className="sec-h">
                    <h3>My tasks</h3>
                    <span className="mu" style={{ marginLeft: 4 }}>
                      ({tasks.length})
                    </span>
                    <span className="sp" />
                    <PlannedButton icon="bell">Reminders</PlannedButton>
                  </div>
                  {tasks.map((t, i) => (
                    <div key={i} className="task" role="button" tabIndex={0} onClick={t.go} onKeyDown={(e) => e.key === 'Enter' && t.go()}>
                      <span className="ti" style={{ background: `var(--${t.bg}-bg)`, color: `var(--${t.bg === 'gray' ? 'ink2' : t.bg === 'info' ? 'brand' : t.bg})` }}>
                        <Icon name={t.icon} size={16} />
                      </span>
                      <span>{t.text}</span>
                      <span className={`due${t.late ? ' late' : ''}`}>{t.due}</span>
                    </div>
                  ))}
                  {!tasks.length && <div className="empty">You are all caught up.</div>}
                </section>
              )}
              <section className="sec">
                <div className="sec-h">
                  <h3>Upcoming interviews</h3>
                  <span className="sp" />
                  <button type="button" className="cb" onClick={() => navigate('/interviews?tab=cal')}>
                    Calendar <Icon name="arrow-right" size={14} />
                  </button>
                </div>
                {data.upcomingInterviews.map((v) => (
                  <div key={v.interviewId} className="task" role="button" tabIndex={0} onClick={() => navigate(`/interviews/${v.interviewId}`)}>
                    <Avatar name={v.candidateName} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <b style={{ fontWeight: 600 }}>{v.candidateName}</b>
                      <div className="sub ell">
                        {ivTitle(v)} · {v.title}
                      </div>
                    </span>
                    <span className="sub">
                      <ModeLine v={v} />
                    </span>
                    <AvatarStack panel={v.panel} />
                    <span className="due">
                      {whenLabel(parseLocal(v.scheduledAt))}
                      <div>
                        <StatusPill v={v} />
                      </div>
                    </span>
                  </div>
                ))}
                {!data.upcomingInterviews.length && <div className="empty">No interviews in the next 7 days.</div>}
              </section>
            </div>
            {isHr ? (
              <div className="ov-row">
                <section className="sec">
                  <div className="sec-h">
                    <h3>Pipeline by requisition</h3>
                  </div>
                  {perReq.length ? (
                    <table className="dg pbr">
                      <thead>
                        <tr>
                          <th>Requisition</th>
                          {BUCKETS.map(([, l]) => (
                            <th key={l} className="rt">
                              {l}
                            </th>
                          ))}
                          <th className="rt">Filled</th>
                        </tr>
                      </thead>
                      <tbody>
                        {perReq.map(({ r, f }) => {
                          const past = f.bShort + f.bIvw + f.bOffer + f.bJoin;
                          return (
                            <tr key={r.requisitionId}>
                              <td className="pbr-req">
                                <Link className="link" to={`/requisitions/${r.requisitionId}`} title={`${r.reqCode} · ${r.recruiterName}`}>
                                  {r.title}
                                </Link>
                              </td>
                              {BUCKETS.map(([k, l]) => (
                                <td key={l} className="rt num">
                                  {f[k] ? <span className={`pbr-n ${k}`}>{f[k]}</span> : <span className="mu2">–</span>}
                                </td>
                              ))}
                              <td className={`rt num${past === 0 ? ' pbr-risk' : ''}`} title={past === 0 ? 'Nobody past screening yet' : undefined}>
                                {f.joined} of {r.openings}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <div className="empty">No open requisitions.</div>
                  )}
                  <div className="mu mini" style={{ padding: '8px 16px 12px' }}>
                    Active candidates on each open requisition by where they are now; rejected candidates are not counted. Filled = joined against openings (red: nobody past screening yet).
                  </div>
                </section>
                <section className="sec">
                  <div className="sec-h">
                    <h3>Needs your attention</h3>
                  </div>
                  {(() => {
                    const ageing = openReqs.filter((r) => r.status === 'Open' && daysOpen(r) > AGEING_DAYS);
                    const noJd = openReqs.filter((r) => r.hasJd === false);
                    const waiting = cands.filter((c) => c.screeningStatus === 'Shortlisted' && (c.stageId === 1 || c.stageId === 2)).length;
                    const items: { icon: IconName; tone: string; title: JSX.Element; sub: string; go: () => void }[] = [
                      ...ageing.map((r) => ({
                        icon: 'clock' as IconName,
                        tone: 'err',
                        title: (
                          <>
                            <b>{r.title}</b> open {daysOpen(r)} days
                          </>
                        ),
                        sub: `Above the ${AGEING_DAYS}-day target · ${Math.max(0, r.openings - (r.filled ?? 0))} opening(s) left · ${r.recruiterName}`,
                        go: () => navigate(`/requisitions/${r.requisitionId}`),
                      })),
                      ...noJd.map((r) => ({
                        icon: 'file-text' as IconName,
                        tone: 'warn',
                        title: (
                          <>
                            <b>{r.title}</b> has no job description
                          </>
                        ),
                        sub: `${r.reqCode} · ${r.recruiterName}`,
                        go: () => navigate(`/job-descriptions?req=${r.requisitionId}`),
                      })),
                      ...(waiting
                        ? [{ icon: 'calendar-plus' as IconName, tone: 'info', title: <><b>{waiting} candidate{waiting > 1 ? 's' : ''}</b> waiting for an interview slot</>, sub: 'Next round not scheduled yet', go: () => navigate('/interview-pipeline') }]
                        : []),
                      ...(data.pendingFeedback
                        ? [{ icon: 'message' as IconName, tone: 'vio', title: <><b>{data.pendingFeedback} interview{data.pendingFeedback > 1 ? 's' : ''}</b> without feedback</>, sub: 'Interview time has passed', go: () => navigate('/interviews?tab=fb') }]
                        : []),
                    ];
                    return (
                      <div>
                        {items.slice(0, 6).map((t, i) => (
                          <button key={i} type="button" className="att att-btn" onClick={t.go}>
                            <span className={`ic2 t-${t.tone}`}>
                              <Icon name={t.icon} size={16} />
                            </span>
                            <span style={{ minWidth: 0 }}>
                              <span className="att-t">{t.title}</span>
                              <span className="sub">{t.sub}</span>
                            </span>
                          </button>
                        ))}
                        {!items.length && <div className="empty">Nothing needs your attention right now.</div>}
                        <div className="att planned" title="Planned for a later phase">
                          <span className="ic2">
                            <Icon name="badge-check" size={16} />
                          </span>
                          <span>
                            <span className="att-t">Requisition &amp; offer approvals</span>
                            <span className="sub">Approval workflow is planned for a later phase</span>
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </section>
              </div>
            ) : (
              <section className="sec">
                <div className="sec-h">
                  <h3>My requisitions: screening to onboarding</h3>
                  <span className="sp" />
                  <button type="button" className="cb" onClick={() => navigate('/requisitions')}>
                    Open requisitions <Icon name="arrow-right" size={14} />
                  </button>
                </div>
                <table className="dg">
                  <thead>
                    <tr>
                      <th>Requisition</th>
                      <th className="rt">Openings</th>
                      <th className="rt">Profiles</th>
                      <th className="rt">Called</th>
                      <th className="rt">Screened</th>
                      <th className="rt">Interviewed</th>
                      <th className="rt">Selected</th>
                      <th className="rt">Offered</th>
                      <th className="rt">Joined</th>
                      <th className="rt">Rejected</th>
                      <th className="rt">Filled %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perReq.map(({ r, f }) => (
                      <tr key={r.requisitionId} className="r">
                        <td>
                          <Link className="link" style={{ fontWeight: 600 }} to={`/requisitions/${r.requisitionId}`}>
                            {r.title}
                          </Link>
                          <div className="sub num">{r.reqCode}</div>
                        </td>
                        <td className="rt num">{r.openings}</td>
                        <td className="rt num">{f.profiles}</td>
                        <td className="rt num">{f.called}</td>
                        <td className="rt num">{f.screened}</td>
                        <td className="rt num">{f.scheduled}</td>
                        <td className="rt num">{f.selected}</td>
                        <td className="rt num">{f.offered}</td>
                        <td className="rt num">{f.joined}</td>
                        <td className="rt num">{f.rejected}</td>
                        <td className="rt num">{Math.round((f.joined / r.openings) * 100)}%</td>
                      </tr>
                    ))}
                    {!perReq.length && (
                      <tr>
                        <td colSpan={11}>
                          <div className="empty">No open requisitions.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {perReq.length > 1 && (
                    <tfoot>
                      <tr>
                        <td>Total</td>
                        {(['openings', 'profiles', 'called', 'screened', 'scheduled', 'selected', 'offered', 'joined', 'rejected'] as const).map((k) => (
                          <td key={k} className="rt num">
                            {perReq.reduce((n, x) => n + (k === 'openings' ? x.r.openings : x.f[k]), 0)}
                          </td>
                        ))}
                        <td className="rt num">
                          {Math.round((perReq.reduce((n, x) => n + x.f.joined, 0) / Math.max(1, perReq.reduce((n, x) => n + x.r.openings, 0))) * 100)}%
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
                <div className="h-note">Counts show how many candidates reached each step. Filled % = joined against openings.</div>
              </section>
            )}
          </>
        )}
      </div>
      {adding && (
        <AddCandidatePanel
          onClose={() => setAdding(false)}
          onAdded={(saved, another) => {
            if (!another) navigate(`/candidates/${saved.applicationId}`);
          }}
        />
      )}
      <InterviewActionHost action={action} onClose={() => setAction(null)} onDone={(d) => navigate(`/interviews/${d.interviewId}`)} />
    </div>
  );
}
