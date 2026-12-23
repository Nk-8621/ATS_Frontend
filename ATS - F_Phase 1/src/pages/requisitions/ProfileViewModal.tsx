import { noticeLabel } from '../../shared/helpers/notice';
import { Icon } from '../../shared/components/icon/Icon';
import { Modal } from '../../shared/components/modal/Modal';
import { formatDate } from '../../shared/helpers/dates';
import type { CandidateProfile, Requisition } from '../../shared/models/common';

export type DocKind = 'resume' | 'pan';

/** Read-only profile in a centered pop-up, with View for the resume and PAN copy, and Edit. */
export function ProfileViewModal({
  profile: p,
  requisition,
  onViewDoc,
  onEdit,
  onClose,
}: {
  profile: CandidateProfile;
  requisition: Requisition;
  onViewDoc: (kind: DocKind) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const ats = p.atsScore;
  const atsText =
    ats?.score != null
      ? `${ats.score} / 100${ats.isOutdated ? ' (resume or JD changed since; generate again)' : ''}`
      : ats?.status === 'Pending' || ats?.status === 'Processing'
        ? 'Scoring in progress'
        : ats?.status === 'Failed'
          ? `Failed${ats.failReason ? `: ${ats.failReason}` : ''}`
          : 'Not scored';

  const rows: [string, string][] = [
    ['Mobile', p.mobile],
    ['Email', p.email],
    ['Experience', p.experienceYrs === 0 ? 'Fresher' : `${p.experienceYrs} yrs`],
    ['Current CTC', p.ctcLpa != null ? `${p.ctcLpa} LPA` : '–'],
    ['Expected CTC', p.expectedCtcLpa != null ? `${p.expectedCtcLpa} LPA` : '–'],
    ['Current company', p.currentCompany ?? '–'],
    ['Notice period', noticeLabel(p.noticePeriod, p.lastWorkingDay) ?? '–'],
    ['Location', p.location ?? '–'],
    ['Qualification', p.qualification ?? '–'],
    ['Source', p.sourceName],
    ['Requisition', `${requisition.reqCode} · ${requisition.title}`],
    ['Added on', formatDate(p.createdOn.slice(0, 10))],
    ['ATS score', atsText],
  ];

  const doc = (kind: DocKind, label: string, file: CandidateProfile['resume']) => (
    <div className="doc-row">
      <span className="doc-label">{label}</span>
      {file ? (
        <>
          <span className="doc-name" title={file.fileName}>
            <Icon name="file" /> {file.fileName}
          </span>
          <button type="button" className="btn o icon-text" onClick={() => onViewDoc(kind)}>
            <Icon name="eye" /> View
          </button>
        </>
      ) : (
        <span className="mu">Not attached</span>
      )}
    </div>
  );

  return (
    <Modal title={`Profile · ${p.fullName}`} onClose={onClose}>
      <dl className="profile-view">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {ats?.matchedSkills && ats.matchedSkills.length > 0 && (
        <p className="mu profile-skills">Skills matched: {ats.matchedSkills.join(', ')}</p>
      )}
      <h3 className="profile-docs-title">Documents</h3>
      {doc('resume', 'Resume', p.resume)}
      {doc('pan', 'PAN copy', p.pan)}
      <div className="modal-actions">
        <button type="button" className="btn o" onClick={onClose}>
          Close
        </button>
        <button type="button" className="btn icon-text" onClick={onEdit}>
          <Icon name="pencil" /> Edit profile
        </button>
      </div>
    </Modal>
  );
}
