import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Icon } from '../../shared/components/icon/Icon';
import { PLANNED_TIP, PlannedChip } from '../../shared/components/planned/Planned';
import { SidePanel } from '../../shared/components/side-panel/SidePanel';
import { ApiError } from '../../shared/models/api-error';
import type {
  BusySlot,
  Criterion,
  InterviewDetail,
  InterviewMode,
  Interviewer,
  RoundType,
  SaveInterviewRequest,
  SchedulableCandidate,
} from '../../shared/models/interviews';
import { interviewsService } from '../../shared/services/api/interviews.service';
import { isClientStage, PAIRED_STAGE, STAGE_ID_BY_NAME } from '../../shared/constants/stages';
import { pairSwitchMessage } from '../../shared/helpers/stageRules';
import {
  DURATIONS,
  LOCATIONS,
  MODES,
  PLATFORMS,
  ROUND_DEFAULT,
  ROUND_NAMES,
  ROUND_TYPES,
  dayLabel,
  errorText,
  hm,
  parseLocal,
  ymd,
} from './interviewUi';

/*
  Schedule interview: four steps (candidate & round, panel & time, mode & details, review).
  Edit uses the same panel and starts at step 2. Nothing is sent to the candidate in Phase 1.
*/

export interface WizardPreset {
  applicationId?: number;
  interviewerId?: number;
  date?: string;
  time?: string;
}

const STEPS = ['Candidate & round', 'Panel & time', 'Mode & details', 'Review'];
const SLOTS = Array.from({ length: 20 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const FIELD_STEP: Record<string, number> = {
  applicationId: 1, stageId: 1, roundType: 1, request: 1,
  interviewerIds: 2, scheduledAt: 2, durationMin: 2,
  mode: 3, platform: 3, meetingLink: 3, location: 3, contactPhone: 3, candidateNote: 3, panelNote: 3,
};

export default function ScheduleWizard({
  edit,
  preset,
  onClose,
  onSaved,
}: {
  edit?: InterviewDetail;
  preset?: WizardPreset;
  onClose: () => void;
  onSaved: (detail: InterviewDetail, created: boolean) => void;
}) {
  const [step, setStep] = useState(edit ? 2 : 1);
  const [candidates, setCandidates] = useState<SchedulableCandidate[]>([]);
  const [interviewers, setInterviewers] = useState<Interviewer[]>([]);
  const [busySlots, setBusySlots] = useState<BusySlot[]>([]);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reqFilter, setReqFilter] = useState('');
  /** Opened for one candidate (from the pipeline or a candidate page): show that candidate only, with a Change link. */
  const [choosing, setChoosing] = useState(!preset?.applicationId);
  const [applicationId, setApplicationId] = useState<number | null>(edit?.applicationId ?? null);
  const [stageId, setStageId] = useState<number>(edit?.stageId ?? 4);
  const [roundType, setRoundType] = useState<RoundType>(edit?.roundType ?? 'Technical');
  const [duration, setDuration] = useState(edit?.durationMin ?? 45);
  const [panel, setPanel] = useState<number[]>(edit ? edit.panel.map((p) => p.interviewerId) : preset?.interviewerId ? [preset.interviewerId] : []);
  const [date, setDate] = useState(edit ? edit.scheduledAt.slice(0, 10) : preset?.date ?? '');
  const [time, setTime] = useState(edit ? edit.scheduledAt.slice(11, 16) : preset?.time ?? '');
  const [mode, setMode] = useState<InterviewMode>(edit?.mode ?? 'Online');
  const [platform, setPlatform] = useState(edit?.platform ?? PLATFORMS[0]);
  const [link, setLink] = useState(edit?.meetingLink ?? '');
  const [location, setLocation] = useState(edit?.location ?? LOCATIONS[0]);
  const [phone, setPhone] = useState(edit?.contactPhone ?? edit?.candidate.mobile ?? '');
  const [note, setNote] = useState(edit?.candidateNote ?? '');
  const [panelNote, setPanelNote] = useState(edit?.panelNote ?? '');
  const [move, setMove] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    interviewsService.panel().then(setInterviewers).catch((e) => setLoadError(errorText(e)));
    if (!edit)
      interviewsService
        .schedulable()
        .then((list) => {
          setCandidates(list);
          if (preset?.applicationId) {
            const c = list.find((x) => x.applicationId === preset.applicationId);
            if (c) pick(c);
            else setChoosing(true); // not ready for a round: let the user pick from the list
          }
        })
        .catch((e) => setLoadError(errorText(e)));
  }, []);

  useEffect(() => {
    if (!date) return setBusySlots([]);
    interviewsService.busy(date).then(setBusySlots).catch(() => setBusySlots([]));
  }, [date]);

  useEffect(() => {
    if (!applicationId) return setCriteria([]);
    interviewsService.criteria(roundType, applicationId).then(setCriteria).catch(() => setCriteria([]));
  }, [roundType, applicationId]);

  const candidate = edit ? null : candidates.find((c) => c.applicationId === applicationId) ?? null;
  const candidateName = edit?.candidateName ?? candidate?.candidateName ?? '';
  const positions = useMemo(() => {
    const map = new Map<number, SchedulableCandidate>();
    candidates.forEach((c) => map.set(c.requisitionId, c));
    return [...map.values()];
  }, [candidates]);
  const shownCandidates = candidates.filter((c) => !reqFilter || c.requisitionId === Number(reqFilter));

  /** Rounds offered for the chosen candidate's next step: both rounds of a pair are listed (e.g. Round 1 and Client Round 1). */
  const roundOptions = edit ? [stageId] : (candidate?.nextStageIds?.length ? candidate.nextStageIds : candidate ? [candidate.nextStageId] : [stageId]);
  const currentStageId = candidate ? STAGE_ID_BY_NAME[candidate.stageName] ?? null : null;
  /** The other round of a pair is disabled when the candidate's stage is already its partner (only the HR Manager can switch). */
  const roundBlocked = (r: number) => currentStageId != null && PAIRED_STAGE[currentStageId] === r;

  function pick(c: SchedulableCandidate) {
    setApplicationId(c.applicationId);
    setStageId(c.nextStageId);
    const d = ROUND_DEFAULT[c.nextStageId] ?? ROUND_DEFAULT[4];
    setRoundType(d.type);
    setDuration(d.duration);
    setPhone(c.mobile);
    setErrors({});
  }

  /* ---------- slots: free for the candidate and every chosen panel member */
  const slotState = (t: string): [string, string] => {
    if (!date) return ['', 'Choose a date'];
    const start = parseLocal(`${date}T${t}`);
    if (start.getDay() === 0) return ['off', 'Sunday'];
    if (start <= new Date()) return ['past', 'In the past'];
    const end = start.getTime() + duration * 60_000;
    for (const b of busySlots) {
      if (edit && b.interviewId === edit.interviewId) continue;
      if (!(start.getTime() < parseLocal(b.end).getTime() && parseLocal(b.start).getTime() < end)) continue;
      if (b.applicationId === applicationId) return ['busy', `${candidateName} has ${b.roundName} at ${hm(parseLocal(b.start))}`];
      const who = interviewers.find((p) => panel.includes(p.interviewerId) && b.interviewerIds.includes(p.interviewerId));
      if (who) return ['busy', `${who.fullName} is in ${b.candidateName}'s interview at ${hm(parseLocal(b.start))}`];
    }
    return ['free', 'Free'];
  };
  const panelBusy = (id: number) => {
    if (!date || !time) return false;
    const s = parseLocal(`${date}T${time}`).getTime();
    const e = s + duration * 60_000;
    return busySlots.some((b) => (!edit || b.interviewId !== edit.interviewId) && b.interviewerIds.includes(id) && s < parseLocal(b.end).getTime() && parseLocal(b.start).getTime() < e);
  };

  const validate = (st: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (st === 1 && !applicationId) e.applicationId = 'Choose the candidate.';
    if (st === 2) {
      if (!panel.length) e.interviewerIds = 'Pick at least one panel member.';
      else if (panel.length > 5) e.interviewerIds = 'Pick up to 5 panel members.';
      const unchanged = edit && `${date}T${time}` === edit.scheduledAt.slice(0, 16);
      if (!date || !time) e.scheduledAt = 'Choose a date and a free slot.';
      else if (!unchanged && slotState(time)[0] !== 'free') e.scheduledAt = slotState(time)[1];
    }
    if (st === 3) {
      if (mode === 'Online' && link.trim().length < 8) e.meetingLink = 'Paste the meeting link (at least 8 characters).';
      if (mode === 'Telephonic' && !/^[6-9]\d{9}$/.test(phone)) e.contactPhone = 'Enter a 10-digit mobile number starting with 6–9.';
    }
    return e;
  };

  const next = () => {
    const e = validate(step);
    setErrors(e);
    if (!Object.keys(e).length) setStep(step + 1);
  };

  const confirm = async () => {
    for (const st of [1, 2, 3]) {
      if (edit && st === 1) continue;
      const e = validate(st);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(st);
        return;
      }
    }
    const body: SaveInterviewRequest = {
      applicationId: applicationId!,
      stageId,
      roundType,
      durationMin: duration,
      scheduledAt: `${date}T${time}:00`,
      mode,
      platform: mode === 'Online' ? platform : null,
      meetingLink: mode === 'Online' ? link.trim() : null,
      location: mode === 'Offline' ? location : null,
      contactPhone: mode === 'Telephonic' ? phone : null,
      candidateNote: note.trim() || null,
      panelNote: panelNote.trim() || null,
      interviewerIds: panel,
      moveToInterviewScheduled: move,
    };
    setBusy(true);
    setSaveError(null);
    try {
      const saved = edit ? await interviewsService.update(edit.interviewId, body) : await interviewsService.schedule(body);
      onSaved(saved, !edit);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const e = Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]]));
        setErrors(e);
        const first = Math.min(...Object.keys(e).map((k) => FIELD_STEP[k] ?? 4));
        if (first < 4) setStep(Math.max(first, edit ? 2 : 1));
      }
      setSaveError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const Err = ({ k }: { k: string }) =>
    errors[k] ? (
      <div className="werr">
        <Icon name="alert" size={14} />
        {errors[k]}
      </div>
    ) : null;

  const endTime = date && time ? hm(new Date(parseLocal(`${date}T${time}`).getTime() + duration * 60_000)) : '';
  const freeCount = SLOTS.filter((t) => slotState(t)[0] === 'free').length;
  const sortedPanel = [...interviewers].sort((a, b) => Number(b.roundTypes.includes(roundType)) - Number(a.roundTypes.includes(roundType)));

  const footer = (
    <div style={{ display: 'flex', gap: 8 }}>
      {step > (edit ? 2 : 1) && (
        <button type="button" className="btn o" disabled={busy} onClick={() => setStep(step - 1)}>
          <Icon name="arrow-left" size={15} />
          Back
        </button>
      )}
      {step < 4 ? (
        <button type="button" className="btn" onClick={next}>
          Continue <Icon name="arrow-right" size={15} />
        </button>
      ) : (
        <button type="button" className="btn" disabled={busy} onClick={() => void confirm()}>
          <Icon name="check" size={15} />
          {busy ? 'Saving…' : edit ? 'Save changes' : 'Schedule interview'}
        </button>
      )}
    </div>
  );

  return (
    <SidePanel
      title={edit ? 'Edit interview' : 'Schedule interview'}
      subtitle={edit ? `${edit.candidateName} · ${edit.roundName} · ${edit.roundType}` : 'Four quick steps · nothing is sent to the candidate in Phase 1'}
      onClose={onClose}
      footer={footer}
      wide
      busy={busy}
    >
      <div className="wsteps">
        {STEPS.map((l, i) => (
          <button
            key={l}
            type="button"
            className={`ws${i + 1 === step ? ' on' : ''}${i + 1 < step ? ' done' : ''}`}
            disabled={i + 1 >= step || (edit !== undefined && i === 0)}
            onClick={() => setStep(i + 1)}
          >
            <span className="n">{i + 1 < step ? <Icon name="check" size={12} /> : i + 1}</span>
            {l}
          </button>
        ))}
      </div>
      {loadError && <div className="werr">{loadError}</div>}
      {saveError && step === 4 && (
        <div className="werr">
          <Icon name="alert" size={14} />
          {saveError}
        </div>
      )}

      {step === 1 && !choosing && candidate && (
        <div className="wsec">
          <h4>Candidate</h4>
          <div className="copt on chosen">
            <Avatar name={candidate.candidateName} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <b className="ell">{candidate.candidateName}</b>
              <div className="sub ell">
                {candidate.title} · {candidate.reqCode} · {candidate.experienceYrs} yrs{candidate.noticePeriod ? ` · ${candidate.noticePeriod} notice` : ''}
              </div>
            </div>
            <div className="rt">
              <span className="pill p-info">{candidate.stageName}</span>
              <div className="sub">{candidate.lastRoundSummary ? `Last ${candidate.lastRoundSummary}` : 'No rounds yet'}</div>
            </div>
            <button type="button" className="btn o sm" onClick={() => setChoosing(true)}>
              Change
            </button>
          </div>
        </div>
      )}
      {step === 1 && choosing && (
        <>
          <div className="wsec">
            <h4>Position</h4>
            <select className="inp" value={reqFilter} onChange={(e) => setReqFilter(e.target.value)} aria-label="Position">
              <option value="">All positions with candidates to schedule</option>
              {positions.map((p) => (
                <option key={p.requisitionId} value={p.requisitionId}>
                  {p.title} · {p.reqCode}
                  {p.clientName ? ` · ${p.clientName}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="wsec">
            <h4>
              Candidate<span className="rq">*</span>
            </h4>
            <Err k="applicationId" />
            <div className="clist">
              {shownCandidates.map((c) => (
                <button key={c.applicationId} type="button" className={`copt${applicationId === c.applicationId ? ' on' : ''}`} onClick={() => pick(c)}>
                  <Avatar name={c.candidateName} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <b className="ell">{c.candidateName}</b>
                    <div className="sub ell">
                      {c.title} · {c.experienceYrs} yrs{c.noticePeriod ? ` · ${c.noticePeriod} notice` : ''}
                    </div>
                  </div>
                  <div className="rt">
                    <span className="pill p-info">{c.stageName}</span>
                    <div className="sub">
                      Next: {c.nextRoundName}
                      {c.lastRoundSummary ? ` · last ${c.lastRoundSummary}` : ''}
                    </div>
                  </div>
                </button>
              ))}
              {!shownCandidates.length && <div className="empty">No candidates waiting for an interview{reqFilter ? ' in this position' : ''}.</div>}
            </div>
          </div>
        </>
      )}
      {step === 1 && (
        <>
          {applicationId && (
            <div className="wsec">
              <h4>Round</h4>
              <div className="f3">
                <div className="fld">
                  <label htmlFor="wz-round">
                    Interview round<span className="rq">*</span>
                  </label>
                  <select
                    id="wz-round"
                    className="inp"
                    value={stageId}
                    disabled={!!edit || roundOptions.length < 2}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setStageId(next);
                      const d = ROUND_DEFAULT[next] ?? ROUND_DEFAULT[4];
                      setRoundType(d.type);
                      setDuration(d.duration);
                    }}
                  >
                    {roundOptions.map((r) => (
                      <option key={r} value={r} disabled={roundBlocked(r)} title={roundBlocked(r) ? pairSwitchMessage(currentStageId!, r) : undefined}>
                        {ROUND_NAMES[r]}
                      </option>
                    ))}
                  </select>
                  <Err k="stageId" />
                </div>
                <div className="fld">
                  <label htmlFor="wz-type">
                    Round type<span className="rq">*</span>
                  </label>
                  <select id="wz-type" className="inp" value={roundType} onChange={(e) => setRoundType(e.target.value as RoundType)}>
                    {ROUND_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label htmlFor="wz-dur">Duration</label>
                  <select id="wz-dur" className="inp" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                    {DURATIONS.map((n) => (
                      <option key={n} value={n}>
                        {n} minutes
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {criteria.length > 0 && (
                <div className="hint-line">
                  <Icon name="info" size={14} />
                  The {roundType} scorecard rates {criteria.filter((c) => !c.isRoleSpecific).map((c) => c.name.toLowerCase()).join(', ')} and role-specific
                  competencies ({criteria.filter((c) => c.isRoleSpecific).map((c) => c.name).join(', ')}).
                </div>
              )}
            </div>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <div className="wsec">
            <h4>
              Interview panel<span className="rq">*</span>
              <span className="mu" style={{ fontWeight: 400 }}>
                {' '}
                · pick one or more (up to 5)
              </span>
            </h4>
            <Err k="interviewerIds" />
            <div className="pgrid">
              {sortedPanel.map((p) => {
                const on = panel.includes(p.interviewerId);
                return (
                  <button
                    key={p.interviewerId}
                    type="button"
                    className={`popt${on ? ' on' : ''}`}
                    onClick={() => {
                      setPanel((list) => (on ? list.filter((x) => x !== p.interviewerId) : [...list, p.interviewerId]));
                    }}
                  >
                    <span className={`ck${on ? ' on' : ''}`}>{on && <Icon name="check" size={12} />}</span>
                    <Avatar name={p.fullName} size="xs" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b className="ell">{p.fullName}</b>
                      <div className="sub ell">{p.title}</div>
                    </div>
                    <div className="rt">
                      {p.roundTypes.includes(roundType) && <span className="tchip ok">Takes {roundType}</span>}
                      {panelBusy(p.interviewerId) && <span className="tchip err">Busy</span>}
                      <div className="sub">{p.thisWeek} this week</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="wsec">
            <h4>
              Date &amp; time<span className="rq">*</span>
            </h4>
            <div className="f3">
              <div className="fld">
                <label htmlFor="wz-date">Date</label>
                <input
                  id="wz-date"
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
                <label htmlFor="wz-dur2">Duration</label>
                <select id="wz-dur2" className="inp" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  {DURATIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} minutes
                    </option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Selected</label>
                <div className="selslot">{time ? `${time} – ${endTime}` : 'Pick a slot below'}</div>
              </div>
            </div>
            <Err k="scheduledAt" />
            {date ? (
              parseLocal(date).getDay() === 0 ? (
                <div className="lock">Sunday is not a working day. Choose Monday to Saturday.</div>
              ) : (
                <>
                  <div className="slots">
                    {SLOTS.map((t) => {
                      const [s, why] = slotState(t);
                      const current = edit && `${date}T${t}` === edit.scheduledAt.slice(0, 16);
                      return (
                        <button
                          key={t}
                          type="button"
                          className={`slot s-${current ? 'free' : s}${time === t ? ' on' : ''}`}
                          disabled={s !== 'free' && !current}
                          title={current ? 'Current time' : why}
                          onClick={() => setTime(t)}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                  <div className="slotleg">
                    <span>
                      <i className="lf" />
                      Free for candidate and panel ({freeCount})
                    </span>
                    <span>
                      <i className="lb2" />
                      Clash
                    </span>
                    <span>
                      <i className="lp" />
                      Past
                    </span>
                    <span className="sp" />
                    <button type="button" className="btn o xs planned" disabled title={PLANNED_TIP}>
                      <Icon name="calendar" size={13} />
                      Use panel calendars <PlannedChip text="Soon" />
                    </button>
                  </div>
                </>
              )
            ) : (
              <div className="mu mini">Choose a date to see free slots for the candidate and the panel.</div>
            )}
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="wsec">
            <h4>
              Interview mode<span className="rq">*</span>
            </h4>
            <div className="mopts">
              {MODES.map((m) => (
                <button key={m.mode} type="button" className={`mopt${mode === m.mode ? ' on' : ''}`} onClick={() => setMode(m.mode)}>
                  <Icon name={m.icon} size={20} />
                  <b>{m.mode}</b>
                  <small>{m.label}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="wsec">
            {mode === 'Online' && (
              <>
                <div className="f2">
                  <div className="fld">
                    <label htmlFor="wz-plat">Meeting platform</label>
                    <select id="wz-plat" className="inp" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                      {PLATFORMS.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fld">
                    <label>&nbsp;</label>
                    <button type="button" className="btn o planned" disabled title={PLANNED_TIP}>
                      <Icon name="link" size={15} />
                      Create link automatically <PlannedChip text="Soon" />
                    </button>
                  </div>
                </div>
                <div className="fld" style={{ marginTop: 10 }}>
                  <label htmlFor="wz-link">
                    Meeting link<span className="rq">*</span>
                  </label>
                  <input id="wz-link" className="inp" value={link} maxLength={500} placeholder={`Paste the ${platform} link`} onChange={(e) => setLink(e.target.value)} />
                  <Err k="meetingLink" />
                  <Err k="platform" />
                </div>
              </>
            )}
            {mode === 'Offline' && (
              <div className="fld">
                <label htmlFor="wz-loc">
                  Location<span className="rq">*</span>
                </label>
                <select id="wz-loc" className="inp" value={location} onChange={(e) => setLocation(e.target.value)}>
                  {(LOCATIONS.includes(location) ? LOCATIONS : [location, ...LOCATIONS]).map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <Err k="location" />
              </div>
            )}
            {mode === 'Telephonic' && (
              <div className="fld">
                <label htmlFor="wz-phone">
                  Candidate phone<span className="rq">*</span>
                </label>
                <div className="grp-in">
                  <span className="add l">+91</span>
                  <input id="wz-phone" className="inp" value={phone} maxLength={10} inputMode="numeric" onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
                </div>
                <Err k="contactPhone" />
                <div className="hint">The recruiter or lead panelist calls the candidate.</div>
              </div>
            )}
          </div>
          <div className="wsec">
            <h4>Notes</h4>
            <div className="fld">
              <label htmlFor="wz-note">Instructions to the candidate</label>
              <textarea
                id="wz-note"
                className="inp"
                rows={3}
                maxLength={1000}
                value={note}
                placeholder="What to prepare, documents to keep ready, whom to ask for at reception…"
                onChange={(e) => setNote(e.target.value)}
              />
              <Err k="candidateNote" />
            </div>
            <div className="fld" style={{ marginTop: 10 }}>
              <label htmlFor="wz-pnote">Note for the panel</label>
              <textarea
                id="wz-pnote"
                className="inp"
                rows={2}
                maxLength={1000}
                value={panelNote}
                placeholder="Focus areas, earlier round feedback to probe…"
                onChange={(e) => setPanelNote(e.target.value)}
              />
              <Err k="panelNote" />
            </div>
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <div className="review">
            <div className="rvh">
              <Avatar name={candidateName} size="md" />
              <div>
                <b>{candidateName}</b>
                <div className="sub">
                  {edit ? `${edit.title} · ${edit.reqCode}` : candidate ? `${candidate.title} · ${candidate.reqCode}` : ''}
                </div>
              </div>
              <span className="sp" />
              <span className="pill p-info">{edit?.candidateStage ?? candidate?.stageName}</span>
            </div>
            {(
              [
                ['Round', `${ROUND_NAMES[stageId]} · ${roundType} · ${duration} min`, edit ? 2 : 1],
                ['When', date && time ? `${dayLabel(parseLocal(date))} · ${time} – ${endTime} IST` : '–', 2],
                ['Panel', interviewers.filter((p) => panel.includes(p.interviewerId)).map((p) => p.fullName).join(', '), 2],
                ['Mode', mode === 'Online' ? `${platform} · ${link}` : mode === 'Offline' ? location : `Phone · +91 ${phone}`, 3],
                ['Instructions', note || '–', 3],
                ['Panel note', panelNote || '–', 3],
              ] as [string, string, number][]
            ).map(([l, x, s]) => (
              <div key={l} className="rvr">
                <label>{l}</label>
                <div>{x}</div>
                <button type="button" className="cb" onClick={() => setStep(s)}>
                  Edit
                </button>
              </div>
            ))}
          </div>
          {!edit && candidate && ['Shortlisted', 'Schedule Interview'].includes(candidate.stageName) && (
            <label className="chk" style={{ marginTop: 14 }}>
              <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} />
              Move {candidateName.split(' ')[0]} to&nbsp;<b>{isClientStage(stageId) ? 'Client Submitted' : 'Interview Scheduled'}</b>
            </label>
          )}
          <div className="wsec">
            <h4>Notifications</h4>
            {['Email invite to the candidate', 'Calendar invite to the panel', 'WhatsApp reminder 2 hours before'].map((l) => (
              <label key={l} className="chk planned" title={PLANNED_TIP} style={{ display: 'flex', marginTop: 6 }}>
                <input type="checkbox" disabled />
                {l} <PlannedChip text="Soon" />
              </label>
            ))}
            <div className="hint" style={{ marginTop: 6 }}>
              In Phase 1 the recruiter shares the details with the candidate and panel (use Copy details on the interview).
            </div>
          </div>
        </>
      )}
    </SidePanel>
  );
}
