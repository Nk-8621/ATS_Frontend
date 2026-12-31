import { noticeLabel } from '../../shared/helpers/notice';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { DocumentViewer } from '../../shared/components/document-viewer/DocumentViewer';
import { FreezeTop } from '../../shared/components/freeze-top/FreezeTop';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { PlannedButton, PlannedChip, PLANNED_TIP } from '../../shared/components/planned/Planned';
import { Pill, type PillTone } from '../../shared/components/pill/Pill';
import { formatDate, isFutureDateTime } from '../../shared/helpers/dates';
import type { JobDescription, Requisition, UserSummary } from '../../shared/models/common';
import type { CandidateDetail, CandidateListItem, TrackEvent } from '../../shared/models/insights';
import type { ScreeningResponse } from '../../shared/models/screeningCalling';
import { insightsService } from '../../shared/services/api/insights.service';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import { profilesService } from '../../shared/services/api/profiles.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { screeningCallingService } from '../../shared/services/api/screeningCalling.service';
import { usersService } from '../../shared/services/api/users.service';
import { callMoveBlockedReason, canMoveCall } from '../../shared/helpers/callStatusRules';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Screening & calling · Call console (Concept 02). A calling queue on the left (call backs first, then not called,
  not reachable, contacted awaiting a decision, screened), the selected candidate on the right with the facts a
  recruiter needs on the call, the call outcome, the screening decision and a remark. "Save & next" moves down the queue.
  Uses the Screening & Calling API (GET/PUT /api/SCreenCalling) and the candidate record API for the details.
  "Grid edit" shows the same candidates as a table: call status, screening and remark change in place and save
  straight away (one row at a time).
*/

const CALLS: { id: number; name: string; tone: 'o-ok' | 'o-err' | 'o-warn' | 'o-gray' | 'o-teal' }[] = [
  { id: 3, name: 'Not reachable', tone: 'o-gray' },
  { id: 4, name: 'Call back', tone: 'o-warn' },
  { id: 2, name: 'Connected', tone: 'o-ok' },
  { id: 5, name: 'Interested', tone: 'o-teal' },
  { id: 6, name: 'Not interested', tone: 'o-err' },
];
const SCREENS: { id: number; name: string; label: string; tone: 'o-gray' | 'o-ok' | 'o-err' }[] = [
  { id: 1, name: 'Pending', label: 'Keep pending', tone: 'o-gray' },
  { id: 2, name: 'Shortlisted', label: 'Shortlist', tone: 'o-ok' },
  { id: 3, name: 'Rejected', label: 'Reject', tone: 'o-err' },
];
const CALL_ID: Record<string, number> = { 'Not called': 1, Connected: 2, 'Not reachable': 3, 'Call back': 4, Interested: 5, 'Not interested': 6 };
const SCREEN_ID: Record<string, number> = { Pending: 1, Shortlisted: 2, Rejected: 3 };
const callTone: Record<string, PillTone> = { Connected: 'ok', Interested: 'teal', 'Call back': 'warn', 'Not reachable': 'gray', 'Not interested': 'err', 'Not called': 'gray' };

type Group = 'cb' | 'new' | 'nr' | 'dec' | 'done';
const GROUPS: [Group, string][] = [
  ['cb', 'Call backs'],
  ['new', 'Not called yet'],
  ['nr', 'Not reachable'],
  ['dec', 'Contacted · decision pending'],
  ['done', 'Screened'],
];
const groupOf = (s: ScreeningResponse): Group =>
  s.screeningStatus !== 'Pending' ? 'done' : s.callStatus === 'Call back' ? 'cb' : s.callStatus === 'Not called' ? 'new' : s.callStatus === 'Not reachable' ? 'nr' : 'dec';

type Pivot = 'all' | 'new' | 'cb' | 'nr';
const time = (at: string) => at.slice(11, 16);
const lpa = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `₹${v} LPA`);

export default function CallConsole() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();

  const [rows, setRows] = useState<ScreeningResponse[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pivot, setPivot] = useState<Pivot>('all');
  const [reqFilter, setReqFilter] = useState('');
  const [recFilter, setRecFilter] = useState('');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<number | null>(null);
  const [params] = useSearchParams();
  // Grid edit is the default view; ?view=console opens the Call console.
  const [mode, setMode] = useState<'console' | 'grid'>(params.get('view') === 'console' ? 'console' : 'grid');
  const [extra, setExtra] = useState<Record<number, CandidateListItem>>({}); // experience, company, role title
  const [rowBusy, setRowBusy] = useState<number | null>(null);
  const [rowError, setRowError] = useState<{ id: number; text: string } | null>(null);
  const [remarkDraft, setRemarkDraft] = useState<Record<number, string>>({});

  // the selected candidate
  const [detail, setDetail] = useState<CandidateDetail | null>(null);
  const [track, setTrack] = useState<TrackEvent[]>([]);
  const [jds, setJds] = useState<Record<number, JobDescription | null>>({});
  const [call, setCall] = useState(0);
  const [screen, setScreen] = useState(1);
  const [callbackAt, setCallbackAt] = useState('');
  /** Grid rows where Call back was chosen but no time yet: nothing is saved until the time is picked. */
  const [pendingCb, setPendingCb] = useState<Record<number, boolean>>({});
  const [remark, setRemark] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewResume, setViewResume] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await screeningCallingService.list(reqFilter ? Number(reqFilter) : undefined, recFilter ? Number(recFilter) : undefined));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [reqFilter, recFilter]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (!user) return;
    insightsService
      .candidates()
      .then((cs) => setExtra(Object.fromEntries(cs.map((c) => [c.applicationId, c]))))
      .catch(() => setExtra({}));
  }, [user]);

  /** Grid edit: save one row with one field changed (the API takes the whole row). */
  const saveRow = async (r: ScreeningResponse, change: { call?: number; screen?: number; remark?: string | null; callbackAt?: string | null }) => {
    const callId = change.call ?? CALL_ID[r.callStatus] ?? 1;
    const screenId = change.screen ?? SCREEN_ID[r.screeningStatus] ?? 1;
    if (screenId === 2 && callId !== 2 && callId !== 5) {
      setRowError({ id: r.applicationId, text: 'Shortlist after a connected call (Connected or Interested).' });
      return;
    }
    const cb = callId === 4 ? (change.callbackAt !== undefined ? change.callbackAt : r.callbackAt ? r.callbackAt.slice(0, 16) : null) : null;
    if (callId === 4 && !cb) {
      setPendingCb((p) => ({ ...p, [r.applicationId]: true }));
      setRowError({ id: r.applicationId, text: 'Choose the call-back time; it saves when you pick it.' });
      return;
    }
    if (callId !== 4 && pendingCb[r.applicationId]) setPendingCb((p) => ({ ...p, [r.applicationId]: false }));
    if (cb && !isFutureDateTime(cb)) {
      setRowError({ id: r.applicationId, text: 'Choose a call-back time in the future.' });
      return;
    }
    setRowBusy(r.applicationId);
    setRowError(null);
    try {
      await screeningCallingService.update({
        applicationId: r.applicationId,
        callStatusId: callId,
        screeningStatusId: screenId,
        // Only a changed remark is sent; nothing (null) keeps the call history as it is.
        remark: change.remark !== undefined ? change.remark : null,
        callbackAt: cb ? `${cb.slice(0, 16)}:00` : null,
      });
      await load();
      setPendingCb((p) => ({ ...p, [r.applicationId]: false }));
      setRemarkDraft((d) => {
        const n = { ...d };
        delete n[r.applicationId];
        return n;
      });
    } catch (e) {
      setRowError({ id: r.applicationId, text: errorMessage(e) === 'Something went wrong.' ? 'Could not save. Please try again.' : errorMessage(e) });
    } finally {
      setRowBusy(null);
    }
  };
  useEffect(() => {
    if (!user) return;
    requisitionsService.list(recFilter ? Number(recFilter) : undefined).then(setReqs).catch(() => setReqs([]));
  }, [user, recFilter]);
  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  const reqOf = (id: number) => reqs.find((r) => r.requisitionId === id);

  const searched = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? rows.filter((r) => r.candidateName.toLowerCase().includes(n) || r.phone.includes(n)) : rows;
  }, [rows, q]);
  const pivotCount = (p: Pivot) => (p === 'all' ? searched.length : searched.filter((r) => groupOf(r) === p).length);
  const shown = pivot === 'all' ? searched : searched.filter((r) => groupOf(r) === pivot);
  /** Grid edit: always alphabetical by candidate (then REQ code), so rows never jump when a status is saved. */
  const gridRows = useMemo(
    () => [...shown].sort((a, b) => a.candidateName.localeCompare(b.candidateName, undefined, { sensitivity: 'base' }) || a.reqCode.localeCompare(b.reqCode)),
    [shown],
  );
  const queue = useMemo(() => {
    const order = (r: ScreeningResponse) => GROUPS.findIndex(([g]) => g === groupOf(r));
    return [...shown].sort((a, b) => order(a) - order(b) || (a.callbackAt ?? '').localeCompare(b.callbackAt ?? '') || a.candidateName.localeCompare(b.candidateName));
  }, [shown]);

  // keep a selection: the first in the queue when nothing (or a filtered-out row) is selected
  useEffect(() => {
    if (!queue.length) setSelId(null);
    else if (!queue.some((r) => r.applicationId === selId)) setSelId(queue[0].applicationId);
  }, [queue, selId]);

  const sel = rows.find((r) => r.applicationId === selId) ?? null;

  // load the selected candidate's details, recent activity and JD; reset the form
  useEffect(() => {
    if (!sel) return;
    setCall(sel.callStatus === 'Not called' ? 0 : CALL_ID[sel.callStatus] ?? 0);
    setScreen(SCREEN_ID[sel.screeningStatus] ?? 1);
    setCallbackAt(sel.callbackAt ? sel.callbackAt.slice(0, 16) : '');
    setRemark(sel.remark ?? '');
    setFormError(null);
    setDetail(null);
    setTrack([]);
    let live = true;
    insightsService.candidate(sel.applicationId).then((d) => live && setDetail(d)).catch(() => undefined);
    insightsService.track(sel.applicationId).then((t) => live && setTrack(t)).catch(() => undefined);
    if (!(sel.requisitionId in jds)) {
      jobDescriptionsService
        .get(sel.requisitionId)
        .then((j) => live && setJds((m) => ({ ...m, [sel.requisitionId]: j })))
        .catch(() => live && setJds((m) => ({ ...m, [sel.requisitionId]: null })));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.applicationId]);

  const jd = sel ? jds[sel.requisitionId] : null;
  const skills = (jd?.keySkills ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const inPipeline = !!sel && sel.screeningStatus === 'Shortlisted';

  const save = async (next: boolean) => {
    if (!sel) return;
    if (!call) {
      setFormError('Choose the call outcome.');
      return;
    }
    if (call === 4 && !callbackAt) {
      setFormError('Choose when to call back.');
      return;
    }
    if (call === 4 && !isFutureDateTime(callbackAt)) {
      setFormError('Choose a call-back time in the future.');
      return;
    }
    if (screen === 2 && call !== 2 && call !== 5) {
      setFormError('Shortlist after a connected call (Connected or Interested).');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await screeningCallingService.update({
        applicationId: sel.applicationId,
        callStatusId: call,
        screeningStatusId: screen,
        remark: remark.trim() || null,
        callbackAt: call === 4 ? `${callbackAt}:00` : null,
      });
      const idx = queue.findIndex((r) => r.applicationId === sel.applicationId);
      const after = queue[idx + 1]?.applicationId ?? null;
      setNotice(`${sel.candidateName}: ${CALLS.find((c) => c.id === call)?.name}${screen !== 1 ? ` · ${SCREENS.find((s) => s.id === screen)?.name}` : ''}. Saved.`);
      await load();
      if (next && after) setSelId(after);
    } catch (e) {
      setFormError(errorMessage(e) === 'Something went wrong.' ? 'Could not save. Please try again.' : errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const pivots: [Pivot, string][] = [
    ['all', 'All candidates'],
    ['new', 'Not called yet'],
    ['cb', 'Call backs'],
    ['nr', 'Not reachable'],
  ];

  return (
    <div className="page">
      <FreezeTop>
        <PageHeader
          title="Screening & calling"
          crumbs={[{ label: 'Recruiting' }, { label: 'Screening & calling' }]}
          subtitle={isHr ? (recFilter ? 'One recruiter' : 'All recruiters') : 'Your candidates'}
          tabs={
            <div className="pivots" role="tablist">
              {pivots.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={pivot === k} className={`pv${pivot === k ? ' on' : ''}`} onClick={() => setPivot(k)}>
                  {l}
                  <span className="ct num">{pivotCount(k)}</span>
                </button>
              ))}
            </div>
          }
        />
        <div className="cbar">
          <div className="seg" aria-label="View">
            <button type="button" className={mode === 'grid' ? 'on' : ''} aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}>
              <Icon name="list-checks" size={15} />
              Grid edit
            </button>
            <button type="button" className={mode === 'console' ? 'on' : ''} aria-pressed={mode === 'console'} onClick={() => setMode('console')}>
              <Icon name="phone" size={15} />
              Call console
            </button>
          </div>
          <div className="vsep" />
          <PlannedButton icon="upload">Bulk upload</PlannedButton>
          <div className="sp" />
          {isHr && (
            <select
              className="fsel"
              aria-label="Recruiter"
              value={recFilter}
              onChange={(e) => {
                setRecFilter(e.target.value);
                setReqFilter('');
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
          <select className="fsel" aria-label="Requisition" value={reqFilter} onChange={(e) => setReqFilter(e.target.value)}>
            <option value="">All requisitions</option>
            {reqs.map((r) => (
              <option key={r.requisitionId} value={r.requisitionId}>
                {r.reqCode} · {r.title}
              </option>
            ))}
          </select>
          <label className="fbox" style={{ width: 170 }}>
            <Icon name="search" size={15} />
            <input placeholder="Name or mobile" aria-label="Name or mobile" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </FreezeTop>

      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {notice && (
          <Banner kind="success" onClose={() => setNotice(null)}>
            {notice}
          </Banner>
        )}
        {loading ? (
          <Loading text="Loading the calling queue…" />
        ) : mode === 'grid' ? (
          <section className="sec">
            <table className="dg sgrid">
              <thead>
                <tr>
                  <th style={{ minWidth: 200 }}>Candidate</th>
                  <th>Requisition</th>
                  {isHr && <th>Recruiter</th>}
                  <th>Mobile</th>
                  <th>Call status</th>
                  <th>Screening</th>
                  <th style={{ minWidth: 160 }}>Remark</th>
                </tr>
              </thead>
              <tbody>
                {gridRows.map((r) => {
                  const x = extra[r.applicationId];
                  const busy = rowBusy === r.applicationId;
                  const draft = remarkDraft[r.applicationId];
                  const callId = pendingCb[r.applicationId] ? 4 : (CALL_ID[r.callStatus] ?? 1);
                  return (
                    <tr key={r.applicationId} className={`r${busy ? ' busy' : ''}`}>
                      <td>
                        <span className="person">
                          <Avatar name={r.candidateName} />
                          <span style={{ minWidth: 0 }}>
                            <Link className="link" style={{ fontWeight: 600 }} to={`/candidates/${r.applicationId}`}>
                              {r.candidateName}
                            </Link>
                            <div className="sub">{x ? `${x.experienceYrs} yrs${x.currentCompany ? ` · ${x.currentCompany}` : ''}` : ''}</div>
                          </span>
                        </span>
                      </td>
                      <td>
                        {x?.title ?? reqOf(r.requisitionId)?.title ?? ''}
                        <div className="sub num">{r.reqCode}</div>
                      </td>
                      {isHr && <td>{(r.recruiterName ?? '').split(' ')[0]}</td>}
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        {r.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}
                      </td>
                      <td>
                        <select className="inline-sel" aria-label={`Call status of ${r.candidateName}`} value={callId} disabled={busy} onChange={(e) => void saveRow(r, { call: Number(e.target.value) })}>
                          <option value={1} disabled={!canMoveCall(callId, 1, isHr)}>Not called</option>
                          {CALLS.map((c) => (
                            <option key={c.id} value={c.id} disabled={!canMoveCall(callId, c.id, isHr)}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        {callId === 4 && (
                          <input
                            type="datetime-local"
                            className="cb-time"
                            aria-label={`Call back time for ${r.candidateName}`}
                            defaultValue={r.callbackAt ? r.callbackAt.slice(0, 16) : ''}
                            disabled={busy}
                            onBlur={(e) => {
                              const v = e.target.value;
                              if (v && v !== (r.callbackAt ?? '').slice(0, 16)) void saveRow(r, { call: 4, callbackAt: v });
                            }}
                          />
                        )}
                      </td>
                      <td>
                        <select className="inline-sel" aria-label={`Screening of ${r.candidateName}`} value={SCREEN_ID[r.screeningStatus] ?? 1} disabled={busy} onChange={(e) => void saveRow(r, { screen: Number(e.target.value) })}>
                          {SCREENS.map((s2) => (
                            <option key={s2.id} value={s2.id} disabled={s2.id === 2 && callId !== 2 && callId !== 5}>
                              {s2.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="remark-in"
                          placeholder="Add a note"
                          maxLength={1000}
                          aria-label={`Remark for ${r.candidateName}`}
                          value={draft ?? r.remark ?? ''}
                          disabled={busy}
                          onChange={(e) => setRemarkDraft((d) => ({ ...d, [r.applicationId]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            if (e.key === 'Escape')
                              setRemarkDraft((d) => {
                                const n = { ...d };
                                delete n[r.applicationId];
                                return n;
                              });
                          }}
                          onBlur={() => {
                            if (draft === undefined) return;
                            const v = draft.trim();
                            if (v === (r.remark ?? '').trim()) return;
                            if (!v && r.remark && !window.confirm('Clear the remark? This removes the earlier remarks for this candidate.')) {
                              // Cancel keeps the remark: show it again instead of the emptied box.
                              setRemarkDraft((d) => {
                                const n = { ...d };
                                delete n[r.applicationId];
                                return n;
                              });
                              return;
                            }
                            void saveRow(r, { remark: v || null });
                          }}
                        />
                        {rowError?.id === r.applicationId && <div className="werr mini">{rowError.text}</div>}
                      </td>
                    </tr>
                  );
                })}
                {!queue.length && (
                  <tr>
                    <td colSpan={isHr ? 7 : 6}>
                      <div className="empty">No candidates here.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="gfoot">
              <span className="num">
                {queue.length} candidate{queue.length === 1 ? '' : 's'}
              </span>
              <span className="sp" />
              <span>Changes save as you make them. Shortlist needs a Connected or Interested call.</span>
            </div>
          </section>
        ) : (
          <div className="console">
            <section className="sec cq">
              <div className="sec-h">
                <h3>Calling queue</h3>
                <span className="mu num" style={{ marginLeft: 4 }}>
                  ({queue.length})
                </span>
              </div>
              <div className="cq-b">
                {GROUPS.map(([g, label]) => {
                  const list = queue.filter((r) => groupOf(r) === g);
                  if (!list.length) return null;
                  return (
                    <div key={g}>
                      <div className="cq-h">
                        {label} <span className="num">{list.length}</span>
                      </div>
                      {list.map((r) => (
                        <button key={r.applicationId} type="button" className={`cq-i${r.applicationId === selId ? ' on' : ''}`} onClick={() => setSelId(r.applicationId)}>
                          <span className={`dot d-${g}`} />
                          <span className="cq-n">
                            <b>{r.candidateName}</b>
                            <small>{reqOf(r.requisitionId)?.title ?? r.reqCode}</small>
                          </span>
                          <span className="cq-r num">{g === 'cb' && r.callbackAt ? time(r.callbackAt) : g === 'new' ? 'new' : g === 'done' ? r.screeningStatus : ''}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
                {!queue.length && <div className="empty">No candidates here.</div>}
              </div>
            </section>

            {sel ? (
              <section className="sec cd">
                <div className="cd-h">
                  <Avatar name={sel.candidateName} size="md" />
                  <div style={{ minWidth: 0 }}>
                    <h2>{sel.candidateName}</h2>
                    <div className="sub">
                      {reqOf(sel.requisitionId)?.title ?? ''} · {sel.reqCode}
                      {detail ? ` · ${detail.sourceName} · added ${formatDate(detail.createdOn.slice(0, 10))}` : ''}
                    </div>
                  </div>
                  <span className="sp" />
                  <Pill tone={callTone[sel.callStatus] ?? 'gray'}>{sel.callStatus}</Pill>
                  <Pill tone={sel.screeningStatus === 'Shortlisted' ? 'ok' : sel.screeningStatus === 'Rejected' ? 'err' : 'gray'}>{sel.screeningStatus === 'Pending' ? 'Screening' : sel.screeningStatus}</Pill>
                </div>
                <div className="cd-b">
                  <div className="callrow">
                    <Icon name="phone" size={18} />
                    <b className="num">+91 {sel.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</b>
                    <button
                      type="button"
                      className="btn o sm"
                      onClick={() => {
                        void navigator.clipboard?.writeText(sel.phone);
                        setNotice('Mobile number copied.');
                      }}
                    >
                      <Icon name="copy" size={14} />
                      Copy
                    </button>
                    <span className="planned mu" title={PLANNED_TIP}>
                      WhatsApp <PlannedChip />
                    </span>
                    <span className="sp" />
                    {detail && <span className="mu ell">{detail.email}</span>}
                  </div>

                  <div className="facts">
                    {(
                      [
                        ['Experience', detail ? `${detail.experienceYrs} yrs` : '…'],
                        ['Current company', detail?.currentCompany ?? '–'],
                        ['Current CTC', detail ? lpa(detail.ctcLpa) : '…'],
                        ['Expected CTC', detail ? lpa(detail.expectedCtcLpa) : '…'],
                        ['Notice period', noticeLabel(detail?.noticePeriod, detail?.lastWorkingDay) ?? '–'],
                        ['Location', detail?.location ?? '–'],
                        ['Qualification', detail?.qualification ?? '–'],
                        ['JD budget', jd?.budgetRange ?? '–'],
                      ] as [string, string][]
                    ).map(([l, v]) => (
                      <div key={l}>
                        <small>{l}</small>
                        <b>{v}</b>
                      </div>
                    ))}
                  </div>

                  <div className="jdskills">
                    <span className="mu">Skills in the JD</span>
                    {skills.length ? skills.map((s) => <span key={s} className="skill">{s}</span>) : <span className="mu2">No JD skills yet</span>}
                  </div>

                  {inPipeline && (
                    <div className="msgbar">
                      <Icon name="info" size={16} />
                      <span>
                        Already shortlisted{detail?.stageName ? ` · ${detail.stageName}` : ''}. Stage changes are made on the{' '}
                        <Link to="/interview-pipeline">Interview pipeline</Link>.
                      </span>
                    </div>
                  )}

                  <div className="fld">
                    <label>
                      Call outcome <span className="req">*</span>
                    </label>
                    <div className="seg wide">
                      {CALLS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={call === c.id ? `on ${c.tone}` : ''}
                          aria-pressed={call === c.id}
                          disabled={!canMoveCall(CALL_ID[sel.callStatus] ?? 1, c.id, isHr)}
                          title={callMoveBlockedReason(CALL_ID[sel.callStatus] ?? 1, c.id, isHr)}
                          onClick={() => setCall(c.id)}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  {call === 4 && (
                    <div className="fld" style={{ maxWidth: 260 }}>
                      <label htmlFor="cc-cb">
                        Call back at <span className="req">*</span>
                      </label>
                      <input id="cc-cb" type="datetime-local" value={callbackAt} onChange={(e) => setCallbackAt(e.target.value)} />
                    </div>
                  )}
                  <div className="fld">
                    <label>
                      Screening decision <span className="req">*</span>
                    </label>
                    <div className="seg wide">
                      {SCREENS.map((s) => (
                        <button key={s.id} type="button" className={screen === s.id ? `on ${s.tone}` : ''} aria-pressed={screen === s.id} onClick={() => setScreen(s.id)}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <div className="hint">Shortlist sends the candidate to the Interview pipeline.</div>
                  </div>
                  <div className="fld">
                    <label htmlFor="cc-rm">Remark</label>
                    <textarea id="cc-rm" rows={3} maxLength={1000} placeholder="Notice, CTC, availability, reason…" value={remark} onChange={(e) => setRemark(e.target.value)} />
                  </div>
                  {formError && <div className="werr">{formError}</div>}
                  <div className="cd-f">
                    <button type="button" className="btn" disabled={saving} onClick={() => void save(true)}>
                      <Icon name="check" size={15} />
                      {saving ? 'Saving…' : 'Save & next'}
                    </button>
                    <button type="button" className="btn o" disabled={saving} onClick={() => void save(false)}>
                      Save
                    </button>
                    <span className="sp" />
                    <button type="button" className="btn o" onClick={() => navigate(`/candidates/${sel.applicationId}`)}>
                      <Icon name="external" size={14} />
                      Full profile
                    </button>
                    <button type="button" className="btn o" disabled={!detail?.resume} title={detail && !detail.resume ? 'No resume attached' : undefined} onClick={() => setViewResume(true)}>
                      <Icon name="file-text" size={14} />
                      Resume
                    </button>
                  </div>

                  <div className="recent">
                    <h4>Recent activity</h4>
                    {track.slice(0, 4).map((t, i) => (
                      <div key={i} className="ra">
                        <span className="mu num">
                          {formatDate(t.at.slice(0, 10))}, {time(t.at)}
                        </span>
                        <span>
                          {t.title}
                          {t.details ? <span className="mu"> · {t.details}</span> : null}
                        </span>
                      </div>
                    ))}
                    {!track.length && <div className="mu2">No activity yet.</div>}
                  </div>
                </div>
              </section>
            ) : (
              <section className="sec">
                <div className="empty">
                  <b>Nobody to call here</b>Pick another tab or requisition.
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {viewResume && sel && detail?.resume && (
        <DocumentViewer
          title={`${sel.candidateName} · resume`}
          fileName={detail.resume.fileName}
          load={() => profilesService.getResume(sel.requisitionId, sel.candidateId)}
          onClose={() => setViewResume(false)}
        />
      )}
    </div>
  );
}
