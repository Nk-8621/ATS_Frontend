import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiError } from '../../shared/models/api-error';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import type { HireType, JdListItem, JobDescription, UserSummary } from '../../shared/models/common';
import { usersService } from '../../shared/services/api/users.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { Banner } from '../../shared/components/banner/Banner';
import { Field } from '../../shared/components/field/Field';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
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

/*
  Job Descriptions page (screen S7): list of requisitions with JD status, view/edit a JD, attach the JD file.
  "+ Add new" creates a new requisition (REQ-10x with the role name) and its JD in one save.
*/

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

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function JobDescriptionsPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);

  const [list, setList] = useState<JdListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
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
  const fileInput = useRef<HTMLInputElement>(null);
  const formCard = useRef<HTMLFormElement>(null);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      setList(await jobDescriptionsService.list());
    } catch (e) {
      setListError(messageOf(e));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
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
    setDirty(false);
    if (fileInput.current) fileInput.current.value = '';
  };

  const openAddNew = () => {
    if (dirty && !window.confirm('You have unsaved changes. Discard them?')) return;
    resetEditor();
    setSelectedId(null);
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
    setSelectedId(requisitionId);
    setDetailLoading(true);
    try {
      const jd = await jobDescriptionsService.get(requisitionId);
      setDetail(jd);
      setForm(toForm(jd));
      requestAnimationFrame(() => formCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setDetailError(messageOf(e));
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
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail && !isNew) return;
    const found = validateJobDescription(form);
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
          fileFailed = messageOf(uploadErr);
        }
      }
      setDetail(saved);
      setForm(toForm(saved));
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
      setNotice({ kind: 'error', text: messageOf(err) });
    } finally {
      setSaving(false);
    }
  };

  const missingCount = list.filter((r) => !r.hasJd).length;

  return (
    <>
      <PageHeader
        title="Job Descriptions"
        subtitle={
          <>
            Signed in as <b>{user?.fullName}</b> · Add new creates the requisition and its job description together
          </>
        }
        actions={
          <button type="button" className="btn" onClick={openAddNew}>
            + Add new
          </button>
        }
      />
      <section className="card sc">
        <div className="card-head">
          <h2>Job descriptions by requisition</h2>
          {!listLoading && !listError && list.length > 0 && (
            <span className="mu">
              {missingCount === 0 ? 'All requisitions have a JD' : `${missingCount} of ${list.length} missing a JD`}
            </span>
          )}
        </div>

        {listLoading && <Loading text="Loading requisitions…" />}
        {listError && (
          <Banner kind="error">
            {listError}{' '}
            <button type="button" className="link" onClick={() => void loadList()}>
              Try again
            </button>
          </Banner>
        )}
        {!listLoading && !listError && list.length === 0 && (
          <EmptyState title="No requisitions yet">Click “+ Add new” to create the first requisition with its job description.</EmptyState>
        )}

        {!listLoading && !listError && list.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Requisition</th>
                <th>Recruiter</th>
                <th>Hire for</th>
                <th>Client</th>
                <th className="num">Openings</th>
                <th>JD status</th>
                <th>JD file</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.requisitionId} className={r.requisitionId === selectedId ? 'selected' : undefined}>
                  <td>
                    {r.reqCode} · {r.title}
                  </td>
                  <td>{r.recruiterName}</td>
                  <td>{r.hireType}</td>
                  <td>{r.clientName ?? '–'}</td>
                  <td className="num">{r.openings}</td>
                  <td>{r.hasJd ? <span className="ok">✔ Added</span> : <span className="er">Missing</span>}</td>
                  <td>{r.jdFileName ?? '–'}</td>
                  <td>
                    <button type="button" className="btn o" onClick={() => void openRequisition(r.requisitionId)}>
                      {r.hasJd ? 'View / edit' : 'Add JD'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {(selectedId !== null || isNew) && (
        <form className="card" ref={formCard} onSubmit={(e) => void onSubmit(e)} noValidate>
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
                <Field label="JD file" hint="PDF, DOC, DOCX · up to 500 KB" htmlFor="jd-file" error={errors.file}>
                  <input
                    id="jd-file"
                    ref={fileInput}
                    type="file"
                    accept={JD_FILE_EXTENSIONS.join(',')}
                    onChange={onFileChange}
                  />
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
                    if (dirty && !window.confirm(isNew ? 'Discard this new requisition?' : 'You have unsaved changes. Discard them?')) return;
                    resetEditor();
                    setIsNew(false);
                    setSelectedId(null);
                  }}
                >
                  {isNew ? 'Cancel' : 'Close'}
                </button>
                {dirty && !saving && <span className="mu">Unsaved changes</span>}
              </div>
              <p className="mu">
                {detail?.jdFile
                  ? `Attached file: ${detail.jdFile.fileName}. Choose a new file to replace it.`
                  : 'Attach the JD file if you have one; the text above is what recruiters see.'}{' '}
                Key skills or responsibilities is required.
              </p>
            </>
          )}
        </form>
      )}
    </>
  );
}
