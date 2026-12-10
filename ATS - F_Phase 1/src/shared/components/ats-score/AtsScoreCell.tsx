import type { AtsScore } from '../../models/common';
import { formatDate } from '../../helpers/dates';

/** Score band: 75+ strong match, 50–74 partial, under 50 weak. */
export function atsBand(score: number): 'good' | 'mid' | 'low' {
  return score >= 75 ? 'good' : score >= 50 ? 'mid' : 'low';
}

const SHOWN_SKILLS = 3;

/**
 * ATS score of one candidate in Requisitions → Profiles.
 * States: never scored (Generate) · Pending/Processing (Scoring…) · Done (score + matched skills, Re-generate)
 * · Failed (reason, Retry) · outdated (resume or JD changed since the score).
 */
export function AtsScoreCell({
  ats,
  hasResume,
  busy,
  enabled = true,
  onGenerate,
}: {
  ats: AtsScore | null | undefined;
  hasResume: boolean;
  busy: boolean;
  /** false = Generate / Re-generate / Retry are shown but disabled (scoring app not live yet). */
  enabled?: boolean;
  onGenerate: (regenerate: boolean) => void;
}) {
  const running = ats?.status === 'Pending' || ats?.status === 'Processing';
  const scored = ats?.score != null;

  return (
    <div className="ats-cell">
      {scored && (
        <div className="ats-line">
          <span className={`ats-score ats-${atsBand(ats!.score!)}`} title={ats!.scoredOn ? `Scored on ${formatDate(ats!.scoredOn)}` : undefined}>
            {Math.round(ats!.score!)}%
          </span>
          {ats!.isOutdated && (
            <span className="ats-flag" title="The resume or the JD changed after this score was made.">
              outdated
            </span>
          )}
        </div>
      )}
      {scored && ats!.matchedSkills.length > 0 && (
        <div className="ats-skills" title={`Matched: ${ats!.matchedSkills.join(', ')}`}>
          {ats!.matchedSkills.slice(0, SHOWN_SKILLS).join(', ')}
          {ats!.matchedSkills.length > SHOWN_SKILLS && ` +${ats!.matchedSkills.length - SHOWN_SKILLS}`}
        </div>
      )}

      {running && <span className="ats-running">{scored ? 'Re-scoring…' : 'Scoring…'}</span>}
      {ats?.status === 'Failed' && (
        <span className="er ats-small" title={ats.failReason ?? undefined}>
          Failed{ats.failReason ? `: ${ats.failReason}` : ''}
        </span>
      )}

      {!running &&
        (hasResume ? (
          <button
            type="button"
            className={scored ? 'link ats-small' : 'btn o ats-btn'}
            disabled={busy || !enabled}
            title={enabled ? undefined : 'ATS scoring is switched on once the Data Science scoring app is ready'}
            onClick={() => onGenerate(scored)}
          >
            {ats?.status === 'Failed' ? 'Retry' : scored ? 'Re-generate' : 'Generate'}
          </button>
        ) : (
          !scored && <span className="mu ats-small">Upload a resume first</span>
        ))}
    </div>
  );
}
