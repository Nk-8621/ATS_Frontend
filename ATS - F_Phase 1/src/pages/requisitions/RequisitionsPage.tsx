import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { REQUISITION_STATUSES, type Requisition, type RequisitionStatus, type UserSummary } from '../../shared/models/common';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Loading } from '../../shared/components/loading/Loading';
import { formatDate, formatDuration } from '../../shared/helpers/dates';
import ProfilesPanel from './ProfilesPanel';
import StatusTrackerPanel from './StatusTrackerPanel';

/*
  Requisitions page (screen S3): list, status, HR Manager reassignment, duration of closed
  requisitions. "Profiles" opens the candidates on a requisition (ProfilesPanel) with the Status tracker
  (all statuses of those candidates, StatusTrackerPanel) under it, as in the management prototype.
  New requisitions are created from Job Descriptions → "Add new" (role name + JD in one save).
  Not yet: job posting ticks.
*/

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function RequisitionsPage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';

  const [rows, setRows] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [filter, setFilter] = useState<string>(''); // HR Manager: recruiter filter

  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [profilesId, setProfilesId] = useState<number | null>(null); // requisition whose panel is open
  const [trackerKey, setTrackerKey] = useState(0); // bumped when a profile is saved, so the Status tracker reloads

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows(await requisitionsService.list(filter ? Number(filter) : undefined));
    } catch (e) {
      setLoadError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  const replaceRow = (updated: Requisition) =>
    setRows((r) => r.map((x) => (x.requisitionId === updated.requisitionId ? updated : x)));

  const onStatusChange = async (row: Requisition, status: RequisitionStatus) => {
    setBusyId(row.requisitionId);
    setNotice(null);
    replaceRow({ ...row, status }); // optimistic
    try {
      replaceRow(await requisitionsService.updateStatus(row.requisitionId, status));
    } catch (err) {
      replaceRow(row);
      setNotice({ kind: 'error', text: `${row.reqCode}: ${messageOf(err)}` });
    } finally {
      setBusyId(null);
    }
  };

  const onReassign = async (row: Requisition, recruiterUserId: number) => {
    setBusyId(row.requisitionId);
    setNotice(null);
    try {
      const updated = await requisitionsService.assignRecruiter(row.requisitionId, recruiterUserId);
      if (filter && Number(filter) !== updated.recruiterUserId) {
        setRows((r) => r.filter((x) => x.requisitionId !== updated.requisitionId));
      } else {
        replaceRow(updated);
      }
      setNotice({ kind: 'success', text: `${updated.reqCode} reassigned to ${updated.recruiterName}.` });
    } catch (err) {
      setNotice({ kind: 'error', text: `${row.reqCode}: ${messageOf(err)}` });
    } finally {
      setBusyId(null);
    }
  };

  const profilesRequisition = rows.find((r) => r.requisitionId === profilesId) ?? null;

  if (userLoading) return <Loading />;
  if (!user) return <Banner kind="error">{userError ?? 'Please sign in.'}</Banner>;

  return (
    <>
      <PageHeader
        title="Requisitions"
        subtitle={
          <>
            Signed in as <b>{user.fullName}</b> ·{' '}
            {isHr ? (filter ? 'showing one recruiter' : 'showing all recruiters') : 'showing your requisitions only'}
          </>
        }
        actions={
          isHr && (
            <div className="filter">
              <label htmlFor="rec-filter">Recruiter</label>
              <select id="rec-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="">All recruiters</option>
                {recruiters.map((r) => (
                  <option key={r.userId} value={r.userId}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>
          )
        }
      />

      <section className="card">
        <div className="card-head">
          <h2>Requisition list</h2>
          <span className="mu">
            New requisitions are added from <Link to="/job-descriptions">Job Descriptions → Add new</Link>
          </span>
        </div>
        {notice && (
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}

        {loading && <Loading text="Loading requisitions…" />}
        {loadError && (
          <Banner kind="error">
            {loadError}{' '}
            <button type="button" className="link" onClick={() => void load()}>
              Try again
            </button>
          </Banner>
        )}
        {!loading && !loadError && rows.length === 0 && (
          <EmptyState title="No requisitions yet">
            Create one from <Link to="/job-descriptions">Job Descriptions → Add new</Link>.
          </EmptyState>
        )}

        {!loading && !loadError && rows.length > 0 && (
          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Role name</th>
                  <th>Location</th>
                  <th className="num">Openings</th>
                  <th>Status</th>
                  <th>Duration</th>
                  {isHr && <th>Recruiter</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.requisitionId}
                    className={r.requisitionId === profilesId ? 'selected' : undefined}
                  >
                    <td>{r.reqCode}</td>
                    <td>{r.title}</td>
                    <td>{r.location}</td>
                    <td className="num">{r.openings}</td>
                    <td>
                      <select
                        className="auto"
                        aria-label={`Status of ${r.reqCode}`}
                        value={r.status}
                        disabled={busyId === r.requisitionId}
                        onChange={(e) => void onStatusChange(r, e.target.value as RequisitionStatus)}
                      >
                        {REQUISITION_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="nowrap">
                      {r.status === 'Closed' && r.endDate ? (
                        formatDuration(r.startDate, r.endDate)
                      ) : (
                        <span className="mu" title={`Started ${formatDate(r.startDate)}`}>
                          –
                        </span>
                      )}
                    </td>
                    {isHr && (
                      <td>
                        <select
                          className="auto"
                          aria-label={`Recruiter of ${r.reqCode}`}
                          value={r.recruiterUserId}
                          disabled={busyId === r.requisitionId}
                          onChange={(e) => void onReassign(r, Number(e.target.value))}
                        >
                          {!recruiters.some((x) => x.userId === r.recruiterUserId) && (
                            <option value={r.recruiterUserId}>{r.recruiterName}</option>
                          )}
                          {recruiters.map((x) => (
                            <option key={x.userId} value={x.userId}>
                              {x.fullName}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                    <td className="nowrap">
                      <button
                        type="button"
                        className="btn o panel-btn"
                        aria-pressed={r.requisitionId === profilesId}
                        onClick={() => setProfilesId(r.requisitionId === profilesId ? null : r.requisitionId)}
                      >
                        Profiles
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {profilesRequisition && (
        <>
          <ProfilesPanel
            requisition={profilesRequisition}
            onClose={() => setProfilesId(null)}
            onSaved={() => setTrackerKey((k) => k + 1)}
          />
          <StatusTrackerPanel requisition={profilesRequisition} refreshKey={trackerKey} />
        </>
      )}
    </>
  );
}
