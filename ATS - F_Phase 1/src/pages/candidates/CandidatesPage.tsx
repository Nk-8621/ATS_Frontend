import { useCallback, useEffect, useMemo, useState } from 'react';
import { isInInterview, isInterviewPhase } from '../../shared/constants/stages';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ActionMenu } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { FreezeTop } from '../../shared/components/freeze-top/FreezeTop';
import { Pill, type PillTone } from '../../shared/components/pill/Pill';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { useToast } from '../../shared/components/toast/Toast';
import { formatDate } from '../../shared/helpers/dates';
import type { Requisition, UserSummary } from '../../shared/models/common';
import type { CandidateListItem } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { InterviewActionHost, type IvAction } from '../interviews/InterviewActions';
import { errorText } from '../interviews/interviewUi';
import { nextAction, nextActionLink } from '../requisitions/RequisitionPage';
import { AddCandidatePanel } from '../add-candidate/AddCandidatePanel';

/*
  Candidates: everyone on the user's requisitions (HR Manager: all), grouped by where they are in the process.
  Profiles are added on the requisition (Add candidate); calls are logged on Screening & calling.
*/

type Pivot = 'all' | 'screen' | 'pipe' | 'offer' | 'joined' | 'rej';
const PIVOTS: [Pivot, string][] = [
  ['all', 'All'],
  ['screen', 'In screening'],
  ['pipe', 'In interviews'],
  ['offer', 'Offer stage'],
  ['joined', 'Joined'],
  ['rej', 'Rejected'],
];
const bucket = (c: CandidateListItem): Pivot => {
  if (c.screeningStatus === 'Rejected' || c.stageId === 10) return 'rej';
  if (c.stageId === 9) return 'joined';
  if (c.stageId === 7 || c.stageId === 8) return 'offer';
  if (c.screeningStatus === 'Shortlisted') return 'pipe';
  return 'screen';
};
const stageTone = (c: CandidateListItem): PillTone => {
  const b = bucket(c);
  return b === 'rej' ? 'err' : b === 'joined' ? 'ok' : b === 'offer' ? 'teal' : b === 'pipe' ? 'info' : 'gray';
};
const callTone: Record<string, PillTone> = { Connected: 'ok', Interested: 'ok', 'Call back': 'warn', 'Not reachable': 'gray', 'Not interested': 'err', 'Not called': 'gray' };

export default function CandidatesPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [items, setItems] = useState<CandidateListItem[]>([]);
  const [adding, setAdding] = useState(false);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pivot, setPivot] = useState<Pivot>('all');
  const [recruiter, setRecruiter] = useState('');
  const [req, setReq] = useState('');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [action, setAction] = useState<IvAction | null>(null);
  const toast = useToast();
  // Candidate added by mistake: deleted from that requisition after a confirm (Sameer, 28 Dec).
  const [deleting, setDeleting] = useState<CandidateListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await insightsService.candidates({ recruiterUserId: recruiter ? Number(recruiter) : undefined, requisitionId: req ? Number(req) : undefined }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [recruiter, req]);

  const deleteCandidate = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await insightsService.deleteCandidate(deleting.applicationId);
      setItems((all) => all.filter((x) => x.applicationId !== deleting.applicationId));
      toast(`${deleting.fullName} deleted from ${deleting.reqCode}`);
      setDeleting(null);
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (!user) return;
    requisitionsService.list().then(setRequisitions).catch(() => setRequisitions([]));
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [user, isHr]);

  const searched = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n
      ? items.filter((c) => c.fullName.toLowerCase().includes(n) || c.email.toLowerCase().includes(n) || c.mobile.includes(n) || (c.currentCompany ?? '').toLowerCase().includes(n))
      : items;
  }, [items, q]);
  const shown = pivot === 'all' ? searched : searched.filter((c) => bucket(c) === pivot);
  const count = (p: Pivot) => (p === 'all' ? searched.length : searched.filter((c) => bucket(c) === p).length);
  const reqOptions = isHr && recruiter ? requisitions.filter((r) => r.recruiterUserId === Number(recruiter)) : requisitions;

  return (
    <div className="page">
      <FreezeTop>
        <PageHeader
          title="Candidates"
          crumbs={[{ label: 'Recruiting' }, { label: 'Candidates' }]}
          subtitle={isHr ? 'All recruiters' : 'Your requisitions'}
          actions={
            <>
              <PlannedButton icon="upload" variant="btn">
                Bulk upload (CSV)
              </PlannedButton>
              <button type="button" className="btn" onClick={() => setAdding(true)}>
                <Icon name="user-plus" size={15} />
                Add candidate
              </button>
            </>
          }
          tabs={
            <div className="pivots" role="tablist">
              {PIVOTS.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={pivot === k} className={`pv${pivot === k ? ' on' : ''}`} onClick={() => setPivot(k)}>
                  {l}
                  <span className="ct num">{count(k)}</span>
                </button>
              ))}
            </div>
          }
        />
        <div className="cbar">
          <span className="mu" style={{ paddingLeft: 6 }}>
            <Icon name="list-filter" size={15} />
          </span>
          {isHr && (
            <select className="fsel" aria-label="Recruiter" value={recruiter} onChange={(e) => { setRecruiter(e.target.value); setReq(''); }}>
              <option value="">All recruiters</option>
              {recruiters.map((r) => (
                <option key={r.userId} value={r.userId}>
                  {r.fullName}
                </option>
              ))}
            </select>
          )}
          <select className="fsel" aria-label="Requisition" value={req} onChange={(e) => setReq(e.target.value)}>
            <option value="">All requisitions</option>
            {reqOptions.map((r) => (
              <option key={r.requisitionId} value={r.requisitionId}>
                {r.reqCode} · {r.title}
              </option>
            ))}
          </select>
          <div className="sp" />
          <input className="fsel" type="search" placeholder="Search name, mobile, email, company" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </FreezeTop>
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {loading ? (
          <Loading />
        ) : (
          <section className="sec">
            <div>
              <table className="dg">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Position</th>
                    <th>Source</th>
                    <th>Call</th>
                    <th>Screening</th>
                    <th>Stage</th>
                    <th className="rt">ATS</th>
                    <th>CTC · expected</th>
                    <th>Next step</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => {
                    const canSchedule = c.screeningStatus === 'Shortlisted' && isInterviewPhase(c.stageId);
                    return (
                      <tr key={c.applicationId} className="r">
                        <td>
                          <span className="person">
                            <Avatar name={c.fullName} />
                            <span style={{ minWidth: 0 }}>
                              <Link className="link" style={{ fontWeight: 600 }} to={`/candidates/${c.applicationId}`}>
                                {c.fullName}
                              </Link>
                              <div className="sub">
                                {c.experienceYrs} yrs{c.currentCompany ? ` · ${c.currentCompany}` : ''}
                              </div>
                            </span>
                          </span>
                        </td>
                        <td>
                          <div className="ell" style={{ maxWidth: 180 }}>
                            {c.title}
                          </div>
                          <div className="sub">
                            {c.reqCode}
                            {isHr ? ` · ${c.recruiterName}` : ''}
                          </div>
                        </td>
                        <td>{c.sourceName}</td>
                        <td>
                          <Pill tone={callTone[c.callStatus] ?? 'gray'}>{c.callStatus}</Pill>
                          {c.callbackAt && <div className="sub">Call back {c.callbackAt.slice(11, 16)} · {formatDate(c.callbackAt.slice(0, 10))}</div>}
                        </td>
                        <td>{c.screeningStatus}</td>
                        <td>{c.stageName ? <Pill tone={stageTone(c)}>{c.stageName}</Pill> : <span className="mu2">–</span>}</td>
                        <td className="rt num">{c.atsScore !== null ? `${Math.round(c.atsScore)}%` : <span className="mu2">–</span>}</td>
                        <td className="num">
                          {c.ctcLpa !== null ? c.ctcLpa : '–'}
                          {c.expectedCtcLpa !== null ? ` · ${c.expectedCtcLpa}` : ''} <span className="mu">LPA</span>
                          {c.noticePeriod && <div className="sub">{c.noticePeriod} notice</div>}
                        </td>
                        <td>
                          {(() => {
                            const a = nextAction(c);
                            if (!a && isInInterview(c.stageId) && c.screeningStatus === 'Shortlisted')
                              return (
                                <span className="ns ns-info">
                                  <Icon name="calendar-clock" size={14} />
                                  In {c.stageName}
                                </span>
                              );
                            if (!a) return c.stageId === 9 && c.kekaPushedOn ? <span className="ns ns-ok"><Icon name="circle-check" size={14} />In KEKA</span> : <span className="ns ns-mu"><Icon name="circle-x" size={14} />No action</span>;
                            return (
                              <Link className="ns ns-act linkbtn" to={nextActionLink(c)} title={`Added ${formatDate(c.createdOn.slice(0, 10))}`}>
                                <Icon name={a.icon} size={14} />
                                {a.text}
                              </Link>
                            );
                          })()}
                        </td>
                        <td className="rowacts">
                          <ActionMenu
                            actions={[
                              { label: 'Open candidate', icon: 'eye', onSelect: () => navigate(`/candidates/${c.applicationId}`) },
                              { label: 'Activity', icon: 'history', onSelect: () => navigate(`/candidates/${c.applicationId}?tab=act`) },
                              { label: 'Log call / screening', icon: 'phone', onSelect: () => navigate('/screening-calling') },
                              canSchedule
                                ? { label: 'Schedule interview', icon: 'calendar-plus', onSelect: () => setAction({ kind: 'schedule', preset: { applicationId: c.applicationId } }) }
                                : { label: 'Schedule interview', icon: 'calendar-plus', disabledReason: 'Shortlist the candidate first' },
                              { label: 'Open requisition', icon: 'briefcase', onSelect: () => navigate(`/requisitions/${c.requisitionId}`) },
                              { label: 'Send email', icon: 'send', planned: true },
                              { label: 'Delete candidate', icon: 'trash-2', danger: true, separator: true, onSelect: () => setDeleting(c) },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {!shown.length && (
                    <tr>
                      <td colSpan={10}>
                        <div className="empty">
                          <b>No candidates here</b>Change the filters, or add a candidate to a requisition.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="gfoot">
              <span className="num">
                {shown.length} candidate{shown.length === 1 ? '' : 's'}
              </span>
            </div>
          </section>
        )}
      </div>
      <InterviewActionHost action={action} onClose={() => setAction(null)} onDone={(d) => navigate(`/interviews/${d.interviewId}`)} />
      {adding && (
        <AddCandidatePanel
          onClose={() => setAdding(false)}
          onAdded={(saved, another) => {
            if (!another) navigate(`/candidates/${saved.applicationId}`);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.fullName}?`}
          confirmText="Delete candidate"
          danger
          busy={deleteBusy}
          onCancel={() => {
            if (!deleteBusy) setDeleting(null);
          }}
          onConfirm={() => void deleteCandidate()}
        >
          {deleting.fullName} will be removed from {deleting.reqCode} and from every list. Open interviews on this requisition
          are cancelled. Their other requisitions are not affected. If they are added to {deleting.reqCode} again, the profile
          starts from the beginning (Not called, Pending).
        </ConfirmDialog>
      )}
    </div>
  );
}
