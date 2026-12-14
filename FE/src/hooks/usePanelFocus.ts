'use client';

import { useEffect, useEffectEvent, type RefObject } from 'react';

const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex]:not([tabindex="-1"])';
interface FocusScope { panel: HTMLElement; roots: HTMLElement[] }
const scopes: FocusScope[] = [];
const obscured = new Map<HTMLElement, boolean>();

function updateInertRegions() {
  for (const [element, previous] of obscured) element.inert = previous;
  obscured.clear();
  const scope = scopes.at(-1);
  const shell = scope?.panel.closest('#music-app');
  if (!scope || !shell) return;

  function visit(container: Element) {
    for (const child of container.children) {
      if (!(child instanceof HTMLElement) || scope!.roots.includes(child) ||
          child.matches('[data-panel-backdrop], .overlay-root, dialog')) continue;
      if (scope!.roots.some(region => child.contains(region))) visit(child);
      else {
        obscured.set(child, child.inert);
        child.inert = true;
      }
    }
  }
  visit(shell);
}

/** Confine a listening drawer while keeping its playback controls reachable. */
export function usePanelFocus(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  allowPlayer = false,
  onEscape?: () => void,
) {
  const dismiss = useEffectEvent(() => onEscape?.());
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const doc = panel.ownerDocument;
    const trigger = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
    const player = allowPlayer && doc.querySelector<HTMLElement>('[data-player]');
    const scope = { panel, roots: player ? [panel, player] : [panel] };
    scopes.push(scope);
    updateInertRegions();

    const controls = () => scope.roots.flatMap(root => Array.from(root.querySelectorAll<HTMLElement>(focusable)))
      .filter(element => !element.closest('[inert]') && element.getClientRects().length > 0);
    const first = panel.querySelector<HTMLElement>('[data-panel-initial-focus]') ?? controls()[0] ?? panel;
    first.focus({ preventScroll: true });

    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || scopes.at(-1) !== scope || doc.querySelector('dialog:modal, :popover-open')) return;
      if (event.key === 'Escape') { dismiss(); return; }
      if (event.key !== 'Tab') return;
      const items = controls();
      const index = items.indexOf(doc.activeElement as HTMLElement);
      if (!items.length || (event.shiftKey ? index <= 0 : index === -1 || index === items.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) ?? panel : items[0] ?? panel).focus();
      }
    };
    doc.addEventListener('keydown', handleKey);
    return () => {
      doc.removeEventListener('keydown', handleKey);
      const wasTop = scopes.at(-1) === scope;
      scopes.splice(scopes.indexOf(scope), 1);
      updateInertRegions();
      if (wasTop && trigger?.isConnected && !trigger.closest('[inert]') && trigger.getClientRects().length) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [ref, open, allowPlayer]);
}
