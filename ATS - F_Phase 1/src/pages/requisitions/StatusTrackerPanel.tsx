import { useCallback, useEffect, useState } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { Loading } from '../../shared/components/loading/Loading';
import { formatDate } from '../../shared/helpers/dates';
import { overallStatus, trackerCounts } from '../../shared/helpers/statusTracker';
import type { Requisition, StatusTrackerRow } from '../../shared/models/common';
import { statusTrackerService } from '../../shared/services/api/statusTracker.service';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Requisitions → Status tracker: every candidate on the requisition with calling, screening and interview/offer stage
  in one place (read-only overview, 29 Dec). Statuses are changed on Screening & calling and the Interview pipeline,
  where the stage rules apply. Candidates who joined can be pushed to KEKA for onboarding.
*/

const JOINED = 'Joined';

export default function StatusTrackerPanel({ requisition, refreshKey = 0 }: { requisition: Requisition; refreshKey?: number }) {
  const [rows, setRows] = useState<StatusTrackerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requisitionId = requisition.requisitionId;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setRows(await statusTrackerService.list(requisitionId));
    } catch (e) {
      setLoadError(errorMessage(e));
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
      setError(`${r.candidateName}: ${errorMessage(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  const x = trackerCounts(rows);
  const chips: [string, number][] = [
    ['Screening', x.screened],
    ['Calling', x.called],
    ['Scheduled', x.scheduled],
    ['Selected', x.selected],
    ['Offered', x.offered],
    ['Onboarded', x.onboarded],
  ];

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
                    <td>{r.callStatus}</td>
                    <td>{r.screeningStatus}</td>
                    <td>{r.stageName ?? <span className="mu">–</span>}</td>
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
        Calling and screening are updated on Screening &amp; calling; interview and offer stages on the Interview pipeline.
      </p>
    </section>
  );
}
