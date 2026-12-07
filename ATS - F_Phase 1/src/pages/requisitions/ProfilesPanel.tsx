import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Field } from '../../shared/components/field/Field';
import { Loading } from '../../shared/components/loading/Loading';
import { Modal } from '../../shared/components/modal/Modal';
import { ApiError } from '../../shared/models/api-error';
import type { CandidateProfile, CandidateSource, Requisition } from '../../shared/models/common';
import { profilesService } from '../../shared/services/api/profiles.service';
import {
  PAN_EXTENSIONS,
  PROFILE_LIMITS,
  RESUME_EXTENSIONS,
  emptyProfileForm,
  toProfileForm,
  toProfileRequest,
  validateProfile,
  type ProfileFormErrors,
  type ProfileFormValues,
} from '../../shared/validators/profileValidation';
import { validateFile } from '../../shared/validators/validation';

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
  const [sources, setSources] = useState<CandidateSource[]>([]);

  const [formOpen, setFormOpen] = useState(false); // the pop-up
  const [formNotice, setFormNotice] = useState<string | null>(null); // error shown inside the pop-up
  const [editing, setEditing] = useState<CandidateProfile | null>(null); // null = adding a new profile
  const [form, setForm] = useState<ProfileFormValues>(emptyProfileForm);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [resume, setResume] = useState<File | null>(null);
  const [pan, setPan] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);

  const card = useRef<HTMLElement>(null);
  const resumeInput = useRef<HTMLInputElement>(null);
  const panInput = useRef<HTMLInputElement>(null);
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

  useEffect(() => {
    profilesService.sources().then(setSources).catch(() => setSources([]));
  }, []);

  function resetForm() {
    setFormOpen(false);
    setFormNotice(null);
    setEditing(null);
    setForm(emptyProfileForm);
    setErrors({});
    setResume(null);
    setPan(null);
    if (resumeInput.current) resumeInput.current.value = '';
    if (panInput.current) panInput.current.value = '';
  }

  const setField = (field: keyof ProfileFormValues, value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onPickFile =
    (kind: 'resume' | 'pan', allowed: readonly string[], set: (f: File | null) => void) => (e: ChangeEvent<HTMLInputElement>) => {
      const chosen = e.target.files?.[0] ?? null;
      if (!chosen) {
        set(null);
        return;
      }
      const problem = validateFile(chosen, allowed);
      if (problem) {
        setErrors((er) => ({ ...er, [kind]: problem }));
        set(null);
        e.target.value = '';
        return;
      }
      setErrors((er) => ({ ...er, [kind]: undefined }));
      set(chosen);
    };

  const openAdd = () => {
    resetForm();
    setNotice(null);
    setFormOpen(true);
  };

  const startEdit = (p: CandidateProfile) => {
    resetForm();
    setEditing(p);
    setForm(toProfileForm(p));
    setNotice(null);
    setFormOpen(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateProfile(form);
    if (Object.keys(found).length) {
      setErrors(found);
      setFormNotice('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    setFormNotice(null);
    setNotice(null);
    try {
      const body = toProfileRequest(form);
      let saved = editing
        ? await profilesService.update(requisitionId, editing.candidateId, body)
        : await profilesService.add(requisitionId, body);

      // Files are attached after the profile is saved; a failed upload keeps the saved profile.
      const failed: string[] = [];
      if (resume) {
        try {
          saved = { ...saved, resume: await profilesService.uploadResume(requisitionId, saved.candidateId, resume) };
        } catch (err) {
          failed.push(`resume: ${messageOf(err)}`);
        }
      }
      if (pan) {
        try {
          saved = { ...saved, pan: await profilesService.uploadPan(requisitionId, saved.candidateId, pan) };
        } catch (err) {
          failed.push(`PAN copy: ${messageOf(err)}`);
        }
      }

      setProfiles((list) =>
        editing ? list.map((p) => (p.candidateId === saved.candidateId ? saved : p)) : [saved, ...list],
      );
      setHighlightId(saved.candidateId);
      setNotice(
        failed.length
          ? { kind: 'error', text: `${saved.fullName} saved, but not uploaded: ${failed.join('; ')}` }
          : { kind: 'success', text: `${saved.fullName} ${editing ? 'updated' : `added to ${requisition.reqCode}`}.` },
      );
      resetForm(); // closes the pop-up
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: ProfileFormErrors = {};
        Object.entries(err.fieldErrors).forEach(([k, v]) => {
          mapped[k as keyof ProfileFormErrors] = v[0];
        });
        setErrors(mapped);
      }
      setFormNotice(messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  const expNumber = Number(form.experienceYrs);
  const ctcRequired = form.experienceYrs.trim() !== '' && Number.isFinite(expNumber) && expNumber > 0;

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
            <div className="form">
              <Field label="Name" htmlFor="pf-name" error={errors.fullName} required>
                <input
                  id="pf-name"
                  value={form.fullName}
                  maxLength={PROFILE_LIMITS.fullName}
                  onChange={(e) => setField('fullName', e.target.value)}
                />
              </Field>
              <Field label="Mobile" htmlFor="pf-mobile" error={errors.mobile} required>
                <input
                  id="pf-mobile"
                  inputMode="tel"
                  value={form.mobile}
                  placeholder="e.g. 98480 12345"
                  onChange={(e) => setField('mobile', e.target.value)}
                />
              </Field>
              <Field label="Email" htmlFor="pf-email" error={errors.email} required>
                <input
                  id="pf-email"
                  type="email"
                  value={form.email}
                  maxLength={PROFILE_LIMITS.email}
                  onChange={(e) => setField('email', e.target.value)}
                />
              </Field>
              <Field label="Experience (yrs)" htmlFor="pf-exp" error={errors.experienceYrs} required>
                <input
                  id="pf-exp"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={PROFILE_LIMITS.experienceMax}
                  step={0.5}
                  value={form.experienceYrs}
                  placeholder="0 for a fresher"
                  onChange={(e) => setField('experienceYrs', e.target.value)}
                />
              </Field>
              <Field label="Current CTC (LPA)" htmlFor="pf-ctc" error={errors.ctcLpa} required={ctcRequired}>
                <input
                  id="pf-ctc"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.1}
                  value={form.ctcLpa}
                  placeholder="e.g. 12"
                  onChange={(e) => setField('ctcLpa', e.target.value)}
                />
              </Field>
              <Field label="Location" htmlFor="pf-loc" error={errors.location}>
                <input
                  id="pf-loc"
                  value={form.location}
                  maxLength={PROFILE_LIMITS.location}
                  onChange={(e) => setField('location', e.target.value)}
                />
              </Field>
              <Field label="Qualification" htmlFor="pf-qual" error={errors.qualification}>
                <input
                  id="pf-qual"
                  value={form.qualification}
                  maxLength={PROFILE_LIMITS.qualification}
                  placeholder="e.g. B.Tech"
                  onChange={(e) => setField('qualification', e.target.value)}
                />
              </Field>
              <Field label="Source" htmlFor="pf-src" error={errors.sourceId}>
                <select id="pf-src" value={form.sourceId} onChange={(e) => setField('sourceId', e.target.value)}>
                  {(sources.length ? sources : [{ sourceId: 1, name: 'Manual upload' }]).map((s) => (
                    <option key={s.sourceId} value={s.sourceId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Resume (PDF, DOC, DOCX, up to 500 KB)" htmlFor="pf-resume" error={errors.resume}>
                <input
                  id="pf-resume"
                  ref={resumeInput}
                  type="file"
                  accept={RESUME_EXTENSIONS.join(',')}
                  onChange={onPickFile('resume', RESUME_EXTENSIONS, setResume)}
                />
              </Field>
              <Field label="PAN copy (PDF, JPG, PNG, up to 500 KB)" htmlFor="pf-pan" error={errors.pan}>
                <input
                  id="pf-pan"
                  ref={panInput}
                  type="file"
                  accept={PAN_EXTENSIONS.join(',')}
                  onChange={onPickFile('pan', PAN_EXTENSIONS, setPan)}
                />
              </Field>
            </div>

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
