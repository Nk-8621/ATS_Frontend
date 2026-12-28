import { noticeLabel } from '../../shared/helpers/notice';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ActionMenu,
  type MenuAction,
} from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { DocumentViewer } from '../../shared/components/document-viewer/DocumentViewer';
import {
  Icon,
  type IconName,
} from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { Pill } from '../../shared/components/pill/Pill';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { useToast } from '../../shared/components/toast/Toast';
import { formatDate } from '../../shared/helpers/dates';
import {
  isClientStage,
  isInterviewPhase,
  roundLevel,
  roundsAtLevel,
  STAGE_NAME,
  STAGE_ORDER,
} from '../../shared/constants/stages';
import {
  clientNameProblem,
  correctionKind,
  panelRejectedRound,
  roundsCancelledBy,
  stageBlockReason,
} from '../../shared/helpers/stageRules';
import type {
  CandidateDetail,
  TrackEvent,
} from '../../shared/models/insights';
import type { InterviewListItem } from '../../shared/models/interviews';
import { insightsService } from '../../shared/services/api/insights.service';
import { interviewsService } from '../../shared/services/api/interviews.service';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { profilesService } from '../../shared/services/api/profiles.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import {
  InterviewActionHost,
  type IvAction,
} from '../interviews/InterviewActions';
import {
  FeedbackCell,
  ModeLine,
  ROUND_NAMES,
  StatusPill,
  dayLabel,
  errorText,
  hm,
  ivState,
  parseLocal,
  whenLabel,
  ymd,
} from '../interviews/interviewUi';

type Tab = 'overview' | 'ivw' | 'act';

type Filter =
  | 'all'
  | 'call'
  | 'stage'
  | 'interview'
  | 'profile';

const STAGES: [number, string][] = STAGE_ORDER.map(
  (id) => [id, STAGE_NAME[id]],
);

const KIND_ICON: Record<TrackEvent['kind'], IconName> = {
  profile: 'user-plus',
  call: 'phone',
  screening: 'list-checks',
  stage: 'arrow-right',
  interview: 'calendar',
  ats: 'target',
  keka: 'send',
};

const FILTERS: [Filter, string, TrackEvent['kind'][]][] = [
  ['all', 'All', []],
  ['call', 'Calls & screening', ['call', 'screening']],
  ['stage', 'Stage', ['stage']],
  ['interview', 'Interviews', ['interview']],
  ['profile', 'Profile', ['profile', 'ats', 'keka']],
];

export default function CandidatePage() {
  const { applicationId } = useParams();
  const id = Number(applicationId);

  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';

  const navigate = useNavigate();
  const toast = useToast();

  const [params, setParams] = useSearchParams();

  const tab = (params.get('tab') as Tab) || 'overview';

  const setTab = (t: Tab) =>
    setParams((p) => {
      p.set('tab', t);
      return p;
    });

  const [c, setC] = useState<CandidateDetail | null>(null);
  const [track, setTrack] = useState<TrackEvent[]>([]);
  const [rounds, setRounds] = useState<InterviewListItem[]>([]);
  const [skills, setSkills] = useState<string[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const [doc, setDoc] = useState<'resume' | 'pan' | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);

  const [confirm, setConfirm] = useState<{
    title: string;
    text: string;
    ok: string;
    danger?: boolean;
    client?: boolean;
    effects?: string[];
    note?: string;
    run: (client?: string) => Promise<unknown>;
  } | null>(null);

  const [client, setClient] = useState<{
    value: string;
    error?: string;
  }>({
    value: '',
  });

  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);

    try {
      const detail = await insightsService.candidate(id);

      if (detail.isDeleted) {
        setC(null);
        setTrack([]);
        setRounds([]);
        setSkills([]);
        setError(
          'This candidate application has been deleted and is no longer accessible.',
        );
        return;
      }

      const [events, ivs] = await Promise.all([
        insightsService.track(id),
        interviewsService.list({
          applicationId: id,
        }),
      ]);

      setC(detail);
      setTrack(events);
      setRounds(ivs);

      jobDescriptionsService
        .get(detail.requisitionId)
        .then((jd) =>
          setSkills(
            (jd.keySkills ?? '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        )
        .catch(() => setSkills([]));
    } catch (e) {
      setC(null);
      setTrack([]);
      setRounds([]);
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => {
    if (user) {
      void load();
    }
  }, [user, load]);

  const shownTrack = useMemo(() => {
    const kinds =
      FILTERS.find((f) => f[0] === filter)?.[2] ?? [];

    return kinds.length
      ? track.filter((e) => kinds.includes(e.kind))
      : track;
  }, [track, filter]);

  if (error) {
    return (
      <div className="page">
        <div style={{ padding: 24 }}>
          <Banner kind="error">{error}</Banner>
          <Link to="/candidates">Back to Candidates</Link>
        </div>
      </div>
    );
  }

  if (!c) {
    return <Loading />;
  }

  const rejected =
    c.screeningStatus === 'Rejected' || c.stageId === 10;

  const stage = c.stageId ?? 0;

  const inPipeline =
    c.screeningStatus === 'Shortlisted' && stage > 0;

  const step = rejected
    ? -1
    : !inPipeline
      ? 0
      : stage === 1
        ? 1
        : isInterviewPhase(stage)
          ? 2
          : stage <= 8
            ? 3
            : 4;

  const closed = c.requisitionStatus === 'Closed';

  const active = rounds.filter(
    (v) =>
      v.status === 'Scheduled' ||
      v.status === 'Held' ||
      v.status === 'Completed',
  );

  const nextLevel = [1, 2, 3].find(
    (l) =>
      !active.some(
        (v) => roundLevel(v.stageId) === l,
      ),
  );

  const nextRoundId = (() => {
    if (nextLevel === undefined) return undefined;

    const pair = roundsAtLevel(nextLevel);

    const clientPath =
      isClientStage(stage) ||
      active.some(
        (v) =>
          roundLevel(v.stageId) === nextLevel - 1 &&
          isClientStage(v.stageId),
      );

    return pair.length > 1 && clientPath
      ? pair[1]
      : pair[0];
  })();

  const rejectedIn = panelRejectedRound(active);

  const canSchedule =
    !rejectedIn &&
    !closed &&
    inPipeline &&
    isInterviewPhase(stage) &&
    nextLevel !== undefined &&
    [1, 2, 3]
      .filter((l) => l < nextLevel)
      .every((l) =>
        active.some(
          (v) =>
            roundLevel(v.stageId) === l &&
            v.status === 'Completed',
        ),
      );

  const run = async (
    fn: () => Promise<unknown>,
    successText: string,
  ) => {
    setBusy(true);

    try {
      await fn();

      toast(successText);
      setConfirm(null);

      await load();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const canMoveTo = (s: number) =>
    rejectedIn
      ? s === 10
      : stageBlockReason(
          [],
          isHr,
          stage || null,
          s,
          active,
          c.hireType === 'Client',
        ) === null;

  const stageMenu: MenuAction[] = STAGES
    .filter(([s]) => s !== stage && canMoveTo(s))
    .map(([s, name]) => ({
      label: name,
      icon: s === 10 ? 'circle-x' : 'arrow-right',
      danger: s === 10,
      separator: s === 10,

      onSelect: () => {
        setClient({
          value: c.clientName ?? '',
        });

        const kind = correctionKind(
          [],
          stage || null,
          s,
        );

        const cancels = roundsCancelledBy(
          [],
          stage || null,
          s,
          active,
        ).map(
          (v) =>
            `${v.roundName} on ${whenLabel(
              parseLocal(v.scheduledAt),
            )} will be cancelled`,
        );

        setConfirm({
          title:
            kind === 'reopen'
              ? `Reopen ${c.fullName} at ${name}?`
              : kind === 'switch'
                ? `Switch ${c.fullName} to ${name}?`
                : kind === 'back'
                  ? `Move ${c.fullName} back to ${name}?`
                  : `Move ${c.fullName} to ${name}?`,

          text:
            s === 10
              ? `${c.fullName} is now at ${c.stageName}. Any open interviews are cancelled. The change is recorded in the activity.`
              : kind
                ? `${c.fullName} goes from ${c.stageName} to ${name}.`
                : `${c.fullName} is now at ${c.stageName}. The change is recorded in the activity.`,

          effects: kind
            ? cancels.length
              ? cancels
              : ['Nothing else changes.']
            : undefined,

          note: kind
            ? `Any round after ${name} will have to be booked again. The change is recorded in the activity.`
            : undefined,

          ok:
            kind === 'reopen'
              ? 'Reopen'
              : kind === 'switch'
                ? 'Switch'
                : kind === 'back'
                  ? 'Move back'
                  : `Move to ${name}`,

          danger: s === 10,
          client: s === 11,

          run: (clientName) =>
            pipelineService.updateStage(
              [c.applicationId],
              s,
              clientName,
            ),
        });
      },
    }));

  const days: {
    day: string;
    items: TrackEvent[];
  }[] = [];

  shownTrack.forEach((e) => {
    const key = e.at.slice(0, 10);
    const last = days[days.length - 1];

    if (last && last.day === key) {
      last.items.push(e);
    } else {
      days.push({
        day: key,
        items: [e],
      });
    }
  });

  const dayTitle = (key: string) => {
    const d = parseLocal(key);
    const today = ymd(new Date());
    const yesterday = ymd(
      new Date(Date.now() - 86_400_000),
    );

    return `${
      key === today
        ? 'Today · '
        : key === yesterday
          ? 'Yesterday · '
          : ''
    }${dayLabel(d)}`;
  };

  return (
    <div className="page">
      <div className="rec-h">
        <nav className="bc" aria-label="Breadcrumb">
          <span className="bc-i">
            <Link to="/candidates">Candidates</Link>
          </span>

          <span className="bc-i">
            <Icon name="chevron-right" size={12} />

            <Link to={`/requisitions/${c.requisitionId}`}>
              {c.reqCode} · {c.title}
            </Link>
          </span>
        </nav>

        <div className="cand-h" style={{ flexWrap: 'wrap' }}>
          <Avatar name={c.fullName} size="md" />

          <div>
            <h1>{c.fullName}</h1>

            <div className="sub mu">
              {c.experienceYrs} yrs
              {c.currentCompany
                ? ` at ${c.currentCompany}`
                : ''}
              {c.location ? ` · ${c.location}` : ''} · {c.title}
            </div>
          </div>

          {rejected ? (
            <Pill tone="err">Rejected</Pill>
          ) : c.stageName ? (
            <Pill
              tone={
                stage >= 9
                  ? 'ok'
                  : stage >= 7
                    ? 'teal'
                    : 'info'
              }
            >
              {c.stageName}
            </Pill>
          ) : (
            <Pill>{c.screeningStatus}</Pill>
          )}

          <div style={{ flex: 1 }} />

          {!closed && (
            <>
              <button
                type="button"
                className="btn o"
                onClick={() => navigate('/screening-calling')}
              >
                <Icon name="phone" size={15} />
                Log call
              </button>

              {canSchedule && (
                <button
                  type="button"
                  className="btn o"
                  onClick={() =>
                    setAction({
                      kind: 'schedule',
                      preset: {
                        applicationId: c.applicationId,
                      },
                    })
                  }
                >
                  <Icon name="calendar-plus" size={15} />
                  Schedule {ROUND_NAMES[nextRoundId!]}
                </button>
              )}

              {inPipeline && (
                <div className="btnmenu">
                  <ActionMenu
                    actions={stageMenu}
                    label="Move stage"
                    trigger={
                      <span className="icon-text">
                        Move stage
                        <Icon name="chevron-down" size={14} />
                      </span>
                    }
                  />
                </div>
              )}

              {c.screeningStatus === 'Pending' && (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    navigate('/screening-calling')
                  }
                >
                  <Icon name="user-check" size={15} />
                  Shortlist
                </button>
              )}

              {stage >= 8 && !c.kekaPushedOn && (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setConfirm({
                      title: `Record ${c.fullName} as entered in KEKA?`,
                      text: 'Do this after you have entered the candidate in KEKA yourself. Nothing is sent to KEKA from here in Phase 1.',
                      ok: 'Record',
                      run: () =>
                        insightsService.markKekaPushed(
                          c.applicationId,
                        ),
                    })
                  }
                >
                  <Icon name="send" size={15} />
                  Entered in KEKA
                </button>
              )}
            </>
          )}

          <PlannedButton icon="send" variant="btn">
            Email
          </PlannedButton>
        </div>

        <div className="cprog">
          {[
            'Screening',
            'Shortlisted',
            'Interviews',
            'Offer',
            'Joined',
          ].map((s, i) => (
            <div
              key={s}
              className={
                rejected && i === 0
                  ? 'rej'
                  : i < step
                    ? 'done'
                    : i === step
                      ? i === 4
                        ? 'done'
                        : 'cur'
                      : ''
              }
            >
              <span className="n">
                {i < step || (i === 4 && step === 4) ? (
                  <Icon name="check" size={12} />
                ) : (
                  i + 1
                )}
              </span>

              {rejected && i === 0 ? 'Rejected' : s}
            </div>
          ))}
        </div>

        <div className="pivots" role="tablist">
          {(
            [
              ['overview', 'Overview'],
              ['ivw', `Interviews (${rounds.length})`],
              ['act', `Activity (${track.length})`],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`pv${tab === k ? ' on' : ''}`}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="rec-body">
          <div className="stack16">
            <section className="sec">
              <div className="sec-h">
                <h3>Profile</h3>
                <span className="sp" />

                <button
                  type="button"
                  className="cb"
                  onClick={() =>
                    navigate(
                      `/requisitions/${c.requisitionId}?tab=profiles`,
                    )
                  }
                >
                  <Icon name="pencil" size={16} />
                  Edit on the requisition
                </button>
              </div>

              <div className="sec-b">
                {(
                  [
                    ['Mobile', `+91 ${c.mobile}`],
                    [
                      'Alternate number',
                      c.alternateMobile
                        ? `+91 ${c.alternateMobile}`
                        : null,
                    ],
                    ['Email', c.email],
                    [
                      'Total experience',
                      `${c.experienceYrs} yrs`,
                    ],
                    [
                      'Relevant experience',
                      c.relevantExperienceYrs != null
                        ? `${c.relevantExperienceYrs} yrs`
                        : null,
                    ],
                    ['Primary skills', c.primarySkills ?? null],
                    ['Secondary skills', c.secondarySkills ?? null],
                    ['Current company', c.currentCompany],
                    [
                      'Current CTC',
                      c.ctcLpa !== null
                        ? `${c.ctcLpa} LPA`
                        : null,
                    ],
                    [
                      'Expected CTC',
                      c.expectedCtcLpa !== null
                        ? `${c.expectedCtcLpa} LPA`
                        : null,
                    ],
                    [
                      'Notice period',
                      noticeLabel(
                        c.noticePeriod,
                        c.lastWorkingDay,
                      ),
                    ],
                    ['Current location', c.location],
                    [
                      'Preferred location',
                      c.preferredLocation ?? null,
                    ],
                    [
                      'Qualification',
                      c.qualification
                        ? `${c.qualification}${
                            c.yearOfPassing
                              ? ` (${c.yearOfPassing})`
                              : ''
                          }`
                        : c.yearOfPassing
                          ? `Passed ${c.yearOfPassing}`
                          : null,
                    ],
                    ['Source', c.sourceName],
                    [
                      'Added on',
                      formatDate(c.createdOn.slice(0, 10)),
                    ],
                    ['Recruiter', c.recruiterName],
                  ] as [string, string | null][]
                ).map(([l, v]) => (
                  <div key={l} className="ro">
                    <label>{l}</label>
                    <div>{v || '–'}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="sec">
              <div className="sec-h">
                <h3>Calling &amp; screening</h3>
                <span className="sp" />

                <button
                  type="button"
                  className="cb"
                  onClick={() =>
                    navigate('/screening-calling')
                  }
                >
                  <Icon name="phone" size={16} />
                  Log call
                </button>
              </div>

              <div className="sec-b">
                <div className="ro">
                  <label>Call status</label>
                  <div>{c.callStatus}</div>
                </div>

                {c.callbackAt && (
                  <div className="ro">
                    <label>Call back at</label>
                    <div>
                      {whenLabel(parseLocal(c.callbackAt))}
                    </div>
                  </div>
                )}

                <div className="ro">
                  <label>Screening</label>
                  <div>{c.screeningStatus}</div>
                </div>

                <div className="ro">
                  <label>Last remark</label>
                  <div>
                    {track.find(
                      (e) => e.title === 'Remark added',
                    )?.details ?? '–'}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="stack16">
            <section className="sec">
              <div className="sec-h">
                <h3>Documents</h3>
              </div>

              <div
                className="sec-b"
                style={{ paddingTop: 4 }}
              >
                {(
                  [
                    ['Resume', c.resume, 'resume', 'file-text'],
                    ['PAN copy', c.pan, 'pan', 'id-card'],
                  ] as const
                ).map(([l, f, k, icon]) => (
                  <div
                    key={k}
                    className="tl-i"
                    style={{ alignItems: 'center' }}
                  >
                    <span className="ic">
                      <Icon name={icon} size={15} />
                    </span>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{l}</div>
                      <div className="t ell">
                        {f ? f.fileName : 'Not attached'}
                      </div>
                    </div>

                    {f && (
                      <button
                        type="button"
                        className="btn o sm"
                        onClick={() => setDoc(k)}
                      >
                        <Icon name="eye" size={14} />
                        View
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="sec">
              <div className="sec-h">
                <h3>ATS match</h3>
              </div>

              <div className="sec-b">
                {c.atsScore !== null ? (
                  <b style={{ fontSize: 24 }}>
                    {Math.round(c.atsScore)}%
                  </b>
                ) : (
                  <div className="mu">Not scored yet.</div>
                )}
              </div>
            </section>

            <section className="sec">
              <div className="sec-h">
                <h3>Skills (from JD)</h3>
              </div>

              <div className="sec-b">
                <div className="skills">
                  {skills.map((s) => (
                    <span key={s} className="skill">
                      {s}
                    </span>
                  ))}

                  {!skills.length && (
                    <span className="mu">No JD yet</span>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'ivw' && (
        <div className="rec-body">
          <section className="sec">
            <div className="sec-h">
              <h3>Interview rounds</h3>
              <span className="sp" />

              {canSchedule && (
                <button
                  type="button"
                  className="cb pri"
                  onClick={() =>
                    setAction({
                      kind: 'schedule',
                      preset: {
                        applicationId: c.applicationId,
                      },
                    })
                  }
                >
                  <Icon name="calendar-plus" size={16} />
                  Schedule {ROUND_NAMES[nextRoundId!]}
                </button>
              )}
            </div>

            <div className="sec-b">
              {!inPipeline && !rounds.length ? (
                <div className="empty">
                  <b>Not in the interview pipeline</b>
                  Shortlist the candidate first (Screening &amp;
                  calling).
                </div>
              ) : (
                [1, 2, 3].map((lv) => {
                  const v = active.find(
                    (x) => roundLevel(x.stageId) === lv,
                  );

                  const gone = rounds.filter(
                    (x) =>
                      roundLevel(x.stageId) === lv &&
                      (x.status === 'Cancelled' ||
                        x.status === 'NoShow'),
                  );

                  const s = v?.stageId ?? roundsAtLevel(lv)[0];

                  const title = v
                    ? ROUND_NAMES[v.stageId]
                    : roundsAtLevel(lv)
                        .map((r) => ROUND_NAMES[r])
                        .join(' / ');

                  return (
                    <div
                      key={s}
                      className={`round-box rb-${
                        v ? ivState(v) : 'none'
                      }`}
                    >
                      <h4>
                        {title}

                        {v && (
                          <span
                            className="mu"
                            style={{ fontWeight: 400 }}
                          >
                            {' '}
                            · {v.roundType}
                          </span>
                        )}

                        {' '}
                        {v ? (
                          <StatusPill v={v} />
                        ) : (
                          <Pill>Not scheduled</Pill>
                        )}

                        <span style={{ flex: 1 }} />

                        {v && (
                          <Link
                            className="cb"
                            to={`/interviews/${v.interviewId}`}
                          >
                            Open
                            <Icon name="arrow-right" size={14} />
                          </Link>
                        )}
                      </h4>

                      {v ? (
                        <div className="rb-grid">
                          <div className="icon-text">
                            <Icon name="calendar" size={14} />
                            {whenLabel(
                              parseLocal(v.scheduledAt),
                            )}{' '}
                            –{' '}
                            {hm(
                              new Date(
                                parseLocal(
                                  v.scheduledAt,
                                ).getTime() +
                                  v.durationMin * 60_000,
                              ),
                            )}
                          </div>

                          <div>
                            <ModeLine v={v} />
                          </div>

                          <div>
                            {v.panel
                              .map((p) => p.fullName)
                              .join(', ')}
                          </div>

                          <div>
                            <FeedbackCell v={v} />
                          </div>
                        </div>
                      ) : (
                        <div className="mu mini">
                          {rejectedIn
                            ? `Not available: the panel rejected the candidate in ${rejectedIn}.`
                            : lv === nextLevel && canSchedule
                              ? 'Ready to schedule.'
                              : 'Schedule the earlier rounds first.'}
                        </div>
                      )}

                      {gone.map((x) => (
                        <div
                          key={x.interviewId}
                          className="cxline"
                        >
                          <Icon
                            name={
                              x.status === 'NoShow'
                                ? 'user-x'
                                : 'circle-x'
                            }
                            size={13}
                          />

                          {x.status === 'NoShow'
                            ? 'No-show'
                            : 'Cancelled'}{' '}
                          · {whenLabel(parseLocal(x.scheduledAt))} ·{' '}
                          {x.cancelReason}
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'act' && (
        <div className="rec-body">
          <section className="sec">
            <div
              className="sec-h"
              style={{
                flexWrap: 'wrap',
                height: 'auto',
                minHeight: 48,
              }}
            >
              <h3>Activity</h3>

              <span
                className="mu"
                style={{ marginLeft: 4 }}
              >
                ({shownTrack.length})
              </span>

              <span className="sp" />

              <div className="seg" role="group" aria-label="Show">
                {FILTERS.map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    className={filter === k ? 'on' : ''}
                    onClick={() => setFilter(k)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="sec-b"
              style={{ paddingTop: 2 }}
            >
              {days.map((d) => (
                <div key={d.day}>
                  <div className="tl-day">
                    {dayTitle(d.day)}
                  </div>

                  {d.items.map((e, i) => (
                    <div key={i} className="tl-i">
                      <span className="ic">
                        <Icon
                          name={KIND_ICON[e.kind] ?? 'history'}
                          size={15}
                        />
                      </span>

                      <div style={{ minWidth: 0 }}>
                        <div>{e.title}</div>

                        {e.details && (
                          <div
                            style={{
                              fontSize: 13,
                              color: 'var(--ink2)',
                            }}
                          >
                            {e.details}
                          </div>
                        )}

                        <div className="t">
                          {e.byName ? `${e.byName} · ` : ''}
                          {e.at.slice(11, 16)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}

              {!days.length && (
                <div className="empty">
                  No activity of this kind yet.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {doc && (
        <DocumentViewer
          title={doc === 'resume' ? 'Resume' : 'PAN copy'}
          fileName={
            (doc === 'resume'
              ? c.resume?.fileName
              : c.pan?.fileName) ?? ''
          }
          load={() =>
            doc === 'resume'
              ? profilesService.getResume(
                  c.requisitionId,
                  c.candidateId,
                )
              : profilesService.getPan(
                  c.requisitionId,
                  c.candidateId,
                )
          }
          onClose={() => setDoc(null)}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          confirmText={confirm.ok}
          danger={confirm.danger}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm.client) {
              const problem = clientNameProblem(client.value);

              if (problem) {
                setClient({
                  ...client,
                  error: problem,
                });
                return;
              }
            }

            void run(
              () =>
                confirm.run(
                  confirm.client
                    ? client.value.trim()
                    : undefined,
                ),
              'Saved',
            );
          }}
        >
          {confirm.text}

          {confirm.effects && (
            <ul style={{ margin: '6px 0 0 18px' }}>
              {confirm.effects.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          {confirm.note && (
            <div
              className="mu"
              style={{ marginTop: 8 }}
            >
              {confirm.note}
            </div>
          )}

          {confirm.client && (
            <label
              className="fld"
              style={{
                display: 'block',
                marginTop: 12,
              }}
            >
              <span className="lbl">
                Client name <span className="req">*</span>
              </span>

              <input
                className="inp"
                maxLength={150}
                value={client.value}
                placeholder="e.g. Infosys"
                autoFocus
                onChange={(e) =>
                  setClient({
                    value: e.target.value,
                  })
                }
              />

              <span className="mu mini">
                Prefilled from the requisition; change it if the
                profile goes to another client.
              </span>

              {client.error && (
                <span
                  className="ferr"
                  style={{ display: 'block' }}
                >
                  {client.error}
                </span>
              )}
            </label>
          )}
        </ConfirmDialog>
      )}

      <InterviewActionHost
        action={action}
        onClose={() => setAction(null)}
        onDone={() => void load()}
      />
    </div>
  );
}