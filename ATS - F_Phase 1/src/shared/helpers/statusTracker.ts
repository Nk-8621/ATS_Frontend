import type { StatusTrackerRow } from '../models/common';

/* Rules from the management prototype (Status tracker). */

/** Interview and offer stages in order; Selected, Offered and Joined count as later steps. */
const PIPELINE_STEPS = ['Schedule Interview', 'Interview Schedule', 'Interview Scheduled', 'Round 1', 'Round 2', 'HR Round', 'Selected', 'Offered', 'Joined'];
/** Client stages count as the step they pair with. */
const PAIR_OF: Record<string, string> = { 'Client Submitted': 'Interview Schedule', 'Client Round 1': 'Round 1', 'Client Round 2': 'Round 2' };

/** One-line overall status, e.g. "Calling: Call back", "Interview: Round 2", "Onboarded". */
export function overallStatus(r: StatusTrackerRow): string {
  if (r.screeningStatus === 'Rejected' || r.stageName === 'Rejected') return 'Rejected';
  if (r.stageName === 'Joined') return 'Onboarded';
  if (r.stageName === 'Offered') return 'Offered';
  if (r.stageName === 'Selected') return 'Selected';
  if (r.screeningStatus === 'Shortlisted') {
    return !r.stageName || r.stageName === 'Shortlisted' ? 'Shortlisted' : `Interview: ${r.stageName}`;
  }
  return r.callStatus === 'Not called' ? 'To call' : `Calling: ${r.callStatus}`;
}

export interface TrackerCounts {
  screened: number;
  called: number;
  scheduled: number;
  selected: number;
  offered: number;
  onboarded: number;
}

/** How many candidates reached each step (a candidate who joined also counts as selected and offered). */
export function trackerCounts(rows: StatusTrackerRow[]): TrackerCounts {
  const step = (r: StatusTrackerRow) => {
    const name = r.stageName ?? '';
    return r.screeningStatus === 'Shortlisted' ? PIPELINE_STEPS.indexOf(PAIR_OF[name] ?? name) : -1;
  };
  return {
    screened: rows.filter((r) => r.screeningStatus !== 'Pending').length,
    called: rows.filter((r) => r.callStatus !== 'Not called').length,
    scheduled: rows.filter((r) => step(r) >= 0).length,
    // PIPELINE_STEPS indexes: Selected 6, Offered 7, Joined 8 (HR Round, at 5, is not yet selected)
    selected: rows.filter((r) => step(r) >= 6).length,
    offered: rows.filter((r) => step(r) >= 7).length,
    onboarded: rows.filter((r) => step(r) >= 8).length,
  };
}
