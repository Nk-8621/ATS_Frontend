import { isBackwardStage, isPairSwitch, MOVE_BACK_HR_ONLY, panelRejectedMessage, panelRejectedRound, stageBlockReason } from '../../shared/helpers/stageRules';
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

/*
  Interview pipeline (Concept 02): shortlisted candidates by stage.
  List: stage tiles (click to show one stage), tick several to move them together, change one with its drop-down,
  interview rounds with ✓ when feedback is in, and the next step. Board: one column per stage with a "next stage" button.
  Recruiters move forward only (or to Rejected); the HR Manager can also move back. Rounds are scheduled from Interviews.
*/

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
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
  const client = isClientStage(i.stageId) || i.interviews.some((v) => roundLevel(v.stageId) === level - 1 && isClientStage(v.stageId));
  return client ? rounds[1] : rounds[0];
};

type Step = { icon: IconName; text: string; tone: 'act' | 'warn' | 'info' | 'ok' | 'mu'; schedule?: boolean };
export function pipelineNextStep(i: PipelineItem): Step {
  if (i.stageId === REJECTED) return { icon: 'circle-x', text: 'No action · rejected', tone: 'mu' };
  if (i.stageId === 9) return { icon: 'send', text: 'Enter in KEKA', tone: 'act' };
  if (i.stageId === 8) return { icon: 'user-check', text: 'Confirm joining', tone: 'act' };
  if (i.stageId === 7) return { icon: 'file-signature', text: 'Release offer', tone: 'act' };
  const rejectedIn = panelRejectedRound(i.interviews);
  if (rejectedIn) return { icon: 'circle-x', text: `Rejected in ${rejectedIn} · move to Rejected`, tone: 'warn' };
  const due = i.interviews.find((v) => !v.feedback && isPast(v.scheduledAt));
  if (due) return { icon: 'message', text: `Add ${due.roundName} feedback`, tone: 'warn' };
  const up = i.interviews.find((v) => !isPast(v.scheduledAt));
  if (up) return { icon: 'calendar-clock', text: `${up.roundName} · ${when(up.scheduledAt)}`, tone: 'info' };
  if (i.stageId === 1) return { icon: 'arrow-right', text: 'Move to Schedule Interview', tone: 'act' };
  const nr = nextRound(i);
  if (nr) return { icon: 'calendar-plus', text: `Schedule ${STAGE_NAME[nr]}`, tone: 'act', schedule: true };
  return { icon: 'list-checks', text: 'Decide: select or reject', tone: 'act' };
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
          ) : isPast(v.scheduledAt) ? (
            <span className="fb-due" title="Feedback not added yet">
              · feedback due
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
  const [bulkStage, setBulkStage] = useState('2'); // Schedule Interview
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);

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
      setLoadError(messageOf(e));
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

  const replaceItems = (updated: PipelineItem[]) =>
    setItems((list) => list.map((i) => updated.find((u) => u.applicationId === i.applicationId) ?? i));

  const stageName = (id: number) => stages.find((s) => s.stageId === id)?.name ?? 'the new stage';

  const changeStage = async (applicationIds: number[], stageId: number) => {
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
    setBusy(true);
    setNotice(null);
    try {
      const updated = await pipelineService.updateStage(applicationIds, stageId);
      replaceItems(updated);
      setNotice({
        kind: 'success',
        text: updated.length === 1 ? `${updated[0].candidateName} moved to ${stageName(stageId)}.` : `${updated.length} candidates moved to ${stageName(stageId)}.`,
      });
      setSelected(new Set());
    } catch (err) {
      setNotice({ kind: 'error', text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  };

  const base = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? items.filter((i) => i.candidateName.toLowerCase().includes(n)) : items;
  }, [items, q]);
  const list = stageFilter === null ? base : base.filter((i) => i.stageId === stageFilter);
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
    return stageBlockReason(stages, isHr, i.stageId, toStageId);
  };
  /** Stage tiles: one arrow per pipeline step; paired stages (e.g. Round 1 / Client Round 1) share an arrow. */
  const stepGroups = forward.reduce<PipelineStage[][]>((groups, st) => {
    const last = groups[groups.length - 1];
    if (last && st.sortOrder != null && last[0].sortOrder === st.sortOrder) last.push(st);
    else groups.push([st]);
    return groups;
  }, []);
  /** Board "next stage" button: the next step's stage, keeping the candidate on the client path when there is a pair. */
  const nextStageFor = (i: PipelineItem) => {
    if (panelRejectedRound(i.interviews)) return stages.find((x) => x.stageId === REJECTED);
    const cur = stages.find((x) => x.stageId === i.stageId);
    const step = cur?.sortOrder ?? 0;
    const later = forward.filter((x) => (x.sortOrder ?? 0) > step);
    if (!later.length) return undefined;
    const nextStep = later[0].sortOrder;
    const options = later.filter((x) => x.sortOrder === nextStep);
    const client = isClientStage(i.stageId);
    return options.find((x) => isClientStage(x.stageId) === client) ?? options[0];
  };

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
    return s.schedule ? (
      <button type="button" className={`ns ns-${s.tone} linkbtn`} onClick={() => setAction({ kind: 'schedule', preset: { applicationId: i.applicationId } })}>
        {body}
      </button>
    ) : (
      <span className={`ns ns-${s.tone}`}>{body}</span>
    );
  };

  const stageSelect = (i: PipelineItem, cls = 'inline-sel') => (
    <select className={cls} style={{ width: 180, maxWidth: 'none' }} aria-label={`Stage of ${i.candidateName}`} value={i.stageId} disabled={busy} onChange={(e) => void changeStage([i.applicationId], Number(e.target.value))}>
      {stages.length === 0 && <option value={i.stageId}>{i.stageName}</option>}
      {stages.map((s) => (
        <option key={s.stageId} value={s.stageId} disabled={blockFor(i, s.stageId) !== null} title={blockFor(i, s.stageId) ?? undefined}>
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
          subtitle={isHr ? (recruiterFilter ? 'One recruiter' : 'All recruiters') : 'Your candidates · stages move forward only'}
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
                <select className="fsel" aria-label="Move selected to" value={bulkStage} onChange={(e) => setBulkStage(e.target.value)}>
                  {stages.map((s) => (
                    <option key={s.stageId} value={s.stageId}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="cb pri" style={{ marginLeft: 6 }} disabled={busy} onClick={() => void changeStage([...selected], Number(bulkStage))}>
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
                          {(() => {
                            const next = nextStageFor(i);
                            return next ? (
                            <button type="button" className="btn o xs" disabled={busy} onClick={() => void changeStage([i.applicationId], next.stageId)} title={`Move to ${next.name}`}>
                              {next.name} <Icon name="arrow-right" size={13} />
                            </button>
                          ) : (
                            <span className="mu mini">Final stage</span>
                          );
                          })()}
                          <span className="sp" />
                          <ActionMenu
                            label={`Move ${i.candidateName}`}
                            actions={stages
                              .filter((x) => x.stageId !== i.stageId)
                              .map((x) => {
                                const blocked = blockFor(i, x.stageId);
                                return blocked
                                  ? { label: x.name, disabledReason: blocked }
                                  : { label: x.name, danger: x.stageId === REJECTED, onSelect: () => void changeStage([i.applicationId], x.stageId) };
                              })}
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
                    <th>Interviews</th>
                    <th style={{ minWidth: 150 }}>Next step</th>
                    <th aria-label="Interviews" />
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
                      <td>{stageSelect(i)}</td>
                      <td>
                        <Rounds rounds={i.interviews} />
                      </td>
                      <td>{stepCell(i)}</td>
                      <td>
                        <button type="button" className="ib" title="Interview rounds" aria-label={`Interview rounds of ${i.candidateName}`} onClick={() => navigate(`/candidates/${i.applicationId}?tab=ivw`)}>
                          <Icon name="calendar" size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!list.length && (
                    <tr>
                      <td colSpan={7}>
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
                {isHr ? 'As HR Manager you can also move a candidate back to an earlier stage.' : 'Stages move forward only. Ask the HR Manager if a candidate needs to go back a stage.'} ✓ = feedback added for
                that round.
              </div>
            </section>
          </>
        )}
      </div>
      <InterviewActionHost action={action} onClose={() => setAction(null)} onDone={() => void load()} />
    </div>
  );
}
