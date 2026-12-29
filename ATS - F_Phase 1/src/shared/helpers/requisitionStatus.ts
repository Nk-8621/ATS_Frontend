import type { Requisition, RequisitionStatus } from '../models/common';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Text of the alert shown before a requisition is closed or put on hold (testing feedback, 29 Dec).
 * null = no alert needed (reopening). Counts come from the requisition (profiles, inInterview, offers).
 */
export function statusChangeWarning(req: Pick<Requisition, 'reqCode' | 'title' | 'profiles' | 'inInterview' | 'offers'>, to: RequisitionStatus): string | null {
  if (to !== 'Closed' && to !== 'On hold') return null;
  const inInterview = req.inInterview ?? 0;
  const offers = req.offers ?? 0;
  const profiles = req.profiles ?? 0;
  const action = to === 'Closed' ? 'Close' : 'Put on hold';
  const lines = [`${action} ${req.reqCode} · ${req.title}?`];
  const active: string[] = [];
  if (inInterview) active.push(`${plural(inInterview, 'candidate is', 'candidates are')} in interviews`);
  if (offers) active.push(`${plural(offers, 'candidate is', 'candidates are')} at Selected / Offered / Joined`);
  if (active.length) lines.push(`${active.join(' and ')}.`);
  else if (profiles) lines.push(`${plural(profiles, 'candidate is', 'candidates are')} on this requisition.`);
  lines.push(
    to === 'Closed'
      ? 'A closed requisition takes no new candidates and no new interviews. It can be reopened later.'
      : 'It stays visible; you can mark it open again at any time.',
  );
  return lines.join('\n\n');
}

/** Words a hire type can be searched by: "internal", "internal hire", "internal hiring", "client hiring"... */
export const hireTypeText = (hireType: string | null | undefined) =>
  !hireType ? '' : `${hireType} hire ${hireType} hiring${hireType === 'Internal' ? ' in-house' : ''}`;
