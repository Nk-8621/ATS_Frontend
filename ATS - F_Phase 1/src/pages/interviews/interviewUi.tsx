import { Avatar } from '../../shared/components/avatar/Avatar';
import { Icon, type IconName } from '../../shared/components/icon/Icon';
import { Pill, type PillTone } from '../../shared/components/pill/Pill';
import type { InterviewListItem, InterviewMode, LegacyRecommendation, PanelMember, Recommendation, RoundType } from '../../shared/models/interviews';

/* Shared pieces of the Interviews module (same wording and options as the approved prototype). */

export const ROUND_TYPES: RoundType[] = ['Technical', 'Managerial', 'HR', 'Client'];
/** Default round type and duration per round (stage 4 Round 1, 5 Round 2, 6 HR Round). */
export const ROUND_DEFAULT: Record<number, { type: RoundType; duration: number }> = {
  4: { type: 'Technical', duration: 45 },
  5: { type: 'Managerial', duration: 60 },
  6: { type: 'HR', duration: 30 },
  12: { type: 'Client', duration: 45 },
  13: { type: 'Client', duration: 60 },
};
export const ROUND_NAMES: Record<number, string> = { 4: 'Round 1', 12: 'Client Round 1', 5: 'Round 2', 13: 'Client Round 2', 6: 'HR Round' };
export const DURATIONS = [30, 45, 60, 90];
export const MODES: { mode: InterviewMode; icon: IconName; label: string }[] = [
  { mode: 'Online', icon: 'video', label: 'Video call' },
  { mode: 'Offline', icon: 'building', label: 'In person' },
  { mode: 'Telephonic', icon: 'phone', label: 'Phone call' },
];
export const MODE_ICON: Record<InterviewMode, IconName> = { Online: 'video', Offline: 'building', Telephonic: 'phone' };
export const PLATFORMS = ['Microsoft Teams', 'Google Meet', 'Zoom'];
export const LOCATIONS = [
  'Hyderabad office · Meeting room 3',
  'Hyderabad office · Board room',
  'Bengaluru office · Meeting room 1',
  'Pune office · Meeting room 2',
  'Client office (address in notes)',
];
/** HR's feedback form (23 Dec). Not Recommend stops the process. */
export const RECOMMENDATIONS: { value: Recommendation; tone: PillTone; text: string }[] = [
  { value: 'Strongly Recommend', tone: 'ok', text: 'Strong fit. Move ahead with confidence.' },
  { value: 'Recommend', tone: 'info', text: 'Clears this round. Continue to the next step.' },
  { value: 'Not Recommend', tone: 'err', text: 'Not a fit. The candidate moves to Rejected.' },
];
/** Feedback given before 23 Dec. */
const LEGACY_TONES: Record<LegacyRecommendation, PillTone> = { Selected: 'ok', 'Further round': 'info', 'On hold': 'warn', Rejected: 'err' };
/** A recommendation counted on HR's scale (older values mapped: Rejected → Not Recommend, the rest → Recommend). */
export const currentRecommendation = (value: string | null | undefined): Recommendation | null =>
  !value ? null : RECOMMENDATIONS.some((r) => r.value === value) ? (value as Recommendation) : value === 'Rejected' ? 'Not Recommend' : 'Recommend';
export const isCurrentRecommendation = (value: string | null | undefined): value is Recommendation => RECOMMENDATIONS.some((r) => r.value === value);
export const SCALE = ['', 'Poor', 'Below average', 'Average', 'Good', 'Excellent'];
export const CANCEL_REASONS = ['Candidate unavailable', 'Interviewer unavailable', 'Candidate withdrew', 'Position on hold', 'Other'];
export const NO_SHOW_REASONS = ['Candidate did not join', 'Candidate joined very late', 'Connectivity issue'];
export const RESCHEDULE_REASONS = ['Candidate requested', 'Interviewer unavailable', 'Clash with another interview', 'Client requested', 'Other'];

/* ---------- time (all values are India local "yyyy-MM-ddTHH:mm[:ss]") */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');

export function parseLocal(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
  if (!m) return new Date(NaN);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
}
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toLocalIso = (d: Date) => `${ymd(d)}T${hm(d)}:00`;
export const endOf = (v: { scheduledAt: string; durationMin: number }) => new Date(parseLocal(v.scheduledAt).getTime() + v.durationMin * 60_000);
export const timeRange = (v: { scheduledAt: string; durationMin: number }) => `${hm(parseLocal(v.scheduledAt))} – ${hm(endOf(v))}`;
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Whole calendar days from today (0 today, 1 tomorrow, -1 yesterday). */
export const dayDiff = (d: Date, now = new Date()) =>
  Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
export const dayLabel = (d: Date) => `${DOW[d.getDay()]}, ${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
export const shortDay = (d: Date) => {
  const n = dayDiff(d);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : `${DOW[d.getDay()]} ${pad(d.getDate())} ${MON[d.getMonth()]}`;
};
export const whenLabel = (d: Date) => `${shortDay(d)}, ${hm(d)}`;
export function relTime(d: Date, now = new Date()): string {
  const mins = Math.round((d.getTime() - now.getTime()) / 60_000);
  const abs = Math.abs(mins);
  const text = abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} d`;
  return mins >= 0 ? `in ${text}` : `${text} ago`;
}
/** Monday of the week that contains d. */
export const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

/* ---------- interview state */

/** up = scheduled (not ended), due = ended and waiting for scorecards, done = completed, cx / ns = cancelled / no-show. */
export type IvState = 'up' | 'due' | 'done' | 'cx' | 'ns';
export function ivState(v: InterviewListItem, now = new Date()): IvState {
  if (v.status === 'Cancelled') return 'cx';
  if (v.status === 'NoShow') return 'ns';
  if (v.status === 'Completed') return 'done';
  if (v.status === 'Held') return 'due';
  return endOf(v) <= now ? 'due' : 'up';
}
/** The interview time has passed but nobody has recorded what happened yet (held, rescheduled, cancelled or no-show). */
export const needsStatus = (v: InterviewListItem, now = new Date()) => v.status === 'Scheduled' && endOf(v) <= now;
/** Can be recorded as held: still scheduled and the start time has passed. */
export const canMarkHeld = (v: InterviewListItem, now = new Date()) => v.status === 'Scheduled' && parseLocal(v.scheduledAt) <= now;
export const inProgress = (v: InterviewListItem, now = new Date()) =>
  v.status === 'Scheduled' && parseLocal(v.scheduledAt) <= now && endOf(v) > now;
export const submittedCount = (v: InterviewListItem) => v.panel.filter((p) => p.submitted).length;
export const ivTitle = (v: { roundName: string; roundType: string }) => `${v.roundName} · ${v.roundType}`;

export function StatusPill({ v }: { v: InterviewListItem }) {
  const s = ivState(v);
  if (s === 'cx') return <Pill tone="gray">Cancelled</Pill>;
  if (s === 'ns') return <Pill tone="err">No-show</Pill>;
  if (s === 'done') return <Pill tone="ok">Completed</Pill>;
  if (s === 'due') return <Pill tone="warn">{needsStatus(v) ? 'Status pending' : 'Feedback pending'}</Pill>;
  if (inProgress(v)) return <Pill tone="teal">In progress</Pill>;
  return v.rescheduleCount > 0 ? <Pill tone="vio">Rescheduled</Pill> : <Pill tone="info">Scheduled</Pill>;
}

export function RecPill({ value }: { value: string | null }) {
  if (!value) return <span className="mu2">–</span>;
  const r = RECOMMENDATIONS.find((x) => x.value === value);
  return <Pill tone={r?.tone ?? LEGACY_TONES[value as LegacyRecommendation] ?? 'gray'}>{value}</Pill>;
}

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" title={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= Math.round(value) ? 'on' : ''}>
          ★
        </i>
      ))}
      <b className="num">{value}</b>
    </span>
  );
}

export function AvatarStack({ panel, max = 3 }: { panel: PanelMember[]; max?: number }) {
  return (
    <span className="avs" title={panel.map((p) => p.fullName).join(', ')}>
      {panel.slice(0, max).map((p) => (
        <Avatar key={p.interviewerId} name={p.fullName} size="xs" />
      ))}
      {panel.length > max && <span className="more">+{panel.length - max}</span>}
    </span>
  );
}

export function modeDetail(v: InterviewListItem): string {
  if (v.mode === 'Offline') return v.location ?? '';
  if (v.mode === 'Telephonic') return v.contactPhone ? `+91 ${v.contactPhone}` : '';
  return v.platform ?? '';
}

export function ModeLine({ v }: { v: InterviewListItem }) {
  return (
    <span className="icon-text">
      <Icon name={MODE_ICON[v.mode]} size={14} />
      {v.mode}
    </span>
  );
}

export function FeedbackCell({ v }: { v: InterviewListItem }) {
  const s = ivState(v);
  if (s === 'cx' || s === 'ns') return <span className="sub">{v.cancelReason}</span>;
  if (s === 'up') return <span className="mu2 mini">After the interview</span>;
  if (s === 'done')
    return (
      <span className="fbc">
        <RecPill value={v.outcome} />
        {v.averageRating !== null && <span className="stars num">★ {v.averageRating}</span>}
      </span>
    );
  return (
    <span className="mini">
      {submittedCount(v)} of {v.panel.length} scorecards
    </span>
  );
}

/** Text for "Copy details" (Phase 1: the recruiter shares this with the candidate and panel). */
export function detailsText(v: InterviewListItem, candidateNote?: string | null): string {
  const at = parseLocal(v.scheduledAt);
  const where =
    v.mode === 'Online' ? `${v.platform ?? 'Online'}: ${v.meetingLink ?? ''}` : v.mode === 'Offline' ? v.location ?? '' : `Phone: +91 ${v.contactPhone ?? ''}`;
  return [
    `${v.candidateName} · ${v.title}`,
    `${ivTitle(v)} interview`,
    `${dayLabel(at)}, ${timeRange(v)} IST (${v.durationMin} min)`,
    where,
    `Panel: ${v.panel.map((p) => p.fullName).join(', ')}`,
    candidateNote ?? '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** The message the recruiter sends the candidate after booking (HR, 23 Dec): no panel names; the JD file goes with it. */
export function inviteText(v: InterviewListItem & { candidateNote?: string | null; scheduledByName?: string; candidate?: { jdFileName?: string | null } }): string {
  const at = parseLocal(v.scheduledAt);
  const where =
    v.mode === 'Online'
      ? [`Mode: Online (${v.platform ?? 'video call'})`, `Meeting link: ${v.meetingLink ?? ''}`]
      : v.mode === 'Offline'
        ? ['Mode: In person', `Venue: ${v.location ?? ''}`]
        : ['Mode: Telephonic', `You will get a call from +91 ${v.contactPhone ?? ''}.`];
  return [
    `Dear ${v.candidateName},`,
    '',
    `Your ${v.roundName} interview for the ${v.title} role is scheduled as below.`,
    '',
    `Date: ${dayLabel(at)}`,
    `Time: ${timeRange(v)} IST (${v.durationMin} minutes)`,
    ...where,
    ...(v.mode !== 'Telephonic' && v.contactPhone ? [`Contact: +91 ${v.contactPhone}`] : []),
    ...(v.candidateNote ? ['', v.candidateNote] : []),
    ...(v.candidate?.jdFileName ? ['', 'Please find the job description attached.'] : []),
    '',
    'Regards,',
    v.scheduledByName || 'CarbyneTech Recruitment',
  ].join('\n');
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
