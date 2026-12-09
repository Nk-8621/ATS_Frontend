import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Loading } from '../../shared/components/loading/Loading';
import { Modal } from '../../shared/components/modal/Modal';
import { ProfileFormFields } from '../../shared/components/profile-form/ProfileFormFields';
import { useProfileForm } from '../../shared/components/profile-form/useProfileForm';
import type { CandidateProfile, Requisition } from '../../shared/models/common';
import { profilesService } from '../../shared/services/api/profiles.service';

/*
  Requisitions → Profiles: candidates added to one requisition.
  List; "Add new" and "Edit" open the profile form in a centered pop-up.
  Attach resume (PDF/DOC/DOCX) and PAN copy (PDF/JPG/PNG), up to 500 KB each.
  Resume parsing (auto-fill) is not in this version: the recruiter types the details.
*/

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
type Notice = { kind: 'success' | 'error'; text: string } | null;

export default function ProfilesPanel({ requisition, onClose }: { requisition: Requisition; onClose: () => void }) {
  const [profiles, setProfiles] = useState<CandidateProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false); // the pop-up
  const [formNotice, setFormNotice] = useState<string | null>(null); // error shown inside the pop-up
  const [editing, setEditing] = useState<CandidateProfile | null>(null); // null = adding a new profile
  const form = useProfileForm();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);

  const card = useRef<HTMLElement>(null);
  const requisitionId = requisition.requisitionId;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setProfiles(await profilesService.list(requisitionId));
    } catch (e) {
      setLoadError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }, [requisitionId]);

  // A different requisition was opened: start fresh.
  useEffect(() => {
    resetForm();
    setNotice(null);
    setHighlightId(null);
    void load();
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [load]);

  function resetForm() {
    setFormOpen(false);
    setFormNotice(null);
    setEditing(null);
    form.reset();
  }

  const openAdd = () => {
    resetForm();
    setNotice(null);
    setFormOpen(true);
  };

  const startEdit = (p: CandidateProfile) => {
    resetForm();
    setEditing(p);
    form.loadProfile(p);
    setNotice(null);
    setFormOpen(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormNotice(null);
    setNotice(null);
    try {
      const result = await form.save(requisitionId, editing?.candidateId ?? null);
      if (!result.ok) {
        setFormNotice('Please fix the highlighted fields.');
        return;
      }
      const { saved, failedUploads } = result;
      setProfiles((list) =>
        editing ? list.map((p) => (p.candidateId === saved.candidateId ? saved : p)) : [saved, ...list],
      );
      setHighlightId(saved.candidateId);
      setNotice(
        failedUploads.length
          ? { kind: 'error', text: `${saved.fullName} saved, but not uploaded: ${failedUploads.join('; ')}` }
          : { kind: 'success', text: `${saved.fullName} ${editing ? 'updated' : `added to ${requisition.reqCode}`}.` },
      );
      resetForm(); // closes the pop-up
    } catch (err) {
      setFormNotice(messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card" ref={card}>
      <div className="row spread">
        <h2 style={{ margin: 0 }}>
          Profiles · {requisition.reqCode} {requisition.title}
        </h2>
        <div className="row" style={{ margin: 0 }}>
          <button type="button" className="btn" onClick={openAdd}>
            + Add new
          </button>
          <button type="button" className="btn o" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {notice && (
        <Banner kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Banner>
      )}

      {loading && <Loading text="Loading profiles…" />}
      {loadError && (
        <Banner kind="error">
          {loadError}{' '}
          <button type="button" className="link" onClick={() => void load()}>
            Try again
          </button>
        </Banner>
      )}
      {!loading && !loadError && profiles.length === 0 && (
        <EmptyState title="No profiles yet">Click “+ Add new” to add the first candidate for this requisition.</EmptyState>
      )}

      {!loading && !loadError && profiles.length > 0 && (
        <div className="sc">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Mobile</th>
                <th>Email</th>
                <th className="num">Exp (yrs)</th>
                <th>Location</th>
                <th>Qualification</th>
                <th className="num">CTC (LPA)</th>
                <th>Source</th>
                <th>Resume</th>
                <th>PAN</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr
                  key={p.candidateId}
                  className={p.candidateId === highlightId || p.candidateId === editing?.candidateId ? 'selected' : undefined}
                >
                  <td>{p.fullName}</td>
                  <td>{p.mobile}</td>
                  <td>{p.email}</td>
                  <td className="num">{p.experienceYrs}</td>
                  <td>{p.location ?? '–'}</td>
                  <td>{p.qualification ?? '–'}</td>
                  <td className="num">{p.ctcLpa ?? '–'}</td>
                  <td>{p.sourceName}</td>
                  <td>{p.resume ? <span className="ok" title={p.resume.fileName}>✔ {p.resume.fileName}</span> : <span className="mu">–</span>}</td>
                  <td>{p.pan ? <span className="ok" title={p.pan.fileName}>✔</span> : <span className="mu">–</span>}</td>
                  <td>
                    <button type="button" className="btn o" onClick={() => startEdit(p)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && (
        <Modal
          title={editing ? `Update profile · ${editing.fullName}` : `Add profile · ${requisition.reqCode} ${requisition.title}`}
          onClose={resetForm}
          closeDisabled={saving}
        >
          <form onSubmit={(e) => void onSubmit(e)} noValidate>
            {formNotice && (
              <Banner kind="error" onClose={() => setFormNotice(null)}>
                {formNotice}
              </Banner>
            )}
            <ProfileFormFields form={form} />

            <p className="mu">
              {editing
                ? `${editing.resume ? `Resume: ${editing.resume.fileName}. ` : ''}${editing.pan ? `PAN: ${editing.pan.fileName}. ` : ''}Choose a new file only to replace it.`
                : 'A mobile number or email that is already in the ATS is blocked.'}{' '}
              CTC is required when experience is more than 0.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn o" disabled={saving} onClick={resetForm}>
                Cancel
              </button>
              <button type="submit" className="btn" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add to requisition'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
