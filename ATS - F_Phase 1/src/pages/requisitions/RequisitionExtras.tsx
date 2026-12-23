import { useEffect, useState } from 'react';
import { Field } from '../../shared/components/field/Field';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { SidePanel } from '../../shared/components/side-panel/SidePanel';
import { ApiError } from '../../shared/models/api-error';
import type { Requisition } from '../../shared/models/common';
import type { TimelineItem } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { textProblem } from '../../shared/validators/textRules';
import { errorMessage } from '../../shared/helpers/errors';

/* Requisition edit (role name, location, openings) and activity timeline, opened from the Requisitions list. */

export function EditRequisitionPanel({ requisition, onClose, onSaved }: { requisition: Requisition; onClose: () => void; onSaved: (r: Requisition) => void }) {
  const [title, setTitle] = useState(requisition.title);
  const [location, setLocation] = useState(requisition.location);
  const [openings, setOpenings] = useState(String(requisition.openings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e: Record<string, string> = {};
    const titleProblem = textProblem(title, 'text');
    const locationProblem = textProblem(location, 'location');
    if (!title.trim()) e.title = 'Enter the role name.';
    else if (title.trim().length > 150) e.title = 'Keep the role name under 150 characters.';
    else if (titleProblem) e.title = titleProblem;
    if (!location.trim()) e.location = 'Enter the location.';
    else if (location.trim().length > 100) e.location = 'Keep the location under 100 characters.';
    else if (locationProblem) e.location = locationProblem;
    const n = Number(openings);
    if (!Number.isInteger(n) || n < 1 || n > 999) e.openings = 'Openings must be between 1 and 999.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      onSaved(await insightsService.updateRequisition(requisition.requisitionId, { title: title.trim(), location: location.trim(), openings: n }));
    } catch (err) {
      setErrors(
        err instanceof ApiError && Object.keys(err.fieldErrors).length
          ? Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]]))
          : { form: errorMessage(err) },
      );
      setBusy(false);
    }
  };

  return (
    <SidePanel
      title={`Edit ${requisition.reqCode}`}
      subtitle="Role name, location and openings. Status and recruiter are changed in the list."
      onClose={onClose}
      busy={busy}
      footer={
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
          <Icon name="check" size={15} />
          {busy ? 'Saving…' : 'Save'}
        </button>
      }
    >
      {(errors.form || errors.status) && <div className="werr">{errors.form ?? errors.status}</div>}
      <div className="form">
        <Field label="Role name" htmlFor="rq-title" required error={errors.title}>
          <input id="rq-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Location" htmlFor="rq-loc" required error={errors.location}>
          <input id="rq-loc" value={location} maxLength={100} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label="Openings" htmlFor="rq-open" required error={errors.openings}>
          <input id="rq-open" type="number" min={1} max={999} value={openings} onChange={(e) => setOpenings(e.target.value)} />
        </Field>
      </div>
    </SidePanel>
  );
}

/** The requisition's activity (requisition, JD and candidate changes), newest first. */
export function TimelineList({ requisitionId }: { requisitionId: number }) {
  const [items, setItems] = useState<TimelineItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    insightsService.timeline(requisitionId).then(setItems).catch((e) => setError(errorMessage(e)));
  }, [requisitionId]);
  const when = (utc: string) => {
    const d = new Date(`${utc}Z`);
    return Number.isNaN(d.getTime()) ? utc : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const area: Record<string, string> = { Requisition: 'Requisition', JobDescription: 'Job description', Candidate: 'Candidate' };
  return (
    <>
      {error && <div className="werr">{error}</div>}
      {!items && !error && <Loading />}
      {items?.map((t, i) => (
        <div key={i} className="hist">
          <span className="ic2" style={{ width: 28, height: 28 }}>
            <Icon name={t.area === 'Candidate' ? 'users' : t.area === 'JobDescription' ? 'file-text' : 'briefcase'} size={14} />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div>{t.summary}</div>
            <div className="sub">
              {area[t.area] ?? t.area} · {t.changedByName} · {when(t.changedOn)}
            </div>
          </div>
        </div>
      ))}
      {items && !items.length && <div className="empty">No activity yet.</div>}
    </>
  );
}

export function TimelinePanel({ requisition, onClose }: { requisition: Requisition; onClose: () => void }) {
  return (
    <SidePanel title={`${requisition.reqCode} · activity`} subtitle={requisition.title} onClose={onClose}>
      <TimelineList requisitionId={requisition.requisitionId} />
    </SidePanel>
  );
}
