import { existingProfileNote } from '../../shared/helpers/profileNotice';
import { useEffect, useState } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { Field } from '../../shared/components/field/Field';
import { Icon } from '../../shared/components/icon/Icon';
import { ProfileFormFields } from '../../shared/components/profile-form/ProfileFormFields';
import { useProfileForm } from '../../shared/components/profile-form/useProfileForm';
import { SidePanel } from '../../shared/components/side-panel/SidePanel';
import type { CandidateProfile, Requisition } from '../../shared/models/common';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Add candidate (Concept 02 side panel), opened from Dashboard, Candidates, Screening & calling and a requisition.
  Requisition → resume first ("Extract details" fills the form, every field stays editable) → personal and
  professional details → PAN copy. The candidate lands in Screening & calling as "Not called".
  "Add candidate" opens the new candidate's page; "Save and add another" keeps the panel open.
*/

export function AddCandidatePanel({
  requisitionId,
  onClose,
  onAdded,
}: {
  /** Pre-selects (and fixes) the requisition when opened from a requisition. */
  requisitionId?: number;
  onClose: () => void;
  /** After a save; "another" is true for Save and add another (the panel stays open). */
  onAdded: (saved: CandidateProfile, another: boolean) => void;
}) {
  const { user } = useCurrentUser();
  const form = useProfileForm();
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [reqId, setReqId] = useState(requisitionId ? String(requisitionId) : '');
  const [reqError, setReqError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    requisitionsService
      .list()
      .then((list) => {
        const open = list.filter((r) => r.status !== 'Closed');
        setReqs(open);
        if (!requisitionId && open.length === 1) setReqId(String(open[0].requisitionId));
      })
      .catch(() => setReqs([]));
  }, [requisitionId]);

  const save = async (another: boolean) => {
    setNotice(null);
    if (!reqId) {
      setReqError('Choose the requisition.');
      form.validate();
      return;
    }
    if (!form.started) form.setStarted(true);
    const req = reqs.find((r) => r.requisitionId === Number(reqId));
    setSaving(true);
    try {
      const result = await form.save(Number(reqId), null);
      if (!result.ok) {
        setNotice({ kind: 'error', text: 'Please fix the highlighted fields.' });
        return;
      }
      const { saved, failedUploads } = result;
      if (failedUploads.length) {
        setNotice({ kind: 'error', text: `${saved.fullName} was added, but not uploaded: ${failedUploads.join('; ')}` });
      }
      onAdded(saved, another);
      if (another) {
        form.reset(true);
        if (!failedUploads.length) setNotice({ kind: 'success', text: `${saved.fullName} added to ${req?.reqCode ?? 'the requisition'}.${existingProfileNote(saved, true)} Add the next one.` });
      }
    } catch (err) {
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SidePanel
      title="Add candidate"
      subtitle='The candidate lands in Screening & calling with call status "Not called". A mobile number or email already in the ATS is blocked.'
      onClose={onClose}
      busy={saving}
      wide
      footer={
        <>
          <button type="button" className="btn" disabled={saving} onClick={() => void save(false)}>
            <Icon name="user-plus" size={15} />
            {saving ? 'Saving…' : 'Add candidate'}
          </button>
          <button type="button" className="btn o" disabled={saving} onClick={() => void save(true)}>
            Save and add another
          </button>
        </>
      }
    >
      {notice && (
        <Banner kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Banner>
      )}
      <fieldset className="fs">
        <legend className="fs-t">Requisition</legend>
        <Field label="Requisition" htmlFor="acp-req" error={reqError} required>
          <select
            id="acp-req"
            value={reqId}
            disabled={!!requisitionId}
            onChange={(e) => {
              setReqId(e.target.value);
              setReqError(undefined);
            }}
          >
            <option value="">Choose…</option>
            {reqs.map((r) => (
              <option key={r.requisitionId} value={r.requisitionId}>
                {r.reqCode} · {r.title} ({r.location}){user?.role === 'HR Manager' ? ` · ${r.recruiterName}` : ''}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>
      <ProfileFormFields form={form} idPrefix="acp" resumeFirst />
    </SidePanel>
  );
}
