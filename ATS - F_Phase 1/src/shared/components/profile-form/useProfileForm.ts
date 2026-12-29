import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ApiError } from '../../models/api-error';
import type { CandidateProfile, CandidateSource } from '../../models/common';
import { profilesService } from '../../services/api/profiles.service';
import {
  PAN_EXTENSIONS,
  RESUME_EXTENSIONS,
  emptyProfileForm,
  toProfileForm,
  toProfileRequest,
  validateProfile,
  type ProfileFormErrors,
  type ProfileFormValues,
} from '../../validators/profileValidation';
import { validateFile } from '../../validators/validation';
import { errorMessage } from '../../helpers/errors';

export type SaveProfileResult =
  | { ok: false } // the form has errors (shown on the fields)
  | { ok: true; saved: CandidateProfile; failedUploads: string[] };

/**
 * State and actions of the candidate profile form, shared by Requisitions → Profiles (pop-up)
 * and the + Add Candidate page. Render the fields with <ProfileFormFields form={...} />.
 */
export function useProfileForm() {
  const [values, setValues] = useState<ProfileFormValues>(emptyProfileForm);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [resume, setResume] = useState<File | null>(null);
  const [pan, setPan] = useState<File | null>(null);
  const [sources, setSources] = useState<CandidateSource[]>([]);
  /** Fields filled from the resume (cleared for a field once the user edits it). */
  const [extracted, setExtracted] = useState<Set<keyof ProfileFormValues>>(new Set());
  /** Add candidate asks for the resume first; true once details were extracted or the user chose to type them. */
  const [started, setStarted] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const resumeInput = useRef<HTMLInputElement>(null);
  const panInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    profilesService.sources().then(setSources).catch(() => setSources([]));
  }, []);

  const setField = (field: keyof ProfileFormValues, value: string) => {
    setValues((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setExtracted((x) => {
      if (!x.has(field)) return x;
      const n = new Set(x);
      n.delete(field);
      return n;
    });
  };

  /**
   * Reads the chosen resume (PDF/DOCX) and fills the fields it finds; the user can edit every field afterwards.
   * Returns how many fields were filled, or an error message.
   */
  const extractFromResume = async (): Promise<{ filled: number; hasText: boolean } | { error: string }> => {
    if (!resume) return { error: 'Choose the resume first.' };
    setExtracting(true);
    try {
      const r = await profilesService.extractResume(resume);
      const map: [keyof ProfileFormValues, string | number | null][] = [
        ['fullName', r.fullName],
        ['mobile', r.mobile],
        ['email', r.email],
        ['experienceYrs', r.experienceYrs],
        ['ctcLpa', r.ctcLpa],
        ['expectedCtcLpa', r.expectedCtcLpa],
        ['noticePeriod', r.noticePeriod],
        ['currentCompany', r.currentCompany],
        ['location', r.location],
        ['qualification', r.qualification],
        ['primarySkills', r.skills],
        ['yearOfPassing', r.yearOfPassing],
      ];
      const found = map.filter(([, v]) => v != null && v !== '');
      setValues((f) => ({ ...f, ...Object.fromEntries(found.map(([k, v]) => [k, String(v)])) }));
      setErrors((e) => ({ ...e, ...Object.fromEntries(found.map(([k]) => [k, undefined])) }));
      setExtracted(new Set(found.map(([k]) => k)));
      setStarted(true);
      return { filled: found.length, hasText: r.hasText };
    } catch (err) {
      return { error: err instanceof ApiError && err.fieldErrors.file?.[0] ? err.fieldErrors.file[0] : errorMessage(err) };
    } finally {
      setExtracting(false);
    }
  };

  const pick =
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

  const reset = (keepSource = false) => {
    setValues((v) => ({ ...emptyProfileForm, sourceId: keepSource ? v.sourceId : emptyProfileForm.sourceId }));
    setErrors({});
    setResume(null);
    setPan(null);
    setExtracted(new Set());
    setStarted(false);
    if (resumeInput.current) resumeInput.current.value = '';
    if (panInput.current) panInput.current.value = '';
  };

  const loadProfile = (p: CandidateProfile) => {
    reset();
    setValues(toProfileForm(p));
  };

  /** Shows the field errors; true when the form is valid. */
  const validate = (): boolean => {
    const found = validateProfile(values);
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  /**
   * Validates, then adds (candidateId null) or updates the profile and uploads any chosen files.
   * A failed upload keeps the saved profile and is reported in failedUploads.
   * API errors are thrown after their field errors are shown on the form.
   */
  const save = async (requisitionId: number, candidateId: number | null): Promise<SaveProfileResult> => {
    const found = validateProfile(values);
    // Adding a candidate needs the resume (testing feedback, 29 Dec); extracting from it stays optional. PAN stays optional.
    if (!candidateId && !resume) found.resume = 'Attach the resume (PDF, DOC or DOCX).';
    if (Object.keys(found).length) {
      setErrors(found);
      return { ok: false };
    }
    try {
      const body = toProfileRequest(values);
      let saved = candidateId
        ? await profilesService.update(requisitionId, candidateId, body)
        : await profilesService.add(requisitionId, body);

      const failedUploads: string[] = [];
      if (resume) {
        try {
          saved = { ...saved, resume: await profilesService.uploadResume(requisitionId, saved.candidateId, resume) };
        } catch (err) {
          failedUploads.push(`resume: ${errorMessage(err)}`);
        }
      }
      if (pan) {
        try {
          saved = { ...saved, pan: await profilesService.uploadPan(requisitionId, saved.candidateId, pan) };
        } catch (err) {
          failedUploads.push(`PAN copy: ${errorMessage(err)}`);
        }
      }
      return { ok: true, saved, failedUploads };
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: ProfileFormErrors = {};
        Object.entries(err.fieldErrors).forEach(([k, v]) => {
          mapped[k as keyof ProfileFormErrors] = v[0];
        });
        setErrors(mapped);
      }
      throw err;
    }
  };

  const expNumber = Number(values.experienceYrs);
  const ctcRequired = values.experienceYrs.trim() !== '' && Number.isFinite(expNumber) && expNumber > 0;

  return {
    values,
    errors,
    sources,
    ctcRequired,
    resumeInput,
    panInput,
    setField,
    onPickResume: pick('resume', RESUME_EXTENSIONS, setResume),
    onPickPan: pick('pan', PAN_EXTENSIONS, setPan),
    reset,
    loadProfile,
    resumeFile: resume,
    extracted,
    started,
    setStarted,
    extracting,
    extractFromResume,
    validate,
    save,
  };
}

export type ProfileForm = ReturnType<typeof useProfileForm>;
