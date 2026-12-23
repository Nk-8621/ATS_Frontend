import { useEffect, useState } from 'react';
import type { MenuAction } from '../../shared/components/action-menu/ActionMenu';
import { useToast } from '../../shared/components/toast/Toast';
import type { InterviewDetail, InterviewListItem } from '../../shared/models/interviews';
import { interviewsService } from '../../shared/services/api/interviews.service';
import { CancelInterviewDialog, InterviewStatusDialog, RescheduleForm, ScorecardForm } from './InterviewForms';
import ScheduleWizard, { type WizardPreset } from './ScheduleWizard';
import { canMarkHeld, detailsText, endOf, errorText, ivState, needsStatus, parseLocal, whenLabel } from './interviewUi';

/* One place that opens the interview forms (schedule, edit, reschedule, cancel / no-show, scorecard). */

export type IvAction =
  | { kind: 'schedule'; preset?: WizardPreset }
  | { kind: 'edit'; interviewId: number }
  | { kind: 'reschedule'; v: InterviewListItem }
  | { kind: 'cancel'; v: InterviewListItem; noShow: boolean }
  | { kind: 'feedback'; interviewId: number; interviewerId?: number }
  /** Record what happened after the interview time: held, rescheduled, cancelled or no-show. */
  | { kind: 'status'; v: InterviewListItem };

export function InterviewActionHost({
  action,
  onClose,
  onDone,
}: {
  action: IvAction | null;
  onClose: () => void;
  /** Called with the saved interview after any change. */
  onDone: (detail: InterviewDetail) => void;
}) {
  const toast = useToast();
  const [detail, setDetail] = useState<InterviewDetail | null>(null);
  /** Set after "Interview held", "Rescheduled", "Cancelled" or "No-show" is chosen in the status dialog. */
  const [next, setNext] = useState<IvAction | null>(null);
  useEffect(() => setNext(null), [action]);
  const needsDetail = action?.kind === 'edit' || action?.kind === 'feedback';
  const id = action?.kind === 'edit' || action?.kind === 'feedback' ? action.interviewId : null;

  useEffect(() => {
    setDetail(null);
    if (!needsDetail || id === null) return;
    interviewsService
      .get(id)
      .then(setDetail)
      .catch((e) => {
        toast(errorText(e), 'error');
        onClose();
      });
  }, [needsDetail, id]);

  if (!action) return null;
  if (next) return <InterviewActionHost action={next} onClose={onClose} onDone={onDone} />;
  const statusDialog = (v: InterviewListItem) => (
    <InterviewStatusDialog
      v={v}
      onClose={onClose}
      onHeld={(d) => {
        toast(`${d.roundName} recorded as held · add the panel feedback`);
        onDone(d);
        setNext({ kind: 'feedback', interviewId: d.interviewId });
      }}
      onChoose={(c) => setNext(c === 'reschedule' ? { kind: 'reschedule', v } : { kind: 'cancel', v, noShow: c === 'noshow' })}
    />
  );
  const done = (d: InterviewDetail, text: string) => {
    toast(text);
    onDone(d);
    onClose();
  };

  switch (action.kind) {
    case 'schedule':
      return (
        <ScheduleWizard
          preset={action.preset}
          onClose={onClose}
          onSaved={(d) => done(d, `${d.roundName} scheduled for ${d.candidateName} · ${whenLabel(parseLocal(d.scheduledAt))}`)}
        />
      );
    case 'edit':
      return detail ? <ScheduleWizard edit={detail} onClose={onClose} onSaved={(d) => done(d, `${d.roundName} updated for ${d.candidateName}`)} /> : null;
    case 'reschedule':
      return <RescheduleForm v={action.v} onClose={onClose} onSaved={(d) => done(d, `${d.roundName} moved to ${whenLabel(parseLocal(d.scheduledAt))}`)} />;
    case 'cancel':
      return (
        <CancelInterviewDialog
          v={action.v}
          noShow={action.noShow}
          onClose={onClose}
          onSaved={(d) => done(d, `${d.roundName} ${action.noShow ? 'marked as no-show' : 'cancelled'} for ${d.candidateName}`)}
        />
      );
    case 'status':
      return statusDialog(action.v);
    case 'feedback':
      // Feedback only after the interview is recorded as held: a scheduled interview asks for its status first.
      if (detail && detail.status === 'Scheduled') return statusDialog(detail);
      return detail ? (
        <ScorecardForm
          detail={detail}
          interviewerId={action.interviewerId}
          onClose={onClose}
          onSaved={(d) =>
            done(
              d,
              d.status === 'Completed'
                ? `All scorecards in · panel recommends ${d.outcome}`
                : `Scorecard saved · ${d.panel.filter((p) => !p.submitted).length} more to come`,
            )
          }
        />
      ) : null;
  }
}

/** The ⋮ menu of an interview (list, calendar, details). */
export function interviewMenu(v: InterviewListItem, open: (a: IvAction) => void, view?: () => void, copied?: () => void): MenuAction[] {
  const s = ivState(v);
  const items: MenuAction[] = [];
  if (view) items.push({ label: 'View details', icon: 'eye', onSelect: view });
  if (s === 'cx' || s === 'ns') {
    items.push({ label: 'Schedule again', icon: 'calendar-plus', onSelect: () => open({ kind: 'schedule', preset: { applicationId: v.applicationId } }) });
    return items;
  }
  const ended = endOf(v) <= new Date();
  const noScorecard = v.panel.every((p) => !p.submitted);
  if (v.status === 'Scheduled' && (needsStatus(v) || canMarkHeld(v)))
    items.push({ label: 'Update interview status', icon: 'list-checks', onSelect: () => open({ kind: 'status', v }) });
  items.push(
    v.status === 'Held' || v.status === 'Completed'
      ? { label: 'Give feedback', icon: 'message-plus', onSelect: () => open({ kind: 'feedback', interviewId: v.interviewId }) }
      : { label: 'Give feedback', icon: 'message-plus', disabledReason: ended ? 'Record the interview status first' : 'Opens after the interview' },
  );
  if (s !== 'done') {
    items.push({ label: 'Edit interview', icon: 'pencil', onSelect: () => open({ kind: 'edit', interviewId: v.interviewId }) });
    if (noScorecard) items.push({ label: 'Reschedule', icon: 'calendar-clock', onSelect: () => open({ kind: 'reschedule', v }) });
  }
  items.push({
    label: 'Copy interview details',
    icon: 'copy',
    onSelect: () => {
      void navigator.clipboard?.writeText(detailsText(v)).catch(() => undefined);
      copied?.();
    },
  });
  items.push({ label: 'Send reminder', icon: 'bell', planned: true });
  if (s !== 'done' && noScorecard) {
    if (ended) items.push({ label: 'Mark as no-show', icon: 'user-x', separator: true, onSelect: () => open({ kind: 'cancel', v, noShow: true }) });
    items.push({ label: 'Cancel interview', icon: 'circle-x', danger: true, separator: !ended, onSelect: () => open({ kind: 'cancel', v, noShow: false }) });
  }
  return items;
}
