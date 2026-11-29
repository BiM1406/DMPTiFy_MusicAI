'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './panels.css';

interface PanelDialogProps {
  material: 'auth' | 'jam';
  labelledBy: string;
  onDismiss: () => void;
  children: ReactNode;
}

/** The browser owns modal stacking, background inertness and keyboard focus. */
export function PanelDialog({ material, labelledBy, onDismiss, children }: PanelDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-panel-initial-focus]')?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className="panel-dialog"
      data-glass={material}
      onCancel={event => { event.preventDefault(); onDismiss(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
