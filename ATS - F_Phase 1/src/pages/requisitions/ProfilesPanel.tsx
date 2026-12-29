import { existingProfileNote } from '../../shared/helpers/profileNotice';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AtsScoreCell } from '../../shared/components/ats-score/AtsScoreCell';
import { Banner } from '../../shared/components/banner/Banner';
import { DocumentViewer } from '../../shared/components/document-viewer/DocumentViewer';
import { Icon } from '../../shared/components/icon/Icon';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Loading } from '../../shared/components/loading/Loading';
import { SidePanel } from '../../shared/components/side-panel/SidePanel';
import { AddCandidatePanel } from '../add-candidate/AddCandidatePanel';
import { ProfileFormFields } from '../../shared/components/profile-form/ProfileFormFields';
import { useProfileForm } from '../../shared/components/profile-form/useProfileForm';
import { environment } from '../../environments/environment';
import type { CandidateProfile, GenerateAtsScoresResponse, Requisition } from '../../shared/models/common';
import { atsScoresService } from '../../shared/services/api/atsScores.service';
import { profilesService } from '../../shared/services/api/profiles.service';
import { ProfileViewModal, type DocKind } from './ProfileViewModal';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Requisitions → Profiles: candidates added to one requisition.
  List; "Add new" and "Edit" open the profile form in a centered pop-up.
  Attach resume (PDF/DOC/DOCX) and PAN copy (PDF/JPG/PNG), up to 500 KB each.
  Resume parsing (auto-fill) is not in this version: the recruiter types the details.
  ATS score: "Generate" sends the resume to the Data Science scoring app (only on this click); the list refreshes
  by itself while a score is being worked out. Tick several candidates to generate them together.
*/

/** How often the list refreshes while a score is being worked out (the scoring app checks every ~2 minutes). */
const ATS_REFRESH_MS = environment.useMocks ? 2000 : 20000;

type Notice = { kind: 'success' | 'error'; text: string } | null;

export default function ProfilesPanel({
  requisition,
  onClose,
  onSaved,
  embedded = false,
  startAdding = false,
}: {
  requisition: Requisition;
  /** Shows a Close button (Requisitions list); absent on the requisition page tab. */
  onClose?: () => void;
  onSaved?: () => void;
  /** Shown inside the requisition page: no scroll-into-view, shorter heading. */
  embedded?: boolean;
  /** Open the "Add new" pop-up straight away (Add candidate). */
  startAdding?: boolean;
}) {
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

  const [selected, setSelected] = useState<Set<number>>(new Set()); // applicationIds ticked for "Generate"
  const [viewing, setViewing] = useState<CandidateProfile | null>(null); // profile shown read-only
  const [viewingDoc, setViewingDoc] = useState<{ profile: CandidateProfile; kind: DocKind } | null>(null);
  const docCandidateId = viewingDoc?.profile.candidateId ?? 0;
  const loadResume = useCallback(() => profilesService.getResume(requisition.requisitionId, docCandidateId), [requisition.requisitionId, docCandidateId]);
  const loadPan = useCallback(() => profilesService.getPan(requisition.requisitionId, docCandidateId), [requisition.requisitionId, docCandidateId]);
  const [generating, setGenerating] = useState(false);

  const card = useRef<HTMLElement>(null);
  const requisitionId = requisition.requisitionId;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setProfiles(await profilesService.list(requisitionId));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [requisitionId]);

  // A different requisition was opened: start fresh.
  useEffect(() => {
    resetForm();
    setNotice(null);
    setHighlightId(null);
    setSelected(new Set());
    void load();
    if (!embedded) card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [load, embedded]);

  // While any score is Pending/Processing, refresh the list quietly until it is done.
  const scoring = profiles.some((p) => p.atsScore?.status === 'Pending' || p.atsScore?.status === 'Processing');
  useEffect(() => {
    if (!scoring) return;
    const timer = window.setInterval(() => {
      profilesService
        .list(requisitionId)
        .then(setProfiles)
        .catch(() => undefined); // keep showing the last list; the next tick tries again
    }, ATS_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [scoring, requisitionId]);

  const generate = async (applicationIds: number[], regenerate = false) => {
    if (regenerate && !window.confirm('This candidate already has an ATS score. Score the resume again?')) return;
    setGenerating(true);
    setNotice(null);
    try {
      const result = await atsScoresService.generate(applicationIds);
      setProfiles((list) =>
        list.map((p) => {
          const s = result.scores.find((x) => x.applicationId === p.applicationId);
          return s ? { ...p, atsScore: s } : p;
        }),
      );
      setSelected(new Set());
      setNotice(generateNotice(result));
    } catch (err) {
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const toggle = (applicationId: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(applicationId)) next.delete(applicationId);
      else next.add(applicationId);
      return next;
    });
  const allSelected = profiles.length > 0 && selected.size === profiles.length;

  function resetForm() {
    setFormOpen(false);
    setFormNotice(null);
    setEditing(null);
    form.reset();
  }

  // Adding uses the Add candidate panel (resume first, Extract details); this form is for editing.
  const [addingNew, setAddingNew] = useState(false);
  const openAdd = () => {
    resetForm();
    setNotice(null);
    setAddingNew(true);
  };

  // Add candidate from the requisitions list opens the form straight away (once).
  useEffect(() => {
    if (startAdding) openAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      onSaved?.();
      setNotice(
        failedUploads.length
          ? { kind: 'error', text: `${saved.fullName} saved, but not uploaded: ${failedUploads.join('; ')}` }
          : { kind: 'success', text: `${saved.fullName} ${editing ? 'updated' : `added to ${requisition.reqCode}`}.${editing ? '' : existingProfileNote(saved, true)}` },
      );
      resetForm(); // closes the pop-up
    } catch (err) {
      setFormNotice(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card" ref={card}>
      <div className="card-head">
        <h2>{embedded ? `Profiles (${profiles.length})` : `Profiles · ${requisition.reqCode} ${requisition.title}`}</h2>
        <div className="row">
          <button
            type="button"
            className="btn o"
            disabled={!environment.atsScoring || generating || selected.size === 0}
            onClick={() => void generate([...selected])}
            title={
              environment.atsScoring
                ? "Send the ticked candidates' resumes for ATS scoring against this JD"
                : 'ATS scoring is switched on once the Data Science scoring app is ready'
            }
          >
            {generating ? 'Sending…' : `Generate ATS score${selected.size ? ` (${selected.size})` : ''}`}
          </button>
          <button type="button" className="btn" onClick={openAdd} disabled={requisition.status === 'Closed'} title={requisition.status === 'Closed' ? 'This requisition is closed' : undefined}>
            + Add new
          </button>
          {onClose && (
            <button type="button" className="btn o" onClick={onClose}>
              Close
            </button>
          )}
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
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allSelected}
                    onChange={(e) => setSelected(e.target.checked ? new Set(profiles.map((p) => p.applicationId)) : new Set())}
                  />
                </th>
                <th>Name</th>
                <th>Contact</th>
                <th className="num">Exp (yrs)</th>
                <th>Location</th>
                <th>Qualification</th>
                <th className="num">CTC (LPA)</th>
                <th>Source</th>
                <th>ATS score</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr
                  key={p.candidateId}
                  className={p.candidateId === highlightId || p.candidateId === editing?.candidateId ? 'selected' : undefined}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.fullName}`}
                      checked={selected.has(p.applicationId)}
                      onChange={() => toggle(p.applicationId)}
                    />
                  </td>
                  <td className="nowrap">{p.fullName}</td>
                  <td>
                    {p.mobile}
                    <div className="mu ats-small">{p.email}</div>
                  </td>
                  <td className="num">{p.experienceYrs}</td>
                  <td>{p.location ?? '–'}</td>
                  <td>{p.qualification ?? '–'}</td>
                  <td className="num">{p.ctcLpa ?? '–'}</td>
                  <td>{p.sourceName}</td>
                  <td>
                    <AtsScoreCell
                      ats={p.atsScore}
                      hasResume={!!p.resume}
                      busy={generating}
                      enabled={environment.atsScoring}
                      onGenerate={(regenerate) => void generate([p.applicationId], regenerate)}
                    />
                  </td>
                  <td>
                    <div className="row-icons">
                      <button type="button" className="icon-btn" title="View profile" aria-label={`View profile of ${p.fullName}`} onClick={() => setViewing(p)}>
                        <Icon name="eye" />
                      </button>
                      <button type="button" className="icon-btn" title="Edit profile" aria-label={`Edit profile of ${p.fullName}`} onClick={() => startEdit(p)}>
                        <Icon name="pencil" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <ProfileViewModal
          profile={viewing}
          requisition={requisition}
          onViewDoc={(kind) => setViewingDoc({ profile: viewing, kind })}
          onEdit={() => {
            const p = viewing;
            setViewing(null);
            startEdit(p);
          }}
          onClose={() => setViewing(null)}
        />
      )}

      {viewingDoc && (
        <DocumentViewer
          title={`${viewingDoc.kind === 'resume' ? 'Resume' : 'PAN copy'} · ${viewingDoc.profile.fullName}`}
          fileName={(viewingDoc.kind === 'resume' ? viewingDoc.profile.resume : viewingDoc.profile.pan)?.fileName ?? ''}
          load={viewingDoc.kind === 'resume' ? loadResume : loadPan}
          onClose={() => setViewingDoc(null)}
        />
      )}

      {addingNew && (
        <AddCandidatePanel
          requisitionId={requisitionId}
          onClose={() => setAddingNew(false)}
          onAdded={(saved, another) => {
            setProfiles((list) => [saved, ...list]);
            setHighlightId(saved.candidateId);
            onSaved?.();
            if (!another) {
              setAddingNew(false);
              setNotice({ kind: 'success', text: `${saved.fullName} added to ${requisition.reqCode}.${existingProfileNote(saved, true)}` });
            }
          }}
        />
      )}

      {formOpen && editing && (
        <SidePanel
          title={`Edit profile · ${editing.fullName}`}
          subtitle="Changes apply to every requisition this candidate is on."
          onClose={resetForm}
          busy={saving}
          wide
          footer={
            <button type="submit" form="pf-edit" className="btn" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          }
        >
          <form id="pf-edit" onSubmit={(e) => void onSubmit(e)} noValidate>
            {formNotice && (
              <Banner kind="error" onClose={() => setFormNotice(null)}>
                {formNotice}
              </Banner>
            )}
            <ProfileFormFields form={form} current={{ resume: editing.resume?.fileName, pan: editing.pan?.fileName }} />
          </form>
        </SidePanel>
      )}
    </section>
  );
}

/** "2 candidates sent for ATS scoring. Skipped: Divya Nair (Upload a resume first)." */
function generateNotice(r: GenerateAtsScoresResponse): Notice {
  const sent = r.queued ? `${r.queued} candidate${r.queued === 1 ? '' : 's'} sent for ATS scoring; the score appears here in a few minutes.` : '';
  const skipped = r.skipped.length ? `Skipped: ${r.skipped.map((s) => `${s.candidateName} (${s.reason})`).join('; ')}` : '';
  return { kind: r.queued ? 'success' : 'error', text: [sent, skipped].filter(Boolean).join(' ') };
}
