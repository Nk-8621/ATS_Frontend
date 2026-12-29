import { hireTypeText, statusChangeWarning } from '../../shared/helpers/requisitionStatus';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { usersService } from '../../shared/services/api/users.service';
import { REQUISITION_STATUSES, type Requisition, type RequisitionStatus, type UserSummary } from '../../shared/models/common';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { FreezeTop } from '../../shared/components/freeze-top/FreezeTop';
import { Banner } from '../../shared/components/banner/Banner';
import { Loading } from '../../shared/components/loading/Loading';
import { ActionMenu, type MenuAction } from '../../shared/components/action-menu/ActionMenu';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { Icon } from '../../shared/components/icon/Icon';
import { daysBetween, todayIso } from '../../shared/helpers/dates';
import { EditRequisitionPanel, TimelinePanel } from './RequisitionExtras';
import { errorMessage } from '../../shared/helpers/errors';

/*
  Requisitions (Concept 02): status tabs with counts, command bar, keyword filter and a sortable list with
  Filled / Profiles / In interview / Offers / Days open / JD. The title opens the requisition page
  (/requisitions/:id) with its profiles, status tracker, job description and timeline.
  New requisitions are created with their JD (Job descriptions → New requisition).
*/

type Pivot = 'all' | RequisitionStatus;
type SortKey = 'title' | 'location' | 'recruiterName' | 'filled' | 'profiles' | 'inInterview' | 'offers' | 'days' | 'status';

/** Days the requisition has been open (to its end date once Closed). */
export const daysOpen = (r: Requisition) => Math.max(0, daysBetween(r.startDate, r.endDate ?? todayIso()));

/** Status with its icon, as in the prototype. */
export function ReqStatus({ status }: { status: string }) {
  const tone = status === 'Open' ? 'ok' : status === 'On hold' ? 'warn' : 'mu';
  return (
    <span className={`st ${tone}`}>
      <Icon name={status === 'Open' ? 'circle-check' : status === 'On hold' ? 'clock' : 'lock'} size={15} />
      {status}
    </span>
  );
}

export const clientLine = (r: Requisition) => (r.hireType === 'Client' && r.clientName ? r.clientName : 'Internal hire');

export default function RequisitionsPage() {
  const { user, loading: userLoading, error: userError } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const navigate = useNavigate();

  const [rows, setRows] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recruiters, setRecruiters] = useState<UserSummary[]>([]);
  const [recruiter, setRecruiter] = useState(''); // HR Manager: recruiter filter
  const [pivot, setPivot] = useState<Pivot>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ k: SortKey; d: 1 | -1 }>({ k: 'days', d: -1 });

  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState<Requisition | null>(null);
  const [timelineOf, setTimelineOf] = useState<Requisition | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows(await requisitionsService.list(recruiter ? Number(recruiter) : undefined));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [recruiter]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (isHr) usersService.recruiters().then(setRecruiters).catch(() => setRecruiters([]));
  }, [isHr]);

  const replaceRow = (updated: Requisition) =>
    setRows((r) => r.map((x) => (x.requisitionId === updated.requisitionId ? { ...x, ...updated } : x)));

  const onStatusChange = async (row: Requisition, status: RequisitionStatus) => {
    const warning = statusChangeWarning(row, status);
    if (warning && !window.confirm(warning)) return;
    setNotice(null);
    try {
      replaceRow(await requisitionsService.updateStatus(row.requisitionId, status));
      setNotice({ kind: 'success', text: `${row.reqCode} is now ${status}.` });
    } catch (err) {
      setNotice({ kind: 'error', text: `${row.reqCode}: ${errorMessage(err)}` });
    }
  };

  const searched = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n
      ? rows.filter((r) => `${r.reqCode} ${r.title} ${r.clientName ?? ''} ${r.recruiterName} ${r.location} ${hireTypeText(r.hireType)}`.toLowerCase().includes(n))
      : rows;
  }, [rows, q]);
  const count = (p: Pivot) => (p === 'all' ? rows.length : rows.filter((r) => r.status === p).length);
  const shown = useMemo(() => {
    const list = pivot === 'all' ? searched : searched.filter((r) => r.status === pivot);
    const val = (r: Requisition): string | number =>
      sort.k === 'days' ? daysOpen(r) : sort.k === 'filled' ? (r.filled ?? 0) / r.openings : ((r[sort.k] as string | number | undefined) ?? 0);
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)) * sort.d;
    });
  }, [searched, pivot, sort]);

  const th = (k: SortKey, label: string, cls = '') => (
    <th className={`s ${cls}`} aria-sort={sort.k === k ? (sort.d > 0 ? 'ascending' : 'descending') : undefined} onClick={() => setSort((s) => ({ k, d: s.k === k ? (s.d === 1 ? -1 : 1) : 1 }))}>
      <span className="h">
        {label}
        {sort.k === k && <span className="mu">{sort.d > 0 ? '↑' : '↓'}</span>}
      </span>
    </th>
  );

  const rowActions = (r: Requisition): MenuAction[] => [
    { label: 'Open requisition', icon: 'eye', onSelect: () => navigate(`/requisitions/${r.requisitionId}`) },
    { label: 'Profiles', icon: 'users', onSelect: () => navigate(`/requisitions/${r.requisitionId}?tab=profiles`) },
    r.status === 'Closed'
      ? { label: 'Add candidate', icon: 'user-plus', disabledReason: 'This requisition is closed' }
      : { label: 'Add candidate', icon: 'user-plus', onSelect: () => navigate(`/requisitions/${r.requisitionId}?tab=profiles&add=1`) },
    r.status === 'Closed'
      ? { label: 'Edit', icon: 'pencil', disabledReason: 'Reopen the requisition to edit it' }
      : { label: 'Edit', icon: 'pencil', onSelect: () => setEditing(r) },
    { label: 'Activity', icon: 'history', onSelect: () => setTimelineOf(r) },
    ...REQUISITION_STATUSES.filter((s) => s !== r.status).map(
      (s): MenuAction => ({ label: s === 'Open' ? (r.status === 'Closed' ? 'Reopen' : 'Mark open') : s === 'On hold' ? 'Put on hold' : 'Close requisition', icon: s === 'Closed' ? 'lock' : s === 'On hold' ? 'clock' : 'refresh', onSelect: () => void onStatusChange(r, s) }),
    ),
  ];

  if (userLoading) return <Loading />;
  if (!user) return <Banner kind="error">{userError ?? 'Please sign in.'}</Banner>;

  const pivots: [Pivot, string][] = [['all', 'All'], ['Open', 'Open'], ['On hold', 'On hold'], ['Closed', 'Closed']];
  const cols = isHr ? 11 : 10;

  return (
    <div className="page">
      <FreezeTop>
        <PageHeader
          title={isHr ? 'Requisitions' : 'My requisitions'}
          crumbs={[{ label: 'Recruiting' }, { label: 'Requisitions' }]}
          tabs={
            <div className="pivots" role="tablist">
              {pivots.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={pivot === k} className={`pv${pivot === k ? ' on' : ''}`} onClick={() => setPivot(k)}>
                  {l}
                  <span className="ct num">{count(k)}</span>
                </button>
              ))}
            </div>
          }
        />
        <div className="cbar">
          <button type="button" className="cb pri" onClick={() => navigate('/job-descriptions?new=1')}>
            <Icon name="plus" size={16} />
            New requisition
          </button>
          <PlannedButton icon="upload">Import</PlannedButton>
          <div className="vsep" />
          <PlannedButton icon="download">Export</PlannedButton>
          <div className="sp" />
          {isHr && (
            <select className="fsel" aria-label="Recruiter" value={recruiter} onChange={(e) => setRecruiter(e.target.value)}>
              <option value="">All recruiters</option>
              {recruiters.map((r) => (
                <option key={r.userId} value={r.userId}>
                  {r.fullName}
                </option>
              ))}
            </select>
          )}
          <label className="fbox">
            <Icon name="search" size={15} />
            <input placeholder="Filter by keyword" aria-label="Filter by keyword" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </FreezeTop>

      <div className="ivpad">
        {notice && (
          <Banner kind={notice.kind} onClose={() => setNotice(null)}>
            {notice.text}
          </Banner>
        )}
        {loadError && (
          <Banner kind="error">
            {loadError}{' '}
            <button type="button" className="link" onClick={() => void load()}>
              Try again
            </button>
          </Banner>
        )}
        {loading ? (
          <Loading text="Loading requisitions…" />
        ) : (
          <section className="sec">
            <table className="dg reqtable">
              <thead>
                <tr>
                  {th('title', 'Requisition')}
                  {th('location', 'Location')}
                  {isHr && th('recruiterName', 'Recruiter')}
                  {th('filled', 'Filled')}
                  {th('profiles', 'Profiles', 'rt')}
                  {th('inInterview', 'In interview', 'rt')}
                  {th('offers', 'Offers', 'rt')}
                  {th('days', 'Days open', 'rt')}
                  <th>JD</th>
                  {th('status', 'Status')}
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const days = daysOpen(r);
                  const filled = r.filled ?? 0;
                  return (
                    <tr key={r.requisitionId} className="r">
                      <td>
                        <Link className="link" style={{ fontWeight: 600 }} to={`/requisitions/${r.requisitionId}`}>
                          {r.title}
                        </Link>
                        <div className="sub num">
                          {r.reqCode} · {clientLine(r)}
                        </div>
                      </td>
                      <td>{r.location}</td>
                      {isHr && (
                        <td>
                          <span className="person">
                            <Avatar name={r.recruiterName} size="xs" />
                            {r.recruiterName}
                          </span>
                        </td>
                      )}
                      <td>
                        <div className="fill">
                          <span className="num">
                            {filled} of {r.openings}
                          </span>
                          <span className="b">
                            <i style={{ width: `${Math.min(100, (filled / r.openings) * 100)}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="rt num">{r.profiles ?? 0}</td>
                      <td className="rt num">{r.inInterview ?? 0}</td>
                      <td className="rt num">{r.offers ?? 0}</td>
                      <td className={`rt num${days > 28 && r.status === 'Open' ? ' days-warn' : ''}`}>{days}</td>
                      <td>
                        {r.hasJd ? (
                          <span className="st ok">
                            <Icon name="circle-check" size={15} />
                            Added
                          </span>
                        ) : (
                          <Link className="st warn" to={`/job-descriptions?req=${r.requisitionId}`}>
                            <Icon name="alert" size={15} />
                            Missing
                          </Link>
                        )}
                      </td>
                      <td>
                        <ReqStatus status={r.status} />
                      </td>
                      <td className="rowacts" style={{ width: 44 }}>
                        <ActionMenu actions={rowActions(r)} />
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && (
                  <tr>
                    <td colSpan={cols}>
                      <div className="empty">
                        <b>{rows.length ? 'No requisitions match' : 'No requisitions yet'}</b>
                        {rows.length ? 'Try another tab or keyword.' : 'Create one with New requisition.'}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="gfoot">
              <span className="num">
                {shown.length} requisition{shown.length === 1 ? '' : 's'}
                {/* On All, also show how many are active (Open + On hold): the number next to Requisitions in the menu. */}
                {pivot === 'all' && shown.some((r) => r.status === 'Closed') && ` · ${shown.filter((r) => r.status !== 'Closed').length} active`}
              </span>
              <span className="sp" />
              <span>{isHr ? (recruiter ? 'Showing one recruiter' : 'Showing all recruiters') : 'Showing requisitions assigned to you'}</span>
            </div>
          </section>
        )}
      </div>

      {editing && (
        <EditRequisitionPanel
          requisition={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            replaceRow(saved);
            setEditing(null);
            setNotice({ kind: 'success', text: `${saved.reqCode} updated.` });
          }}
        />
      )}
      {timelineOf && <TimelinePanel requisition={timelineOf} onClose={() => setTimelineOf(null)} />}
    </div>
  );
}
