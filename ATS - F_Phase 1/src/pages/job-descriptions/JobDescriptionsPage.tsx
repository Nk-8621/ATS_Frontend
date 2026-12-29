import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../shared/models/api-error';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import type { HireType, JdListItem, JobDescription, Requisition, UserSummary } from '../../shared/models/common';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { Icon } from '../../shared/components/icon/Icon';
import { PlannedChip, PLANNED_TIP } from '../../shared/components/planned/Planned';
import { environment } from '../../environments/environment';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { Field } from '../../shared/components/field/Field';
import { Loading } from '../../shared/components/loading/Loading';
import {
  JD_FILE_EXTENSIONS,
  JD_LIMITS,
  toNullable,
  validateFile,
  validateJobDescription,
  type JdFormErrors,
  type JdFormValues,
} from '../../shared/validators/validation';
import {
  REQ_LIMITS,
  validateNewRequisition,
  type NewRequisitionErrors,
  type NewRequisitionForm,
} from '../../shared/validators/requisitionValidation';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Job descriptions (Concept 02): requisitions on the left with how complete their JD is (x of 6 fields);
  the selected JD on the right (read view, Edit JD opens the form) with its completeness and where it is used.
  "New requisition" creates a new requisition (REQ-10x with the role name) and its JD in one save.
  ?new=1 opens New requisition; ?req=<id> opens that requisition's JD.
*/

const JD_FIELDS = 6;
type JdPivot = 'all' | 'attn';

const emptyReqForm: NewRequisitionForm = { title: '', location: '', openings: '1', recruiterUserId: '' };

const emptyForm: JdFormValues = {
  hireType: 'Internal',
  clientName: '',
  experienceRequired: '',
  qualification: '',
  budgetRange: '',
  noticePeriod: '',
  keySkills: '',
  responsibilities: '',
};

function toForm(jd: JobDescription): JdFormValues {
  return {
    hireType: jd.hireType,
    clientName: jd.clientName ?? '',
    experienceRequired: jd.experienceRequired ?? '',
    qualification: jd.qualification ?? '',
    budgetRange: jd.budgetRange ?? '',
    noticePeriod: jd.noticePeriod ?? '',
    keySkills: jd.keySkills ?? '',
    responsibilities: jd.responsibilities ?? '',
  };
}

/** Maps server field errors (camelCase keys) onto the form. */
function fieldErrorsFrom(err: ApiError): JdFormErrors {
  const out: JdFormErrors = {};
  Object.entries(err.fieldErrors).forEach(([key, messages]) => {
    const field = (key.charAt(0).toLowerCase() + key.slice(1)) as keyof JdFormErrors;
    if (messages.length) out[field] = messages[0];
  });
  return out;
}

export default function JobDescriptionsPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);

  const [list, setList] = useState<JdListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false); // the form is open for the selected JD
  const [pivot, setPivot] = useState<JdPivot>('all');
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [params, setParams] = useSearchParams();
  const [isNew, setIsNew] = useState(false); // "Add new": requisition + JD
  const [reqForm, setReqForm] = useState<NewRequisitionForm>(emptyReqForm);
  const [reqErrors, setReqErrors] = useState<NewRequisitionErrors>({});
  const [detail, setDetail] = useState<JobDescription | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [form, setForm] = useState<JdFormValues>(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<JdFormErrors>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  /** What was read from the chosen JD file (HR, 23 Dec): filled into empty fields; offered for fields already typed. */
  const [extracted, setExtracted] = useState<{ busy: boolean; text: string; offer?: { keySkills?: string; responsibilities?: string } } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const formCard = useRef<HTMLFormElement>(null);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      setList(await jobDescriptionsService.list());
    } catch (e) {
      setListError(errorMessage(e));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
    requisitionsService.list().then(setReqs).catch(() => setReqs([]));
  }, [loadList]);

  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  const resetEditor = () => {
    setDetail(null);
    setDetailError(null);
    setErrors({});
    setReqErrors({});
    setNotice(null);
    setFile(null);
    setExtracted(null);
    setDirty(false);
    if (fileInput.current) fileInput.current.value = '';
  };

  const openAddNew = () => {
    if (dirty && !window.confirm('You have unsaved changes. Discard them?')) return;
    resetEditor();
    setSelectedId(null);
    setEditing(false);
    setIsNew(true);
    setForm(emptyForm);
    setReqForm(emptyReqForm);
    requestAnimationFrame(() => formCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const setReqField = (field: keyof NewRequisitionForm, value: string) => {
    setReqForm((f) => ({ ...f, [field]: value }));
    setReqErrors((e) => ({ ...e, [field]: undefined }));
    setDirty(true);
  };

  const openRequisition = async (requisitionId: number) => {
    if (dirty && (isNew || requisitionId !== selectedId) && !window.confirm('You have unsaved changes. Discard them?')) return;
    resetEditor();
    setIsNew(false);
    setEditing(false);
    setSelectedId(requisitionId);
    setDetailLoading(true);
    try {
      const jd = await jobDescriptionsService.get(requisitionId);
      setDetail(jd);
      setForm(toForm(jd));
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const setField = (field: keyof JdFormValues, value: string) => {
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === 'hireType' && value === 'Internal') next.clientName = '';
      return next;
    });
    setErrors((e) => {
      const next = { ...e, [field]: undefined };
      // "Key skills or responsibilities" is one rule shown on both fields.
      if (field === 'keySkills' || field === 'responsibilities') {
        next.keySkills = undefined;
        next.responsibilities = undefined;
      }
      if (field === 'hireType') next.clientName = undefined;
      return next;
    });
    setDirty(true);
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0] ?? null;
    if (!chosen) {
      setFile(null);
      return;
    }
    const problem = validateFile(chosen, JD_FILE_EXTENSIONS);
    if (problem) {
      setErrors((er) => ({ ...er, file: problem }));
      setFile(null);
      e.target.value = '';
      return;
    }
    setErrors((er) => ({ ...er, file: undefined }));
    setFile(chosen);
    setDirty(true);
    void readJdFile(chosen);
  };

  /** Reads Key skills and Roles & responsibilities from a PDF / DOCX JD file and fills the empty fields; nothing is saved. */
  const readJdFile = async (chosen: File) => {
    if (!/\.(pdf|docx)$/i.test(chosen.name)) {
      setExtracted({ busy: false, text: 'Key skills and responsibilities are read from PDF or DOCX files; type them in for a .doc file.' });
      return;
    }
    setExtracted({ busy: true, text: 'Reading the JD file…' });
    try {
      const x = await jobDescriptionsService.extract(chosen);
      if (!x.hasText) {
        setExtracted({ busy: false, text: 'No text could be read from this file (it may be a scan). Type the key skills and responsibilities in.' });
        return;
      }
      const filled: string[] = [];
      const offer: { keySkills?: string; responsibilities?: string } = {};
      const next = { ...form };
      if (x.keySkills) {
        if (!form.keySkills.trim()) { next.keySkills = x.keySkills; filled.push('key skills'); }
        else if (form.keySkills.trim() !== x.keySkills) offer.keySkills = x.keySkills;
      }
      if (x.responsibilities) {
        if (!form.responsibilities.trim()) { next.responsibilities = x.responsibilities; filled.push('responsibilities'); }
        else if (form.responsibilities.trim() !== x.responsibilities) offer.responsibilities = x.responsibilities;
      }
      setForm(next);
      setErrors((er) => ({ ...er, keySkills: undefined, responsibilities: undefined }));
      const found = x.foundFields.length;
      setExtracted({
        busy: false,
        text: !found
          ? 'No "Key skills" or "Responsibilities" heading was found in the file. Type them in.'
          : filled.length
            ? `Filled ${filled.join(' and ')} from the file. Check and edit them before saving.`
            : 'The file has key skills / responsibilities too.',
        offer: offer.keySkills || offer.responsibilities ? offer : undefined,
      });
    } catch (err) {
      setExtracted({ busy: false, text: `Could not read the file: ${errorMessage(err)}` });
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail && !isNew) return;
    const found = validateJobDescription(form);
    // A new requisition needs its JD file (testing feedback, 29 Dec). Existing ones may replace or keep theirs.
    if (isNew && !file) found.file = 'Attach the JD file (PDF, DOC or DOCX).';
    const foundReq = isNew ? validateNewRequisition(reqForm, isHr) : {};
    if (Object.keys(found).length || Object.keys(foundReq).length) {
      setErrors(found);
      setReqErrors(foundReq);
      setNotice({ kind: 'error', text: 'Please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const jdBody = {
        hireType: form.hireType,
        clientName: form.hireType === 'Client' ? toNullable(form.clientName) : null,
        experienceRequired: toNullable(form.experienceRequired),
        qualification: toNullable(form.qualification),
        budgetRange: toNullable(form.budgetRange),
        noticePeriod: toNullable(form.noticePeriod),
        keySkills: toNullable(form.keySkills),
        responsibilities: toNullable(form.responsibilities),
      };
      let saved = isNew
        ? await jobDescriptionsService.create({
            ...jdBody,
            title: reqForm.title.trim(),
            location: reqForm.location.trim(),
            openings: Number(reqForm.openings),
            ...(isHr ? { recruiterUserId: Number(reqForm.recruiterUserId) } : {}),
          })
        : await jobDescriptionsService.save(detail!.requisitionId, jdBody);
      const wasNew = isNew;
      if (wasNew) {
        // The requisition exists now: keep editing it like any other.
        setIsNew(false);
        setSelectedId(saved.requisitionId);
      }
      let fileFailed: string | null = null;
      if (file) {
        try {
          const uploaded = await jobDescriptionsService.uploadFile(saved.requisitionId, file);
          saved = { ...saved, jdFile: uploaded };
        } catch (uploadErr) {
          fileFailed = errorMessage(uploadErr);
        }
      }
      setDetail(saved);
      setForm(toForm(saved));
      setEditing(false);
      setFile(null);
      setDirty(false);
      setErrors({});
      if (fileInput.current) fileInput.current.value = '';
      setNotice(
        fileFailed
          ? { kind: 'error', text: `JD saved for ${saved.reqCode}, but the file was not uploaded: ${fileFailed}` }
          : {
              kind: 'success',
              text: wasNew
                ? `${saved.reqCode} ${saved.title} created with its JD. It is now on the Requisitions page.`
                : `JD saved for ${saved.reqCode}.`,
            },
      );
      void loadList();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(fieldErrorsFrom(err));
        const req: NewRequisitionErrors = {};
        (['title', 'location', 'openings', 'recruiterUserId'] as const).forEach((k) => {
          if (err.fieldErrors[k]?.length) req[k] = err.fieldErrors[k][0];
        });
        setReqErrors(req);
      }
      setNotice({ kind: 'error', text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const missingCount = list.filter((r) => !r.hasJd).length;
  const needsAttention = (r: JdListItem) => !r.hasJd || (r.filledFields ?? JD_FIELDS) < JD_FIELDS;
  const shownList = pivot === 'all' ? list : list.filter(needsAttention);
  const selectedRow = list.find((r) => r.requisitionId === selectedId) ?? null;
  const selectedReq = reqs.find((r) => r.requisitionId === selectedId) ?? null;

  // ?new=1 / ?req=<id> from other pages; otherwise open the first requisition.
  useEffect(() => {
    if (listLoading) return;
    const wantNew = params.get('new');
    const wantReq = Number(params.get('req'));
    if (wantNew) {
      openAddNew();
      setParams({}, { replace: true });
    } else if (wantReq && list.some((r) => r.requisitionId === wantReq)) {
      void openRequisition(wantReq).then(() => setEditing(!list.find((r) => r.requisitionId === wantReq)?.hasJd));
      setParams({}, { replace: true });
    } else if (selectedId === null && !isNew && list.length) {
      void openRequisition(list[0].requisitionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listLoading, list, params]);

  const filled = (jd: JobDescription | null): [string, boolean][] => [
    ['Experience', !!jd?.experienceRequired],
    ['Qualification', !!jd?.qualification],
    ['Budget', !!jd?.budgetRange],
    ['Notice period', !!jd?.noticePeriod],
    ['Key skills', !!jd?.keySkills],
    ['Responsibilities', !!jd?.responsibilities],
  ];
  const showForm = isNew || (editing && selectedId !== null);

  return (
    <div className="page">
      <PageHeader
        title="Job descriptions"
        crumbs={[{ label: 'Recruiting' }, { label: 'Job descriptions' }]}
        actions={
          <button type="button" className="btn" onClick={openAddNew}>
            <Icon name="plus" size={15} />
            New requisition
          </button>
        }
        tabs={
          <div className="pivots" role="tablist">
            {(
              [
                ['all', 'All', list.length],
                ['attn', 'Needs attention', list.filter(needsAttention).length],
              ] as [JdPivot, string, number][]
            ).map(([k, l, n]) => (
              <button key={k} type="button" role="tab" aria-selected={pivot === k} className={`pv${pivot === k ? ' on' : ''}`} onClick={() => setPivot(k)}>
                {l}
                <span className="ct num">{n}</span>
              </button>
            ))}
          </div>
        }
      />
      <div className="ivpad">
        {listError && (
          <Banner kind="error">
            {listError}{' '}
            <button type="button" className="link" onClick={() => void loadList()}>
              Try again
            </button>
          </Banner>
        )}
        {listLoading ? (
          <Loading text="Loading requisitions…" />
        ) : (
          <div className="jdlayout">
            <section className="sec jdlist">
              {shownList.map((r) => (
                <button
                  key={r.requisitionId}
                  type="button"
                  className={`jdl-i${r.requisitionId === selectedId && !isNew ? ' on' : ''}`}
                  onClick={() => void openRequisition(r.requisitionId)}
                >
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <b className="ell">{r.title}</b>
                    <small>
                      {r.reqCode} · {r.hireType === 'Client' ? r.clientName : 'Internal'}
                    </small>
                  </span>
                  {r.hasJd ? (
                    <span className={`num jdl-c${(r.filledFields ?? JD_FIELDS) < JD_FIELDS ? ' warn' : ''}`}>
                      {r.filledFields ?? JD_FIELDS}/{JD_FIELDS}
                    </span>
                  ) : (
                    <span className="jdl-c warn">No JD</span>
                  )}
                </button>
              ))}
              {!shownList.length && (
                <div className="empty">{list.length ? 'Every JD is complete.' : 'No requisitions yet. Use New requisition.'}</div>
              )}
              {list.length > 0 && (
                <div className="gfoot">
                  <span>{missingCount === 0 ? 'All requisitions have a JD' : `${missingCount} of ${list.length} missing a JD`}</span>
                </div>
              )}
            </section>

            {!showForm && (
              <section className="sec jdview">
                {detailLoading && <Loading text="Loading job description…" />}
                {detailError && <Banner kind="error">{detailError}</Banner>}
                {!detailLoading && detail && selectedRow && (
                  <>
                    <div className="jdv-h">
                      <div style={{ minWidth: 0 }}>
                        <div className="sub num">
                          {detail.reqCode} · {selectedRow.status}
                        </div>
                        <h2>{detail.title}</h2>
                        <div className="sub">
                          {selectedRow.hireType === 'Client' ? selectedRow.clientName : 'Internal'} · {selectedRow.location} · {selectedRow.openings} opening
                          {selectedRow.openings === 1 ? '' : 's'} · {selectedRow.recruiterName}
                        </div>
                      </div>
                      <span className="sp" />
                      {selectedRow.status !== 'Closed' && (
                        <button type="button" className="btn o" onClick={() => setEditing(true)}>
                          <Icon name={selectedRow.hasJd ? 'pencil' : 'plus'} size={15} />
                          {selectedRow.hasJd ? 'Edit JD' : 'Add JD'}
                        </button>
                      )}
                      <Link className="btn o" to={`/requisitions/${detail.requisitionId}`}>
                        <Icon name="external" size={14} />
                        Requisition
                      </Link>
                    </div>
                    {notice && (
                      <div style={{ padding: '0 16px' }}>
                        <Banner kind={notice.kind} onClose={() => setNotice(null)}>
                          {notice.text}
                        </Banner>
                      </div>
                    )}
                    <div className="jdv-b">
                      <div>
                        {selectedRow.hasJd ? (
                          <>
                            <div className="jdfacts">
                              {(
                                [
                                  ['Experience', detail.experienceRequired],
                                  ['Qualification', detail.qualification],
                                  ['Budget', detail.budgetRange],
                                  ['Notice period', detail.noticePeriod],
                                ] as [string, string | null][]
                              ).map(([l, v]) => (
                                <div key={l}>
                                  <small>{l}</small>
                                  <b>{v || '–'}</b>
                                </div>
                              ))}
                            </div>
                            <h4 className="jd-h">KEY SKILLS</h4>
                            <div className="skills">
                              {(detail.keySkills ?? '')
                                .split(',')
                                .map((x) => x.trim())
                                .filter(Boolean)
                                .map((x) => (
                                  <span key={x} className="skill">
                                    {x}
                                  </span>
                                ))}
                              {!detail.keySkills && <span className="mu2">Not added</span>}
                            </div>
                            <h4 className="jd-h">ROLES &amp; RESPONSIBILITIES</h4>
                            {detail.responsibilities ? (
                              <ul className="jd-ul">
                                {detail.responsibilities
                                  .split(/\n|;\s+/)
                                  .map((l) => l.replace(/^[-•*]\s*/, '').trim())
                                  .filter(Boolean)
                                  .map((l, i) => (
                                    <li key={i}>{l}</li>
                                  ))}
                              </ul>
                            ) : (
                              <span className="mu2">Not added</span>
                            )}
                            <h4 className="jd-h">ATTACHMENT</h4>
                            {detail.jdFile ? (
                              <span className="attach">
                                <Icon name="link" size={14} />
                                {detail.jdFile.fileName}
                              </span>
                            ) : (
                              <span className="mu2">No file attached</span>
                            )}
                          </>
                        ) : (
                          <div className="empty">
                            <b>No job description yet</b>Add the JD so recruiters know the skills to screen for.
                          </div>
                        )}
                      </div>
                      <aside className="jdside">
                        <h4 className="jd-h">COMPLETENESS</h4>
                        {filled(selectedRow.hasJd ? detail : null).map(([l, ok]) => (
                          <div key={l} className={`cmp${ok ? ' ok' : ''}`}>
                            <Icon name={ok ? 'circle-check' : 'alert'} size={15} />
                            {l}
                          </div>
                        ))}
                        <h4 className="jd-h">USED FOR</h4>
                        <div className="ro2">
                          <label>Profiles</label>
                          <div className="num">{selectedReq?.profiles ?? '–'}</div>
                        </div>
                        <div className="ro2">
                          <label>In interview</label>
                          <div className="num">{selectedReq?.inInterview ?? '–'}</div>
                        </div>
                        <div className="ro2">
                          <label>Offers</label>
                          <div className="num">{selectedReq?.offers ?? '–'}</div>
                        </div>
                        <div className={`ro2${environment.atsScoring ? '' : ' planned'}`} title={environment.atsScoring ? undefined : PLANNED_TIP}>
                          <label>ATS scoring</label>
                          <div>{environment.atsScoring ? (selectedRow.hasJd ? 'Available' : 'Needs the JD') : <PlannedChip text="Coming soon" />}</div>
                        </div>
                      </aside>
                    </div>
                  </>
                )}
                {!detailLoading && !detail && !detailError && <div className="empty">Pick a requisition on the left.</div>}
              </section>
            )}

            {showForm && (
        <form className="card jdform" ref={formCard} onSubmit={(e) => void onSubmit(e)} noValidate>
          {detailLoading && <Loading text="Loading job description…" />}
          {detailError && <Banner kind="error">{detailError}</Banner>}

          {(isNew || detail) && (
            <>
              <h2>{isNew ? 'New requisition and JD' : `JD · ${detail!.reqCode} ${detail!.title}`}</h2>
              {notice && (
                <Banner kind={notice.kind} onClose={() => setNotice(null)}>
                  {notice.text}
                </Banner>
              )}

              {isNew && (
                <>
                  <p className="mu" style={{ marginTop: 0 }}>
                    Saving creates the next REQ ID with this role name on the Requisitions page. Start date is today.
                  </p>
                  <div className="form">
                    <Field label="Role name" htmlFor="jd-role" error={reqErrors.title} required>
                      <input
                        id="jd-role"
                        value={reqForm.title}
                        maxLength={REQ_LIMITS.title}
                        placeholder="e.g. SAP ABAP Developer"
                        onChange={(e) => setReqField('title', e.target.value)}
                      />
                    </Field>
                    <Field label="Location" htmlFor="jd-loc" error={reqErrors.location} required>
                      <input
                        id="jd-loc"
                        value={reqForm.location}
                        maxLength={REQ_LIMITS.location}
                        placeholder="e.g. Hyderabad"
                        onChange={(e) => setReqField('location', e.target.value)}
                      />
                    </Field>
                    <Field label="Openings" htmlFor="jd-open" error={reqErrors.openings} required>
                      <input
                        id="jd-open"
                        type="number"
                        inputMode="numeric"
                        min={REQ_LIMITS.openingsMin}
                        max={REQ_LIMITS.openingsMax}
                        step={1}
                        value={reqForm.openings}
                        onChange={(e) => setReqField('openings', e.target.value)}
                      />
                    </Field>
                    {isHr && (
                      <Field label="Recruiter" htmlFor="jd-rec" error={reqErrors.recruiterUserId} required>
                        <select
                          id="jd-rec"
                          value={reqForm.recruiterUserId}
                          onChange={(e) => setReqField('recruiterUserId', e.target.value)}
                        >
                          <option value="">Choose…</option>
                          {recruiters.map((r) => (
                            <option key={r.userId} value={r.userId}>
                              {r.fullName}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}
                  </div>
                </>
              )}

              <div className="form">
                <Field label="Hire for" htmlFor="jd-hire">
                  <select
                    id="jd-hire"
                    value={form.hireType}
                    onChange={(e) => setField('hireType', e.target.value as HireType)}
                  >
                    <option value="Internal">Internal</option>
                    <option value="Client">Client</option>
                  </select>
                </Field>
                <Field label="Client name" htmlFor="jd-client" error={errors.clientName} required={form.hireType === 'Client'}>
                  <input
                    id="jd-client"
                    value={form.clientName}
                    maxLength={JD_LIMITS.clientName}
                    disabled={form.hireType === 'Internal'}
                    placeholder={form.hireType === 'Internal' ? 'Not needed for internal hires' : 'e.g. Acme Retail'}
                    onChange={(e) => setField('clientName', e.target.value)}
                  />
                </Field>
                <Field label="Experience required" htmlFor="jd-exp" error={errors.experienceRequired}>
                  <input
                    id="jd-exp"
                    value={form.experienceRequired}
                    maxLength={JD_LIMITS.experienceRequired}
                    placeholder="e.g. 5-8 yrs"
                    onChange={(e) => setField('experienceRequired', e.target.value)}
                  />
                </Field>
                <Field label="Qualification" htmlFor="jd-qual" error={errors.qualification}>
                  <input
                    id="jd-qual"
                    value={form.qualification}
                    maxLength={JD_LIMITS.qualification}
                    placeholder="e.g. B.Tech / MCA"
                    onChange={(e) => setField('qualification', e.target.value)}
                  />
                </Field>
                <Field label="Budget / CTC range" htmlFor="jd-bud" error={errors.budgetRange}>
                  <input
                    id="jd-bud"
                    value={form.budgetRange}
                    maxLength={JD_LIMITS.budgetRange}
                    placeholder="e.g. 14-20 LPA"
                    onChange={(e) => setField('budgetRange', e.target.value)}
                  />
                </Field>
                <Field label="Preferred notice period" htmlFor="jd-np" error={errors.noticePeriod}>
                  <input
                    id="jd-np"
                    value={form.noticePeriod}
                    maxLength={JD_LIMITS.noticePeriod}
                    placeholder="e.g. Up to 30 days"
                    onChange={(e) => setField('noticePeriod', e.target.value)}
                  />
                </Field>
                <Field label="JD file" hint="PDF, DOC, DOCX · up to 500 KB" htmlFor="jd-file" error={errors.file} required={isNew}>
                  <input
                    id="jd-file"
                    ref={fileInput}
                    type="file"
                    accept={JD_FILE_EXTENSIONS.join(',')}
                    onChange={onFileChange}
                  />
                  {extracted && (
                    <span className="mu mini" role="status" style={{ display: 'block', marginTop: 4 }}>
                      {extracted.text}
                      {extracted.offer && (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="linkbtn"
                            onClick={() => {
                              const o = extracted.offer!;
                              setForm((f) => ({ ...f, keySkills: o.keySkills ?? f.keySkills, responsibilities: o.responsibilities ?? f.responsibilities }));
                              setDirty(true);
                              setExtracted({ busy: false, text: 'Replaced with the text from the file. Check and edit it before saving.' });
                            }}
                          >
                            Use the file's {extracted.offer.keySkills && extracted.offer.responsibilities ? 'key skills and responsibilities' : extracted.offer.keySkills ? 'key skills' : 'responsibilities'}
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </Field>
              </div>

              <Field label="Key skills (comma separated)" htmlFor="jd-skills" error={errors.keySkills}>
                <textarea
                  id="jd-skills"
                  rows={2}
                  value={form.keySkills}
                  maxLength={JD_LIMITS.keySkills}
                  onChange={(e) => setField('keySkills', e.target.value)}
                />
              </Field>
              <Field label="Roles & responsibilities / full JD text" htmlFor="jd-resp" error={errors.responsibilities}>
                <textarea
                  id="jd-resp"
                  rows={6}
                  value={form.responsibilities}
                  maxLength={JD_LIMITS.responsibilities}
                  onChange={(e) => setField('responsibilities', e.target.value)}
                />
              </Field>

              <div className="row" style={{ marginTop: 12 }}>
                <button type="submit" className="btn" disabled={saving}>
                  {saving ? 'Saving…' : isNew ? 'Create requisition' : 'Save JD'}
                </button>
                <button
                  type="button"
                  className="btn o"
                  disabled={saving}
                  onClick={() => {
                    if (dirty && !window.confirm(isNew ? 'Discard this new requisition?' : 'Discard your changes?')) return;
                    if (isNew) {
                      resetEditor();
                      setIsNew(false);
                      if (list.length) void openRequisition(list[0].requisitionId);
                    } else {
                      if (detail) setForm(toForm(detail));
                      setErrors({});
                      setDirty(false);
                      setEditing(false);
                    }
                  }}
                >
                  Cancel
                </button>
                {dirty && !saving && <span className="mu">Unsaved changes</span>}
              </div>
              <p className="mu">
                {detail?.jdFile
                  ? `Attached file: ${detail.jdFile.fileName}. Choose a new file to replace it.`
                  : isNew
                    ? 'Attach the JD file; the text above is what recruiters see.'
                    : 'Attach the JD file if you have one; the text above is what recruiters see.'}{' '}
                Key skills or responsibilities is required.
              </p>
            </>
          )}
        </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
