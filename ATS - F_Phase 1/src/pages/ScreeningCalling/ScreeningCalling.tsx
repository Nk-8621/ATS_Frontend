
import { useCallback, useEffect, useState } from 'react';
import type { ScreeningResponse, UpdateScreeningRequest, EditForm } from '../../shared/models/screnningscalling';
import type { UserSummary, Requisition } from '../../shared/models/common';
import { screeningCallingService } from '../../shared/services/api/screeningCalling.service';
import { usersService } from '../../shared/services/api/users.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { Banner } from '../../shared/components/banner/Banner';
import { EmptyState } from '../../shared/components/empty-state/EmptyState';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import CallConsole from './CallConsole';

const PAGE_SIZE = 10;

const CALL_STATUS_OPTIONS = [
  { id: 1, name: 'Not called' },
  { id: 2, name: 'Connected' },
  { id: 3, name: 'Not reachable' },
  { id: 4, name: 'Call back' },
  { id: 5, name: 'Interested' },
  { id: 6, name: 'Not interested' },
];

const SCREENING_STATUS_OPTIONS = [
  { id: 1, name: 'Pending' },
  { id: 2, name: 'Shortlisted' },
  { id: 3, name: 'Rejected' },
];

const initialEditForm: EditForm = {
  callStatusId: '',
  screeningStatusId: '',
  remark: '',
  callbackAt: '',
};

/** Call console (default) or this grid ("Grid edit"). */
const ScreeningCalling = () => {
  const [mode, setMode] = useState<'console' | 'grid'>('console');
  return mode === 'console' ? <CallConsole onGrid={() => setMode('grid')} /> : <ScreeningGrid onConsole={() => setMode('console')} />;
};

const ScreeningGrid = ({ onConsole }: { onConsole: () => void }) => {
  const [screeningData, setScreeningData] = useState<ScreeningResponse[]>([]);
  const { user: currentUser } = useCurrentUser();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);

  const [selectedRequisitionId, setSelectedRequisitionId] = useState<number | ''>('');
  const [selectedRecruiterId, setSelectedRecruiterId] = useState<number | ''>('');

  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [editingApplicationId, setEditingApplicationId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(initialEditForm);

  const isHRManager = currentUser?.role === 'HR Manager';

  const totalRecords = screeningData.length;
  const totalPages = Math.ceil(totalRecords / PAGE_SIZE);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalRecords);

  const paginatedData = screeningData.slice(startIndex, endIndex);

  const loadRequisitions = useCallback(async (id?: number) => {
    try {
      setRequisitions(await requisitionsService.list(id));
    } catch (err) {
      console.error(err);
      setError('Unable to load requisitions.');
    }
  }, []);

  const loadRecruiters = useCallback(async () => {
    try {
      setRecruiters(await usersService.recruiters());
    } catch (err) {
      console.error(err);
      setError('Unable to load recruiters.');
    }
  }, []);

  const loadScreeningDetails = useCallback(async (
    reqId?: number,
    recruiterId?: number,
    resetPage: boolean = true
  ) => {
    try {
      setError('');

      const data = await screeningCallingService.list(reqId, recruiterId);

      setScreeningData(data);

      if (resetPage) {
        setCurrentPage(1);
      }
    } catch (err) {
      console.error(err);
      setError('Unable to load screening details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Uses the signed-in user already loaded by the app (no second /auth/me call) and loads everything at once.
  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    if (currentUser.role === 'HR Manager') {
      void Promise.all([loadRequisitions(), loadRecruiters(), loadScreeningDetails()]);
    } else if (currentUser.role === 'Recruiter') {
      void Promise.all([loadRequisitions(currentUser.userId), loadScreeningDetails()]);
    } else {
      setError('You are not authorized to view this page.');
      setLoading(false);
    }
  }, [currentUser, loadRequisitions, loadRecruiters, loadScreeningDetails]);

  const handleRequisitionChange = async (value: string) => {
    const id = value ? Number(value) : '';

    setSelectedRequisitionId(id);
    setEditingApplicationId(null);
    setSuccessMessage('');
    setEditForm(initialEditForm);

    await loadScreeningDetails(
      id || undefined,
      selectedRecruiterId || undefined
    );
  };

  const handleRecruiterChange = async (value: string) => {
    const id = value ? Number(value) : '';

    setSelectedRecruiterId(id);
    setSelectedRequisitionId('');
    setEditingApplicationId(null);
    setSuccessMessage('');
    setEditForm(initialEditForm);

    await loadRequisitions(id || undefined);

    await loadScreeningDetails(
      undefined,
      id || undefined
    );
  };

  const handleEdit = (item: ScreeningResponse) => {
    setEditingApplicationId(item.applicationId);
    setSuccessMessage('');
    setError('');

    setEditForm({
      callStatusId: CALL_STATUS_OPTIONS.find(
        x => x.name === item.callStatus
      )?.id ?? '',

      screeningStatusId: SCREENING_STATUS_OPTIONS.find(
        x => x.name === item.screeningStatus
      )?.id ?? '',

      remark: item.remark ?? '',
      callbackAt: item.callbackAt ? item.callbackAt.slice(0, 16) : '',
    });
  };

  const handleCancel = () => {
    setEditingApplicationId(null);
    setEditForm(initialEditForm);
    setError('');
  };

  const handleSave = async (applicationId: number) => {
    if (
      editForm.callStatusId === '' ||
      editForm.screeningStatusId === ''
    ) {
      setError('Please select Call Status and Screening Status.');
      return;
    }

    const candidate = screeningData.find(
      item => item.applicationId === applicationId
    );

    const request: UpdateScreeningRequest = {
      applicationId,
      callStatusId: Number(editForm.callStatusId),
      screeningStatusId: Number(editForm.screeningStatusId),
      remark: editForm.remark.trim() || null,
      callbackAt: Number(editForm.callStatusId) === 4 && editForm.callbackAt ? `${editForm.callbackAt}:00` : null,
    };

    try {
      setSaving(true);
      setError('');
      setSuccessMessage('');

      await screeningCallingService.update(request);

      setEditingApplicationId(null);
      setEditForm(initialEditForm);

      await loadScreeningDetails(
        selectedRequisitionId || undefined,
        selectedRecruiterId || undefined,
        false
      );

      setSuccessMessage(
        `${candidate?.candidateName ?? 'Candidate'} details updated successfully!`
      );

      window.setTimeout(() => setSuccessMessage(''), 3000);

    } catch (err) {
      console.error(err);
      setError('Unable to update screening details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <PageHeader
      title="Screening & Calling"
      subtitle={
        currentUser && (
          <>
            Signed in as <b>{currentUser.fullName}</b> ·{' '}
            {isHRManager ? (selectedRecruiterId ? 'showing one recruiter' : 'showing all recruiters') : 'showing your candidates only'}
          </>
        )
      }
      actions={
        <>
        <div className="seg" aria-label="View">
          <button type="button" onClick={onConsole}>
            <Icon name="phone" size={15} />
            Call console
          </button>
          <button type="button" className="on" aria-pressed="true">
            <Icon name="list-checks" size={15} />
            Grid edit
          </button>
        </div>
        {isHRManager && (
          <div className="filter">
            <label htmlFor="sc-rec">Recruiter</label>
            <select id="sc-rec" value={selectedRecruiterId} onChange={e => handleRecruiterChange(e.target.value)}>
              <option value="">All recruiters</option>
              {recruiters.map(r => (
                <option key={r.userId} value={r.userId}>
                  {r.fullName}
                </option>
              ))}
            </select>
          </div>
        )}
        </>
      }
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <Loading text="Loading screening details…" />
      </>
    );
  }

  return (
    <>
      {header}

      <section className="card">
        <div className="card-head">
          <h2>Calling tracker</h2>
          <div className="filter">
            <label htmlFor="sc-req">Requisition</label>
            <select id="sc-req" value={selectedRequisitionId} onChange={e => handleRequisitionChange(e.target.value)}>
              <option value="">All requisitions</option>
              {requisitions.map(r => (
                <option key={r.requisitionId} value={r.requisitionId}>
                  {r.reqCode} · {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <Banner kind="error" onClose={() => setError('')}>
            {error}
          </Banner>
        )}
        {successMessage && (
          <Banner kind="success" onClose={() => setSuccessMessage('')}>
            {successMessage}
          </Banner>
        )}

        {screeningData.length === 0 ? (
          <EmptyState title="No candidates to call">Candidates added to your requisitions appear here.</EmptyState>
        ) : (
          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Requisition</th>
                  {isHRManager && <th>Recruiter</th>}
                  <th>Phone</th>
                  <th>Call status</th>
                  <th>Screening</th>
                  <th>Remark</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {paginatedData.flatMap(item => [
                  <tr
                    key={`${item.applicationId}-candidate`}
                    className={editingApplicationId === item.applicationId ? 'selected' : undefined}
                  >
                    <td>{item.candidateName}</td>
                    <td>{item.reqCode}</td>
                    {isHRManager && <td>{item.recruiterName || '–'}</td>}
                    <td className="nowrap">{item.phone}</td>
                    <td>
                      {item.callStatus || '–'}
                      {item.callbackAt && <div className="sub">Call back {item.callbackAt.slice(11, 16)} · {item.callbackAt.slice(8, 10)}/{item.callbackAt.slice(5, 7)}</div>}
                    </td>
                    <td>{item.screeningStatus || '–'}</td>
                    <td>{item.remark || <span className="mu">–</span>}</td>
                    <td>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Edit call status, screening and remark"
                        aria-label={`Edit ${item.candidateName}`}
                        onClick={() => handleEdit(item)}
                        disabled={editingApplicationId !== null && editingApplicationId !== item.applicationId}
                      >
                        <Icon name="pencil" />
                      </button>
                    </td>
                  </tr>,

                  editingApplicationId === item.applicationId ? (
                    <tr key={`${item.applicationId}-edit`} className="selected">
                      <td colSpan={isHRManager ? 8 : 7}>
                        <div className="form">
                          <div className="field">
                            <label htmlFor="sc-call">Call status</label>
                            <select
                              id="sc-call"
                              value={editForm.callStatusId}
                              onChange={e =>
                                setEditForm(p => ({ ...p, callStatusId: e.target.value ? Number(e.target.value) : '' }))
                              }
                            >
                              <option value="">Select call status</option>
                              {CALL_STATUS_OPTIONS.map(x => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="sc-screen">Screening</label>
                            <select
                              id="sc-screen"
                              value={editForm.screeningStatusId}
                              onChange={e =>
                                setEditForm(p => ({ ...p, screeningStatusId: e.target.value ? Number(e.target.value) : '' }))
                              }
                            >
                              <option value="">Select screening</option>
                              {SCREENING_STATUS_OPTIONS.map(x => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          {Number(editForm.callStatusId) === 4 && (
                            <div className="field">
                              <label htmlFor="sc-callback">Call back at</label>
                              <input
                                id="sc-callback"
                                type="datetime-local"
                                value={editForm.callbackAt}
                                onChange={e => setEditForm(p => ({ ...p, callbackAt: e.target.value }))}
                              />
                            </div>
                          )}
                          <div className="field">
                            <label htmlFor="sc-remark">Remark</label>
                            <input
                              id="sc-remark"
                              value={editForm.remark}
                              maxLength={1000}
                              placeholder="Add a note"
                              onChange={e => setEditForm(p => ({ ...p, remark: e.target.value }))}
                            />
                          </div>
                        </div>
                        <div className="row" style={{ margin: 0 }}>
                          <button type="button" className="btn" onClick={() => handleSave(item.applicationId)} disabled={saving}>
                            {saving ? 'Saving…' : 'Save'}
                          </button>
                          <button type="button" className="btn o" onClick={handleCancel} disabled={saving}>
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : [],
                ])}
              </tbody>
            </table>
          </div>
        )}

        {screeningData.length > 0 && (
          <div className="pager">
            <span className="mu">
              Showing {startIndex + 1}–{endIndex} of {totalRecords} candidates
            </span>
            <div className="row">
              <button type="button" className="btn o" onClick={() => setCurrentPage(p => p - 1)} disabled={currentPage === 1}>
                Previous
              </button>
              <span className="mu">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="btn o"
                onClick={() => setCurrentPage(p => p + 1)}
                disabled={currentPage >= totalPages}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default ScreeningCalling;
