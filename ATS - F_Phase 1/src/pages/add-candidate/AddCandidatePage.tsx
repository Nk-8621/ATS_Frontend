import { existingProfileNote } from '../../shared/helpers/profileNotice';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Field } from '../../shared/components/field/Field';
import { Loading } from '../../shared/components/loading/Loading';
import { ProfileFormFields } from '../../shared/components/profile-form/ProfileFormFields';
import { useProfileForm } from '../../shared/components/profile-form/useProfileForm';
import type { Requisition } from '../../shared/models/common';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorMessage } from '../../shared/helpers/errors';

/*
  + Add Candidate (recruiters and HR Manager): add one candidate profile to any open requisition
  the user can see. Same form and rules as Requisitions → Profiles.
  Not in this version: bulk CSV upload, resume parsing.
*/

export default function AddCandidatePage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const form = useProfileForm();

  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requisitionId, setRequisitionId] = useState('');
  const [requisitionError, setRequisitionError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // Candidates are added to requisitions that are still open or on hold.
      setRequisitions((await requisitionsService.list()).filter((r) => r.status !== 'Closed'));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!requisitionId) {
      setRequisitionError('Choose the requisition.');
      form.validate(); // show the other field errors too
      setNotice({ kind: 'error', text: 'Please fix the highlighted fields.' });
      return;
    }
    const requisition = requisitions.find((r) => r.requisitionId === Number(requisitionId))!;
    setSaving(true);
    try {
      const result = await form.save(requisition.requisitionId, null);
      if (!result.ok) {
        setNotice({ kind: 'error', text: 'Please fix the highlighted fields.' });
        return;
      }
      const { saved, failedUploads } = result;
      setNotice(
        failedUploads.length
          ? { kind: 'error', text: `${saved.fullName} added to ${requisition.reqCode}, but not uploaded: ${failedUploads.join('; ')}` }
          : { kind: 'success', text: `${saved.fullName} added to ${requisition.reqCode} ${requisition.title}.${existingProfileNote(saved, true)}` },
      );
      form.reset(true); // keep the requisition and source for the next candidate
    } catch (err) {
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setSaving(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (userLoading) return <Loading />;
  if (!user) return <Banner kind="error">{userError ?? 'Please sign in.'}</Banner>;

  return (
    <>
      <PageHeader
        title="Add Candidate"
        subtitle={
          <>
            Signed in as <b>{user.fullName}</b> · adds one candidate to an open requisition
          </>
        }
      />
      <section className="card">
        <div className="card-head">
          <h2>Candidate details</h2>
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
        {!loading && !loadError && requisitions.length === 0 && (
          <EmptyState title="No open requisitions">
            Create one from <Link to="/job-descriptions">Job Descriptions → Add new</Link>, then add candidates here.
          </EmptyState>
        )}

        {!loading && !loadError && requisitions.length > 0 && (
          <form onSubmit={(e) => void onSubmit(e)} noValidate>
            <div className="form">
              <Field label="Requisition" htmlFor="ac-req" error={requisitionError} required>
                <select
                  id="ac-req"
                  value={requisitionId}
                  onChange={(e) => {
                    setRequisitionId(e.target.value);
                    setRequisitionError(undefined);
                  }}
                >
                  <option value="">Choose…</option>
                  {requisitions.map((r) => (
                    <option key={r.requisitionId} value={r.requisitionId}>
                      {r.reqCode} · {r.title}
                      {user.role === 'HR Manager' ? ` (${r.recruiterName})` : ''}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <ProfileFormFields form={form} idPrefix="ac" resumeFirst />

            <div className="row" style={{ marginTop: 12 }}>
              <button type="submit" className="btn" disabled={saving}>
                {saving ? 'Saving…' : 'Add to ATS'}
              </button>
            </div>
            <p className="mu card-note">
              A mobile number or email that is already in the ATS is blocked. CTC is required when experience is more than 0.
              The candidate appears in Requisitions → Profiles and on Screening &amp; Calling.
            </p>
          </form>
        )}
      </section>
    </>
  );
}
