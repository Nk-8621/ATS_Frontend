import { noticeLabel } from '../../shared/helpers/notice';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ActionMenu } from '../../shared/components/action-menu/ActionMenu';
import { PlannedChip } from '../../shared/components/planned/Planned';
import type { IconName } from '../../shared/components/icon/Icon';
import type { JobDescription, Requisition } from '../../shared/models/common';
import { jobDescriptionsService } from '../../shared/services/api/job-descriptions.service';
import { requisitionsService } from '../../shared/services/api/requisitions.service';
import { Avatar } from '../../shared/components/avatar/Avatar';
import { Banner } from '../../shared/components/banner/Banner';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/ConfirmDialog';
import { Icon } from '../../shared/components/icon/Icon';
import { Loading } from '../../shared/components/loading/Loading';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import { PlannedButton } from '../../shared/components/planned/Planned';
import { useToast } from '../../shared/components/toast/Toast';
import { formatDate } from '../../shared/helpers/dates';
import type { CandidateListItem } from '../../shared/models/insights';
import { insightsService } from '../../shared/services/api/insights.service';
import { pipelineService } from '../../shared/services/api/pipeline.service';
import { useCurrentUser } from '../../shared/services/common/CurrentUserContext';
import { errorText } from '../interviews/interviewUi';

/*
  Offers & onboarding: Selected → Offered → Joined. Offer letters and approvals are planned for a later phase.
  KEKA: no integration in Phase 1. The recruiter enters the joiner in KEKA and records it here ("Entered in KEKA").
*/

type Pending = { kind: 'stage'; c: CandidateListItem; stageId: number; name: string } | { kind: 'keka'; c: CandidateListItem };

const LANES: { stageId: number; title: string; hint: string; icon: IconName }[] = [
  { stageId: 7, title: 'Offer to release', hint: 'Release the offer outside the ATS, then mark it offered.', icon: 'file-signature' },
  { stageId: 8, title: 'Waiting for joining', hint: 'Confirm the joining date with the candidate.', icon: 'clock' },
  { stageId: 9, title: 'Joined · onboarding', hint: 'Enter the joiner in KEKA to start onboarding.', icon: 'user-check' },
];
const lpa = (v: number | null) => (v === null ? '–' : `₹${v} LPA`);

export default function OffersPage() {
  const { user } = useCurrentUser();
  const isHr = user?.role === 'HR Manager';
  const toast = useToast();
  const [items, setItems] = useState<CandidateListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [jds, setJds] = useState<Record<number, JobDescription | null>>({});
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems((await insightsService.candidates()).filter((c) => c.stageId !== null && c.stageId >= 7 && c.stageId <= 9));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (user) requisitionsService.list().then(setReqs).catch(() => setReqs([]));
  }, [user, items]);
  // JD budget shown on each card (one call per requisition on the page)
  useEffect(() => {
    const ids = [...new Set(items.map((c) => c.requisitionId))].filter((id) => !(id in jds));
    ids.forEach((id) =>
      jobDescriptionsService
        .get(id)
        .then((j) => setJds((m) => ({ ...m, [id]: j })))
        .catch(() => setJds((m) => ({ ...m, [id]: null }))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === 'stage') {
        await pipelineService.updateStage([pending.c.applicationId], pending.stageId);
        toast(`${pending.c.fullName} moved to ${pending.name}`);
      } else {
        await insightsService.markKekaPushed(pending.c.applicationId);
        toast(`${pending.c.fullName} recorded as entered in KEKA`);
      }
      setPending(null);
      await load();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const waitingKeka = items.filter((c) => c.stageId === 9 && !c.kekaPushedOn).length;
  const openReqs = reqs.filter((r) => r.status === 'Open');
  const stillOpen = openReqs.reduce((n, r) => n + Math.max(0, r.openings - (r.filled ?? 0)), 0);
  const tiles: [string, number, string, boolean?][] = [
    ['Offers to release', items.filter((c) => c.stageId === 7).length, 'selected candidates'],
    ['Waiting for joining', items.filter((c) => c.stageId === 8).length, 'offers out'],
    ['Joined', items.filter((c) => c.stageId === 9).length, 'on your requisitions'],
    ['Pending KEKA entry', waitingKeka, waitingKeka ? 'needs action' : 'all entered', waitingKeka > 0],
    ['Positions still open', stillOpen, `in ${openReqs.length} open requisition${openReqs.length === 1 ? '' : 's'}`],
  ];

  return (
    <div className="page">
      <PageHeader
        title="Offers & onboarding"
        crumbs={[{ label: 'Hiring' }, { label: 'Offers & onboarding' }]}
        subtitle={isHr ? 'All recruiters' : 'Your candidates'}
        actions={
          <PlannedButton icon="file-signature" variant="btn">
            Generate offer letter
          </PlannedButton>
        }
      />
      <div className="ivpad">
        {error && <Banner kind="error">{error}</Banner>}
        {loading ? (
          <Loading />
        ) : (
          <>
            <div className="sstrip">
              {tiles.map(([l, n, sub, warn]) => (
                <div key={l}>
                  <small>{l}</small>
                  <b className={`num${warn ? ' warnv' : ''}`}>{n}</b>
                  <span className="sub">{sub}</span>
                </div>
              ))}
            </div>
            <div className="tri">
              {LANES.map((lane) => {
                const list = items.filter((c) => c.stageId === lane.stageId);
                return (
                  <section key={lane.stageId} className="sec lane">
                    <div className="lane-h">
                      <Icon name={lane.icon} size={16} />
                      <b>{lane.title}</b>
                      <span className="sp" />
                      <span className="num mu">{list.length}</span>
                    </div>
                    <div className="mu mini lane-hint">{lane.hint}</div>
                    <div className="lane-b">
                      {list.map((c) => {
                        const jump = c.ctcLpa && c.expectedCtcLpa ? Math.round(((c.expectedCtcLpa - c.ctcLpa) / c.ctcLpa) * 100) : null;
                        const budget = jds[c.requisitionId]?.budgetRange;
                        return (
                          <div key={c.applicationId} className="ocard">
                            <div className="oc-top">
                              <Avatar name={c.fullName} />
                              <div style={{ minWidth: 0 }}>
                                <Link className="link" style={{ fontWeight: 600 }} to={`/candidates/${c.applicationId}`}>
                                  {c.fullName}
                                </Link>
                                <div className="sub ell">
                                  {c.title} · {c.reqCode}
                                  {isHr ? ` · ${c.recruiterName}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="oc-facts">
                              <div>
                                <small>Current CTC</small>
                                <b className="num">{lpa(c.ctcLpa)}</b>
                              </div>
                              <div>
                                <small>Expected CTC</small>
                                <b className="num">
                                  {lpa(c.expectedCtcLpa)}
                                  {jump !== null && <span className={jump > 30 ? 'jump hi' : 'jump'}> {jump >= 0 ? '+' : ''}{jump}%</span>}
                                </b>
                              </div>
                              <div>
                                <small>Notice period</small>
                                <b>{noticeLabel(c.noticePeriod, c.lastWorkingDay) ?? '–'}</b>
                              </div>
                              <div>
                                <small>JD budget</small>
                                <b>{budget ?? '–'}</b>
                              </div>
                            </div>
                            <div className="oc-f">
                              {lane.stageId === 7 && (
                                <button type="button" className="btn sm" onClick={() => setPending({ kind: 'stage', c, stageId: 8, name: 'Offered' })}>
                                  <Icon name="file-signature" size={14} />
                                  Mark offer released
                                </button>
                              )}
                              {lane.stageId === 8 && (
                                <button type="button" className="btn sm" onClick={() => setPending({ kind: 'stage', c, stageId: 9, name: 'Joined' })}>
                                  <Icon name="user-check" size={14} />
                                  Mark joined
                                </button>
                              )}
                              {lane.stageId === 9 &&
                                (c.kekaPushedOn ? (
                                  <span className="st ok">
                                    <Icon name="circle-check" size={15} />
                                    In KEKA since {formatDate(c.kekaPushedOn.slice(0, 10))}
                                  </span>
                                ) : (
                                  <button type="button" className="btn sm" onClick={() => setPending({ kind: 'keka', c })}>
                                    <Icon name="send" size={14} />
                                    Entered in KEKA
                                  </button>
                                ))}
                              <span className="sp" />
                              <ActionMenu
                                actions={[
                                  { label: 'Open candidate', icon: 'eye', onSelect: () => navigate(`/candidates/${c.applicationId}`) },
                                  ...(lane.stageId === 8 && !c.kekaPushedOn ? [{ label: 'Entered in KEKA', icon: 'send' as IconName, onSelect: () => setPending({ kind: 'keka', c }) }] : []),
                                  ...(lane.stageId < 9
                                    ? [{ label: lane.stageId === 7 ? 'Reject' : 'Offer declined', icon: 'user-x' as IconName, danger: true, separator: true, onSelect: () => setPending({ kind: 'stage', c, stageId: 10, name: 'Rejected' }) }]
                                    : []),
                                ]}
                              />
                            </div>
                          </div>
                        );
                      })}
                      {!list.length && <div className="bempty">No candidates at this step.</div>}
                    </div>
                  </section>
                );
              })}
            </div>
            <section className="sec planned-sec">
              <div className="sec-h">
                <h3>Offer approvals, letters &amp; e-sign</h3>
                <PlannedChip />
              </div>
              <div className="sec-b mu">
                Offer letter templates, HR approval of the offer and e-signing come in a later phase. In Phase 1 an offer is tracked by the Selected → Offered → Joined
                stages, and KEKA entry is recorded by hand.
              </div>
            </section>
          </>
        )}
      </div>
      {pending && (
        <ConfirmDialog
          title={pending.kind === 'keka' ? `Record ${pending.c.fullName} as entered in KEKA?` : `Move ${pending.c.fullName} to ${pending.name}?`}
          confirmText={pending.kind === 'keka' ? 'Record' : `Move to ${pending.name}`}
          danger={pending.kind === 'stage' && pending.stageId === 10}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => void confirm()}
        >
          {pending.kind === 'keka'
            ? 'Do this after you have entered the candidate in KEKA yourself. Nothing is sent to KEKA from here in Phase 1.'
            : `${pending.c.fullName} is now at ${pending.c.stageName}. The change is recorded in the status history.`}
        </ConfirmDialog>
      )}
    </div>
  );
}
