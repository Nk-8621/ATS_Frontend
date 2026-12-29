import { statusChangeWarning } from '../../shared/helpers/requisitionStatus';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isInInterview } from '../../shared/constants/stages';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ActionMenu, type MenuAction } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon, type IconName } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PlannedChip, PLANNED_TIP } from '../../shared/components/planned/Planned';
import { formatDate, todayIso } from '../../shared/helpers/dates';
import { REQUISITION_STATUSES, type JobDescription, type Requisition, type RequisitionStatus, type UserSummary } from '../../shared/models/common';
import type { CandidateListItem } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import ProfilesPanel from './ProfilesPanel';
import StatusTrackerPanel from './StatusTrackerPanel';
import { EditRequisitionPanel, TimelineList } from './RequisitionExtras';
import { daysOpen, ReqStatus } from './RequisitionsPage';
import { AddCandidatePanel } from '../add-candidate/AddCandidatePanel';
import { environment } from '../../environments/environment';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Requisition page (Concept 02): header facts, where its candidates are (Screening → Joined), and tabs:
  Summary (details, candidates needing action, hiring team, at a glance), Profiles, Status tracker,
  Job description, Job postings (later phase) and Timeline.
*/

type Tab = 'summary' | 'profiles' | 'tracker' | 'jd' | 'post' | 'hist';
const TABS: Tab[] = ['summary', 'profiles', 'tracker', 'jd', 'post', 'hist'];

const rejected = (c: CandidateListItem) => c.screeningStatus === 'Rejected' || c.stageId === 10;
const STEPS: [string, (c: CandidateListItem) => boolean][] = [
  ['Screening', (c) => c.screeningStatus === 'Pending'],
  ['Shortlisted', (c) => c.screeningStatus === 'Shortlisted' && c.stageId === 1],
  ['Interviews', (c) => c.screeningStatus === 'Shortlisted' && (c.stageId === 2 || isInInterview(c.stageId))],
  ['Offer', (c) => c.stageId === 7 || c.stageId === 8],
  ['Joined', (c) => c.stageId === 9],
];

/** What the recruiter should do next for a candidate on this requisition (null = nothing waiting). */
export function nextAction(c: CandidateListItem): { icon: IconName; text: string; status: string } | null {
  if (rejected(c)) return null;
  if (c.screeningStatus === 'Pending') {
    if (c.callStatus === 'Not called') return { icon: 'phone', text: 'Make first call', status: 'To call' };
    if (c.callStatus === 'Call back') return { icon: 'calendar-clock', text: c.callbackAt ? `Call back ${formatDate(c.callbackAt.slice(0, 10))}, ${c.callbackAt.slice(11, 16)}` : 'Call back', status: 'Call back' };
    if (c.callStatus === 'Not reachable') return { icon: 'phone', text: 'Try calling again', status: 'Not reachable' };
    return { icon: 'list-checks', text: 'Screening decision', status: `Called · ${c.callStatus}` };
  }
  if (c.stageId === 1 || c.stageId === 2) return { icon: 'arrow-right', text: 'Move to Interview Schedule or Client Submitted', status: 'Shortlisted' };
  if (c.stageId === 7) return { icon: 'handshake', text: 'Release the offer', status: 'Selected' };
  if (c.stageId === 8) return { icon: 'user-check', text: 'Confirm joining', status: 'Offered' };
  if (c.stageId === 9 && !c.kekaPushedOn) return { icon: 'send', text: 'Enter in KEKA', status: 'Joined' };
  return null;
}

/** Where the next action is done: calls on Screening & calling, offer and joining on Offers & onboarding, the rest on the candidate page. */
export function nextActionLink(c: CandidateListItem): string {
  if (c.screeningStatus === 'Pending') return '/screening-calling';
  if (c.stageId === 7 || c.stageId === 8 || c.stageId === 9) return '/offers';
  return `/candidates/${c.applicationId}`;
}

/** Interview Scheduled, Round 1, Round 2, HR Round and the client stages; Selected, Offered, Joined. */
const INTERVIEW_STAGES = [3, 4, 5, 6, 11, 12, 13];
const OFFER_STAGES = [7, 8, 9];

export default function RequisitionPage() {
  const { requisitionId: idParam } = useParams();
  const requisitionId = Number(idParam);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : 'summary';
  const setTab = (t: Tab) => setParams(t === 'summary' ? {} : { tab: t }, { replace: true });
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';

  const [req, setReq] = useState<Requisition | null>(null);
  const [cands, setCands] = useState<CandidateListItem[]>([]);
  const [jd, setJd] = useState<JobDescription | null>(null);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [trackerKey, setTrackerKey] = useState(0);
  const [adding, setAdding] = useState(params.get('add') === '1');
  const [profilesKey, setProfilesKey] = useState(0); // remount the Profiles tab after adding from the header

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, cs] = await Promise.all([requisitionsService.list(), insightsService.candidates({ requisitionId })]);
      const r = list.find((x) => x.requisitionId === requisitionId);
      if (!r) {
        setError('The requisition was not found, or it is not assigned to you.');
        return;
      }
      setReq(r);
      setCands(cs);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [requisitionId]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (!user) return;
    jobDescriptionsService.get(requisitionId).then(setJd).catch(() => setJd(null));
  }, [user, requisitionId]);
  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  const counts = useMemo(() => STEPS.map(([l, f]) => [l, cands.filter(f).length] as const), [cands]);
  const needing = useMemo(() => cands.map((c) => ({ c, a: nextAction(c) })).filter((x) => x.a !== null), [cands]);

  if (error)
    return (
      <div className="ivpad" style={{ paddingTop: 24 }}>
        <Banner kind="error">{error}</Banner>
      </div>
    );
  if (!req) return <Loading />;

  const closed = req.status === 'Closed';
  const filled = req.filled ?? cands.filter((c) => c.stageId === 9).length;
  const hasJd = req.hasJd ?? !!(jd && (jd.keySkills || jd.responsibilities || jd.experienceRequired));

  const changeStatus = async (s: RequisitionStatus) => {
    // Counts from the profiles on screen (more current than the requisition list's numbers).
    const live = {
      ...req,
      profiles: cands.length,
      inInterview: cands.filter((c) => c.stageId !== null && INTERVIEW_STAGES.includes(c.stageId)).length,
      offers: cands.filter((c) => c.stageId !== null && OFFER_STAGES.includes(c.stageId)).length,
    };
    const warning = statusChangeWarning(live, s);
    if (warning && !window.confirm(warning)) return;
    try {
      const u = await requisitionsService.updateStatus(req.requisitionId, s);
      setReq((r) => (r ? { ...r, ...u } : u));
      setNotice({ kind: 'success', text: `${req.reqCode} is now ${s}.` });
    } catch (e) {
      setNotice({ kind: 'error', text: errorMessage(e) });
    }
  };
  const reassign = async (recruiterUserId: number) => {
    try {
      const u = await requisitionsService.assignRecruiter(req.requisitionId, recruiterUserId);
      setReq((r) => (r ? { ...r, ...u } : u));
      setNotice({ kind: 'success', text: `${req.reqCode} reassigned to ${u.recruiterName}.` });
    } catch (e) {
      setNotice({ kind: 'error', text: errorMessage(e) });
    }
  };
  const moreActions: MenuAction[] = [
    { label: 'Activity', icon: 'history', onSelect: () => setTab('hist') },
    ...REQUISITION_STATUSES.filter((s) => s !== req.status).map(
      (s): MenuAction => ({ label: s === 'Open' ? (closed ? 'Reopen' : 'Mark open') : s === 'On hold' ? 'Put on hold' : 'Close requisition', icon: s === 'Closed' ? 'lock' : s === 'On hold' ? 'clock' : 'refresh', onSelect: () => void changeStatus(s) }),
    ),
  ];

  const tabs: [Tab, string, boolean?][] = [
    ['summary', 'Summary'],
    ['profiles', `Profiles (${cands.length})`],
    ['tracker', 'Status tracker'],
    ['jd', 'Job description'],
    ['post', 'Job postings', true],
    ['hist', 'Timeline'],
  ];
  const facts: [string, string][] = [
    ['Client', req.hireType === 'Client' && req.clientName ? req.clientName : 'Internal'],
    ['Location', req.location],
    ['Openings', `${filled} of ${req.openings} filled`],
    ['Recruiter', req.recruiterName],
    ['Open for', `${daysOpen(req)} days`],
    ['Budget', jd?.budgetRange || '–'],
  ];
  const glance: [string, number][] = [
    ['Profiles', cands.length],
    ['Called', cands.filter((c) => c.callStatus !== 'Not called').length],
    ['Shortlisted', cands.filter((c) => c.screeningStatus === 'Shortlisted').length],
    ['In interview', cands.filter((c) => isInInterview(c.stageId)).length],
    ['Selected', cands.filter((c) => c.stageId === 7).length],
    ['Offered', cands.filter((c) => c.stageId === 8).length],
    ['Joined', filled],
    ['Rejected', cands.filter(rejected).length],
  ];

  return (
    <div className="page">
      <div className="rec-h">
        <nav className="bc" aria-label="Breadcrumb">
          <span className="bc-i">
            <Link to="/requisitions">{isHr ? 'Requisitions' : 'My requisitions'}</Link>
          </span>
          <span className="bc-i">
            <Icon name="chevron-right" size={12} />
            <span className="num">{req.reqCode}</span>
          </span>
        </nav>
        <div className="rec-title">
          <h1>
            {req.title} <span className="code num">· {req.reqCode}</span>
          </h1>
          <ReqStatus status={req.status} />
          <div style={{ flex: 1 }} />
          {!closed && (
            <>
              <button type="button" className="btn o" onClick={() => setEditing(true)}>
                <Icon name="pencil" size={15} />
                Edit
              </button>
              <button type="button" className="btn" onClick={() => setAdding(true)}>
                <Icon name="user-plus" size={15} />
                Add candidate
              </button>
            </>
          )}
          <ActionMenu actions={moreActions} />
        </div>
        <div className="hfields">
          {facts.map(([l, v]) => (
            <div key={l} className="hf">
              <small>{l}</small>
              <b className="num">{v}</b>
            </div>
          ))}
        </div>
        <div className="rstrip">
          {counts.map(([l, n]) => (
            <div key={l} className={n ? 'on' : ''}>
              <span className="n num">{n}</span>
              <span>
                <b>{l}</b>
                <small>
                  {n} candidate{n === 1 ? '' : 's'}
                </small>
              </span>
            </div>
          ))}
        </div>
        <div className="pivots" role="tablist">
          {tabs.map(([k, l, planned]) =>
            planned ? (
              <button key={k} type="button" className="pv planned" disabled title={PLANNED_TIP}>
                {l}
              </button>
            ) : (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={`pv${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>
                {l}
              </button>
            ),
          )}
        </div>
      </div>

      {notice && (
        <div style={{ padding: '12px 24px 0' }}>
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        </div>
      )}

      {tab === 'summary' && (
        <div className="rec-body">
          <div className="stack16">
            <section className="sec">
              <div className="sec-h">
                <h3>Requisition details</h3>
                <span className="sp" />
                {!closed && (
                  <button type="button" className="cb" onClick={() => setEditing(true)}>
                    <Icon name="pencil" size={16} />
                    Edit
                  </button>
                )}
              </div>
              <div className="sec-b">
                <div className="form2">
                  {(
                    [
                      ['Requisition ID', req.reqCode],
                      ['Job title', req.title],
                      ['Hire type', req.hireType === 'Client' ? `Client · ${req.clientName ?? ''}` : 'Internal'],
                      ['Location', req.location],
                      ['Openings', `${req.openings} (${filled} filled)`],
                      ['Start date', formatDate(req.startDate)],
                      ['End date', req.endDate ? formatDate(req.endDate) : 'Open'],
                      ['Duration', `${daysOpen(req)} days`],
                      ['Recruiter', req.recruiterName],
                      ['Status', req.status],
                    ] as [string, string][]
                  ).map(([l, v]) => (
                    <div key={l} className="ro">
                      <label>{l}</label>
                      <div className="num">{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className="sec">
              <div className="sec-h">
                <h3>Candidates needing action</h3>
                <span className="mu" style={{ marginLeft: 4 }}>
                  ({needing.length})
                </span>
                <span className="sp" />
                <button type="button" className="cb" onClick={() => setTab('profiles')}>
                  View all profiles <Icon name="arrow-right" size={14} />
                </button>
              </div>
              {needing.length ? (
                <table className="dg">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Status</th>
                      <th>Next action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {needing.slice(0, 8).map(({ c, a }) => (
                      <tr key={c.applicationId} className="r click" onClick={() => navigate(`/candidates/${c.applicationId}`)}>
                        <td>
                          <span className="person">
                            <Avatar name={c.fullName} />
                            <span>
                              <Link className="link" to={`/candidates/${c.applicationId}`} onClick={(e) => e.stopPropagation()}>
                                {c.fullName}
                              </Link>
                              <div className="sub">
                                {c.experienceYrs} yrs{c.currentCompany ? ` · ${c.currentCompany}` : ''}
                              </div>
                            </span>
                          </span>
                        </td>
                        <td>{a!.status}</td>
                        <td>
                          <span className="st">
                            <Icon name={a!.icon} size={15} />
                            {a!.text}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">Nothing waiting on this requisition.</div>
              )}
            </section>
          </div>
          <div className="stack16">
            <section className="sec">
              <div className="sec-h">
                <h3>Hiring team</h3>
                {isHr && !closed && (
                  <>
                    <span className="sp" />
                    <select className="fsel" aria-label="Reassign recruiter" value={req.recruiterUserId} onChange={(e) => void reassign(Number(e.target.value))}>
                      {!recruiters.some((x) => x.userId === req.recruiterUserId) && <option value={req.recruiterUserId}>{req.recruiterName}</option>}
                      {recruiters.map((x) => (
                        <option key={x.userId} value={x.userId}>
                          {x.fullName}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
              <div className="sec-b">
                <div className="tl-i" style={{ alignItems: 'center' }}>
                  <Avatar name={req.recruiterName} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{req.recruiterName}</div>
                    <div className="t">Recruiter · owner</div>
                  </div>
                </div>
                <div className="tl-i planned" title={PLANNED_TIP} style={{ alignItems: 'center' }}>
                  <span className="ic">
                    <Icon name="user-plus" size={15} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      Add interview panel members <PlannedChip />
                    </div>
                    <div className="t">Interviewer access comes later</div>
                  </div>
                </div>
              </div>
            </section>
            <section className="sec">
              <div className="sec-h">
                <h3>At a glance</h3>
              </div>
              <div className="sec-b">
                {glance.map(([l, n]) => (
                  <div key={l} className="ro2">
                    <label>{l}</label>
                    <div className="num">{n}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'profiles' && (
        <div className="ivpad">
          <ProfilesPanel
            key={`p${profilesKey}`}
            requisition={req}
            embedded
            onSaved={() => {
              setTrackerKey((k) => k + 1);
              void load();
            }}
          />
        </div>
      )}

      {tab === 'tracker' && (
        <div className="ivpad">
          <StatusTrackerPanel requisition={req} refreshKey={trackerKey} />
        </div>
      )}

      {tab === 'jd' && (
        <div className="rec-body">
          <section className="sec">
            <div className="sec-h">
              <h3>Job description</h3>
              <span className="sp" />
              {!closed && (
                <button type="button" className={`cb${hasJd ? '' : ' pri'}`} onClick={() => navigate(`/job-descriptions?req=${req.requisitionId}`)}>
                  <Icon name={hasJd ? 'pencil' : 'plus'} size={16} />
                  {hasJd ? 'Edit JD' : 'Add JD'}
                </button>
              )}
            </div>
            {hasJd && jd ? (
              <div className="sec-b">
                <div className="form2">
                  {(
                    [
                      ['Hire for', jd.hireType === 'Client' ? `Client · ${jd.clientName ?? ''}` : 'Internal'],
                      ['Experience', jd.experienceRequired],
                      ['Qualification', jd.qualification],
                      ['Budget', jd.budgetRange],
                      ['Notice period', jd.noticePeriod],
                      ['JD file', jd.jdFile?.fileName ?? 'Not attached'],
                    ] as [string, string | null][]
                  ).map(([l, v]) => (
                    <div key={l} className="ro">
                      <label>{l}</label>
                      <div>{v || '–'}</div>
                    </div>
                  ))}
                </div>
                {jd.keySkills && (
                  <>
                    <h4 className="jd-h">Key skills</h4>
                    <div className="skills">
                      {jd.keySkills
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((s) => (
                          <span key={s} className="skill">
                            {s}
                          </span>
                        ))}
                    </div>
                  </>
                )}
                {jd.responsibilities && (
                  <>
                    <h4 className="jd-h">Roles &amp; responsibilities</h4>
                    <ul className="jd-ul">
                      {jd.responsibilities
                        .split('\n')
                        .map((l) => l.replace(/^[-•*]\s*/, '').trim())
                        .filter(Boolean)
                        .map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                    </ul>
                  </>
                )}
              </div>
            ) : (
              <div className="empty">
                <b>No job description yet</b>Add the JD so recruiters know the skills to screen for.
              </div>
            )}
          </section>
          <section className="sec">
            <div className="sec-h">
              <h3>Uses of the JD</h3>
            </div>
            <div className="sec-b">
              <div className="ro2">
                <label>Recruiter screening</label>
                <div>{hasJd ? 'Available' : 'Missing'}</div>
              </div>
              <div className="ro2">
                <label>ATS scoring</label>
                <div>{!environment.atsScoring ? 'Coming soon' : hasJd ? 'Available' : 'Needs the JD'}</div>
              </div>
              <div className="ro2 planned" title={PLANNED_TIP}>
                <label>Careers page</label>
                <div>
                  Later phase <PlannedChip />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'hist' && (
        <div className="rec-body">
          <section className="sec">
            <div className="sec-h">
              <h3>Timeline</h3>
              <span className="mu" style={{ marginLeft: 4 }}>
                requisition, JD and candidate changes · as of {formatDate(todayIso())}
              </span>
            </div>
            <div className="sec-b" style={{ paddingTop: 2 }}>
              <TimelineList requisitionId={req.requisitionId} />
            </div>
          </section>
        </div>
      )}

      {adding && !closed && (
        <AddCandidatePanel
          requisitionId={req.requisitionId}
          onClose={() => setAdding(false)}
          onAdded={(saved, another) => {
            setTrackerKey((k) => k + 1);
            setProfilesKey((k) => k + 1);
            void load();
            if (!another) navigate(`/candidates/${saved.applicationId}`);
          }}
        />
      )}
      {editing && (
        <EditRequisitionPanel
          requisition={req}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setReq((r) => (r ? { ...r, ...saved } : saved));
            setEditing(false);
            setNotice({ kind: 'success', text: `${saved.reqCode} updated.` });
          }}
        />
      )}
    </div>
  );
}
