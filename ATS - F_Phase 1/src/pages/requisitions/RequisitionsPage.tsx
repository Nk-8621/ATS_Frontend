import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/models/api-error';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { REQUISITION_STATUSES, type Requisition, type RequisitionStatus, type UserSummary } from '../../shared/models/common';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Loading } from '../../shared/components/loading/Loading';
import ProfilesPanel from './ProfilesPanel';
import {
  REQ_LIMITS,
  validateNewRequisition,
  type NewRequisitionErrors,
  type NewRequisitionForm,
} from '../../shared/validators/requisitionValidation';

/*
  Requisitions page (screen S3). In scope now: create, list, status, HR Manager reassignment,
  and Profiles (candidates on a requisition, in ProfilesPanel).
  Not yet: job posting ticks and the Status tracker sub-view.
*/

const emptyForm: NewRequisitionForm = { title: '', location: '', openings: '1', recruiterUserId: '' };
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function RequisitionsPage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';

  const [rows, setRows] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [filter, setFilter] = useState<string>(''); // HR Manager: recruiter filter

  const [form, setForm] = useState<NewRequisitionForm>(emptyForm);
  const [errors, setErrors] = useState<NewRequisitionErrors>({});
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [profilesId, setProfilesId] = useState<number | null>(null); // requisition whose Profiles are open
  const titleInput = useRef<HTMLInputElement>(null);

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

  const setField = (field: keyof NewRequisitionForm, value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateNewRequisition(form, isHr);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setCreating(true);
    setNotice(null);
    try {
      const created = await requisitionsService.create({
        title: form.title.trim(),
        location: form.location.trim(),
        openings: Number(form.openings),
        ...(isHr ? { recruiterUserId: Number(form.recruiterUserId) } : {}),
      });
      const shown = !filter || Number(filter) === created.recruiterUserId;
      if (shown) setRows((r) => [created, ...r]);
      setHighlightId(created.requisitionId);
      setForm({ ...emptyForm, recruiterUserId: form.recruiterUserId });
      setErrors({});
      setNotice({
        kind: 'success',
        text: `${created.reqCode} created for ${created.recruiterName}${shown ? '.' : ' (hidden by the recruiter filter).'}`,
      });
      titleInput.current?.focus();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: NewRequisitionErrors = {};
        Object.entries(err.fieldErrors).forEach(([k, v]) => {
          mapped[k as keyof NewRequisitionForm] = v[0];
        });
        setErrors(mapped);
      }
      setNotice({ kind: 'error', text: messageOf(err) });
    } finally {
      setCreating(false);
    }
  };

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
      {isHr ? (
        <div className="row">
          <label htmlFor="rec-filter">
            <b>Recruiter:</b>
          </label>
          <select id="rec-filter" className="auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All recruiters</option>
            {recruiters.map((r) => (
              <option key={r.userId} value={r.userId}>
                {r.fullName}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="mu">
          Signed in as <b>{user.fullName}</b> · showing your requisitions only
        </p>
      )}

      <section className="card">
        <h2>Requisitions</h2>
        {notice && (
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}

        <form className="create-row" onSubmit={(e) => void onCreate(e)} noValidate>
          <div className={`field grow${errors.title ? ' has-error' : ''}`}>
            <label htmlFor="req-title">Job title</label>
            <input
              id="req-title"
              ref={titleInput}
              value={form.title}
              maxLength={REQ_LIMITS.title}
              placeholder="e.g. SAP ABAP Developer"
              onChange={(e) => setField('title', e.target.value)}
            />
            {errors.title && <span className="field-error">{errors.title}</span>}
          </div>
          <div className={`field grow${errors.location ? ' has-error' : ''}`}>
            <label htmlFor="req-location">Location</label>
            <input
              id="req-location"
              value={form.location}
              maxLength={REQ_LIMITS.location}
              placeholder="e.g. Hyderabad"
              onChange={(e) => setField('location', e.target.value)}
            />
            {errors.location && <span className="field-error">{errors.location}</span>}
          </div>
          <div className={`field openings${errors.openings ? ' has-error' : ''}`}>
            <label htmlFor="req-openings">Openings</label>
            <input
              id="req-openings"
              type="number"
              inputMode="numeric"
              min={REQ_LIMITS.openingsMin}
              max={REQ_LIMITS.openingsMax}
              step={1}
              value={form.openings}
              onChange={(e) => setField('openings', e.target.value)}
            />
            {errors.openings && <span className="field-error">{errors.openings}</span>}
          </div>
          {isHr && (
            <div className={`field${errors.recruiterUserId ? ' has-error' : ''}`}>
              <label htmlFor="req-recruiter">Recruiter</label>
              <select
                id="req-recruiter"
                value={form.recruiterUserId}
                onChange={(e) => setField('recruiterUserId', e.target.value)}
              >
                <option value="">Choose…</option>
                {recruiters.map((r) => (
                  <option key={r.userId} value={r.userId}>
                    {r.fullName}
                  </option>
                ))}
              </select>
              {errors.recruiterUserId && <span className="field-error">{errors.recruiterUserId}</span>}
            </div>
          )}
          <div className="field action">
            <button type="submit" className="btn" disabled={creating}>
              {creating ? 'Saving…' : '+ New requisition'}
            </button>
          </div>
        </form>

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
          <EmptyState title="No requisitions yet">Use the form above to create the first one.</EmptyState>
        )}

        {!loading && !loadError && rows.length > 0 && (
          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Job</th>
                  <th>Location</th>
                  <th className="num">Openings</th>
                  <th>Status</th>
                  {isHr && <th>Recruiter</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.requisitionId}
                    className={r.requisitionId === highlightId || r.requisitionId === profilesId ? 'selected' : undefined}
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
                    <td>
                      <button
                        type="button"
                        className="btn o"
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
        <ProfilesPanel requisition={profilesRequisition} onClose={() => setProfilesId(null)} />
      )}
    </>
  );
}
