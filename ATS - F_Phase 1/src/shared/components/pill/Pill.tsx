import type { ReactNode } from 'react';

export type PillTone = 'gray' | 'info' | 'ok' | 'warn' | 'err' | 'vio' | 'teal';

/** Rounded status label (stage, call status, interview status). */
export function Pill({ tone = 'gray', children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`pill p-${tone}`}>{children}</span>;
}
