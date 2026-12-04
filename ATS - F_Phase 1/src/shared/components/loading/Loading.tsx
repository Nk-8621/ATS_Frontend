export function Loading({ text = 'Loading…' }: { text?: string }) {
  return <p className="mu" aria-live="polite">{text}</p>;
}
