
import { useEffect, useState } from 'react';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { Icon } from '../../shared/components/icon/Icon';
import { PLANNED_TIP, PlannedChip } from '../../shared/components/planned/Planned';
import { SidePanel } from '../../shared/components/side-panel/SidePanel';
import { ApiError } from '../../shared/models/api-error';
import type {
  AddPanelMemberRequest,
  BusySlot,
  InterviewDetail,
  InterviewListItem,
  Recommendation,
} from '../../shared/models/interviews';
import { interviewsService } from '../../shared/services/api/interviews.service';
import {
  CANCEL_REASONS,
  DURATIONS,
  NO_SHOW_REASONS,
  RECOMMENDATIONS,
  isCurrentRecommendation,
  RESCHEDULE_REASONS,
  SCALE,
  dayLabel,
  errorText,
  hm,
  ivTitle,
  parseLocal,
  submittedCount,
  timeRange,
  whenLabel,
  ymd,
} from './interviewUi';

const SLOTS = Array.from({ length: 20 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

const Werr = ({ text }: { text?: string }) =>
  text ? (
    <div className="werr">
      <Icon name="alert" size={14} />
      {text}
    </div>
  ) : null;

/* ---------------------------------------------------------------- reschedule */

export function RescheduleForm({ v, onClose, onSaved }: { v: InterviewListItem; onClose: () => void; onSaved: (d: InterviewDetail) => void }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(v.durationMin);
  const [reason, setReason] = useState(RESCHEDULE_REASONS[0]);
  const [note, setNote] = useState('');
  const [busySlots, setBusySlots] = useState<BusySlot[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const panelIds = v.panel.map((p) => p.interviewerId);

  useEffect(() => {
    if (!date) return setBusySlots([]);
    interviewsService.busy(date).then(setBusySlots).catch(() => setBusySlots([]));
  }, [date]);

  const slotState = (t: string): [string, string] => {
    const s = parseLocal(`${date}T${t}`);
    if (s <= new Date()) return ['past', 'In the past'];
    const e = s.getTime() + duration * 60_000;
    const clash = busySlots.find(
      (b) =>
        b.interviewId !== v.interviewId &&
        s.getTime() < parseLocal(b.end).getTime() &&
        parseLocal(b.start).getTime() < e &&
        (b.applicationId === v.applicationId || b.interviewerIds.some((id) => panelIds.includes(id))),
    );
    return clash ? ['busy', `Clash with ${clash.candidateName}'s ${clash.roundName} at ${hm(parseLocal(clash.start))}`] : ['free', 'Free'];
  };

  const save = async () => {
    if (!date || !time) return setError('Choose a new date and a free slot.');
    setBusy(true);
    setError(undefined);
    try {
      onSaved(await interviewsService.reschedule(v.interviewId, { scheduledAt: `${date}T${time}:00`, durationMin: duration, reason, note: note.trim() || null }));
    } catch (e) {
      setError(e instanceof ApiError && Object.values(e.fieldErrors)[0]?.[0] ? Object.values(e.fieldErrors)[0][0] : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidePanel
      title={`Reschedule ${v.roundName}`}
      subtitle={`${v.candidateName} · now ${whenLabel(parseLocal(v.scheduledAt))}`}
      onClose={onClose}
      wide
      busy={busy}
      footer={
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
          <Icon name="calendar-clock" size={15} />
          {busy ? 'Saving…' : 'Reschedule'}
        </button>
      }
    >
      <div className="curslot">
        <Icon name="history" size={16} />
        <div>
          <small>Current slot</small>
          <b>
            {dayLabel(parseLocal(v.scheduledAt))} · {timeRange(v)}
          </b>
          <div className="sub">
            {v.panel.map((p) => p.fullName).join(', ')} · {v.mode}
          </div>
        </div>
      </div>
      <div className="wsec">
        <h4>
          New date &amp; time<span className="rq">*</span>
        </h4>
        <div className="f3">
          <div className="fld">
            <label htmlFor="rs-date">Date</label>
            <input
              id="rs-date"
              className="inp"
              type="date"
              value={date}
              min={ymd(new Date())}
              onChange={(e) => {
                setDate(e.target.value);
                setTime('');
              }}
            />
          </div>
          <div className="fld">
            <label htmlFor="rs-dur">Duration</label>
            <select
              id="rs-dur"
              className="inp"
              value={duration}
              onChange={(e) => {
                setDuration(Number(e.target.value));
                setTime('');
              }}
            >
              {(DURATIONS.includes(v.durationMin) ? DURATIONS : [v.durationMin, ...DURATIONS]).map((n) => (
                <option key={n} value={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>New slot</label>
            <div className="selslot">{time || 'Pick a slot'}</div>
          </div>
        </div>
        <Werr text={error} />
        {date ? (
          parseLocal(date).getDay() === 0 ? (
            <div className="lock">Sunday is not a working day.</div>
          ) : (
            <>
              <div className="slots">
                {SLOTS.map((t) => {
                  const [s, why] = slotState(t);
                  return (
                    <button key={t} type="button" className={`slot s-${s}${time === t ? ' on' : ''}`} disabled={s !== 'free'} title={why} onClick={() => setTime(t)}>
                      {t}
                    </button>
                  );
                })}
              </div>
              <div className="slotleg">
                <span>
                  <i className="lf" />
                  Free for candidate and panel
                </span>
                <span>
                  <i className="lb2" />
                  Clash
                </span>
                <span>
                  <i className="lp" />
                  Past
                </span>
              </div>
            </>
          )
        ) : (
          <div className="mu mini">Choose a date to see free slots. The panel stays the same; use Edit to change it.</div>
        )}
      </div>
      <div className="wsec">
        <h4>
          Reason<span className="rq">*</span>
        </h4>
        <select className="inp" value={reason} aria-label="Reason" onChange={(e) => setReason(e.target.value)}>
          {RESCHEDULE_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <div className="fld" style={{ marginTop: 10 }}>
          <label htmlFor="rs-note">Note (optional)</label>
          <input id="rs-note" className="inp" maxLength={200} value={note} placeholder="e.g. Candidate travelling on Monday" onChange={(e) => setNote(e.target.value)} />
        </div>
        <label className="chk planned" title={PLANNED_TIP} style={{ display: 'flex', marginTop: 10 }}>
          <input type="checkbox" disabled />
          Notify the candidate and panel <PlannedChip text="Soon" />
        </label>
      </div>
    </SidePanel>
  );
}

/* ---------------------------------------------------------------- cancel / no-show */

export function CancelInterviewDialog({
  v,
  noShow,
  onClose,
  onSaved,
}: {
  v: InterviewListItem;
  noShow: boolean;
  onClose: () => void;
  onSaved: (d: InterviewDetail) => void;
}) {
  const reasons = noShow ? NO_SHOW_REASONS : CANCEL_REASONS;
  const [reason, setReason] = useState(reasons[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const ok = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onSaved(await interviewsService.cancel(v.interviewId, reason, noShow));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      title={noShow ? `Mark ${v.roundName} for ${v.candidateName} as no-show?` : `Cancel ${v.roundName} for ${v.candidateName}?`}
      confirmText={noShow ? 'Mark as no-show' : 'Cancel interview'}
      danger
      busy={busy}
      onCancel={onClose}
      onConfirm={() => void ok()}
    >
      <p style={{ margin: '0 0 12px' }}>
        {ivTitle(v)} · {whenLabel(parseLocal(v.scheduledAt))} · panel {v.panel.map((p) => p.fullName).join(', ')}. The candidate stays at{' '}
        <b>{v.candidateStage}</b> and you can schedule the round again.
      </p>
      <div className="fld">
        <label htmlFor="cx-reason">
          Reason<span className="rq">*</span>
        </label>
        <select id="cx-reason" className="inp" value={reason} onChange={(e) => setReason(e.target.value)}>
          {reasons.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <label className="chk planned" title={PLANNED_TIP} style={{ display: 'flex', marginTop: 12 }}>
        <input type="checkbox" disabled />
        Notify the candidate and panel <PlannedChip text="Soon" />
      </label>
      <Werr text={error} />
    </ConfirmDialog>
  );
}

/* ---------------------------------------------------------------- interview status */

export type StatusChoice = 'held' | 'reschedule' | 'cancel' | 'noshow';

const STATUS_CHOICES: { value: StatusChoice; label: string; hint: string }[] = [
  { value: 'held', label: 'Interview held', hint: 'Then add the panel feedback.' },
  { value: 'reschedule', label: 'Rescheduled', hint: 'Pick a new date and time.' },
  { value: 'cancel', label: 'Cancelled', hint: 'Choose the reason.' },
  { value: 'noshow', label: 'No-show', hint: 'The candidate did not attend.' },
];

/** After the interview time: the recruiter or HR Manager records what happened before any feedback is added. */
export function InterviewStatusDialog({
  v,
  onClose,
  onHeld,
  onChoose,
}: {
  v: InterviewListItem;
  onClose: () => void;
  /** Called with the saved interview once it is recorded as held. */
  onHeld: (d: InterviewDetail) => void;
  /** Rescheduled, Cancelled or No-show: open that form. */
  onChoose: (choice: Exclude<StatusChoice, 'held'>) => void;
}) {
  const [choice, setChoice] = useState<StatusChoice>('held');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const ok = async () => {
    if (choice !== 'held') {
      onChoose(choice);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      onHeld(await interviewsService.markHeld(v.interviewId));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog title={`What happened in ${v.roundName} for ${v.candidateName}?`} confirmText={choice === 'held' ? 'Save and add feedback' : 'Continue'} busy={busy} onCancel={onClose} onConfirm={() => void ok()}>
      <p style={{ margin: '0 0 12px' }}>
        {ivTitle(v)} · {whenLabel(parseLocal(v.scheduledAt))}. Record the interview status before adding feedback.
      </p>
      <div role="radiogroup" aria-label="Interview status" style={{ display: 'grid', gap: 8 }}>
        {STATUS_CHOICES.map((c) => (
          <label key={c.value} className="chk" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <input type="radio" name="iv-status" checked={choice === c.value} onChange={() => setChoice(c.value)} />
            <span>
              <b>{c.label}</b>
              <span className="mu" style={{ display: 'block' }}>
                {c.hint}
              </span>
            </span>
          </label>
        ))}
      </div>
      <Werr text={error} />
    </ConfirmDialog>
  );
}

/* ---------------------------------------------------------------- scorecard */

export function ScorecardForm({
  detail,
  interviewerId,
  onClose,
  onSaved,
}: {
  detail: InterviewDetail;
  interviewerId?: number;
  onClose: () => void;
  onSaved: (d: InterviewDetail) => void;
}) {
  const firstPending = detail.panel.find((p) => !p.submitted)?.interviewerId ?? detail.panel[0]?.interviewerId;
  const [pid, setPid] = useState<number>(interviewerId ?? firstPending);
  const existing = detail.scorecards.find((s) => s.interviewerId === pid);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState(0);
  const [rec, setRec] = useState<Recommendation | ''>('');
  const [strengths, setStrengths] = useState('');
  const [improve, setImprove] = useState('');
  const [comments, setComments] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ex = detail.scorecards.find((s) => s.interviewerId === pid);
    setRatings(Object.fromEntries((ex?.ratings ?? []).map((r) => [r.criterion, r.rating])));
    setOverall(ex?.overallRating ?? 0);
    setRec(ex && isCurrentRecommendation(ex.recommendation) ? ex.recommendation : '');
    setStrengths(ex?.strengths ?? '');
    setImprove(ex?.improvements ?? '');
    setComments(ex?.comments ?? '');
    setErrors({});
  }, [pid, detail]);

  const main = detail.criteria.filter((c) => !c.isRoleSpecific);
  const role = detail.criteria.filter((c) => c.isRoleSpecific);
  const given = detail.criteria.map((c) => ratings[c.name]).filter(Boolean);
  const suggested = given.length ? (given.reduce((s, n) => s + n, 0) / given.length).toFixed(1) : null;

  const Rate = ({ value, onPick, label }: { value: number; onPick: (n: number) => void; label: string }) => (
    <div className="rate" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          className={`${value >= n ? 'on' : ''}${value === n ? ' cur' : ''}`}
          title={`${n} · ${SCALE[n]}`}
          onClick={() => onPick(n)}
        >
          {n}
        </button>
      ))}
      <span className="rl">{value ? SCALE[value] : 'Not rated'}</span>
    </div>
  );

  const save = async () => {
    const e: Record<string, string> = {};
    if (detail.criteria.some((c) => !ratings[c.name])) e.ratings = 'Rate every criterion.';
    if (!overall) e.overallRating = 'Give an overall rating.';
    if (strengths.trim().length < 5) e.strengths = 'Add the strengths.';
    if (comments.trim().length < 15) e.comments = 'Write a short summary (at least 15 characters).';
    if (!rec) e.recommendation = 'Choose a recommendation.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const saved = await interviewsService.saveScorecard(detail.interviewId, pid, {
        ratings: detail.criteria.map((c) => ({ criterion: c.name, rating: ratings[c.name] })),
        overallRating: overall,
        recommendation: rec as Recommendation,
        strengths: strengths.trim(),
        improvements: improve.trim() || null,
        comments: comments.trim(),
      });
      onSaved(saved);
    } catch (err) {
      setErrors(
        err instanceof ApiError && Object.keys(err.fieldErrors).length
          ? Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]]))
          : { form: errorText(err) },
      );
      setBusy(false);
    }
  };

  return (
    <SidePanel
      title="Interview scorecard"
      subtitle={`${detail.candidateName} · ${ivTitle(detail)} · ${whenLabel(parseLocal(detail.scheduledAt))}`}
      onClose={onClose}
      wide
      busy={busy}
      footer={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
            <Icon name="check" size={15} />
            {busy ? 'Saving…' : existing ? 'Update scorecard' : 'Submit scorecard'}
          </button>
          <span className="mu mini">
            {submittedCount(detail)} of {detail.panel.length} submitted for this round
          </span>
        </div>
      }
    >
      <Werr text={errors.form ?? errors.interview ?? errors.interviewerId} />
      <div className="fzh">
        <Avatar name={detail.candidateName} size="md" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <b>{detail.candidateName}</b>
          <div className="sub">
            {detail.title} · {detail.experienceYrs} yrs{detail.currentCompany ? ` · ${detail.currentCompany}` : ''}
          </div>
        </div>
      </div>
      <div className="wsec">
        <h4>
          Feedback from<span className="rq">*</span>
        </h4>
        <div className="pansel">
          {detail.panel.map((p) => (
            <button key={p.interviewerId} type="button" className={pid === p.interviewerId ? 'on' : ''} onClick={() => setPid(p.interviewerId)}>
              <Avatar name={p.fullName} size="xs" />
              <span>
                <b>{p.fullName}</b>
                <small>{p.submitted ? 'Submitted · edit' : 'Pending'}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="hint">
          Phase 1: the recruiter records the scorecard for each panel member. Interviewers filling it in themselves <PlannedChip text="Soon" />
        </div>
      </div>
      <div className="wsec">
        <h4>
          Ratings<span className="rq">*</span>
          <span className="mu" style={{ fontWeight: 400 }}>
            {' '}· 1 Poor – 5 Excellent
          </span>
        </h4>
        <Werr text={errors.ratings} />
        {main.map((c) => (
          <div key={c.name} className="rrow">
            <div>
              <b>{c.name}</b>
              {c.hint && <small>{c.hint}</small>}
            </div>
            <Rate label={c.name} value={ratings[c.name] ?? 0} onPick={(n) => setRatings((r) => ({ ...r, [c.name]: n }))} />
          </div>
        ))}
        {role.length > 0 && (
          <div className="rgroup">
            <div className="rgh">Role-specific competencies</div>
            {role.map((c) => (
              <div key={c.name} className="rrow sub2">
                <div>
                  <b>{c.name}</b>
                </div>
                <Rate label={c.name} value={ratings[c.name] ?? 0} onPick={(n) => setRatings((r) => ({ ...r, [c.name]: n }))} />
              </div>
            ))}
          </div>
        )}
        <div className="rrow ov">
          <div>
            <b>Overall rating</b>
            <small>{suggested ? `Average of the ratings above: ${suggested}` : 'Rate the criteria first'}</small>
          </div>
          <Rate label="Overall rating" value={overall} onPick={setOverall} />
        </div>
        <Werr text={errors.overallRating} />
      </div>
      <div className="wsec">
        <h4>Written feedback</h4>
        <div className="f2">
          <div className="fld">
            <label htmlFor="sc-str">
              Strengths<span className="rq">*</span>
            </label>
            <textarea id="sc-str" className="inp" rows={3} maxLength={1000} value={strengths} placeholder="What stood out" onChange={(e) => setStrengths(e.target.value)} />
            <Werr text={errors.strengths} />
          </div>
          <div className="fld">
            <label htmlFor="sc-imp">Areas for improvement</label>
            <textarea id="sc-imp" className="inp" rows={3} maxLength={1000} value={improve} placeholder="Gaps or risks" onChange={(e) => setImprove(e.target.value)} />
            <Werr text={errors.improvements} />
          </div>
        </div>
        <div className="fld" style={{ marginTop: 10 }}>
          <label htmlFor="sc-com">
            Interviewer comments<span className="rq">*</span>
          </label>
          <textarea
            id="sc-com"
            className="inp"
            rows={3}
            maxLength={2000}
            value={comments}
            placeholder="Summary and reasoning for the recommendation"
            onChange={(e) => setComments(e.target.value)}
          />
          <Werr text={errors.comments} />
        </div>
      </div>
      <div className="wsec">
        <h4>
          Final recommendation<span className="rq">*</span>
        </h4>
        <Werr text={errors.recommendation} />
        <div className="recs">
          {RECOMMENDATIONS.map((r) => (
            <button key={r.value} type="button" className={`recopt t-${r.tone}${rec === r.value ? ' on' : ''}`} onClick={() => setRec(r.value)}>
              <b>{r.value}</b>
              <small>{r.text}</small>
            </button>
          ))}
        </div>
      </div>
    </SidePanel>
  );
}

/* ---------------------------------------------------------------- add panel member */

export function AddPanelMemberForm({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const save = async () => {
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }

    const request: AddPanelMemberRequest = {
      fullName: fullName.trim(),
      title: title.trim() || null,
      department: department.trim() || null,
      email: email.trim() || null,
    };

    setBusy(true);
    setError(undefined);

    try {
      await interviewsService.addPanelMember(request);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidePanel
      title="Add panel member"
      subtitle="Add a new interviewer to the interview panel."
      onClose={onClose}
      busy={busy}
      footer={
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>
            <Icon name="user-plus" size={15} />
            {busy ? 'Saving…' : 'Add panel member'}
          </button>
        </div>
      }
    >
      <div className="wsec">
        <h4>Panel member details</h4>

        <div className="fld">
          <label htmlFor="panel-fullname">
            Full name<span className="rq">*</span>
          </label>
          <input
            id="panel-fullname"
            className="inp"
            type="text"
            value={fullName}
            maxLength={100}
            placeholder="Enter full name"
            onChange={(e) => setFullName(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="fld">
          <label htmlFor="panel-title">Job title</label>
          <input
            id="panel-title"
            className="inp"
            type="text"
            value={title}
            maxLength={100}
            placeholder="Enter job title"
            onChange={(e) => setTitle(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="fld">
          <label htmlFor="panel-department">Department</label>
          <input
            id="panel-department"
            className="inp"
            type="text"
            value={department}
            maxLength={100}
            placeholder="Enter department"
            onChange={(e) => setDepartment(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="fld">
          <label htmlFor="panel-email">Email address</label>
          <input
            id="panel-email"
            className="inp"
            type="email"
            value={email}
            maxLength={254}
            placeholder="Enter email address"
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
          />
        </div>

        <Werr text={error} />
      </div>
    </SidePanel>
  );
}
