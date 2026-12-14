import { useState } from 'react';
import { Banner } from '../../shared/components/banner/Banner';
import { Field } from '../../shared/components/field/Field';
import { Modal } from '../../shared/components/modal/Modal';
import { formatDateTime, isFutureDateTime, toDateTimeInput } from '../../shared/helpers/dates';
import { ApiError } from '../../shared/models/api-error';
import type { PipelineItem, PipelineStage } from '../../shared/models/common';
import { pipelineService } from '../../shared/services/api/pipeline.service';

/** Interview rounds that have a date/time and feedback (PipelineStages 4, 12, 5, 13, 6). */
const ROUNDS = [
  { stageId: 4, name: 'Round 1' },
  { stageId: 12, name: 'Client Round 1' },
  { stageId: 5, name: 'Round 2' },
  { stageId: 13, name: 'Client Round 2' },
  { stageId: 6, name: 'HR Round' },
];
const FEEDBACK_MAX = 2000;
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

type RoundForm = { scheduledAt: string; feedback: string; error?: string; feedbackError?: string; saving?: boolean };

const FEEDBACK_LATER = 'Feedback can be added only after the interview time.';

/** Pop-up with the date/time and feedback of each interview round; each round is saved on its own. */
export default function InterviewsModal({
  item,
  stages,
  onSaved,
  onClose,
}: {
  item: PipelineItem;
  stages: PipelineStage[];
  onSaved: (updated: PipelineItem) => void;
  onClose: () => void;
}) {
  const [forms, setForms] = useState<Record<number, RoundForm>>(() =>
    Object.fromEntries(
      ROUNDS.map((r) => {
        const saved = item.interviews.find((i) => i.stageId === r.stageId);
        return [r.stageId, { scheduledAt: toDateTimeInput(saved?.scheduledAt), feedback: saved?.feedback ?? '' }];
      }),
    ),
  );
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const anySaving = Object.values(forms).some((f) => f.saving);

  const update = (stageId: number, patch: Partial<RoundForm>) =>
    setForms((f) => ({ ...f, [stageId]: { ...f[stageId], ...patch } }));

  const save = async (stageId: number, name: string) => {
    const f = forms[stageId];
    if (!f.scheduledAt) {
      update(stageId, { error: 'Enter the interview date and time.' });
      return;
    }
    if (f.feedback.trim().length > FEEDBACK_MAX) {
      update(stageId, { feedbackError: `Keep the feedback under ${FEEDBACK_MAX} characters.` });
      return;
    }
    if (f.feedback.trim() && isFutureDateTime(f.scheduledAt)) {
      update(stageId, { feedbackError: `${FEEDBACK_LATER} Clear the feedback or correct the date.` });
      return;
    }
    update(stageId, { saving: true, error: undefined, feedbackError: undefined });
    setNotice(null);
    try {
      const updated = await pipelineService.saveInterview(item.applicationId, stageId, {
        scheduledAt: f.scheduledAt,
        feedback: f.feedback.trim() ? f.feedback.trim() : null,
      });
      onSaved(updated);
      setNotice({ kind: 'success', text: `${name} saved for ${item.candidateName}.` });
      update(stageId, { saving: false });
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      if (fields.feedback?.[0] && !fields.scheduledAt?.[0]) update(stageId, { saving: false, feedbackError: fields.feedback[0] });
      else update(stageId, { saving: false, error: fields.scheduledAt?.[0] ?? messageOf(err) });
    }
  };

  const stageName = stages.find((s) => s.stageId === item.stageId)?.name ?? item.stageName;

  return (
    <Modal title={`Interviews · ${item.candidateName}`} onClose={onClose} closeDisabled={anySaving}>
      <p className="mu" style={{ marginTop: 0 }}>
        {item.reqCode} · {item.title} · current stage: <b>{stageName}</b>. Times are India time. Each round is saved on its own.
      </p>
      {notice && (
        <Banner kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Banner>
      )}

      {ROUNDS.map((r) => {
        const f = forms[r.stageId];
        const saved = item.interviews.find((i) => i.stageId === r.stageId);
        // Feedback opens once the interview time has passed (existing feedback stays editable so it can be cleared).
        const notYet = !f.scheduledAt || isFutureDateTime(f.scheduledAt);
        const feedbackLocked = notYet && !f.feedback;
        return (
          <fieldset key={r.stageId} className="round">
            <legend>
              {r.name}
              {saved && <span className="mu"> · saved: {formatDateTime(saved.scheduledAt)}</span>}
            </legend>
            <div className="form">
              <Field label="Date and time" htmlFor={`iv-at-${r.stageId}`} error={f.error} required>
                <input
                  id={`iv-at-${r.stageId}`}
                  type="datetime-local"
                  value={f.scheduledAt}
                  onChange={(e) => update(r.stageId, { scheduledAt: e.target.value, error: undefined })}
                />
              </Field>
            </div>
            <Field
              label="Feedback"
              htmlFor={`iv-fb-${r.stageId}`}
              error={f.feedbackError}
              hint={notYet && !f.feedbackError ? (f.scheduledAt ? `${FEEDBACK_LATER} (${formatDateTime(f.scheduledAt)})` : 'Set the interview date first.') : undefined}
            >
              <textarea
                id={`iv-fb-${r.stageId}`}
                rows={2}
                maxLength={FEEDBACK_MAX}
                value={f.feedback}
                disabled={feedbackLocked}
                placeholder={feedbackLocked ? 'Available after the interview' : "Interviewer's feedback (optional)"}
                onChange={(e) => update(r.stageId, { feedback: e.target.value, feedbackError: undefined })}
              />
            </Field>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn o" disabled={f.saving} onClick={() => void save(r.stageId, r.name)}>
                {f.saving ? 'Saving…' : `Save ${r.name}`}
              </button>
            </div>
          </fieldset>
        );
      })}

      <div className="modal-actions">
        <button type="button" className="btn" disabled={anySaving} onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
