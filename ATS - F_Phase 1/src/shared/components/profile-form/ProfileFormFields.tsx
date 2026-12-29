import { useState } from 'react';
import { PAN_EXTENSIONS, PROFILE_LIMITS, RESUME_EXTENSIONS, type ProfileFormValues } from '../../validators/profileValidation';
import { Field } from '../field/Field';
import { IN_NOTICE, LAST_WORKING_DAY_MAX_DAYS } from '../../helpers/notice';
import { todayIso } from '../../helpers/dates';
import { Icon } from '../icon/Icon';
import type { ProfileForm } from './useProfileForm';

const NOTICE_OPTIONS = ['Immediate', '15 days', '30 days', '45 days', '60 days', '90 days', IN_NOTICE];

/**
 * The candidate profile fields, grouped as in Concept 02: Resume, Personal details, Professional details, PAN copy.
 * Add candidate (resumeFirst): asks for the resume first; "Extract details" reads it and fills the fields, which
 * stay editable (marked "From resume" until changed). "Fill in by hand" skips the resume.
 * Edit profile shows every section straight away.
 */
export function ProfileFormFields({
  form,
  idPrefix = 'pf',
  current,
  resumeFirst = false,
}: {
  form: ProfileForm;
  idPrefix?: string;
  current?: { resume?: string | null; pan?: string | null };
  resumeFirst?: boolean;
}) {
  const { values, errors, setField } = form;
  const id = (name: string) => `${idPrefix}-${name}`;
  const cv = (f: keyof ProfileFormValues) => form.extracted.has(f);
  const [result, setResult] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const ext = form.resumeFile?.name.split('.').pop()?.toLowerCase();
  const canExtract = !!form.resumeFile && (ext === 'pdf' || ext === 'docx');
  const showDetails = !resumeFirst || form.started;

  const extract = async () => {
    setResult(null);
    const r = await form.extractFromResume();
    if ('error' in r) setResult({ kind: 'err', text: r.error });
    else if (!r.hasText) {
      form.setStarted(true);
      setResult({ kind: 'warn', text: 'No text could be read from this resume (it may be a scanned image). Fill in the details below.' });
    } else if (r.filled === 0) setResult({ kind: 'warn', text: 'No details were found in this resume. Fill them in below.' });
    else setResult({ kind: 'ok', text: `Filled ${r.filled} field${r.filled === 1 ? '' : 's'} from the resume. Check them and correct anything that is wrong before saving.` });
  };
  const noticeOptions = values.noticePeriod && !NOTICE_OPTIONS.includes(values.noticePeriod) ? [values.noticePeriod, ...NOTICE_OPTIONS] : NOTICE_OPTIONS;

  return (
    <>
      <fieldset className={`fs${resumeFirst && !form.started ? ' fs-start' : ''}`}>
        <legend className="fs-t">{resumeFirst && !form.started ? 'Start with the resume' : 'Resume'}</legend>
        {resumeFirst && !form.started && <p className="mu fs-note">Upload the resume and we will read the candidate&apos;s details from it. You can edit everything before saving.</p>}
        <Field label="Resume" hint={`PDF, DOC or DOCX · up to 500 KB${current?.resume ? ` · now: ${current.resume} (choose a file only to replace it)` : ''}`} htmlFor={id('resume')} error={errors.resume} required={!current}>
          <input
            id={id('resume')}
            ref={form.resumeInput}
            type="file"
            accept={RESUME_EXTENSIONS.join(',')}
            onChange={(e) => {
              setResult(null);
              form.onPickResume(e);
            }}
          />
        </Field>
        <div className="cv-acts">
          <button
            type="button"
            className={`btn${resumeFirst && !form.started ? '' : ' o'}`}
            disabled={!canExtract || form.extracting}
            title={form.resumeFile && !canExtract ? 'Details can be read from PDF or DOCX resumes' : !form.resumeFile ? 'Choose the resume first' : undefined}
            onClick={() => void extract()}
          >
            <Icon name="file-text" size={15} />
            {form.extracting ? 'Reading the resume…' : form.extracted.size ? 'Extract again' : 'Extract details'}
          </button>
          {resumeFirst && !form.started && (
            <button type="button" className="link" onClick={() => form.setStarted(true)}>
              {form.resumeFile ? 'Skip and fill in by hand' : 'No resume? Fill in by hand'}
            </button>
          )}
        </div>
        {form.resumeFile && !canExtract && <div className="mu mini">Details can be read from PDF or DOCX. A .doc resume is still attached when you save.</div>}
        {result && <div className={`cv-msg ${result.kind}`}>{result.text}</div>}
      </fieldset>

      {showDetails && (
        <>
      <fieldset className="fs">
        <legend className="fs-t">Personal details</legend>
        <div className="f2">
          <div className="full">
            <Field label="Full name" htmlFor={id('name')} error={errors.fullName} fromResume={cv('fullName')} required>
              <input id={id('name')} value={values.fullName} maxLength={PROFILE_LIMITS.fullName} autoComplete="off" onChange={(e) => setField('fullName', e.target.value)} />
            </Field>
          </div>
          <Field label="Mobile number" htmlFor={id('mobile')} error={errors.mobile} fromResume={cv('mobile')} required>
            <div className="grp-in">
              <span className="add l">+91</span>
              <input id={id('mobile')} inputMode="numeric" maxLength={11} value={values.mobile} placeholder="10 digits" onChange={(e) => setField('mobile', e.target.value)} />
            </div>
          </Field>
          <Field label="Alternate number" htmlFor={id('alt')} error={errors.alternateMobile}>
            <div className="grp-in">
              <span className="add l">+91</span>
              <input id={id('alt')} inputMode="numeric" maxLength={11} value={values.alternateMobile} placeholder="Optional" onChange={(e) => setField('alternateMobile', e.target.value)} />
            </div>
          </Field>
          <div className="full">
            <Field label="Email" htmlFor={id('email')} error={errors.email} fromResume={cv('email')} required>
              <input id={id('email')} type="email" value={values.email} maxLength={PROFILE_LIMITS.email} placeholder="name@example.com" onChange={(e) => setField('email', e.target.value)} />
            </Field>
          </div>
          <Field label="Current location" htmlFor={id('loc')} error={errors.location} fromResume={cv('location')}>
            <input id={id('loc')} value={values.location} maxLength={PROFILE_LIMITS.location} placeholder="City" onChange={(e) => setField('location', e.target.value)} />
          </Field>
          <Field label="Preferred location" htmlFor={id('ploc')} error={errors.preferredLocation}>
            <input id={id('ploc')} value={values.preferredLocation} maxLength={PROFILE_LIMITS.location} placeholder="City, or Any" onChange={(e) => setField('preferredLocation', e.target.value)} />
          </Field>
          <Field label="Qualification" htmlFor={id('qual')} error={errors.qualification} fromResume={cv('qualification')}>
            <input id={id('qual')} value={values.qualification} maxLength={PROFILE_LIMITS.qualification} placeholder="e.g. B.Tech" onChange={(e) => setField('qualification', e.target.value)} />
          </Field>
          <Field label="Year of passing" htmlFor={id('yop')} error={errors.yearOfPassing} fromResume={cv('yearOfPassing')} hint="Year of the highest qualification">
            <input id={id('yop')} type="number" inputMode="numeric" min={PROFILE_LIMITS.yearOfPassingMin} max={new Date().getFullYear() + 1} step={1} value={values.yearOfPassing} placeholder="e.g. 2019" onChange={(e) => setField('yearOfPassing', e.target.value)} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend className="fs-t">Professional details</legend>
        <div className="f2">
          <Field label="Total experience" htmlFor={id('exp')} error={errors.experienceYrs} fromResume={cv('experienceYrs')} required>
            <div className="grp-in">
              <input
                id={id('exp')}
                type="number"
                inputMode="decimal"
                min={0}
                max={PROFILE_LIMITS.experienceMax}
                step={0.5}
                value={values.experienceYrs}
                placeholder="0 for a fresher"
                onChange={(e) => setField('experienceYrs', e.target.value)}
              />
              <span className="add r">years</span>
            </div>
          </Field>
          <Field label="Relevant experience" htmlFor={id('rexp')} error={errors.relevantExperienceYrs} hint="In the skills this role needs">
            <div className="grp-in">
              <input
                id={id('rexp')}
                type="number"
                inputMode="decimal"
                min={0}
                max={PROFILE_LIMITS.experienceMax}
                step={0.5}
                value={values.relevantExperienceYrs}
                onChange={(e) => setField('relevantExperienceYrs', e.target.value)}
              />
              <span className="add r">years</span>
            </div>
          </Field>
          <Field label="Current CTC" htmlFor={id('ctc')} error={errors.ctcLpa} fromResume={cv('ctcLpa')} required={form.ctcRequired} hint="Required when experience is more than 0.">
            <div className="grp-in">
              <span className="add l">₹</span>
              <input id={id('ctc')} type="number" inputMode="decimal" min={0} step={0.1} value={values.ctcLpa} onChange={(e) => setField('ctcLpa', e.target.value)} />
              <span className="add r">LPA</span>
            </div>
          </Field>
          <Field label="Expected CTC" htmlFor={id('ectc')} error={errors.expectedCtcLpa} fromResume={cv('expectedCtcLpa')}>
            <div className="grp-in">
              <span className="add l">₹</span>
              <input id={id('ectc')} type="number" inputMode="decimal" min={0} step={0.1} value={values.expectedCtcLpa} onChange={(e) => setField('expectedCtcLpa', e.target.value)} />
              <span className="add r">LPA</span>
            </div>
          </Field>
          <Field label="Notice period" htmlFor={id('notice')} error={errors.noticePeriod} fromResume={cv('noticePeriod')}>
            <select id={id('notice')} value={values.noticePeriod} onChange={(e) => setField('noticePeriod', e.target.value)}>
              <option value="">Not known</option>
              {noticeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          {values.noticePeriod === IN_NOTICE && (
            <Field label="Last working day" htmlFor={id('lwd')} error={errors.lastWorkingDay} required hint="At the current company; up to 6 months from today.">
              <input
                id={id('lwd')}
                type="date"
                min={todayIso()}
                max={todayIso(LAST_WORKING_DAY_MAX_DAYS)}
                value={values.lastWorkingDay}
                onChange={(e) => setField('lastWorkingDay', e.target.value)}
              />
            </Field>
          )}
          <Field label="Current company" htmlFor={id('comp')} error={errors.currentCompany} fromResume={cv('currentCompany')}>
            <input id={id('comp')} value={values.currentCompany} maxLength={PROFILE_LIMITS.currentCompany} placeholder="Company" onChange={(e) => setField('currentCompany', e.target.value)} />
          </Field>
          <Field label="Source" htmlFor={id('src')} error={errors.sourceId}>
            <select id={id('src')} value={values.sourceId} onChange={(e) => setField('sourceId', e.target.value)}>
              {(form.sources.length ? form.sources : [{ sourceId: 1, name: 'Manual upload' }]).map((s) => (
                <option key={s.sourceId} value={s.sourceId}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="full">
            <Field label="Primary skills" htmlFor={id('pskill')} error={errors.primarySkills} fromResume={cv('primarySkills')} hint="Comma separated, e.g. SAP HCM, Payroll">
              <input id={id('pskill')} value={values.primarySkills} maxLength={PROFILE_LIMITS.skills} onChange={(e) => setField('primarySkills', e.target.value)} />
            </Field>
          </div>
          <div className="full">
            <Field label="Secondary skills" htmlFor={id('sskill')} error={errors.secondarySkills} hint="Comma separated">
              <input id={id('sskill')} value={values.secondarySkills} maxLength={PROFILE_LIMITS.skills} onChange={(e) => setField('secondarySkills', e.target.value)} />
            </Field>
          </div>
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend className="fs-t">PAN copy</legend>
        <Field label="PAN copy" hint={`PDF, JPG or PNG · up to 500 KB${current?.pan ? ` · now: ${current.pan}` : ''}`} htmlFor={id('pan')} error={errors.pan}>
          <input id={id('pan')} ref={form.panInput} type="file" accept={PAN_EXTENSIONS.join(',')} onChange={form.onPickPan} />
        </Field>
      </fieldset>
        </>
      )}
    </>
  );
}
