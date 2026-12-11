import { PAN_EXTENSIONS, PROFILE_LIMITS, RESUME_EXTENSIONS } from '../../validators/profileValidation';
import { Field } from '../field/Field';
import type { ProfileForm } from './useProfileForm';

/** The candidate profile fields (name, mobile, email, experience, CTC, location, qualification, source, resume, PAN). */
export function ProfileFormFields({ form, idPrefix = 'pf' }: { form: ProfileForm; idPrefix?: string }) {
  const { values, errors, setField } = form;
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <div className="form">
      <Field label="Name" htmlFor={id('name')} error={errors.fullName} required>
        <input
          id={id('name')}
          value={values.fullName}
          maxLength={PROFILE_LIMITS.fullName}
          onChange={(e) => setField('fullName', e.target.value)}
        />
      </Field>
      <Field label="Mobile" htmlFor={id('mobile')} error={errors.mobile} required>
        <input
          id={id('mobile')}
          inputMode="tel"
          value={values.mobile}
          placeholder="e.g. 98480 12345"
          onChange={(e) => setField('mobile', e.target.value)}
        />
      </Field>
      <Field label="Email" htmlFor={id('email')} error={errors.email} required>
        <input
          id={id('email')}
          type="email"
          value={values.email}
          maxLength={PROFILE_LIMITS.email}
          onChange={(e) => setField('email', e.target.value)}
        />
      </Field>
      <Field label="Experience (yrs)" htmlFor={id('exp')} error={errors.experienceYrs} required>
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
      </Field>
      <Field label="Current CTC (LPA)" htmlFor={id('ctc')} error={errors.ctcLpa} required={form.ctcRequired}>
        <input
          id={id('ctc')}
          type="number"
          inputMode="decimal"
          min={0}
          step={0.1}
          value={values.ctcLpa}
          placeholder="e.g. 12"
          onChange={(e) => setField('ctcLpa', e.target.value)}
        />
      </Field>
      <Field label="Expected CTC (LPA)" htmlFor={id('ectc')} error={errors.expectedCtcLpa}>
        <input
          id={id('ectc')}
          type="number"
          inputMode="decimal"
          min={0}
          step={0.1}
          value={values.expectedCtcLpa}
          placeholder="e.g. 15"
          onChange={(e) => setField('expectedCtcLpa', e.target.value)}
        />
      </Field>
      <Field label="Current company" htmlFor={id('comp')} error={errors.currentCompany}>
        <input
          id={id('comp')}
          value={values.currentCompany}
          maxLength={PROFILE_LIMITS.currentCompany}
          onChange={(e) => setField('currentCompany', e.target.value)}
        />
      </Field>
      <Field label="Notice period" htmlFor={id('notice')} error={errors.noticePeriod}>
        <input
          id={id('notice')}
          value={values.noticePeriod}
          maxLength={PROFILE_LIMITS.noticePeriod}
          placeholder="e.g. 30 days"
          onChange={(e) => setField('noticePeriod', e.target.value)}
        />
      </Field>
      <Field label="Location" htmlFor={id('loc')} error={errors.location}>
        <input
          id={id('loc')}
          value={values.location}
          maxLength={PROFILE_LIMITS.location}
          onChange={(e) => setField('location', e.target.value)}
        />
      </Field>
      <Field label="Qualification" htmlFor={id('qual')} error={errors.qualification}>
        <input
          id={id('qual')}
          value={values.qualification}
          maxLength={PROFILE_LIMITS.qualification}
          placeholder="e.g. B.Tech"
          onChange={(e) => setField('qualification', e.target.value)}
        />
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
      <Field label="Resume" hint="PDF, DOC, DOCX · up to 500 KB" htmlFor={id('resume')} error={errors.resume}>
        <input
          id={id('resume')}
          ref={form.resumeInput}
          type="file"
          accept={RESUME_EXTENSIONS.join(',')}
          onChange={form.onPickResume}
        />
      </Field>
      <Field label="PAN copy" hint="PDF, JPG, PNG · up to 500 KB" htmlFor={id('pan')} error={errors.pan}>
        <input id={id('pan')} ref={form.panInput} type="file" accept={PAN_EXTENSIONS.join(',')} onChange={form.onPickPan} />
      </Field>
    </div>
  );
}
