import type { ReactNode } from 'react';

/** A labelled form field with an optional required mark and error message. */
export function Field({
  label,
  htmlFor,
  error,
  required,
  hint,
  fromResume,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  required?: boolean;
  /** Small help text shown under the field (e.g. allowed file types). */
  hint?: string;
  /** Marks a value filled from the resume. */
  fromResume?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`field${error ? ' has-error' : ''}${fromResume ? ' filled-cv' : ''}`}>
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="er"> *</span>}
        {fromResume && <span className="from-cv">From resume</span>}
      </label>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
