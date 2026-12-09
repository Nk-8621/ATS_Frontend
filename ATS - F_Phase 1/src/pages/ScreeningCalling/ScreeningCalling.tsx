
import { useCallback, useEffect, useState } from 'react';
import type { ScreeningResponse, UpdateScreeningRequest, EditForm } from '../../shared/models/screnningscalling';
import type { UserSummary, Requisition } from '../../shared/models/common';
import { screeningCallingService } from '../../shared/services/api/screeningCalling.service';
import { usersService } from '../../shared/services/api/users.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import '../../styles/ScrenningCalling.css';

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
};

const ScreeningCalling = () => {
  const [screeningData, setScreeningData] = useState<ScreeningResponse[]>([]);
  const [currentUser, setCurrentUser] = useState<UserSummary | null>(null);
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

  useEffect(() => {
    const initialize = async () => {
      try {
        const user = await usersService.me();

        setCurrentUser(user);

        if (user.role === 'HR Manager') {
          await Promise.all([
            loadRequisitions(),
            loadRecruiters()
          ]);

          await loadScreeningDetails();

        } else if (user.role === 'Recruiter') {
          await loadRequisitions(user.userId);
          await loadScreeningDetails();

        } else {
          setError('You are not authorized to view this page.');
          setLoading(false);
        }

      } catch (err) {
        console.error(err);
        setError('Unable to initialize screening page.');
        setLoading(false);
      }
    };

    initialize();
  }, [loadRequisitions, loadRecruiters, loadScreeningDetails]);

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

  if (loading) {
    return (
      <div className="screening-message">
        Loading screening details...
      </div>
    );
  }

  return (
    <div className="screening-calling-page">

      {error && (
        <div className="screening-error">
          {error}
          <button onClick={() => setError('')}>Close</button>
        </div>
      )}

      {successMessage && (
        <div className="screening-success">
          <span className="screening-success-icon">✓</span>
          {successMessage}
        </div>
      )}

      {/* Recruiter Filter */}
      <div className="screening-filters">
        {isHRManager && (
          <div className="filter-group">
            <label>Recruiter</label>

            <select
              value={selectedRecruiterId}
              onChange={e => handleRecruiterChange(e.target.value)}
            >
              <option value="">All Recruiters</option>

              {recruiters.map(r => (
                <option key={r.userId} value={r.userId}>
                  {r.fullName}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Container */}
      <div className="screening-table-container">

        <div className="screening-header">
          <h2>Screening & Calling Tracker</h2>
        </div>

        {/* Requisition Filter */}
        <div className="screening-filters screening-inner-filters">
          <div className="filter-group">
            <label>Requisition</label>

            <select
              value={selectedRequisitionId}
              onChange={e => handleRequisitionChange(e.target.value)}
            >
              <option value="">All Requisitions</option>

              {requisitions.map(r => (
                <option key={r.requisitionId} value={r.requisitionId}>
                  {r.reqCode}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <table className="screening-table">
          <thead>
            <tr>
              <th>Candidate Name</th>
              <th>Requisition</th>
              {isHRManager && <th>Recruiter</th>}
              <th>Phone</th>
              <th>Call Status</th>
              <th>Screening Status</th>
              <th>Remark</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {screeningData.length === 0 ? (
              <tr>
                <td
                  colSpan={isHRManager ? 8 : 7}
                  className="screening-empty"
                >
                  No screening records found.
                </td>
              </tr>
            ) : (
              paginatedData.flatMap(item => [
                <tr key={`${item.applicationId}-candidate`}>

                  {/* 1. Candidate Name */}
                  <td>{item.candidateName}</td>

                  {/* 2. Requisition */}
                  <td>{item.reqCode}</td>

                  {/* 3. Recruiter - HR Manager only */}
                  {isHRManager && (
                    <td>{item.recruiterName || '-'}</td>
                  )}

                  {/* 4. Phone */}
                  <td>{item.phone}</td>

                  {/* 5. Call Status */}
                  <td>{item.callStatus || '-'}</td>

                  {/* 6. Screening Status */}
                  <td>{item.screeningStatus || '-'}</td>

                  {/* 7. Remark */}
                  <td>{item.remark || '-'}</td>

                  {/* 8. Action */}
                  <td>
                    <button
                      className="screening-edit-button"
                      onClick={() => handleEdit(item)}
                      disabled={
                        editingApplicationId !== null &&
                        editingApplicationId !== item.applicationId
                      }
                    >
                      Edit
                    </button>
                  </td>
                </tr>,

                editingApplicationId === item.applicationId ? (
                  <tr key={`${item.applicationId}-edit`}>
                    <td
                      colSpan={isHRManager ? 8 : 7}
                      className="screening-edit-cell"
                    >
                      <div className="screening-edit-panel">

                        <div className="edit-form-group">
                          <label>Call Status</label>

                          <select
                            value={editForm.callStatusId}
                            onChange={e =>
                              setEditForm(p => ({
                                ...p,
                                callStatusId: e.target.value
                                  ? Number(e.target.value)
                                  : ''
                              }))
                            }
                          >
                            <option value="">Select Call Status</option>

                            {CALL_STATUS_OPTIONS.map(x => (
                              <option key={x.id} value={x.id}>
                                {x.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="edit-form-group">
                          <label>Screening Status</label>

                          <select
                            value={editForm.screeningStatusId}
                            onChange={e =>
                              setEditForm(p => ({
                                ...p,
                                screeningStatusId: e.target.value
                                  ? Number(e.target.value)
                                  : ''
                              }))
                            }
                          >
                            <option value="">Select Screening</option>

                            {SCREENING_STATUS_OPTIONS.map(x => (
                              <option key={x.id} value={x.id}>
                                {x.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="edit-form-group">
                          <label>Remarks</label>

                          <input
                            value={editForm.remark}
                            maxLength={1000}
                            placeholder="Add note"
                            onChange={e =>
                              setEditForm(p => ({
                                ...p,
                                remark: e.target.value
                              }))
                            }
                          />
                        </div>

                        <div className="screening-edit-actions">
                          <button
                            className="screening-save-button"
                            onClick={() => handleSave(item.applicationId)}
                            disabled={saving}
                          >
                            {saving ? 'Saving...' : 'Save'}
                          </button>

                          <button
                            className="screening-cancel-button"
                            onClick={handleCancel}
                            disabled={saving}
                          >
                            Cancel
                          </button>
                        </div>

                      </div>
                    </td>
                  </tr>
                ) : []
              ])
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {screeningData.length > 0 && (
          <div className="screening-pagination">

            <span className="pagination-info">
              Showing {totalRecords === 0 ? 0 : startIndex + 1} to {endIndex} of {totalRecords} candidates
            </span>

            <div className="pagination-buttons">
              <button
                className="pagination-button"
                onClick={() => setCurrentPage(p => p - 1)}
                disabled={currentPage === 1}
              >
                Previous
              </button>

              <span className="pagination-page">
                Page {currentPage} of {totalPages}
              </span>

              <button
                className="pagination-button"
                onClick={() => setCurrentPage(p => p + 1)}
                disabled={currentPage >= totalPages}
              >
                Next
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};

export default ScreeningCalling;
