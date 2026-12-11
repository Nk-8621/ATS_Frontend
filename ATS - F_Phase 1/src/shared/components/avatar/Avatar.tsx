const COLOURS = ['#0F6CBD', '#0B7A75', '#8E562E', '#5B3FC4', '#2B6A9F', '#7A5B12', '#A1366A', '#3F7337'];

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** Round initials badge; the colour is fixed per name so a person keeps one colour everywhere. */
export function Avatar({ name, size = 'sm' }: { name: string; size?: 'xs' | 'sm' | 'md' }) {
  const colour = COLOURS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLOURS.length];
  return (
    <span className={`av av-${size}`} style={{ background: colour }} title={name} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
