import { useEffect, useRef, type ReactNode } from 'react';

/** Height of the dark suite bar at the top of every page. */
const SUITE_BAR_PX = 48;
/** Gap kept between the frozen part and the table box once the page is scrolled to the end. */
const GAP_PX = 8;
/** The table box never gets shorter than this, even on very small windows. */
const MIN_BOX_PX = 280;

/** The page's main data table: the first `.dg` table in a section directly under `.ivpad`. */
function mainTableBox(page: HTMLElement): HTMLElement | null {
  const table = page.querySelector<HTMLElement>(':scope > .ivpad > .sec > table.dg, :scope > .ivpad > .sec > * > table.dg');
  return table?.parentElement ?? null;
}

/**
 * Keeps a page's header and toolbar fixed under the suite bar while the data below scrolls.
 * The page's main table is fitted to the window: it scrolls inside its own box, so its column
 * headings stay visible and wide tables still scroll sideways.
 */
export function FreezeTop({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!el || !page) return;
    let box: HTMLElement | null = null;
    let frame = 0;

    const fit = () => {
      frame = 0;
      const frozenBottom = SUITE_BAR_PX + el.offsetHeight;
      page.style.setProperty('--freeze-top', `${frozenBottom}px`);
      const next = mainTableBox(page);
      if (box && box !== next) box.style.maxHeight = '';
      box = next;
      if (!box) return;
      // Space the page keeps below the box (padding, footers): the box must leave room for it.
      const doc = document.documentElement;
      const boxBottom = box.getBoundingClientRect().bottom + window.scrollY;
      const below = Math.max(0, doc.scrollHeight - boxBottom);
      const max = Math.max(MIN_BOX_PX, window.innerHeight - frozenBottom - GAP_PX - below);
      const value = `${Math.floor(max)}px`;
      if (box.style.maxHeight !== value) box.style.maxHeight = value;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };

    fit();
    window.addEventListener('resize', schedule);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    ro?.observe(el);
    ro?.observe(page);
    // Tables appear and change when data loads or a tab changes.
    const mo = new MutationObserver(schedule);
    mo.observe(page, { childList: true, subtree: true });
    return () => {
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (box) box.style.maxHeight = '';
      page.style.removeProperty('--freeze-top');
    };
  }, []);

  return (
    <div className="freeze" ref={ref}>
      {children}
    </div>
  );
}
