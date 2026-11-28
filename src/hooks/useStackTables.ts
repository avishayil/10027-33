/**
 * Mobile-first tables: every table inside `.table-scroll` becomes a stack of labelled cards on phones (CSS
 * `.stack-on-mobile`), so nothing hides off-screen to the left in RTL. Each data cell gets its column header as
 * `data-label` (kept in sync as rows change). Tables without a header row (key/value tables) stack naturally.
 */
import { useEffect, type RefObject } from 'react';

function label(root: HTMLElement) {
  for (const table of root.querySelectorAll<HTMLTableElement>('.table-scroll table')) {
    table.classList.add('stack-on-mobile');
    const head = table.tHead?.rows[table.tHead.rows.length - 1];
    if (!head) continue;
    const names: string[] = [];
    for (const th of head.cells) for (let i = 0; i < th.colSpan; i += 1) names.push(th.textContent?.trim() ?? '');
    for (const body of table.tBodies)
      for (const row of body.rows) {
        let col = 0;
        for (const cell of row.cells) {
          const name = names[col] ?? '';
          if (cell.tagName === 'TD' && name && cell.dataset.label !== name && !cell.hasAttribute('data-label-off')) cell.dataset.label = name;
          col += cell.colSpan;
        }
      }
  }
}

export function useStackTables(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let queued = false;
    const run = () => {
      queued = false;
      label(root);
    };
    run();
    const mo = new MutationObserver(() => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(run);
      }
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [ref]);
}
