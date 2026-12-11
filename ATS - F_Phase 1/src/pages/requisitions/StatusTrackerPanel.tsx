import { useCallback, useEffect, useState } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { Loading } from '../../shared/components/loading/Loading';
import { CALL_STATUSES, SCREENING_STATUSES } from '../../shared/constants/statuses';
import { formatDate } from '../../shared/helpers/dates';
import { overallStatus, trackerCounts } from '../../shared/helpers/statusTracker';
import type { PipelineStage, Requisition, StatusTrackerRow, UpdateTrackerRequest } from '../../shared/models/common';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { statusTrackerService } from '../../shared/services/api/statusTracker.service';

/*
  Requisitions → Profiles → Status tracker (shown under the Profiles card, as in the management prototype):
  every candidate on the requisition with calling, screening and interview/offer stage in one place.
  Each dropdown saves straight away. Candidates who joined can be pushed to KEKA for onboarding.
*/

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const JOINED = 'Joined';
const SHORTLISTED = 'Shortlisted';

export default function StatusTrackerPanel({ requisition, refreshKey = 0 }: { requisition: Requisition; refreshKey?: number }) {
  const [rows, setRows] = useState<StatusTrackerRow[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requisitionId = requisition.requisitionId;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, stageList] = await Promise.all([statusTrackerService.list(requisitionId), pipelineService.stages()]);
      setRows(list);
      setStages(stageList);
    } catch (e) {
      setLoadError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }, [requisitionId]);

  useEffect(() => {
    setLoading(true);
    setError(null);
  }, [requisitionId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const run = async (r: StatusTrackerRow, call: () => Promise<StatusTrackerRow>) => {
    setBusyId(r.applicationId);
    setError(null);
    try {
      const updated = await call();
      setRows((list) => list.map((x) => (x.applicationId === updated.applicationId ? updated : x)));
    } catch (e) {
      setError(`${r.candidateName}: ${messageOf(e)}`);
    } finally {
      setBusyId(null);
    }
  };
  const update = (r: StatusTrackerRow, body: UpdateTrackerRequest) => run(r, () => statusTrackerService.update(r.applicationId, body));

  const x = trackerCounts(rows);
  const chips: [string, number][] = [
    ['Screening', x.screened],
    ['Calling', x.called],
    ['Scheduled', x.scheduled],
    ['Selected', x.selected],
    ['Offered', x.offered],
    ['Onboarded', x.onboarded],
  ];
  // A candidate not yet in the pipeline shows the first stage (Shortlisted), as in the prototype.
  const firstStageId = stages.find((s) => s.name === SHORTLISTED)?.stageId ?? stages[0]?.stageId;

  return (
    <section className="card sc">
      <h2>
        Status tracker · {requisition.reqCode} {requisition.title}
      </h2>

      {loading && <Loading text="Loading status tracker…" />}
      {loadError && (
        <Banner kind="error">
          {loadError}{' '}
          <button type="button" className="link" onClick={() => void load()}>
            Try again
          </button>
        </Banner>
      )}

      {!loading && !loadError && (
        <>
          <div className="row">
            {chips.map(([label, n]) => (
              <span key={label} className="tag">
                {label}: {n}
              </span>
            ))}
          </div>

          {error && (
            <Banner kind="error" onClose={() => setError(null)}>
              {error}
            </Banner>
          )}

          <table>
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Calling</th>
                <th>Screening</th>
                <th>Interview / offer stage</th>
                <th>Overall</th>
                <th>Onboarding</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const busy = busyId === r.applicationId;
                return (
                  <tr key={r.applicationId}>
                    <td>{r.candidateName}</td>
                    <td>
                      <select
                        aria-label={`Calling status of ${r.candidateName}`}
                        value={r.callStatusId}
                        disabled={busy}
                        onChange={(e) => void update(r, { callStatusId: Number(e.target.value) })}
                      >
                        {CALL_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label={`Screening of ${r.candidateName}`}
                        value={r.screeningStatusId}
                        disabled={busy}
                        onChange={(e) => void update(r, { screeningStatusId: Number(e.target.value) })}
                      >
                        {SCREENING_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label={`Stage of ${r.candidateName}`}
                        value={r.stageId ?? firstStageId ?? ''}
                        disabled={busy || stages.length === 0}
                        onChange={(e) => void update(r, { stageId: Number(e.target.value) })}
                      >
                        {stages.map((s) => (
                          <option key={s.stageId} value={s.stageId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <b>{overallStatus(r)}</b>
                    </td>
                    <td>
                      {r.stageName !== JOINED ? (
                        <span className="mu">–</span>
                      ) : r.kekaPushedOn ? (
                        <span className="ok" title={`Pushed on ${formatDate(r.kekaPushedOn)}`}>
                          ✔ Pushed to KEKA
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn o"
                          disabled={busy}
                          onClick={() => void run(r, () => statusTrackerService.pushToKeka(r.applicationId))}
                        >
                          Push to KEKA
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      <p className="mu">
        Changing a status here updates the calling tracker, interview pipeline and dashboards. Moving a candidate to an interview or
        offer stage marks them Shortlisted automatically.
      </p>
    </section>
  );
}
