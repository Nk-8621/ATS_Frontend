import { noticeLabel } from '../../shared/helpers/notice';
import { useCallback, useEffect, useState } from 'react';
import { STAGE_ID_BY_NAME, STAGE_NAME } from '../../shared/constants/stages';
import { isRejectedOutcome, nextStagesOf } from '../../shared/helpers/stageRules';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ActionMenu } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { Icon, type IconName } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { Pill } from '../../shared/components/pill/Pill';
import { PLANNED_TIP, PlannedChip } from '../../shared/components/planned/Planned';
import { useToast } from '../../shared/components/toast/Toast';
import { formatDate } from '../../shared/helpers/dates';
import type { InterviewDetail, InterviewListItem } from '../../shared/models/interviews';
import { interviewsService } from '../../shared/services/api/interviews.service';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import { InterviewActionHost, interviewMenu, type IvAction } from './InterviewActions';
import {
  MODE_ICON,
  RecPill,
  SCALE,
  Stars,
  StatusPill,
  dayLabel,
  detailsText,
  inviteText,
  endOf,
  errorText,
  canMarkHeld,
  inProgress,
  ivState,
  ivTitle,
  needsStatus,
  parseLocal,
  relTime,
  submittedCount,
  timeRange,
  whenLabel,
} from './interviewUi';

/* Interview details: schedule, panel, scorecards and panel decision, candidate and job, history and activity. */

const ROUND_ICON: Record<string, IconName> = { HR: 'handshake', Managerial: 'briefcase', Client: 'building', Technical: 'code' };
const EVENT_ICON: Record<string, IconName> = {
  Scheduled: 'calendar-plus',
  Rescheduled: 'calendar-clock',
  Edited: 'pencil',
  Cancelled: 'circle-x',
  NoShow: 'user-x',
  Feedback: 'message',
};
/** Stage after a "Further round" decision (Round 1 → Round 2, Round 2 → HR Round). */
/** Pipeline step of a stage name (paired stages share a step); -1 when unknown. */

export default function InterviewDetailsPage() {
  const { interviewId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [d, setD] = useState<InterviewDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);
  const [view, setView] = useState<'grid' | 'detail'>('grid');
  const [stageChange, setStageChange] = useState<[number, string] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setD(await interviewsService.get(Number(interviewId)));
    } catch (e) {
      setError(errorText(e));
    }
  }, [interviewId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error)
    return (
      <div className="page">
        <div style={{ padding: 24 }}>
          <Banner kind="error">{error}</Banner>
          <Link to="/interviews">Back to Interviews</Link>
        </div>
      </div>
    );
  if (!d) return <Loading />;

  const s = ivState(d);
  const cx = s === 'cx' || s === 'ns';
  const ended = endOf(d) <= new Date();
  const noScorecard = d.scorecards.length === 0;
  const menu = interviewMenu(d, setAction, undefined, () => toast('Interview details copied'));

  const moveStage = async () => {
    if (!stageChange) return;
    setBusy(true);
    try {
      await pipelineService.updateStage([d.applicationId], stageChange[0]);
      toast(`${d.candidateName} moved to ${stageChange[1]}`);
      setStageChange(null);
      await load();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const banner = cx ? (
    <div className="dbanner b-gray">
      <Icon name={s === 'ns' ? 'user-x' : 'circle-x'} size={16} />
      <span>
        {s === 'ns' ? 'Marked as no-show' : 'Cancelled'}
        {d.cancelledOn ? ` on ${formatDate(d.cancelledOn.slice(0, 10))}` : ''} · {d.cancelReason}
      </span>
    </div>
  ) : s === 'up' ? (
    <div className={`dbanner ${inProgress(d) ? 'b-teal' : 'b-info'}`}>
      <Icon name="calendar-clock" size={16} />
      <span>
        {inProgress(d) ? `In progress · ends at ${timeRange(d).split(' – ')[1]}` : `Starts ${relTime(parseLocal(d.scheduledAt))}`}
        {d.rescheduleCount > 0 ? ` · rescheduled ${d.rescheduleCount} time${d.rescheduleCount > 1 ? 's' : ''}` : ''}
      </span>
    </div>
  ) : s === 'due' ? (
    <div className="dbanner b-warn">
      <Icon name="alert" size={16} />
      <span>
        {needsStatus(d)
          ? `Interview time ended ${relTime(endOf(d))}. Record what happened (held, rescheduled, cancelled or no-show) before adding feedback.`
          : `Interview held. ${submittedCount(d)} of ${d.panel.length} scorecards submitted.`}
      </span>
    </div>
  ) : (
    <div className="dbanner b-ok">
      <Icon name="circle-check" size={16} />
      <span>
        All scorecards in · panel recommendation <b>{d.outcome}</b> · average {d.averageRating}/5
      </span>
    </div>
  );

  const main = d.criteria.filter((c) => !c.isRoleSpecific);
  const role = d.criteria.filter((c) => c.isRoleSpecific);
  const ratingOf = (interviewerId: number, criterion: string) =>
    d.scorecards.find((x) => x.interviewerId === interviewerId)?.ratings.find((r) => r.criterion === criterion)?.rating;
  const avg = (vals: (number | undefined)[]) => {
    const n = vals.filter((x): x is number => !!x);
    return n.length ? (n.reduce((a, b) => a + b, 0) / n.length).toFixed(1) : '–';
  };
  const stage = d.candidateStage;
  /** After this round is completed (not rejected): move the candidate to this round's stage, or to Selected after the HR Round. */
  const candidateStageId = stage ? STAGE_ID_BY_NAME[stage] ?? null : null;
  const nextId =
    d.status !== 'Completed' || isRejectedOutcome(d.outcome)
      ? undefined
      : nextStagesOf(candidateStageId).includes(d.stageId)
        ? d.stageId
        : d.stageId === 6 && candidateStageId === 6
          ? 7
          : undefined;
  const next: [number, string] | undefined = nextId ? [nextId, STAGE_NAME[nextId]] : undefined;

  const history: InterviewListItem[] = [...d.otherRounds, d].sort((a, b) => parseLocal(a.scheduledAt).getTime() - parseLocal(b.scheduledAt).getTime());

  return (
    <div className="page">
      <div className="rec-h">
        <nav className="bc" aria-label="Breadcrumb">
          <span className="bc-i">
            <Link to="/interviews">Interviews</Link>
          </span>
          <span className="bc-i">
            <Icon name="chevron-right" size={12} />
            <Link to={`/candidates/${d.applicationId}?tab=ivw`}>{d.candidateName}</Link>
          </span>
          <span className="bc-i">
            <Icon name="chevron-right" size={12} />
            <span>{d.roundName}</span>
          </span>
        </nav>
        <div className="rec-title">
          <div className={`ivh-ic t-${d.roundType.toLowerCase()}`}>
            <Icon name={ROUND_ICON[d.roundType] ?? 'code'} size={20} />
          </div>
          <h1>
            {ivTitle(d)} interview <span className="code">· {d.candidateName}</span>
          </h1>
          <StatusPill v={d} />
          <div style={{ flex: 1 }} />
          {cx ? (
            <button type="button" className="btn" onClick={() => setAction({ kind: 'schedule', preset: { applicationId: d.applicationId } })}>
              <Icon name="calendar-plus" size={15} />
              Schedule again
            </button>
          ) : (
            <>
              {d.status === 'Scheduled' && canMarkHeld(d) ? (
                <button type="button" className="btn" onClick={() => setAction({ kind: 'status', v: d })}>
                  <Icon name="list-checks" size={15} />
                  Update status
                </button>
              ) : (
                ended &&
                s !== 'done' && (
                  <button type="button" className="btn" onClick={() => setAction({ kind: 'feedback', interviewId: d.interviewId })}>
                    <Icon name="message-plus" size={15} />
                    Give feedback
                  </button>
                )
              )}
              {s !== 'done' && noScorecard && (
                <button type="button" className="btn o" onClick={() => setAction({ kind: 'reschedule', v: d })}>
                  <Icon name="calendar-clock" size={15} />
                  Reschedule
                </button>
              )}
              {s !== 'done' && (
                <button type="button" className="btn o" onClick={() => setAction({ kind: 'edit', interviewId: d.interviewId })}>
                  <Icon name="pencil" size={15} />
                  Edit
                </button>
              )}
              <ActionMenu actions={menu} />
            </>
          )}
        </div>
        <div className="hfields">
          {(
            [
              ['Candidate', d.candidateName],
              ['Position', d.title],
              ['Date', formatDate(d.scheduledAt.slice(0, 10))],
              ['Time', timeRange(d)],
              ['Mode', d.mode],
              ['Panel', d.panel.map((p) => p.fullName.split(' ')[0]).join(', ')],
              ['Feedback', cx ? '–' : !ended ? 'After interview' : `${submittedCount(d)} of ${d.panel.length}`],
            ] as [string, string][]
          ).map(([l, x]) => (
            <div key={l} className="hf">
              <small>{l}</small>
              <b className="num">{x}</b>
            </div>
          ))}
        </div>
        <div style={{ height: 12 }} />
      </div>

      <div className="ivd-body">
        {banner}
        <div className="ivd-grid">
          <div className="stack16">
            {/* schedule */}
            <section className="sec">
              <div className="sec-h">
                <h3>Schedule &amp; logistics</h3>
                <span className="sp" />
                {!cx && (
                  <button
                    type="button"
                    className="cb"
                    onClick={() => {
                      void navigator.clipboard?.writeText(detailsText(d, d.candidateNote)).catch(() => undefined);
                      toast('Interview details copied');
                    }}
                  >
                    <Icon name="copy" size={15} />
                    Copy details
                  </button>
                )}
              </div>
              <div className="sec-b">
                <div className="sched">
                  <div className="sd">
                    <span className="ic2">
                      <Icon name="calendar" size={18} />
                    </span>
                    <div>
                      <small>Date</small>
                      <b className={cx ? 'strike' : ''}>{dayLabel(parseLocal(d.scheduledAt))}</b>
                    </div>
                  </div>
                  <div className="sd">
                    <span className="ic2">
                      <Icon name="clock" size={18} />
                    </span>
                    <div>
                      <small>Time</small>
                      <b className="num">{timeRange(d)}</b>
                      <span className="mu mini"> · {d.durationMin} min · IST</span>
                    </div>
                  </div>
                  <div className="sd">
                    <span className="ic2">
                      <Icon name={MODE_ICON[d.mode]} size={18} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <small>{d.mode} interview</small>
                      <b>{d.mode === 'Offline' ? d.location : d.mode === 'Telephonic' ? `+91 ${d.contactPhone} · recruiter calls` : d.platform}</b>
                      {d.mode === 'Online' && d.meetingLink && (
                        <div className="linkrow">
                          <span className="mono ell">{d.meetingLink}</span>
                          <button
                            type="button"
                            className="btn o xs"
                            onClick={() => {
                              void navigator.clipboard?.writeText(d.meetingLink ?? '').catch(() => undefined);
                              toast('Link copied');
                            }}
                          >
                            <Icon name="copy" size={13} />
                            Copy
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="sd">
                    <span className="ic2">
                      <Icon name="layers" size={18} />
                    </span>
                    <div>
                      <small>Round</small>
                      <b>{ivTitle(d)}</b>
                      <span className="mu mini"> · scheduled by {d.scheduledByName}</span>
                    </div>
                  </div>
                </div>
                {d.candidateNote && (
                  <div className="notebox">
                    <small>Instructions to the candidate</small>
                    <div>{d.candidateNote}</div>
                  </div>
                )}
                {d.panelNote && (
                  <div className="notebox">
                    <small>Note for the panel</small>
                    <div>{d.panelNote}</div>
                  </div>
                )}
                {!cx && d.mode === 'Online' && (
                  <div className="hint-line">
                    <Icon name="info" size={14} />
                    Meeting links are pasted by the recruiter in Phase 1. Auto-created Teams / Meet / Zoom links <PlannedChip text="Soon" />
                  </div>
                )}
              </div>
            </section>

            {/* invite for the candidate (HR, 23 Dec): the recruiter sends it with the JD file */}
            {!cx && d.status === 'Scheduled' && (
              <section className="sec">
                <div className="sec-h">
                  <h3>Invite for the candidate</h3>
                  <span className="sp" />
                  <button
                    type="button"
                    className="cb"
                    onClick={() => {
                      void navigator.clipboard?.writeText(inviteText(d)).catch(() => undefined);
                      toast('Invite copied');
                    }}
                  >
                    <Icon name="copy" size={15} />
                    Copy invite
                  </button>
                  {d.candidate.jdFileName && (
                    <button
                      type="button"
                      className="cb"
                      onClick={() => {
                        jobDescriptionsService
                          .getFile(d.requisitionId)
                          .then((f) => {
                            const url = URL.createObjectURL(f.blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = f.fileName ?? d.candidate.jdFileName ?? 'JD';
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(url), 1000);
                          })
                          .catch((e) => toast(errorText(e), 'error'));
                      }}
                    >
                      <Icon name="download" size={15} />
                      Download JD
                    </button>
                  )}
                </div>
                <div className="sec-b">
                  <pre className="notebox" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
                    {inviteText(d)}
                  </pre>
                  <div className="hint-line">
                    <Icon name="info" size={14} />
                    {d.candidate.jdFileName
                      ? `Send this to ${d.candidateName} (${d.candidate.email}) from Outlook or WhatsApp with the JD file ${d.candidate.jdFileName}.`
                      : 'No JD file is attached to this requisition. Attach it on Job descriptions to send it with the invite.'}
                  </div>
                </div>
              </section>
            )}

            {/* panel */}
            <section className="sec">
              <div className="sec-h">
                <h3>Interview panel</h3>
                <span className="mu" style={{ marginLeft: 4 }}>
                  ({d.panel.length})
                </span>
                <span className="sp" />
                {!cx && s !== 'done' && (
                  <button type="button" className="cb" onClick={() => setAction({ kind: 'edit', interviewId: d.interviewId })}>
                    <Icon name="user-plus" size={15} />
                    Change panel
                  </button>
                )}
              </div>
              {d.panel.map((p) => {
                const f = d.scorecards.find((x) => x.interviewerId === p.interviewerId);
                return (
                  <div key={p.interviewerId} className="pm">
                    <Avatar name={p.fullName} size="md" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b>{p.fullName}</b>
                      {p.isLead && <span className="tchip">Lead</span>}
                      <div className="sub">{p.title}</div>
                    </div>
                    <span className="mu2 planned mini" title={PLANNED_TIP}>
                      RSVP <PlannedChip text="Soon" />
                    </span>
                    <div className="pm-f">
                      {cx ? (
                        <span className="mu2">–</span>
                      ) : f ? (
                        <>
                          <RecPill value={f.recommendation} /> <Stars value={f.overallRating} />
                        </>
                      ) : !ended ? (
                        <span className="mu mini">Feedback after the interview</span>
                      ) : (
                        <>
                          <Pill tone="warn">Pending</Pill>
                          <button type="button" className="btn sm" onClick={() => setAction({ kind: 'feedback', interviewId: d.interviewId, interviewerId: p.interviewerId })}>
                            Record
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>

            {/* feedback */}
            {!cx && (
              <section className="sec">
                <div className="sec-h">
                  <h3>Feedback &amp; evaluation</h3>
                  {ended && (
                    <span className="mu" style={{ marginLeft: 4 }}>
                      {submittedCount(d)} of {d.panel.length} scorecards
                    </span>
                  )}
                  <span className="sp" />
                  {d.scorecards.length > 0 && (
                    <div className="seg" role="group" aria-label="Scorecard view">
                      <button type="button" className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>
                        Grid
                      </button>
                      <button type="button" className={view === 'detail' ? 'on' : ''} onClick={() => setView('detail')}>
                        Detailed
                      </button>
                    </div>
                  )}
                </div>
                <div className="sec-b">
                  {!ended ? (
                    <div className="lock">
                      <Icon name="lock" size={15} />
                      <span>Scorecards open when the interview ends ({whenLabel(endOf(d))}).</span>
                    </div>
                  ) : (
                    <>
                      {d.outcome && (
                        <div className="decision">
                          <div>
                            <small>Panel recommendation</small>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                              <RecPill value={d.outcome} />
                              <span className="mu">
                                average {d.averageRating}/5 · {d.scorecards.length} scorecard{d.scorecards.length > 1 ? 's' : ''}
                              </span>
                            </div>
                          </div>
                          <span className="sp" />
                          {stage === 'Rejected' ? (
                            <span className="mu">Candidate is rejected.</span>
                          ) : (
                            <>
                              {next && (
                                <button type="button" className={d.outcome && !isRejectedOutcome(d.outcome) && d.outcome !== 'On hold' ? 'btn' : 'btn o'} onClick={() => setStageChange(next)}>
                                  <Icon name={next[0] === 7 ? 'badge-check' : 'arrow-right'} size={15} />
                                  Move to {next[1]}
                                </button>
                              )}
                              <button type="button" className="btn o" onClick={() => setStageChange([10, 'Rejected'])}>
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      {d.scorecards.length === 0 ? (
                        <div className="empty">
                          <b>No scorecards yet</b>Record each panel member's feedback.
                          <div style={{ marginTop: 12 }}>
                            <button type="button" className="btn" onClick={() => setAction(d.status === 'Scheduled' ? { kind: 'status', v: d } : { kind: 'feedback', interviewId: d.interviewId })}>
                              <Icon name="message-plus" size={15} />
                              {d.status === 'Scheduled' ? 'Update status' : 'Give feedback'}
                            </button>
                          </div>
                        </div>
                      ) : view === 'grid' ? (
                        <div className="sc">
                          <table className="dg scg">
                            <thead>
                              <tr>
                                <th>Criterion</th>
                                {d.scorecards.map((f) => (
                                  <th key={f.interviewerId} className="rt">
                                    {f.interviewerName.split(' ')[0]}
                                  </th>
                                ))}
                                <th className="rt">Average</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...main, ...role].map((c, i) => (
                                <tr key={c.name} className={`r${i === main.length ? ' sep' : ''}`}>
                                  <td>
                                    {c.isRoleSpecific && <span className="mu">Role · </span>}
                                    {c.name}
                                  </td>
                                  {d.scorecards.map((f) => {
                                    const n = ratingOf(f.interviewerId, c.name);
                                    return (
                                      <td key={f.interviewerId} className="rt">
                                        {n ? <span className={`sc${n}`} title={SCALE[n]}>{n}</span> : '–'}
                                      </td>
                                    );
                                  })}
                                  <td className="rt num">
                                    <b>{avg(d.scorecards.map((f) => ratingOf(f.interviewerId, c.name)))}</b>
                                  </td>
                                </tr>
                              ))}
                              <tr className="r tot">
                                <td>Overall rating</td>
                                {d.scorecards.map((f) => (
                                  <td key={f.interviewerId} className="rt">
                                    <span className={`sc${f.overallRating}`}>{f.overallRating}</span>
                                  </td>
                                ))}
                                <td className="rt num">
                                  <b>{avg(d.scorecards.map((f) => f.overallRating))}</b>
                                </td>
                              </tr>
                              <tr className="r">
                                <td>Recommendation</td>
                                {d.scorecards.map((f) => (
                                  <td key={f.interviewerId} className="rt">
                                    <RecPill value={f.recommendation} />
                                  </td>
                                ))}
                                <td className="rt">{d.outcome ? <RecPill value={d.outcome} /> : <span className="mu2">Waiting</span>}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        d.scorecards.map((f) => (
                          <div key={f.interviewerId} className="fbcard">
                            <div className="fbh">
                              <Avatar name={f.interviewerName} size="xs" />
                              <b>{f.interviewerName}</b>
                              <span className="mu mini">
                                {whenLabel(new Date(`${f.recordedOn}Z`))} · recorded by {f.recordedByName}
                              </span>
                              <span className="sp" />
                              <Stars value={f.overallRating} />
                              <RecPill value={f.recommendation} />
                              {s !== 'done' && (
                                <button type="button" className="ib sm" aria-label="Edit scorecard" onClick={() => setAction({ kind: 'feedback', interviewId: d.interviewId, interviewerId: f.interviewerId })}>
                                  <Icon name="pencil" size={14} />
                                </button>
                              )}
                            </div>
                            <div className="fbg">
                              <div>
                                <small>Strengths</small>
                                <p>{f.strengths}</p>
                              </div>
                              <div>
                                <small>Areas for improvement</small>
                                <p>{f.improvements || '–'}</p>
                              </div>
                            </div>
                            <div>
                              <small>Comments</small>
                              <p>{f.comments}</p>
                            </div>
                          </div>
                        ))
                      )}
                      {s === 'due' && d.scorecards.length > 0 && (
                        <div className="hint-line">
                          <Icon name="info" size={14} />
                          {d.panel.filter((p) => !p.submitted).map((p) => p.fullName).join(', ')} still to submit. The decision appears when all scorecards are in.
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}

            {/* criteria */}
            <section className="sec">
              <div className="sec-h">
                <h3>Evaluation criteria</h3>
                <span className="mu" style={{ marginLeft: 4 }}>
                  {d.roundType} scorecard · 5-point scale
                </span>
              </div>
              <div className="sec-b">
                {main.map((c) => (
                  <div key={c.name} className="crit">
                    <b>{c.name}</b>
                    <span className="mu">{c.hint}</span>
                  </div>
                ))}
                <div className="crit">
                  <b>Role-specific competencies</b>
                  <span>
                    {role.map((c) => (
                      <span key={c.name} className="tchip">
                        {c.name}
                      </span>
                    ))}
                  </span>
                </div>
                <div className="scale">
                  {SCALE.slice(1).map((l, i) => (
                    <span key={l}>
                      <b>{i + 1}</b>
                      {l}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* side */}
          <div className="stack16">
            <section className="sec">
              <div className="sec-h">
                <h3>Candidate</h3>
                <span className="sp" />
                <button type="button" className="cb" onClick={() => navigate(`/candidates/${d.applicationId}`)}>
                  Profile <Icon name="arrow-right" size={14} />
                </button>
              </div>
              <div className="sec-b">
                <div className="cmini">
                  <Avatar name={d.candidateName} size="md" />
                  <div style={{ minWidth: 0 }}>
                    <b>{d.candidateName}</b>
                    <div className="sub">
                      {d.currentCompany ? `${d.currentCompany} · ` : ''}
                      {d.experienceYrs} yrs
                    </div>
                  </div>
                </div>
                {(
                  [
                    ['Location', d.candidate.location],
                    ['Qualification', d.candidate.qualification],
                    ['Current CTC', d.candidate.ctcLpa !== null ? `${d.candidate.ctcLpa} LPA` : null],
                    ['Expected CTC', d.candidate.expectedCtcLpa !== null ? `${d.candidate.expectedCtcLpa} LPA` : null],
                    ['Notice period', noticeLabel(d.candidate.noticePeriod, d.candidate.lastWorkingDay)],
                    ['Mobile', `+91 ${d.candidate.mobile}`],
                    ['Email', d.candidate.email],
                  ] as [string, string | null][]
                ).map(([l, x]) => (
                  <div key={l} className="ro2">
                    <label>{l}</label>
                    <div className="ell num">{x || '–'}</div>
                  </div>
                ))}
              </div>
            </section>
            <section className="sec">
              <div className="sec-h">
                <h3>Job &amp; application</h3>
              </div>
              <div className="sec-b">
                {(
                  [
                    ['Position', d.title],
                    ['Requisition', d.reqCode],
                    ['Hiring for', d.candidate.hireType === 'Client' ? d.candidate.clientName ?? 'Client' : 'Internal'],
                    ['Location', d.candidate.requisitionLocation],
                    ['Recruiter', d.recruiterName],
                    ['Current stage', d.candidateStage ?? '–'],
                    ['Source', d.candidate.sourceName],
                    ['Applied on', formatDate(d.candidate.appliedOn.slice(0, 10))],
                  ] as [string, string][]
                ).map(([l, x]) => (
                  <div key={l} className="ro2">
                    <label>{l}</label>
                    <div>{x}</div>
                  </div>
                ))}
              </div>
            </section>
            <section className="sec">
              <div className="sec-h">
                <h3>Interview history</h3>
                <span className="mu" style={{ marginLeft: 4 }}>
                  ({history.length})
                </span>
              </div>
              <div className="sec-b" style={{ paddingTop: 6 }}>
                {history.map((x) => {
                  const cur = x.interviewId === d.interviewId;
                  const xs = ivState(x);
                  return (
                    <div
                      key={x.interviewId}
                      className={`hist${cur ? ' cur' : ''}`}
                      role={cur ? undefined : 'button'}
                      tabIndex={cur ? undefined : 0}
                      onClick={cur ? undefined : () => navigate(`/interviews/${x.interviewId}`)}
                    >
                      <span className={`hd s-${xs}`} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <b>{ivTitle(x)}</b>
                        {cur && <span className="tchip"> This interview</span>}
                        <div className="sub">{whenLabel(parseLocal(x.scheduledAt))}</div>
                      </div>
                      <div className="rt">
                        {xs === 'done' ? (
                          <>
                            <RecPill value={x.outcome} />
                            <div className="sub num">★ {x.averageRating}</div>
                          </>
                        ) : (
                          <StatusPill v={x} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
            <section className="sec">
              <div className="sec-h">
                <h3>Activity</h3>
              </div>
              <div className="sec-b" style={{ paddingTop: 2 }}>
                {d.events.map((e, i) => (
                  <div key={i} className="hist">
                    <span className="ic2" style={{ width: 28, height: 28 }}>
                      <Icon name={EVENT_ICON[e.eventType] ?? 'history'} size={14} />
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div>{e.details}</div>
                      <div className="sub">
                        {e.createdByName} · {whenLabel(new Date(`${e.createdOn}Z`))}
                      </div>
                    </div>
                  </div>
                ))}
                {!d.events.length && <div className="mu mini">No activity yet.</div>}
              </div>
            </section>
          </div>
        </div>
      </div>

      <InterviewActionHost action={action} onClose={() => setAction(null)} onDone={(x) => (x.interviewId === d.interviewId ? setD(x) : navigate(`/interviews/${x.interviewId}`))} />
      {stageChange && (
        <ConfirmDialog
          title={`Move ${d.candidateName} to ${stageChange[1]}?`}
          confirmText={`Move to ${stageChange[1]}`}
          danger={stageChange[0] === 10}
          busy={busy}
          onCancel={() => setStageChange(null)}
          onConfirm={() => void moveStage()}
        >
          The candidate is now at <b>{stage}</b>. The change is recorded in the status history.
        </ConfirmDialog>
      )}
    </div>
  );
}
