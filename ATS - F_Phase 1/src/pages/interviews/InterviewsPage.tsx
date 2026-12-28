import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ActionMenu } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { Banner } from '../../shared/components/banner/Banner';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { FreezeTop } from '../../shared/components/freeze-top/FreezeTop';
import { Pill } from '../../shared/components/pill/Pill';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { useToast } from '../../shared/components/toast/Toast';
import type { UserSummary } from '../../shared/models/common';
import type { InterviewListItem, Interviewer, RoundType } from '../../shared/models/interviews';
import { interviewsService } from '../../shared/services/api/interviews.service';
import { isRejectedOutcome } from '../../shared/helpers/stageRules';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { AddPanelMemberForm } from './InterviewForms';
import { InterviewActionHost, interviewMenu, type IvAction } from './InterviewActions';
import {
  AvatarStack,
  DOW,
  FeedbackCell,
  MODE_ICON,
  ModeLine,
  RECOMMENDATIONS,
  currentRecommendation,
  ROUND_TYPES,
  RecPill,
  StatusPill,
  addDays,
  dayDiff,
  dayLabel,
  endOf,
  errorText,
  hm,
  inProgress,
  ivState,
  ivTitle,
  modeDetail,
  needsStatus,
  parseLocal,
  relTime,
  shortDay,
  timeRange,
  weekStart,
  whenLabel,
  ymd,
  type IvState,
} from './interviewUi';
type Tab = 'dash' | 'list' | 'cal' | 'fb' | 'panel';
type View = 'all' | 'today' | 'upcoming' | 'pending' | 'done' | 'cx';
interface Row {
  v: InterviewListItem;
  s: IvState;
}
const VIEWS: [View, string][] = [
  ['all', 'All'],
  ['today', 'Today'],
  ['upcoming', 'Upcoming'],
  ['pending', 'Status / feedback pending'],
  ['done', 'Completed'],
  ['cx', 'Cancelled & no-show'],
];
const SEG_COLOURS: Record<string, string> = {
  up: 'var(--brand)',
  due: '#E0A100',
  done: 'var(--ok)',
  cx: '#9AA5B1',
  ns: 'var(--err)',
};

export default function InterviewsPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'dash';
  const setTab = (t: Tab) =>
    setParams((p) => {
      p.set('tab', t);
      return p;
    });
  const [items, setItems] = useState<InterviewListItem[]>([]);
  const [panel, setPanel] = useState<Interviewer[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<IvAction | null>(null);
  const [recruiter, setRecruiter] = useState('');
  const [type, setType] = useState('');
  const [mode, setMode] = useState('');
  const [pid, setPid] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState<View>('all');
  const [calMode, setCalMode] = useState<'day' | 'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [addingPanelMember, setAddingPanelMember] = useState(false);
  const [deletingPanelMember, setDeletingPanelMember] =
    useState<Interviewer | null>(null);
  const [deletingPanelMemberBusy, setDeletingPanelMemberBusy] =
    useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, members] = await Promise.all([
        interviewsService.list({
          recruiterUserId: recruiter ? Number(recruiter) : undefined,
        }),
        interviewsService.panel(),
      ]);
      setItems(list);
      setPanel(members);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [recruiter]);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (isHr) {
      usersService
        .recruiters()
        .then(setRecruiters)
        .catch(() => setRecruiters([]));
    }
  }, [isHr]);
  const deletePanelMember = async () => {
    if (!deletingPanelMember) return;
    setDeletingPanelMemberBusy(true);
    try {
      await interviewsService.deletePanelMember(
        deletingPanelMember.interviewerId,
      );
      toast('Interview panel member disabled successfully');
      setDeletingPanelMember(null);
      await load();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setDeletingPanelMemberBusy(false);
    }
  };
  const rows: Row[] = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter(
        (v) =>
          (!type || v.roundType === type) &&
          (!mode || v.mode === mode) &&
          (!pid || v.panel.some((p) => p.interviewerId === Number(pid))) &&
          (!needle ||
            v.candidateName.toLowerCase().includes(needle) ||
            v.title.toLowerCase().includes(needle)),
      )
      .map((v) => ({ v, s: ivState(v) }));
  }, [items, type, mode, pid, q]);
  const open = (v: InterviewListItem) =>
    navigate(`/interviews/${v.interviewId}`);
  const menu = (v: InterviewListItem) =>
    interviewMenu(
      v,
      setAction,
      () => open(v),
      () => toast('Interview details copied'),
    );
  const pending = rows.filter((r) => r.s === 'due').length;
  const tabs: [Tab, string, number?][] = [
    ['dash', 'Dashboard'],
    ['list', 'Interviews'],
    ['cal', 'Calendar'],
    ['fb', 'Feedback', pending],
    ['panel', 'Interview panel'],
  ];
  const filterBar = (withSearch: boolean) => (
    <div className="cbar">
      <span className="mu" style={{ paddingLeft: 6 }}>
        <Icon name="list-filter" size={15} />
      </span>
      {isHr && (
        <select
          className="fsel"
          aria-label="Recruiter"
          value={recruiter}
          onChange={(e) => setRecruiter(e.target.value)}
        >
          <option value="">All recruiters</option>
          {recruiters.map((r) => (
            <option key={r.userId} value={r.userId}>
              {r.fullName}
            </option>
          ))}
        </select>
      )}
      <select
        className="fsel"
        aria-label="Round type"
        value={type}
        onChange={(e) => setType(e.target.value)}
      >
        <option value="">All round types</option>
        {ROUND_TYPES.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <select
        className="fsel"
        aria-label="Mode"
        value={mode}
        onChange={(e) => setMode(e.target.value)}
      >
        <option value="">All modes</option>
        {['Online', 'Offline', 'Telephonic'].map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <select
        className="fsel"
        aria-label="Panel member"
        value={pid}
        onChange={(e) => setPid(e.target.value)}
      >
        <option value="">All panel members</option>
        {panel.map((p) => (
          <option key={p.interviewerId} value={p.interviewerId}>
            {p.fullName}
          </option>
        ))}
      </select>
      <div className="sp" />
      {withSearch && (
        <input
          className="fsel"
          type="search"
          placeholder="Search candidate or position"
          aria-label="Search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
    </div>
  );
  return (
    <div className="page">
      <FreezeTop>
        <PageHeader
          title="Interviews"
          crumbs={[{ label: 'Recruiting' }, { label: 'Interviews' }]}
          subtitle={isHr ? 'All recruiters' : 'Your candidates'}
          actions={
            <>
              <PlannedButton icon="refresh" variant="btn">
                Calendar sync
              </PlannedButton>
              <button
                type="button"
                className="btn"
                onClick={() => setAction({ kind: 'schedule' })}
              >
                <Icon name="calendar-plus" size={15} />
                Schedule interview
              </button>
            </>
          }
          tabs={
            <div className="pivots" role="tablist">
              {tabs.map(([k, l, c]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  className={`pv${tab === k ? ' on' : ''}`}
                  onClick={() => setTab(k)}
                >
                  {l}
                  {!!c && <span className="ct num warnct">{c}</span>}
                </button>
              ))}
            </div>
          }
        />
        {tab !== 'panel' && filterBar(tab !== 'cal')}
      </FreezeTop>
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {loading ? (
          <Loading />
        ) : (
          <>
            {tab === 'dash' && (
              <Dashboard
                rows={rows}
                panel={panel}
                open={open}
                act={setAction}
                goList={(v) => {
                  setView(v);
                  setTab('list');
                }}
                goCal={(d) => {
                  setAnchor(d);
                  setCalMode('day');
                  setTab('cal');
                }}
                goTab={setTab}
              />
            )}

            {tab === 'list' && (
              <ListView
                rows={rows}
                view={view}
                setView={setView}
                isHr={isHr}
                open={open}
                act={setAction}
                menu={menu}
              />
            )}
            {tab === 'cal' && (
              <CalendarView
                rows={rows}
                panel={panel}
                pid={pid}
                mode={calMode}
                setMode={setCalMode}
                anchor={anchor}
                setAnchor={setAnchor}
                open={open}
                slot={(date, time, interviewerId) =>
                  setAction({
                    kind: 'schedule',
                    preset: { date, time, interviewerId },
                  })
                }
              />
            )}
            {tab === 'fb' && (
              <FeedbackView rows={rows} open={open} act={setAction} />
            )}
            {tab === 'panel' && (
              <PanelView
                panel={panel}
                onAdd={() => setAddingPanelMember(true)}
                onDelete={(member) => setDeletingPanelMember(member)}
                schedule={(id) =>
                  setAction({
                    kind: 'schedule',
                    preset: { interviewerId: id },
                  })
                }
                calendar={(id) => {
                  setPid(String(id));
                  setCalMode('week');
                  setTab('cal');
                }}
              />
            )}
          </>
        )}
      </div>
      <InterviewActionHost
        action={action}
        onClose={() => setAction(null)}
        onDone={() => void load()}
      />
      {addingPanelMember && (
        <AddPanelMemberForm
          onClose={() => setAddingPanelMember(false)}
          onSaved={() => {
            setAddingPanelMember(false);
            toast('Panel member added successfully');
            void load();
          }}
        />
      )}

      {deletingPanelMember && (
        <ConfirmDialog
          title="Disable interview panel member"
          confirmText="Disable"
          danger
          busy={deletingPanelMemberBusy}
          onCancel={() => setDeletingPanelMember(null)}
          onConfirm={() => void deletePanelMember()}
        >
          Are you sure you want to disable{' '}
<strong>{deletingPanelMember.fullName}</strong>?
They will be removed from the active panel list but their
interview history will be retained.
        </ConfirmDialog>
      )}
    </div>
  );
}
function Dashboard({
  rows,
  panel,
  open,
  act,
  goList,
  goCal,
  goTab,
}: {
  rows: Row[];
  panel: Interviewer[];
  open: (v: InterviewListItem) => void;
  act: (a: IvAction) => void;
  goList: (v: View) => void;
  goCal: (d: Date) => void;
  goTab: (t: Tab) => void;
}) {
  const now = new Date();
  const at = (r: Row) => parseLocal(r.v.scheduledAt);
  const byAt = (a: Row, b: Row) => at(a).getTime() - at(b).getTime();
  const active = rows.filter((r) => r.s !== 'cx' && r.s !== 'ns');
  const today = active.filter((r) => dayDiff(at(r)) === 0).sort(byAt);
  const up = rows.filter((r) => r.s === 'up');
  const done = rows.filter((r) => r.s === 'done');
  const due = rows.filter((r) => r.s === 'due');
  const cx = rows.filter((r) => r.s === 'cx').length;
  const ns = rows.filter((r) => r.s === 'ns').length;
  const rs = active.filter((r) => r.v.rescheduleCount > 0).length;
  const month = rows.filter(
    (r) =>
      at(r).getMonth() === now.getMonth() &&
      at(r).getFullYear() === now.getFullYear(),
  ).length;
  const overdue = (r: Row) =>now.getTime() - endOf(r.v).getTime() >= 86_400_000;
  const tiles: [string, number, string, () => void, string?][] = [
    ['Scheduled this month', month, 'all rounds, all statuses', () => goList('all')],
    [
      "Today's interviews",
      today.length,
      `${today.filter((r) => r.s !== 'up').length} done · ${today.filter((r) => inProgress(r.v)).length} in progress`,
      () => goCal(now),
    ],
    [
      'Upcoming',
      up.length,
      `${up.filter((r) => dayDiff(at(r)) <= 7).length} in the next 7 days`,
      () => goList('upcoming'),
    ],
    [
      'Completed',
      done.length,
      `${done.filter((r) => r.v.outcome && !isRejectedOutcome(r.v.outcome) && r.v.outcome !== 'On hold').length} cleared`,
      () => goList('done'),
    ],
    [
      'Status / feedback pending',
      due.length,
      due.length ? `${due.filter(overdue).length} over 24 h` : 'all clear',
      () => goList('pending'),
      due.length ? 'warn' : '',
    ],
    [
      'Cancelled / rescheduled',
      cx + rs + ns,
      `${cx} cancelled · ${rs} rescheduled · ${ns} no-show`,
      () => goList('cx'),
    ],
  ];
  const segs: [string, number, string][] = [
    ['Scheduled', up.length, SEG_COLOURS.up],
    ['Status / feedback pending', due.length, SEG_COLOURS.due],
    ['Completed', done.length, SEG_COLOURS.done],
    ['Cancelled', cx, SEG_COLOURS.cx],
    ['No-show', ns, SEG_COLOURS.ns],
  ];
  const segTotal = Math.max(1, segs.reduce((s, x) => s + x[1], 0));
  const waiting = due
    .flatMap((r) =>
      r.v.panel
        .filter((p) => !p.submitted)
        .map((p) => ({ r, p })),
    )
    .sort((a, b) => byAt(a.r, b.r))
    .slice(0, 5);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(now, i));
  const dayN = days.map((d) =>
    active.filter((r) => ymd(at(r)) === ymd(d)).length,
  );
  const dmx = Math.max(1, ...dayN);
  const ws = weekStart(now);
  const load = panel
    .map(
      (p) =>
        [
          p,
          active.filter(
            (r) =>
              r.v.panel.some((m) => m.interviewerId === p.interviewerId) &&
              at(r) >= ws &&
              at(r) < addDays(ws, 7),
          ).length,
        ] as const,
    )
    .filter((x) => x[1])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const lmx = Math.max(1, ...load.map((x) => x[1]));
  const outcomes = RECOMMENDATIONS.map((r) => [
    r,
    done.filter((x) => currentRecommendation(x.v.outcome) === r.value).length,
  ] as const);
  const omx = Math.max(1, ...outcomes.map((x) => x[1]));
  return (
    <>
      <div className="sstrip six">
        {tiles.map(([l, n, s, go, t]) => (
          <button
            key={l}
            type="button"
            className={t || ''}
            onClick={go}
          >
            <small>{l}</small>
            <b className="num">{n}</b>
            <span className="d">{s}</span>
          </button>
        ))}
      </div>
      <div className="ov-row" style={{ marginBottom: 16 }}>
        <section className="sec">
          <div className="sec-h">
            <h3>Today's schedule</h3>
            <span className="mu" style={{ marginLeft: 4 }}>
              {dayLabel(now)}
            </span>
            <span className="sp" />
            <button type="button" className="cb" onClick={() => goCal(now)}>
              Day view <Icon name="arrow-right" size={14} />
            </button>
          </div>
          {today.length ? (
            today.map((r) => (
              <div
                key={r.v.interviewId}
                className={`tday${inProgress(r.v) ? ' live' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => open(r.v)}
                onKeyDown={(e) => e.key === 'Enter' && open(r.v)}
              >
                <div className="tt num">
                  <b>{hm(at(r))}</b>
                  <small>{hm(endOf(r.v))}</small>
                </div>
                <span className={`tbar s-${r.s}`} />
                <div style={{ minWidth: 0 }}>
                  <div className="nm">{r.v.candidateName}</div>
                  <div className="sub ell">
                    {ivTitle(r.v)} · {r.v.title}
                  </div>
                </div>
                <div className="sub">
                  <ModeLine v={r.v} />
                </div>
                <AvatarStack panel={r.v.panel} />
                <div className="ta">
                  {inProgress(r.v) ? (
                    <Pill tone="teal">In progress</Pill>
                  ) : r.s === 'due' ? (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        act(
                          needsStatus(r.v)
                            ? { kind: 'status', v: r.v }
                            : {
                                kind: 'feedback',
                                interviewId: r.v.interviewId,
                              },
                        );
                      }}
                    >
                      {needsStatus(r.v) ? 'Update status' : 'Give feedback'}
                    </button>
                  ) : r.s === 'done' ? (
                    <RecPill value={r.v.outcome} />
                  ) : (
                    <Pill tone="info">
                      {relTime(at(r)).replace('in ', 'In ')}
                    </Pill>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="empty">
              <b>No interviews today</b>
              Schedule one or check the calendar.
            </div>
          )}
        </section>
        <div className="stack16">
          <section className="sec">
            <div className="sec-h">
              <h3>Interview status overview</h3>
            </div>
            <div className="sec-b">
              <div className="segbar">
                {segs
                  .filter((s) => s[1])
                  .map(([l, n, c]) => (
                    <i
                      key={l}
                      style={{
                        width: `${(n / segTotal) * 100}%`,
                        background: c,
                      }}
                      title={`${l}: ${n}`}
                    />
                  ))}
              </div>
              <div className="seglist">
                {segs.map(([l, n, c]) => (
                  <div key={l}>
                    <span className="dot" style={{ background: c }} />
                    {l}
                    <b className="num">{n}</b>
                    <span className="mu num">
                      {Math.round((n / segTotal) * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="sec">
            <div className="sec-h">
              <h3>Waiting for feedback</h3>
              <span className="mu" style={{ marginLeft: 4 }}>
                ({waiting.length})
              </span>
              <span className="sp" />
              <button type="button" className="cb" onClick={() => goTab('fb')}>
                All <Icon name="arrow-right" size={14} />
              </button>
            </div>
            <div className="sec-b" style={{ paddingTop: 2 }}>
              {waiting.map(({ r, p }) => (
                <div
                  key={`${r.v.interviewId}-${p.interviewerId}`}
                  className="qi"
                >
                  <Avatar name={p.fullName} size="xs" />
                  <div style={{ minWidth: 0 }}>
                    <b className="ell" style={{ fontWeight: 600 }}>
                      {p.fullName}
                    </b>
                    <div className="sub ell">
                      {r.v.candidateName} · {r.v.roundName} · ended{' '}
                      {relTime(endOf(r.v))}
                    </div>
                  </div>
                  {overdue(r) && <Pill tone="err">Overdue</Pill>}
                  <button
                    type="button"
                    className="btn o sm"
                    onClick={() =>
                      act(
                        needsStatus(r.v)
                          ? { kind: 'status', v: r.v }
                          : {
                              kind: 'feedback',
                              interviewId: r.v.interviewId,
                              interviewerId: p.interviewerId,
                            },
                      )
                    }
                  >
                    {needsStatus(r.v) ? 'Update status' : 'Feedback'}
                  </button>
                </div>
              ))}
              {!waiting.length && (
                <div className="mu mini" style={{ padding: '8px 0' }}>
                  Every panel member has submitted feedback.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
      <div className="tri">
        <section className="sec">
          <div className="sec-h">
            <h3>Next 7 days</h3>
          </div>
          <div className="sec-b">
            <div className="cols">
              {days.map((d, i) => (
                <button
                  key={ymd(d)}
                  type="button"
                  className="col"
                  title={`${dayLabel(d)}: ${dayN[i]}`}
                  onClick={() => goCal(d)}
                >
                  <span className="v num">{dayN[i] || ''}</span>
                  <i style={{ height: `${(dayN[i] / dmx) * 100}%` }} />
                  <small>{i === 0 ? 'Today' : DOW[d.getDay()]}</small>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section className="sec">
          <div className="sec-h">
            <h3>Panel load this week</h3>
            <span className="sp" />
            <button type="button" className="cb" onClick={() => goTab('panel')}>
              Panel <Icon name="arrow-right" size={14} />
            </button>
          </div>
          <div className="sec-b">
            {load.map(([p, n]) => (
              <div key={p.interviewerId} className="lrow">
                <Avatar name={p.fullName} size="xs" />
                <span className="ell">{p.fullName}</span>
                <div className="lb">
                  <i style={{ width: `${(n / lmx) * 100}%` }} />
                </div>
                <b className="num">{n}</b>
              </div>
            ))}
            {!load.length && (
              <div className="mu">No interviews this week.</div>
            )}
          </div>
        </section>
        <section className="sec">
          <div className="sec-h">
            <h3>Round outcomes</h3>
            <span className="mu" style={{ marginLeft: 4 }}>
              completed rounds
            </span>
          </div>
          <div className="sec-b">
            {outcomes.map(([r, n]) => (
              <div key={r.value} className="lrow">
                <span style={{ gridColumn: '1/3' }}>
                  <RecPill value={r.value} />
                </span>
                <div className="lb">
                  <i
                    style={{
                      width: `${(n / omx) * 100}%`,
                      background: `var(--${
                        r.tone === 'info'
                          ? 'brand'
                          : r.tone === 'warn'
                            ? 'wa'
                            : r.tone
                      })`,
                    }}
                  />
                </div>
                <b className="num">{n}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
function ListView({
  rows,
  view,
  setView,
  isHr,
  open,
  act,
  menu,
}: {
  rows: Row[];
  view: View;
  setView: (v: View) => void;
  isHr: boolean;
  open: (v: InterviewListItem) => void;
  act: (a: IvAction) => void;
  menu: (v: InterviewListItem) => ReturnType<typeof interviewMenu>;
}) {
  const test: Record<View, (r: Row) => boolean> = {
    all: () => true,
    today: (r) =>
      r.s !== 'cx' &&
      r.s !== 'ns' &&
      dayDiff(parseLocal(r.v.scheduledAt)) === 0,
    upcoming: (r) => r.s === 'up',
    pending: (r) => r.s === 'due',
    done: (r) => r.s === 'done',
    cx: (r) => r.s === 'cx' || r.s === 'ns',
  };
  const asc = view === 'upcoming' || view === 'today';
  const shown = rows
    .filter(test[view])
    .sort(
      (a, b) =>
        (asc ? 1 : -1) *
        (parseLocal(a.v.scheduledAt).getTime() -
          parseLocal(b.v.scheduledAt).getTime()),
    );
  return (
    <section className="sec">
      <div className="subtabs">
        {VIEWS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={`pv${view === k ? ' on' : ''}`}
            onClick={() => setView(k)}
          >
            {l}
            <span className="ct num">{rows.filter(test[k]).length}</span>
          </button>
        ))}
      </div>
      <div>
        <table className="dg ivt">
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Position</th>
              <th>Round</th>
              <th>Date &amp; time</th>
              <th>Mode</th>
              <th>Panel</th>
              <th>Status</th>
              <th>Feedback</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {shown.map(({ v, s }) => {
              const cx = s === 'cx' || s === 'ns';
              const at = parseLocal(v.scheduledAt);
              return (
                <tr
                  key={v.interviewId}
                  className="r click"
                  onClick={() => open(v)}
                >
                  <td>
                    <span className="person">
                      <Avatar name={v.candidateName} />
                      <span style={{ minWidth: 0 }}>
                        <span className="link">{v.candidateName}</span>
                        <div className="sub">
                          {v.experienceYrs} yrs
                          {v.currentCompany ? ` · ${v.currentCompany}` : ''}
                        </div>
                      </span>
                    </span>
                  </td>
                  <td>
                    <div className="ell" style={{ maxWidth: 150 }}>
                      {v.title}
                    </div>
                    <div className="sub">
                      {v.reqCode}
                      {isHr ? ` · ${v.recruiterName}` : ''}
                    </div>
                  </td>
                  <td>
                    <b style={{ fontWeight: 600 }}>{v.roundName}</b>
                    <div className="sub">{v.roundType}</div>
                  </td>
                  <td className="num">
                    <span className={cx ? 'strike' : ''}>
                      {shortDay(at)}
                    </span>
                    <div className="sub">{timeRange(v)}</div>
                  </td>
                  <td>
                    <ModeLine v={v} />
                    <div className="sub ell" style={{ maxWidth: 120 }}>
                      {modeDetail(v)}
                    </div>
                  </td>
                  <td>
                    <AvatarStack panel={v.panel} />
                    <div className="sub ell" style={{ maxWidth: 120 }}>
                      {v.panel[0]?.fullName.split(' ')[0]}
                      {v.panel.length > 1 ? ` +${v.panel.length - 1}` : ''}
                    </div>
                  </td>
                  <td>
                    <StatusPill v={v} />
                  </td>
                  <td>
                    <FeedbackCell v={v} />
                  </td>
                  <td
                    className="rowacts"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!cx && s === 'due' && (
                      needsStatus(v) ? (
                        <button
                          type="button"
                          className="ib hi"
                          title="Update interview status"
                          aria-label="Update interview status"
                          onClick={() => act({ kind: 'status', v })}
                        >
                          <Icon name="list-checks" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ib hi"
                          title="Give feedback"
                          aria-label="Give feedback"
                          onClick={() =>
                            act({
                              kind: 'feedback',
                              interviewId: v.interviewId,
                            })
                          }
                        >
                          <Icon name="message-plus" />
                        </button>
                      )
                    )}
                    {!cx && s === 'up' && v.panel.every((p) => !p.submitted) && (
                      <button
                        type="button"
                        className="ib"
                        title="Reschedule"
                        aria-label="Reschedule"
                        onClick={() => act({ kind: 'reschedule', v })}
                      >
                        <Icon name="calendar-clock" />
                      </button>
                    )}
                    <ActionMenu actions={menu(v)} />
                  </td>
                </tr>
              );
            })}
            {!shown.length && (
              <tr>
                <td colSpan={9}>
                  <div className="empty">
                    <b>No interviews here</b>
                    Change the view or filters, or schedule a new interview.
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="gfoot">
        <span className="num">
          {shown.length} interview{shown.length === 1 ? '' : 's'}
        </span>
        <span className="sp" />
        <span>Select a row to open the interview</span>
      </div>
    </section>
  );
}
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
function CalendarView({
  rows,
  panel,
  pid,
  mode,
  setMode,
  anchor,
  setAnchor,
  open,
  slot,
}: {
  rows: Row[];
  panel: Interviewer[];
  pid: string;
  mode: 'day' | 'week' | 'month';
  setMode: (m: 'day' | 'week' | 'month') => void;
  anchor: Date;
  setAnchor: (d: Date) => void;
  open: (v: InterviewListItem) => void;
  slot: (date: string, time: string, interviewerId?: number) => void;
}) {
  const now = new Date();
  const at = (r: Row) => parseLocal(r.v.scheduledAt);
  const sorted = [...rows].sort(
    (a, b) => at(a).getTime() - at(b).getTime(),
  );
  const onDay = (d: Date) =>sorted.filter((r) => ymd(at(r)) === ymd(d));
  const step = (n: number) =>
    setAnchor(
      n === 0
        ? new Date()
        : mode === 'month'
          ? new Date(anchor.getFullYear(), anchor.getMonth() + n, 1)
          : addDays(anchor, n * (mode === 'week' ? 7 : 1)),
    );
  const Ev = ({ r, small }: { r: Row; small?: boolean }) => (
    <button
      type="button"
      className={`cev s-${r.s}${small ? ' sm' : ''}`}
      title={`${r.v.candidateName} · ${ivTitle(r.v)} · ${timeRange(r.v)}`}
      onClick={(e) => {
        e.stopPropagation();
        open(r.v);
      }}
    >
      <b>
        <span className="num">{hm(at(r))}</span> {r.v.candidateName}
      </b>
      <span>
        <Icon name={MODE_ICON[r.v.mode]} size={11} />
        {r.v.roundName} · {r.v.roundType}
      </span>
    </button>
  );
  let title = '';
  let body: JSX.Element;
  if (mode === 'month') {
    const m0 = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const start = weekStart(m0);
    title = `${MONTHS[m0.getMonth()]} ${m0.getFullYear()}`;
    body = (
      <div className="mgrid">
        <div className="mhd">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => (
            <div key={x}>{x}</div>
          ))}
        </div>
        <div className="mbody">
          {Array.from({ length: 42 }, (_, i) => {
            const d = addDays(start, i);
            const list = onDay(d);
            return (
              <div
                key={i}
                className={`mc${d.getMonth() !== m0.getMonth() ? ' out' : ''}${dayDiff(d) === 0 ? ' today' : ''}`}
              >
                <div className="mh2">
                  <button
                    type="button"
                    className="dn"
                    onClick={() => {
                      setAnchor(d);
                      setMode('day');
                    }}
                  >
                    {d.getDate()}
                  </button>
                  {list.length > 0 && <small>{list.length}</small>}
                </div>
                {list.slice(0, 3).map((r) => (
                  <Ev key={r.v.interviewId} r={r} small />
                ))}

                {list.length > 3 && (
                  <button
                    type="button"
                    className="morel"
                    onClick={() => {
                      setAnchor(d);
                      setMode('day');
                    }}
                  >
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  } else if (mode === 'week') {
    const ws = weekStart(anchor);
    const days = [0, 1, 2, 3, 4, 5].map((i) => addDays(ws, i));
    const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    title = `${String(days[0].getDate()).padStart(2, '0')} ${MONTHS[days[0].getMonth()].slice(0, 3)} – ${String(days[5].getDate()).padStart(2, '0')} ${MONTHS[days[5].getMonth()].slice(0, 3)} ${days[5].getFullYear()}`;
    body = (
      <div className="wk-wrap">
        <table className="wkt">
          <thead>
            <tr>
              <th />
              {days.map((d) => {
                const n = onDay(d).filter(
                  (r) => r.s !== 'cx' && r.s !== 'ns',
                ).length;
                return (
                  <th
                    key={ymd(d)}
                    className={dayDiff(d) === 0 ? 'today' : ''}
                  >
                    <button
                      type="button"
                      className="dlink"
                      onClick={() => {
                        setAnchor(d);
                        setMode('day');
                      }}
                    >
                      <b>
                        {DOW[d.getDay()]}{' '}
                        {String(d.getDate()).padStart(2, '0')}
                      </b>
                      <small>
                        {n ? `${n} interview${n > 1 ? 's' : ''}` : 'No interviews'}
                      </small>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h}>
                <th className="num">
                  {String(h).padStart(2, '0')}:00
                </th>
                {days.map((d) => {
                  const list = onDay(d).filter(
                    (r) => at(r).getHours() === h,
                  );
                  const past =
                    new Date(
                      d.getFullYear(),
                      d.getMonth(),
                      d.getDate(),
                      h,
                      59,
                    ) < now;
                  const nowCell =
                    dayDiff(d) === 0 && now.getHours() === h;
                  return (
                    <td
                      key={ymd(d)}
                      className={`${dayDiff(d) === 0 ? 'today' : ''}${past ? ' past' : ''}`}
                      title={
                        past
                          ? undefined
                          : `Schedule at ${String(h).padStart(2, '0')}:00`
                      }
                      onClick={
                        past
                          ? undefined
                          : () =>
                              slot(
                                ymd(d),
                                `${String(h).padStart(2, '0')}:00`,
                                pid ? Number(pid) : undefined,
                              )
                      }
                    >
                      {nowCell && (
                        <div
                          className="wk-now"
                          style={{
                            top: `${(now.getMinutes() / 60) * 100}%`,
                          }}
                        />
                      )}
                      {list.map((r) => (
                        <Ev key={r.v.interviewId} r={r} />
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  } else {
    const list = onDay(anchor);
    title = dayLabel(anchor);
    const cols = panel.filter(
      (p) =>
        list.some((r) =>
          r.v.panel.some((m) => m.interviewerId === p.interviewerId),
        ) || String(p.interviewerId) === pid,
    );
    const H0 = 9;
    const H1 = 19;
    const PX = 60;
    body =
      anchor.getDay() === 0 ? (
        <div className="empty">
          <b>Sunday</b>
          No interviews are scheduled on Sundays.
        </div>
      ) : !cols.length ? (
        <div className="empty">
          <b>No interviews on this day</b>
          Click a time in the Week view to schedule one, or use Schedule interview.
        </div>
      ) : (
        <>
          <div className="dview">
            <div
              className="dhead"
              style={{
                gridTemplateColumns: `56px repeat(${cols.length}, minmax(160px, 1fr))`,
              }}
            >
              <div />
              {cols.map((p) => (
                <div key={p.interviewerId}>
                  <Avatar name={p.fullName} size="xs" />
                  <span>
                    <b>{p.fullName}</b>
                    <small>
                      {p.title} ·{' '}
                      {
                        list.filter(
                          (r) =>
                            r.s !== 'cx' &&
                            r.s !== 'ns' &&
                            r.v.panel.some(
                              (m) => m.interviewerId === p.interviewerId,
                            ),
                        ).length
                      }{' '}
                      today
                    </small>
                  </span>
                </div>
              ))}
            </div>
            <div
              className="dbody"
              style={{
                gridTemplateColumns: `56px repeat(${cols.length}, minmax(160px, 1fr))`,
              }}
            >
              <div className="dgut">
                {Array.from({ length: H1 - H0 }, (_, i) => (
                  <span key={i} style={{ height: PX }}>
                    {String(H0 + i).padStart(2, '0')}:00
                  </span>
                ))}
              </div>

              {cols.map((p) => (
                <div
                  key={p.interviewerId}
                  className="dcol"
                  style={{ height: (H1 - H0) * PX }}
                  onClick={(e) => {
                    const y =
                      e.clientY -
                      (e.currentTarget as HTMLElement).getBoundingClientRect()
                        .top;

                    const mins = Math.floor((y / PX) * 2) * 30;
                    const h = H0 + Math.floor(mins / 60);

                    if (h < 19) {
                      slot(
                        ymd(anchor),
                        `${String(h).padStart(2, '0')}:${mins % 60 ? '30' : '00'}`,
                        p.interviewerId,
                      );
                    }
                  }}
                >
                  {dayDiff(anchor) === 0 &&
                    now.getHours() >= H0 &&
                    now.getHours() < H1 && (
                      <div
                        className="wk-now"
                        style={{
                          top:
                            (now.getHours() -
                              H0 +
                              now.getMinutes() / 60) *
                            PX,
                        }}/> )}
                  {list
                    .filter((r) =>
                      r.v.panel.some(
                        (m) => m.interviewerId === p.interviewerId,),)
                    .map((r) => {
                      const t = at(r);
                      return (
                        <button
                          key={r.v.interviewId}
                          type="button"
                          className={`dev s-${r.s}`}
                          style={{
                            top:
                              (t.getHours() -
                                H0 +
                                t.getMinutes() / 60) *
                                PX +
                              1,
                            height: (r.v.durationMin / 60) * PX - 3,
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            open(r.v);
                          }}
                        >
                          <b>{timeRange(r.v)}</b>
                          <span className="nm">{r.v.candidateName}</span>
                          <span>
                            <Icon
                              name={MODE_ICON[r.v.mode]}
                              size={11}
                            />{' '}
                            {ivTitle(r.v)}
                          </span>
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
          <div className="h-note">
            One column per interview panel member. Click an empty time in a
            column to schedule with that person.
          </div>
        </>
      );
  }
  return (
    <section className="sec cal">
      <div className="sec-h calh">
        <button
          type="button"
          className="btn o sm"
          onClick={() => step(0)}
        >
          Today
        </button>
        <button
          type="button"
          className="ib"
          aria-label="Previous"
          onClick={() => step(-1)}
        >
          <Icon name="chevron-left" size={18} />
        </button>
        <button
          type="button"
          className="ib"
          aria-label="Next"
          onClick={() => step(1)}
        >
          <Icon name="chevron-right" size={18} />
        </button>
        <h3>{title}</h3>
        <span className="sp" />
        <div className="legend" style={{ paddingRight: 12 }}>
          {[
            ['Scheduled', SEG_COLOURS.up],
            ['Status / feedback pending', SEG_COLOURS.due],
            ['Completed', SEG_COLOURS.done],
            ['Cancelled', SEG_COLOURS.cx],
            ['No-show', SEG_COLOURS.ns],
          ].map(([l, c]) => (
            <span key={l}>
              <i style={{ background: c }} />
              {l}
            </span>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Calendar view">
          {(['day', 'week', 'month'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? 'on' : ''}
              onClick={() => setMode(m)}
            >
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>
      {body}
    </section>
  );
}
function FeedbackView({
  rows,
  open,
  act,
}: {
  rows: Row[];
  open: (v: InterviewListItem) => void;
  act: (a: IvAction) => void;
}) {
  const now = new Date();
  const due = rows
    .filter((r) => r.s === 'due')
    .flatMap((r) =>
      r.v.panel
        .filter((p) => !p.submitted)
        .map((p) => ({ r, p })),)
    .sort(
      (a, b) =>
        parseLocal(a.r.v.scheduledAt).getTime() -
        parseLocal(b.r.v.scheduledAt).getTime(),
    );
  const overdue = due.filter(
    (x) => now.getTime() - endOf(x.r.v).getTime() >= 86_400_000,
  ).length;
  const submitted = rows.reduce(
    (n, r) => n + r.v.panel.filter((p) => p.submitted).length,
    0,
  );
  const recent = rows
    .filter((r) => r.s === 'done')
    .sort(
      (a, b) =>
        parseLocal(b.v.scheduledAt).getTime() -
        parseLocal(a.v.scheduledAt).getTime(),
    )
    .slice(0, 10);
  return (
    <>
      <div
        className="sstrip"
        style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}
      >
        <div className={`ss${due.length ? ' warn' : ''}`}>
          <small>Scorecards pending</small>
          <b className="num">{due.length}</b>
          <span className="d">
            across {new Set(due.map((x) => x.r.v.interviewId)).size} interviews
          </span>
        </div>
        <div className="ss">
          <small>Overdue (over 24 h)</small>
          <b className="num">{overdue}</b>
          <span className="d">after the interview ended</span>
        </div>
        <div className="ss">
          <small>Submitted</small>
          <b className="num">{submitted}</b>
          <span className="d">scorecards so far</span>
        </div>
      </div>
      <section className="sec" style={{ marginBottom: 16 }}>
        <div className="sec-h">
          <h3>Waiting for scorecards</h3>
          <span className="sp" />
          <PlannedButton icon="bell">Remind all</PlannedButton>
        </div>
        <div className="sc">
          <table className="dg">
            <thead>
              <tr>
                <th>Interviewer</th>
                <th>Candidate</th>
                <th>Round</th>
                <th>Interview ended</th>
                <th>Panel progress</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {due.map(({ r, p }) => (
                <tr
                  key={`${r.v.interviewId}-${p.interviewerId}`}
                  className="r"
                >
                  <td>
                    <span className="person">
                      <Avatar name={p.fullName} size="xs" />
                      <span>
                        {p.fullName}
                        <div className="sub">{p.title}</div>
                      </span>
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="link"
                      onClick={() => open(r.v)}
                    >
                      {r.v.candidateName}
                    </button>
                    <div className="sub">{r.v.title}</div>
                  </td>
                  <td>{ivTitle(r.v)}</td>
                  <td>
                    {whenLabel(endOf(r.v))}
                    <div className="sub">
                      {relTime(endOf(r.v))}
                      {now.getTime() - endOf(r.v).getTime() >= 86_400_000 && (
                        <>
                          {' · '}
                          <span
                            style={{
                              color: 'var(--err)',
                              fontWeight: 600,
                            }}
                          >
                            overdue
                          </span>
                        </>
                      )}
                    </div>
                  </td>
                  <td>
                    {r.v.panel.filter((m) => m.submitted).length} of{' '}
                    {r.v.panel.length} submitted
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        act({
                          kind: 'feedback',
                          interviewId: r.v.interviewId,
                          interviewerId: p.interviewerId,
                        })
                      }
                    >
                      Record feedback
                    </button>
                  </td>
                </tr>
              ))}
              {!due.length && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">
                      <b>All caught up</b>
                      Every completed interview has its scorecards.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="sec">
        <div className="sec-h">
          <h3>Recently completed</h3>
        </div>
        <div className="sc">
          <table className="dg">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Round</th>
                <th>Panel</th>
                <th>Average</th>
                <th>Panel recommendation</th>
                <th>Interview</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(({ v }) => (
                <tr
                  key={v.interviewId}
                  className="r click"
                  onClick={() => open(v)}
                >
                  <td>
                    {v.candidateName}
                    <div className="sub">{v.title}</div>
                  </td>
                  <td>{ivTitle(v)}</td>
                  <td>
                    <AvatarStack panel={v.panel} />
                  </td>
                  <td>
                    {v.averageRating !== null ? (
                      <span className="stars num">
                        ★ {v.averageRating}
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td>
                    <RecPill value={v.outcome} />
                  </td>
                  <td className="mu">
                    {whenLabel(parseLocal(v.scheduledAt))}
                  </td>
                </tr>
              ))}
              {!recent.length && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">
                      No completed interviews yet.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="h-note">
          In Phase 1 the recruiter records each panel member's scorecard.
          Interviewers submitting their own scorecards from an email link is
          planned.
        </div>
      </section>
    </>
  );
}
function PanelView({
  panel,
  onAdd,
  schedule,
  calendar,
  onDelete,
}: {
  panel: Interviewer[];
  onAdd: () => void;
  schedule: (id: number) => void;
  calendar: (id: number) => void;
  onDelete: (member: Interviewer) => void;
}) {
   const activePanel = panel.filter((p) => p.isActive);
  return (
    <section className="sec">
      <div className="sec-h">
        <h3>Interview panel members</h3>
        <span className="mu" style={{ marginLeft: 4 }}>
        ({activePanel.length})
        </span>
        <span className="sp" />
        <button
          type="button"
          className="btn"
          onClick={onAdd}>
          <Icon name="user-plus" size={15} />
          Add panel member
        </button>
        <PlannedButton icon="calendar">
          Sync availability
        </PlannedButton>
      </div>
      <div className="sc">
        <table className="dg">
          <thead>
            <tr>
              <th>Panel member</th>
              <th>Department</th>
              <th>Usually takes</th>
              <th className="rt">This week</th>
              <th className="rt">Upcoming</th>
              <th className="rt">Pending feedback</th>
              <th className="rt">Avg rating given</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {activePanel.map((p) => (
              <tr
                key={p.interviewerId}
                className="r"
                style={!p.isActive ? { opacity: 0.55 } : undefined}
              >
                <td>
                  <span className="person">
                    <Avatar name={p.fullName} />
                    <span>
                      <b style={{ fontWeight: 600 }}>
                        {p.fullName}
                      </b>
                      <div className="sub">
                        {p.title}
                      </div>
                      {!p.isActive && (
                        <span
                          className="mu2"
                          style={{ fontSize: 12, fontWeight: 600 }}
                        >
                          Disabled
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td>{p.department ?? '–'}</td>
                <td>
                  {p.roundTypes.length ? (
                    p.roundTypes.map((t) => (
                      <span key={t} className="tchip">
                        {t as RoundType}
                      </span>
                    ))
                  ) : (
                    <span className="mu2">–</span>
                  )}
                </td>
                <td className="rt num">{p.thisWeek}</td>
                <td className="rt num">{p.upcoming}</td>
                <td
                  className={`rt num${
                    p.pendingFeedback ? ' days-warn' : ''
                  }`}
                >
                  {p.pendingFeedback}
                </td>

                <td className="rt">
                  {p.averageRatingGiven !== null ? (
                    <span className="stars num">
                      ★ {p.averageRatingGiven}
                    </span>
                  ) : (
                    <span className="mu2">–</span>
                  )}
                </td>
                <td>
  <div className="panel-actions">
    <button
      type="button"
      className="btn o sm"
      disabled={!p.isActive}
      onClick={() => schedule(p.interviewerId)}
    >
      <Icon name="calendar-plus" size={14} />
      Schedule with
    </button>
    <button
      type="button"
      className="btn o sm"
      onClick={() => calendar(p.interviewerId)}
    >
      <Icon name="calendar" size={14} />
      Calendar
    </button>
   {p.isActive && (
  <button
    type="button"
    className="btn o sm panel-delete"
    onClick={() => onDelete(p)}
    title="Disable panel member"
  >
    <Icon name="trash-2" size={14} />
    Delete
  </button>
)}
  </div>
</td>
              </tr>
            ))}

            {!activePanel.length && (
              <tr>
                <td colSpan={8}>
                  <div className="empty">
                    No panel members yet.
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="h-note">
        Add new interviewers to the panel and schedule interviews with
        available panel members.
      </div>
    </section>
  );
}