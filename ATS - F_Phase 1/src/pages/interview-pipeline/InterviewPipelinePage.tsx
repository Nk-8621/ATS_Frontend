import { canSubmitToClient, clearsClient, clientNameProblem, correctionKind, type CorrectionKind, interviewStageBlock, roundsCancelledBy, isBackwardStage, isForwardSkip, isPairSwitch, MOVE_BACK_HR_ONLY, panelRejectedMessage, panelRejectedRound, readyNextStage, skipMessage, stageBlockReason, suggestedNextStage } from '../../shared/helpers/stageRules';
import { ROUND_SHORT, roundLevel, roundsAtLevel, STAGE_NAME, isClientStage } from '../../shared/constants/stages';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ActionMenu } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon, type IconName } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { FreezeTop } from '../../shared/components/freeze-top/FreezeTop';
import type { InterviewRound, PipelineItem, PipelineStage, Requisition, UserSummary } from '../../shared/models/common';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { InterviewActionHost, type IvAction } from '../interviews/InterviewActions';
import { errorMessage } from '../../shared/helpers/errors';
import { formatDate } from '../../shared/helpers/dates';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';

/*
  Interview pipeline (Concept 02): shortlisted candidates by stage.
  List: stage tiles (click to show one stage), tick several to move them together, change one with its drop-down,
  interview rounds with ✓ when feedback is in, and the next step. Board: one column per stage with a "next stage" button.
  Candidates move one stage at a time (or to Rejected); the HR Manager can also move back. Rounds are scheduled from Interviews.
*/

const TONE: Record<number, string> = { 1: 'gray', 2: 'amber', 3: 'amber', 11: 'amber', 4: 'blue', 12: 'blue', 5: 'blue', 13: 'blue', 6: 'vio', 7: 'teal', 8: 'teal', 9: 'ok', 10: 'err' };
const REJECTED = 10;
/** Interview steps shown as chips on board cards: Round 1 / Client Round 1, Round 2 / Client Round 2, HR Round. */
const LEVELS = [1, 2, 3];

/** "Today, 17:00", "Tomorrow, 10:30", "Tue 15 Dec, 11:00" from an India-local date-time. */
function when(at: string): string {
  const d = new Date(at);
  const today = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(today)) / 86_400_000);
  const time = at.slice(11, 16);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Tomorrow, ${time}`;
  if (diff === -1) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}, ${time}`;
}
const isPast = (at: string) => new Date(at).getTime() <= Date.now();

/** The round to schedule next: the first interview step with no interview yet (the client round when the candidate is on the client path). */
const nextRound = (i: PipelineItem): number | null => {
  const level = LEVELS.find((l) => !i.interviews.some((v) => roundLevel(v.stageId) === l));
  if (!level) return null;
  const rounds = roundsAtLevel(level);
  if (rounds.length === 1) return rounds[0];
  const client = !!i.submittedToClient || isClientStage(i.stageId) || i.interviews.some((v) => roundLevel(v.stageId) === level - 1 && isClientStage(v.stageId));
  return client ? rounds[1] : rounds[0];
};

/** What clicking the Next step does: book a round, move the stage, open an interview, or go to Offers & onboarding. */
type StepAction =
  | { kind: 'schedule' }
  | { kind: 'move'; stageId: number }
  | { kind: 'interview'; interviewId: number }
  /** Record the interview status (held, rescheduled, cancelled, no-show), then the feedback. */
  | { kind: 'record'; interviewId: number }
  /** Shortlisted: ask whether the candidate goes to Interview Schedule or Client Submitted. */
  | { kind: 'track' }
  /** After internal Round 1 / Round 2 on a client hire: ask whether the profile goes to the client first (23 Dec). */
  | { kind: 'askClient' }
  | { kind: 'offers' };
type Step = { icon: IconName; text: string; tone: 'act' | 'warn' | 'info' | 'ok' | 'mu'; action?: StepAction };

const SELECTED = 7;
const OFFERED = 8;
const JOINED = 9;
const moveTo = (stageId: number | undefined, icon: IconName = 'arrow-right'): Step | null =>
  stageId ? { icon, text: `Move to ${STAGE_NAME[stageId]}`, tone: 'act', action: { kind: 'move', stageId } } : null;
const openInterview = (v: InterviewRound): StepAction | undefined => (v.interviewId ? { kind: 'interview', interviewId: v.interviewId } : undefined);

/** The one thing to do next for a candidate in the pipeline; every step with an action is clickable. */
export function pipelineNextStep(i: PipelineItem): Step {
  if (i.stageId === REJECTED) return { icon: 'circle-x', text: 'No action · rejected', tone: 'mu' };
  if (i.stageId === JOINED) return { icon: 'send', text: 'Enter in KEKA', tone: 'act', action: { kind: 'offers' } };
  if (i.stageId === OFFERED) return { icon: 'user-check', text: 'Confirm joining', tone: 'act', action: { kind: 'move', stageId: JOINED } };
  if (i.stageId === SELECTED) return { icon: 'file-signature', text: 'Release offer', tone: 'act', action: { kind: 'move', stageId: OFFERED } };
  const rejectedIn = panelRejectedRound(i.interviews);
  if (rejectedIn) return { icon: 'circle-x', text: `Rejected in ${rejectedIn} · move to Rejected`, tone: 'warn', action: { kind: 'move', stageId: REJECTED } };
  const due = i.interviews.find((v) => !v.feedback && (v.status === 'Held' || isPast(v.scheduledAt)));
  if (due) {
    const record: StepAction | undefined = due.interviewId ? { kind: 'record', interviewId: due.interviewId } : undefined;
    return due.status === 'Held'
      ? { icon: 'message', text: `Add ${due.roundName} feedback`, tone: 'warn', action: record }
      : { icon: 'list-checks', text: `Update ${due.roundName} status`, tone: 'warn', action: record };
  }
  const up = i.interviews.find((v) => !isPast(v.scheduledAt));
  if (up) return { icon: 'calendar-clock', text: `${up.roundName} · ${when(up.scheduledAt)}`, tone: 'info', action: openInterview(up) };
  // Shortlisted: ask Interview Schedule or Client Submitted; no date is needed here. In-house hires go to Interview Schedule.
  if (i.stageId === 1)
    return i.isClientHire === false ? moveTo(3)! : { icon: 'arrow-right', text: 'Move to Interview Schedule / Client Submitted', tone: 'act', action: { kind: 'track' } };
  // A booked round whose stage has not been moved yet (older records): move to that round's stage.
  const ready = readyNextStage(i.stageId, i.interviews);
  if (ready) return moveTo(ready)!;
  const nr = nextRound(i);
  // Client hire, internal round done: ask "submit to client?" before scheduling the next round.
  if (nr && canSubmitToClient(i)) return { icon: 'calendar-plus', text: `Schedule ${STAGE_NAME[nr]}`, tone: 'act', action: { kind: 'askClient' } };
  if (nr) return { icon: 'calendar-plus', text: `Schedule ${STAGE_NAME[nr]}`, tone: 'act', action: { kind: 'schedule' } };
  return moveTo(suggestedNextStage(i.stageId), 'badge-check') ?? { icon: 'list-checks', text: 'Decide: select or reject', tone: 'act' };
}

/** Selected, Offered and Joined: the interviews are history, so the list shows one short line (full list on the candidate page). */
function RoundsSummary({ rounds }: { rounds: InterviewRound[] }) {
  const done = rounds.filter((v) => v.feedback).length;
  if (!done) return <span className="mu2">–</span>;
  return (
    <span className="mu" title={rounds.map((v) => v.roundName).join(', ')}>
      {done} round{done > 1 ? 's' : ''} completed <Icon name="circle-check" size={14} />
    </span>
  );
}

function Rounds({ rounds }: { rounds: InterviewRound[] }) {
  if (!rounds.length) return <span className="mu2">–</span>;
  return (
    <>
      {rounds.map((v) => (
        <div key={v.stageId} className="round-line">
          <b>{v.roundName}</b>
          <span>{when(v.scheduledAt)}</span>
          {v.feedback ? (
            <span className="fb-ok" title={v.feedback}>
              <Icon name="circle-check" size={14} />
            </span>
          ) : v.status === 'Held' ? (
            <span className="fb-due" title="Interview held; feedback not added yet">
              · feedback due
            </span>
          ) : isPast(v.scheduledAt) ? (
            <span className="fb-due" title="Record whether the interview was held, rescheduled, cancelled or a no-show">
              · status pending
            </span>
          ) : null}
        </div>
      ))}
    </>
  );
}

export default function InterviewPipelinePage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();

  const [items, setItems] = useState<PipelineItem[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<'list' | 'board'>('list');
  const [recruiterFilter, setRecruiterFilter] = useState('');
  const [requisitionFilter, setRequisitionFilter] = useState('');
  const [q, setQ] = useState('');
  const [stageFilter, setStageFilter] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkStage, setBulkStage] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);
  /** Shortlisted candidate whose track is being chosen (Interview Schedule or Client Submitted). */
  /** Moving to Interview Schedule or Client Submitted: which candidates, the chosen stage and (for Client Submitted) the client. */
  const [trackDlg, setTrackDlg] = useState<{ ids: number[]; names: string; choose: boolean; track: number; client: string; error?: string } | null>(null);
  const openTrack = (ids: number[], track: number, choose: boolean) => {
    const chosen = items.filter((x) => ids.includes(x.applicationId));
    const first = chosen[0];
    setTrackDlg({
      ids,
      names: chosen.length === 1 ? first.candidateName : `${chosen.length} candidates`,
      choose,
      track,
      client: first?.submittedToClient ?? first?.requisitionClientName ?? '',
    });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(
        await pipelineService.list({
          requisitionId: requisitionFilter ? Number(requisitionFilter) : undefined,
          recruiterUserId: recruiterFilter ? Number(recruiterFilter) : undefined,
        }),
      );
      setSelected(new Set());
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [requisitionFilter, recruiterFilter]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  useEffect(() => {
    if (!user) return;
    pipelineService.stages().then(setStages).catch(() => setStages([]));
    requisitionsService.list().then(setRequisitions).catch(() => setRequisitions([]));
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [user, isHr]);

  /** "Submit to client?" asked before the next round after internal Round 1 / Round 2 (23 Dec). */
  const [askDlg, setAskDlg] = useState<{ item: PipelineItem; submit: boolean; client: string; error?: string } | null>(null);
  const submitToClient = async (item: PipelineItem, client: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await pipelineService.submitToClient(item.applicationId, client);
      replaceItems([updated]);
      setNotice({
        kind: 'success',
        text:
          item.stageId === 4
            ? `${item.candidateName} submitted to ${client}. Schedule Client Round 2 when the client gives a date.`
            : `${item.candidateName} submitted to ${client}. The HR Round is the client's manager round.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const replaceItems = (updated: PipelineItem[]) =>
    setItems((list) => list.map((i) => updated.find((u) => u.applicationId === i.applicationId) ?? i));

  const stageName = (id: number) => stages.find((s) => s.stageId === id)?.name ?? 'the new stage';

  /** The HR Manager's correction waiting for confirmation (moving back, reopening, switching track) and what it undoes. */
  const [corrDlg, setCorrDlg] = useState<{ ids: number[]; stageId: number; clientName?: string; kind: CorrectionKind; lines: { name: string; from: string; effects: string[] }[] } | null>(null);

  const changeStage = async (applicationIds: number[], stageId: number, clientName?: string, confirmed = false) => {
    // Rejected by an interview panel: only Rejected is allowed, for everyone; the API checks this too.
    if (stageId !== REJECTED) {
      const panelRejected = items.filter((i) => applicationIds.includes(i.applicationId) && panelRejectedRound(i.interviews));
      if (panelRejected.length) {
        setNotice({
          kind: 'error',
          text: `Rejected by an interview panel, so they can only be moved to Rejected. Not moved to ${stageName(stageId)}: ${panelRejected.map((i) => i.candidateName).join(', ')}.`,
        });
        return;
      }
    }
    // One stage at a time, for everyone (Rejected is always allowed); the API checks this too.
    const skipped = items.filter((i) => applicationIds.includes(i.applicationId) && isForwardSkip(stages, i.stageId, stageId));
    if (skipped.length) {
      setNotice({
        kind: 'error',
        text: `${skipMessage(skipped[0].stageId)} Not moved to ${stageName(stageId)}: ${skipped.map((i) => `${i.candidateName} (${i.stageName})`).join(', ')}.`,
      });
      return;
    }
    // Interview stages follow real interviews (booking, completed rounds); the API checks this too.
    const notReady = items.filter((i) => applicationIds.includes(i.applicationId) && interviewStageBlock(stages, i.stageId, stageId, i.interviews));
    if (notReady.length) {
      setNotice({
        kind: 'error',
        text: `${interviewStageBlock(stages, notReady[0].stageId, stageId, notReady[0].interviews)} Not moved: ${notReady.map((i) => i.candidateName).join(', ')}.`,
      });
      return;
    }
    // Forward only for recruiters, and no switching between paired stages; the API checks this too.
    if (!isHr) {
      const switched = items.filter((i) => applicationIds.includes(i.applicationId) && isPairSwitch(i.stageId, stageId));
      if (switched.length) {
        setNotice({
          kind: 'error',
          text: `Only the HR Manager can switch a candidate between paired stages. Not moved to ${stageName(stageId)}: ${switched.map((i) => `${i.candidateName} (${i.stageName})`).join(', ')}.`,
        });
        return;
      }
      const back = items.filter((i) => applicationIds.includes(i.applicationId) && isBackwardStage(stages, i.stageId, stageId));
      if (back.length) {
        setNotice({ kind: 'error', text: `${MOVE_BACK_HR_ONLY} Not moved to ${stageName(stageId)}: ${back.map((i) => `${i.candidateName} (${i.stageName})`).join(', ')}.` });
        return;
      }
    }
    // The HR Manager's corrections: warn first, saying what will be undone (agreed 23 Dec).
    if (isHr && !confirmed) {
      const corrections = items.filter((i) => applicationIds.includes(i.applicationId) && correctionKind(stages, i.stageId, stageId));
      if (corrections.length) {
        setCorrDlg({
          ids: applicationIds,
          stageId,
          clientName,
          kind: correctionKind(stages, corrections[0].stageId, stageId)!,
          lines: corrections.map((i) => ({
            name: i.candidateName,
            from: i.stageName,
            effects: [
              ...roundsCancelledBy(stages, i.stageId, stageId, i.interviews).map((v) => `${v.roundName} on ${when(v.scheduledAt)} will be cancelled`),
              ...(i.submittedToClient && clearsClient(i.stageId, stageId) ? [`Client "${i.submittedToClient}" will be cleared`] : []),
            ],
          })),
        });
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    // Rejecting cancels the candidate's open interviews (agreed 23 Dec; the API does it): say so.
    const hadOpen =
      stageId === REJECTED &&
      items.some((i) => applicationIds.includes(i.applicationId) && i.interviews.some((v) => v.status === 'Scheduled' || v.status === 'Held'));
    try {
      const updated = await pipelineService.updateStage(applicationIds, stageId, clientName);
      replaceItems(updated);
      const moved = updated.length === 1 ? `${updated[0].candidateName} moved to ${stageName(stageId)}.` : `${updated.length} candidates moved to ${stageName(stageId)}.`;
      setNotice({ kind: 'success', text: hadOpen ? `${moved} Open interviews were cancelled.` : moved });
      setSelected(new Set());
    } catch (err) {
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const base = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? items.filter((i) => i.candidateName.toLowerCase().includes(n)) : items;
  }, [items, q]);
  const list = stageFilter === null ? base : base.filter((i) => i.stageId === stageFilter);
  /** Shortlisted and Interview Schedule / Client Submitted have no interviews to show yet: those views show only the next step. */
  const showInterviews = stageFilter === null || ![1, 3, 11].includes(stageFilter);
  const allSelected = list.length > 0 && list.every((i) => selected.has(i.applicationId));
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const requisitionOptions = isHr && recruiterFilter ? requisitions.filter((r) => r.recruiterUserId === Number(recruiterFilter)) : requisitions;
  const forward = stages.filter((s) => s.stageId !== REJECTED);
  /** Why this candidate cannot be moved to this stage now (panel rejection, pair switch or a step back), or null. */
  const blockFor = (i: PipelineItem, toStageId: number): string | null => {
    const rejectedIn = panelRejectedRound(i.interviews);
    if (rejectedIn && toStageId !== REJECTED && toStageId !== i.stageId) return panelRejectedMessage(rejectedIn);
    return stageBlockReason(stages, isHr, i.stageId, toStageId, i.interviews, i.isClientHire !== false);
  };
  /** Stage tiles: one arrow per pipeline step; paired stages (e.g. Round 1 / Client Round 1) share an arrow. */
  const stepGroups = forward.reduce<PipelineStage[][]>((groups, st) => {
    const last = groups[groups.length - 1];
    if (last && st.sortOrder != null && last[0].sortOrder === st.sortOrder) last.push(st);
    else groups.push([st]);
    return groups;
  }, []);
  /** Stages this candidate can be moved to now: the current one, the next stage, Rejected (and, for the HR Manager, earlier stages). */
  const allowedStages = (i: PipelineItem) => stages.filter((s) => s.stageId === i.stageId || blockFor(i, s.stageId) === null);
  /** Bulk move: only stages every selected candidate can be moved to. */
  const bulkOptions = stages.filter((s) => items.filter((i) => selected.has(i.applicationId)).every((i) => s.stageId !== i.stageId && blockFor(i, s.stageId) === null));
  const bulkTarget = bulkOptions.some((s) => String(s.stageId) === bulkStage) ? bulkStage : String(bulkOptions[0]?.stageId ?? '');

  if (userLoading) return <Loading />;
  if (!user) return <Banner kind="error">{userError ?? 'Please sign in.'}</Banner>;

  const stepCell = (i: PipelineItem) => {
    const s = pipelineNextStep(i);
    const body = (
      <>
        <Icon name={s.icon} size={14} />
        {s.text}
      </>
    );
    const run = (a: StepAction) => {
      if (a.kind === 'schedule') setAction({ kind: 'schedule', preset: { applicationId: i.applicationId } });
      else if (a.kind === 'move') void changeStage([i.applicationId], a.stageId);
      else if (a.kind === 'interview') navigate(`/interviews/${a.interviewId}`);
      else if (a.kind === 'record') setAction({ kind: 'feedback', interviewId: a.interviewId });
      else if (a.kind === 'track') {
        openTrack([i.applicationId], 3, true);
      }
      else if (a.kind === 'askClient') setAskDlg({ item: i, submit: false, client: i.requisitionClientName ?? '' });
      else navigate('/offers');
    };
    return s.action ? (
      <button type="button" className={`ns ns-${s.tone} linkbtn`} disabled={busy} onClick={() => run(s.action!)}>
        {body}
      </button>
    ) : (
      <span className={`ns ns-${s.tone}`}>{body}</span>
    );
  };

  const stageSelect = (i: PipelineItem, cls = 'inline-sel') => (
    <select className={cls} style={{ width: 180, maxWidth: 'none' }} aria-label={`Stage of ${i.candidateName}`} value={i.stageId} disabled={busy} onChange={(e) => {
        const to = Number(e.target.value);
        // Client Submitted asks for the client the profile is sent to.
        if (to === 11) openTrack([i.applicationId], 11, false);
        else void changeStage([i.applicationId], to);
      }}>
      {stages.length === 0 && <option value={i.stageId}>{i.stageName}</option>}
      {allowedStages(i).map((s) => (
        <option key={s.stageId} value={s.stageId}>
          {s.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="page">
      <FreezeTop>
        <PageHeader
          title="Interview pipeline"
          crumbs={[{ label: 'Recruiting' }, { label: 'Interview pipeline' }]}
          subtitle={isHr ? (recruiterFilter ? 'One recruiter' : 'All recruiters') : 'Your candidates · one stage at a time'}
        />
        <div className="cbar">
          <div className="seg" role="tablist" aria-label="View">
            <button type="button" className={mode === 'list' ? 'on' : ''} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
              <Icon name="list-checks" size={15} />
              List
            </button>
            <button type="button" className={mode === 'board' ? 'on' : ''} aria-pressed={mode === 'board'} onClick={() => setMode('board')}>
              <Icon name="kanban" size={15} />
              Board
            </button>
          </div>
          <div className="vsep" />
          {mode === 'list' ? (
            selected.size ? (
              <>
                <span className="selinfo num">{selected.size} selected</span>
                <button type="button" className="cb" onClick={() => setSelected(new Set())}>
                  <Icon name="x" size={16} />
                  Clear
                </button>
                <span className="mu" style={{ margin: '0 6px 0 4px' }}>
                  Move to
                </span>
                <select className="fsel" aria-label="Move selected to" value={bulkTarget} disabled={!bulkOptions.length} title={bulkOptions.length ? undefined : 'The selected candidates have no next stage in common. Select candidates at the same stage.'} onChange={(e) => setBulkStage(e.target.value)}>
                  {!bulkOptions.length && <option value="">No common next stage</option>}
                  {bulkOptions.map((s) => (
                    <option key={s.stageId} value={s.stageId}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="cb pri" style={{ marginLeft: 6 }} disabled={busy || !bulkTarget} onClick={() => (Number(bulkTarget) === 11 ? openTrack([...selected], 11, false) : void changeStage([...selected], Number(bulkTarget)))}>
                  <Icon name="arrow-right" size={16} />
                  Apply
                </button>
              </>
            ) : (
              <span className="mu" style={{ paddingLeft: 6 }}>
                Tick candidates to move several at once.
              </span>
            )
          ) : (
            <span className="mu" style={{ paddingLeft: 6 }}>
              Use the button on a card to move it to the next stage.
            </span>
          )}
          <div className="sp" />
          {isHr && (
            <select
              className="fsel"
              aria-label="Recruiter"
              value={recruiterFilter}
              onChange={(e) => {
                setRecruiterFilter(e.target.value);
                setRequisitionFilter('');
              }}
            >
              <option value="">All recruiters</option>
              {recruiters.map((r) => (
                <option key={r.userId} value={r.userId}>
                  {r.fullName}
                </option>
              ))}
            </select>
          )}
          <select className="fsel" aria-label="Requisition" value={requisitionFilter} onChange={(e) => setRequisitionFilter(e.target.value)}>
            <option value="">All requisitions</option>
            {requisitionOptions.map((r) => (
              <option key={r.requisitionId} value={r.requisitionId}>
                {r.reqCode} · {r.title}
              </option>
            ))}
          </select>
          <label className="fbox" style={{ width: 170 }}>
            <Icon name="search" size={15} />
            <input placeholder="Candidate name" aria-label="Candidate name" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </FreezeTop>

      <div className="ivpad">
        {notice && (
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}
        {loadError && (
          <Banner kind="error">
            {loadError}{' '}
            <button type="button" className="link" onClick={() => void load()}>
              Try again
            </button>
          </Banner>
        )}
        {loading ? (
          <Loading text="Loading pipeline…" />
        ) : mode === 'board' ? (
          <div className="board">
            {forward.map((s) => {
              const col = base.filter((i) => i.stageId === s.stageId);
              return (
                <div key={s.stageId} className={`bcol c-${TONE[s.stageId] === 'gray' ? 'gray' : TONE[s.stageId]}`}>
                  <div className="bcol-h">
                    <b>{s.name}</b>
                    <span className="ct num">{col.length}</span>
                  </div>
                  <div className="bcol-b">
                    {col.map((i) => (
                      <div key={i.applicationId} className="bcard">
                        <div className="bc-top">
                          <Link className="link" to={`/candidates/${i.applicationId}`}>
                            {i.candidateName}
                          </Link>
                          {isHr && <Avatar name={i.recruiterName} size="xs" />}
                        </div>
                        <div className="sub ell">
                          {i.title} · {i.reqCode}
                        </div>
                        {i.interviews.length > 0 && (
                          <div className="bc-rounds">
                            {LEVELS.map((l) => {
                              const v = i.interviews.find((x) => roundLevel(x.stageId) === l);
                              const r = v?.stageId ?? roundsAtLevel(l)[0];
                              return (
                                <span key={l} className={v ? (v.feedback ? 'r-done' : isPast(v.scheduledAt) ? 'r-due' : 'r-up') : ''} title={v ? `${v.roundName} · ${when(v.scheduledAt)}` : roundsAtLevel(l).map((x) => STAGE_NAME[x]).join(' or ')}>
                                  {ROUND_SHORT[r]}
                                </span>
                              );
                            })}
                            <small className="mu">{i.interviews.filter((v) => v.feedback).length}/3 done</small>
                          </div>
                        )}
                        <div className="bc-ns">{stepCell(i)}</div>
                        <div className="bc-f">
                          {stepCell(i)}
                          <span className="sp" />
                          <ActionMenu
                            label={`Move ${i.candidateName}`}
                            actions={allowedStages(i)
                              .filter((x) => x.stageId !== i.stageId)
                              .map((x) => ({ label: x.name, danger: x.stageId === REJECTED, onSelect: () => void changeStage([i.applicationId], x.stageId) }))}
                          />
                        </div>
                      </div>
                    ))}
                    {!col.length && <div className="bempty">No candidates</div>}
                  </div>
                </div>
              );
            })}
            <div className="bcol c-err" style={{ flexBasis: 150 }}>
              <div className="bcol-h">
                <b>Rejected</b>
                <span className="ct num">{base.filter((i) => i.stageId === REJECTED).length}</span>
              </div>
              <div className="bcol-b">
                <button
                  type="button"
                  className="btn o xs"
                  onClick={() => {
                    setStageFilter(REJECTED);
                    setMode('list');
                  }}
                >
                  View in list
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="chevs" role="list" aria-label="Candidates by stage">
              {stepGroups.map((group) => {
                if (group.length === 1) {
                  const s = group[0];
                  const c = base.filter((i) => i.stageId === s.stageId).length;
                  return (
                    <button
                      key={s.stageId}
                      type="button"
                      className={`chev t-${TONE[s.stageId]}${stageFilter === s.stageId ? ' on' : ''}${c ? '' : ' zero'}`}
                      title={`Show ${s.name} only`}
                      onClick={() => setStageFilter(stageFilter === s.stageId ? null : s.stageId)}
                    >
                      <b className="num">{c}</b>
                      <span>{s.name}</span>
                    </button>
                  );
                }
                // A pair (e.g. Round 1 / Client Round 1) shares one arrow: both stages, each with its own count.
                const total = base.filter((i) => group.some((g) => g.stageId === i.stageId)).length;
                return (
                  <div key={group[0].stageId} className={`chev pair t-${TONE[group[0].stageId]}${group.some((g) => g.stageId === stageFilter) ? ' on' : ''}${total ? '' : ' zero'}`}>
                    {group.map((s, k) => {
                      const c = base.filter((i) => i.stageId === s.stageId).length;
                      return (
                        <button
                          key={s.stageId}
                          type="button"
                          className={`chev-half${stageFilter === s.stageId ? ' on' : ''}${k ? ' second' : ''}`}
                          title={`Show ${s.name} only`}
                          onClick={() => setStageFilter(stageFilter === s.stageId ? null : s.stageId)}
                        >
                          <b className="num">{c}</b>
                          <span>{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              <button type="button" className={`chev-rej${stageFilter === REJECTED ? ' on' : ''}`} title="Show Rejected only" onClick={() => setStageFilter(stageFilter === REJECTED ? null : REJECTED)}>
                <b className="num">{base.filter((i) => i.stageId === REJECTED).length}</b>
                <span>Rejected</span>
              </button>
            </div>
            {stageFilter !== null && (
              <div className="msgbar">
                <Icon name="list-filter" size={16} />
                <span>
                  Showing <b>{stageName(stageFilter)}</b> only.{' '}
                  <button type="button" className="link" onClick={() => setStageFilter(null)}>
                    Show all stages
                  </button>
                </span>
              </div>
            )}
            <section className="sec">
              <table className="dg">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={allSelected}
                        onChange={() => setSelected(allSelected ? new Set() : new Set(list.map((i) => i.applicationId)))}
                      />
                    </th>
                    <th>Candidate</th>
                    <th>Requisition</th>
                    <th>Stage</th>
                    {showInterviews && <th>Interviews</th>}
                    <th style={{ minWidth: 150 }}>Next step</th>
                    {showInterviews && <th aria-label="Interviews" />}
                  </tr>
                </thead>
                <tbody>
                  {list.map((i) => (
                    <tr key={i.applicationId} className={`r${selected.has(i.applicationId) ? ' sel' : ''}`}>
                      <td>
                        <input type="checkbox" aria-label={`Select ${i.candidateName}`} checked={selected.has(i.applicationId)} onChange={() => toggle(i.applicationId)} />
                      </td>
                      <td>
                        <span className="person">
                          <Avatar name={i.candidateName} />
                          <span style={{ minWidth: 0 }}>
                            <Link className="link" style={{ fontWeight: 600 }} to={`/candidates/${i.applicationId}`}>
                              {i.candidateName}
                            </Link>
                            <div className="sub num">{i.mobile}</div>
                          </span>
                        </span>
                      </td>
                      <td>
                        {i.title}
                        <div className="sub">
                          {i.reqCode}
                          {isHr ? ` · ${i.recruiterName}` : ''}
                        </div>
                      </td>
                      <td>
                        {stageSelect(i)}
                        {i.submittedToClient && (isClientStage(i.stageId) || i.submittedToClientOn) && (
                          <div className="mu mini" style={{ marginTop: 3 }}>
                            {isClientStage(i.stageId) ? 'Client' : 'Submitted to'}: {i.submittedToClient}
                            {i.submittedToClientOn ? ` · ${formatDate(i.submittedToClientOn)}` : ''}
                          </div>
                        )}
                      </td>
                      {showInterviews && (
                        <td>
                          {i.stageId === 1 ? (
                            <span className="mu2">–</span>
                          ) : [SELECTED, OFFERED, JOINED].includes(i.stageId) ? (
                            <RoundsSummary rounds={i.interviews} />
                          ) : (
                            i.interviews.length === 0 && (i.stageId === 3 || i.stageId === 11) ? (
                              <span className="fb-due">{i.stageId === 11 ? 'Client Round 1' : 'Round 1'} not booked yet</span>
                            ) : (
                              <Rounds rounds={i.interviews} />
                            )
                          )}
                        </td>
                      )}
                      <td>{stepCell(i)}</td>
                      {showInterviews && (
                        <td>
                          <button type="button" className="ib" title="Interview rounds" aria-label={`Interview rounds of ${i.candidateName}`} onClick={() => navigate(`/candidates/${i.applicationId}?tab=ivw`)}>
                            <Icon name="calendar" size={17} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {!list.length && (
                    <tr>
                      <td colSpan={showInterviews ? 7 : 5}>
                        <div className="empty">
                          <b>{items.length ? 'No candidates at this stage' : 'No shortlisted candidates'}</b>
                          {items.length ? 'Pick another stage tile.' : 'Candidates appear here once they are shortlisted on Screening & calling.'}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="h-note">
                {isHr ? 'Candidates move one stage at a time. As HR Manager you can also move a candidate back to an earlier stage.' : 'Candidates move one stage at a time, or to Rejected. Ask the HR Manager if a candidate needs to go back a stage.'} ✓ = feedback added for
                that round.
              </div>
            </section>
          </>
        )}
      </div>
      <InterviewActionHost action={action} onClose={() => setAction(null)} onDone={() => void load()} />
      {corrDlg && (
        <ConfirmDialog
          title={
            corrDlg.lines.length === 1
              ? `${corrDlg.kind === 'reopen' ? 'Reopen' : corrDlg.kind === 'switch' ? 'Switch' : 'Move'} ${corrDlg.lines[0].name} ${corrDlg.kind === 'reopen' ? 'at' : corrDlg.kind === 'switch' ? 'to' : 'back to'} ${stageName(corrDlg.stageId)}?`
              : `${corrDlg.kind === 'reopen' ? 'Reopen' : 'Move'} ${corrDlg.lines.length} candidates ${corrDlg.kind === 'reopen' ? 'at' : 'back to'} ${stageName(corrDlg.stageId)}?`
          }
          confirmText={corrDlg.kind === 'reopen' ? 'Reopen' : corrDlg.kind === 'switch' ? 'Switch' : 'Move back'}
          busy={busy}
          onCancel={() => setCorrDlg(null)}
          onConfirm={() => {
            const { ids, stageId, clientName } = corrDlg;
            setCorrDlg(null);
            void changeStage(ids, stageId, clientName, true);
          }}
        >
          {corrDlg.lines.map((l) => (
            <div key={l.name} style={{ marginBottom: 8 }}>
              <div>
                <b>{l.name}</b> goes from {l.from} to {stageName(corrDlg.stageId)}.
              </div>
              {l.effects.length ? (
                <ul style={{ margin: '4px 0 0 18px' }}>
                  {l.effects.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              ) : (
                <div className="mu">Nothing else changes.</div>
              )}
            </div>
          ))}
          <div className="mu" style={{ marginTop: 8 }}>
            Any round after {stageName(corrDlg.stageId)} will have to be booked again. The change is recorded in the activity.
          </div>
        </ConfirmDialog>
      )}
      {askDlg && (
        <ConfirmDialog
          title={`${STAGE_NAME[nextRound(askDlg.item) ?? 5]} for ${askDlg.item.candidateName}`}
          confirmText={askDlg.submit ? 'Submit to client' : `Schedule ${STAGE_NAME[nextRound(askDlg.item) ?? 5]}`}
          busy={busy}
          onCancel={() => setAskDlg(null)}
          onConfirm={() => {
            const { item, submit } = askDlg;
            const client = askDlg.client.trim();
            if (submit) {
              const problem = clientNameProblem(client);
              if (problem) {
                setAskDlg({ ...askDlg, error: problem });
                return;
              }
              setAskDlg(null);
              void submitToClient(item, client);
            } else {
              setAskDlg(null);
              setAction({ kind: 'schedule', preset: { applicationId: item.applicationId } });
            }
          }}
        >
          <div style={{ marginBottom: 10 }}>Is the profile being sent to the client before the next round?</div>
          <div role="radiogroup" aria-label="Submit to client" style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
            {[
              { submit: false, title: `No, schedule internal ${STAGE_NAME[nextRound(askDlg.item) ?? 5]}`, hint: 'Our own panel takes the next round.' },
              {
                submit: true,
                title: 'Yes, submit to the client',
                hint:
                  askDlg.item.stageId === 4
                    ? "The client's round is Client Round 2: book it when the client gives a date. Then the HR Round."
                    : "The HR Round is the client's manager round.",
              },
            ].map((o) => (
              <label key={String(o.submit)} className="chk" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <input type="radio" name="ask-client" checked={askDlg.submit === o.submit} onChange={() => setAskDlg({ ...askDlg, submit: o.submit, error: undefined })} />
                <span>
                  <b>{o.title}</b>
                  <span className="mu" style={{ display: 'block' }}>
                    {o.hint}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {askDlg.submit && (
            <label className="fld" style={{ display: 'block' }}>
              <span className="lbl">
                Client name <span className="req">*</span>
              </span>
              <input
                className="inp"
                maxLength={150}
                value={askDlg.client}
                placeholder="e.g. Infosys"
                autoFocus
                onChange={(e) => setAskDlg({ ...askDlg, client: e.target.value, error: undefined })}
              />
              <span className="mu mini">Prefilled from the requisition; change it if the profile goes to another client.</span>
              {askDlg.error && <span className="ferr" style={{ display: 'block' }}>{askDlg.error}</span>}
            </label>
          )}
        </ConfirmDialog>
      )}
      {trackDlg && (
        <ConfirmDialog
          title={`Move ${trackDlg.names} to`}
          confirmText={`Move to ${STAGE_NAME[trackDlg.track]}`}
          busy={busy}
          onCancel={() => setTrackDlg(null)}
          onConfirm={() => {
            const client = trackDlg.client.trim();
            if (trackDlg.track === 11) {
              const problem = clientNameProblem(client);
              if (problem) {
                setTrackDlg({ ...trackDlg, error: problem });
                return;
              }
            }
            const { ids, track } = trackDlg;
            setTrackDlg(null);
            void changeStage(ids, track, track === 11 ? client : undefined);
          }}
        >
          {trackDlg.choose && (
            <div role="radiogroup" aria-label="Interview track" style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              {[
                { id: 3, hint: 'Internal interview: book Round 1 from there.' },
                { id: 11, hint: 'Profile sent to the client: book Client Round 1 from there.' },
              ].map((o) => (
                <label key={o.id} className="chk" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <input type="radio" name="iv-track" checked={trackDlg.track === o.id} onChange={() => setTrackDlg({ ...trackDlg, track: o.id, error: undefined })} />
                  <span>
                    <b>{STAGE_NAME[o.id]}</b>
                    <span className="mu" style={{ display: 'block' }}>
                      {o.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {trackDlg.track === 11 && (
            <label className="fld" style={{ display: 'block' }}>
              <span className="lbl">
                Client name <span className="req">*</span>
              </span>
              <input
                className="inp"
                maxLength={150}
                value={trackDlg.client}
                placeholder="e.g. Infosys"
                autoFocus
                onChange={(e) => setTrackDlg({ ...trackDlg, client: e.target.value, error: undefined })}
              />
              <span className="mu mini">Prefilled from the requisition; change it if the profile goes to another client.</span>
              {trackDlg.error && <span className="ferr" style={{ display: 'block' }}>{trackDlg.error}</span>}
            </label>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
