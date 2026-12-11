import { isBackwardStage, MOVE_BACK_HR_ONLY } from '../../shared/helpers/stageRules';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KpiTile } from '../../shared/components/kpi-tile/KpiTile';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Loading } from '../../shared/components/loading/Loading';
import { formatDateTime } from '../../shared/helpers/dates';
import type { PipelineItem, PipelineStage, Requisition, UserSummary } from '../../shared/models/common';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import InterviewsModal from './InterviewsModal';

/*
  Interview Pipeline (recruiters and HR Manager): candidates shortlisted on Screening & Calling.
  Change the stage of one candidate, or tick several and "Apply to selected". Any stage can be chosen.
  "Interviews" opens a pop-up for the date/time and feedback of Round 1, Round 2 and HR Round.
*/

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function InterviewPipelinePage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';

  const [items, setItems] = useState<PipelineItem[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [recruiterFilter, setRecruiterFilter] = useState('');
  const [requisitionFilter, setRequisitionFilter] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkStage, setBulkStage] = useState('2'); // Schedule Interview
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [interviewsFor, setInterviewsFor] = useState<PipelineItem | null>(null);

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

  const changeStage = async (applicationIds: number[], stageId: number) => {
    // Forward only for recruiters; the API checks this too.
    if (!isHr) {
      const back = items.filter((i) => applicationIds.includes(i.applicationId) && isBackwardStage(stages, i.stageId, stageId));
      if (back.length) {
        const name = stages.find((s) => s.stageId === stageId)?.name ?? 'that stage';
        setNotice({ kind: 'error', text: `${MOVE_BACK_HR_ONLY} Not moved to ${name}: ${back.map((i) => `${i.candidateName} (${i.stageName})`).join(', ')}.` });
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    try {
      const updated = await pipelineService.updateStage(applicationIds, stageId);
      replaceItems(updated);
      const name = stages.find((s) => s.stageId === stageId)?.name ?? 'the new stage';
      setNotice({
        kind: 'success',
        text:
          updated.length === 1 ? `${updated[0].candidateName} moved to ${name}.` : `${updated.length} candidates moved to ${name}.`,
      });
      setSelected(new Set());
    } catch (err) {
      setNotice({ kind: 'error', text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allSelected = items.length > 0 && selected.size === items.length;
  const counts = useMemo(
    () => stages.map((s) => ({ ...s, count: items.filter((i) => i.stageId === s.stageId).length })),
    [stages, items],
  );
  const requisitionOptions = isHr && recruiterFilter
    ? requisitions.filter((r) => r.recruiterUserId === Number(recruiterFilter))
    : requisitions;

  if (userLoading) return <Loading />;
  if (!user) return <Banner kind="error">{userError ?? 'Please sign in.'}</Banner>;

  return (
    <>
      <PageHeader
        title="Interview Pipeline"
        subtitle={
          <>
            Signed in as <b>{user.fullName}</b> ·{' '}
            {isHr ? (recruiterFilter ? 'showing one recruiter' : 'showing all recruiters') : 'showing your candidates only'}
          </>
        }
        actions={
          <>
            {isHr && (
              <div className="filter">
                <label htmlFor="pl-rec">Recruiter</label>
                <select
                  id="pl-rec"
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
              </div>
            )}
            <div className="filter">
              <label htmlFor="pl-req">Requisition</label>
              <select id="pl-req" value={requisitionFilter} onChange={(e) => setRequisitionFilter(e.target.value)}>
                <option value="">All requisitions</option>
                {requisitionOptions.map((r) => (
                  <option key={r.requisitionId} value={r.requisitionId}>
                    {r.reqCode} · {r.title}
                  </option>
                ))}
              </select>
            </div>
          </>
        }
      />

      {counts.length > 0 && (
        <div className="grid stage-tiles">
          {counts.map((s) => (
            <KpiTile key={s.stageId} label={s.name} value={s.count} tone={stageTone(s.name)} />
          ))}
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Shortlisted candidates</h2>
          <div className="filter">
            <label htmlFor="pl-bulk">Move selected to</label>
            <select id="pl-bulk" value={bulkStage} onChange={(e) => setBulkStage(e.target.value)}>
              {stages.map((s) => (
                <option key={s.stageId} value={s.stageId}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              disabled={busy || selected.size === 0}
              onClick={() => void changeStage([...selected], Number(bulkStage))}
            >
              Apply to selected{selected.size ? ` (${selected.size})` : ''}
            </button>
          </div>
        </div>
        {notice && (
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}

        {loading && <Loading text="Loading pipeline…" />}
        {loadError && (
          <Banner kind="error">
            {loadError}{' '}
            <button type="button" className="link" onClick={() => void load()}>
              Try again
            </button>
          </Banner>
        )}
        {!loading && !loadError && items.length === 0 && (
          <EmptyState title="No shortlisted candidates">
            Candidates appear here once they are marked Shortlisted on Screening &amp; Calling.
          </EmptyState>
        )}

        {!loading && !loadError && items.length > 0 && (
          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allSelected}
                      onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.applicationId)) : new Set())}
                    />
                  </th>
                  <th>Candidate</th>
                  <th>Requisition</th>
                  {isHr && <th>Recruiter</th>}
                  <th>Stage</th>
                  <th>Interviews</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.applicationId} className={selected.has(i.applicationId) ? 'selected' : undefined}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${i.candidateName}`}
                        checked={selected.has(i.applicationId)}
                        onChange={() => toggle(i.applicationId)}
                      />
                    </td>
                    <td>
                      {i.candidateName}
                      <div className="mu">{i.mobile}</div>
                    </td>
                    <td>
                      {i.reqCode} · {i.title}
                    </td>
                    {isHr && <td>{i.recruiterName}</td>}
                    <td>
                      <select
                        className="stage-select"
                        aria-label={`Stage of ${i.candidateName}`}
                        value={i.stageId}
                        disabled={busy}
                        onChange={(e) => void changeStage([i.applicationId], Number(e.target.value))}
                      >
                        {stages.length === 0 && <option value={i.stageId}>{i.stageName}</option>}
                        {stages.map((s) => {
                          const back = !isHr && isBackwardStage(stages, i.stageId, s.stageId);
                          return (
                            <option key={s.stageId} value={s.stageId} disabled={back}>
                              {s.name}
                            </option>
                          );
                        })}
                      </select>
                    </td>
                    <td>
                      {i.interviews.length === 0 ? (
                        <span className="mu">–</span>
                      ) : (
                        i.interviews.map((r) => (
                          <div key={r.stageId} className="nowrap">
                            <b>{r.roundName}:</b> {formatDateTime(r.scheduledAt)}
                            {r.feedback ? <span className="ok" title={r.feedback}> ✔</span> : null}
                          </div>
                        ))
                      )}
                    </td>
                    <td>
                      <button type="button" className="btn o" onClick={() => setInterviewsFor(i)}>
                        Interviews
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </section>

      {interviewsFor && (
        <InterviewsModal
          item={interviewsFor}
          stages={stages}
          onSaved={(updated) => {
            replaceItems([updated]);
            setInterviewsFor(updated);
          }}
          onClose={() => setInterviewsFor(null)}
        />
      )}
    </>
  );
}

/** Top-edge colour of a stage card: waiting, interviewing, offer/joined, rejected. */
function stageTone(name: string): 'mu' | 'in' | 'ac' | 'ok' | 'er' {
  if (name === 'Rejected') return 'er';
  if (name === 'Selected' || name === 'Offered' || name === 'Joined') return 'ok';
  if (name === 'Round 1' || name === 'Round 2' || name === 'HR Round') return 'ac';
  if (name === 'Schedule Interview' || name === 'Interview Scheduled') return 'in';
  return 'mu';
}
