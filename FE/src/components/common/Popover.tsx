'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './popover.css';

interface PopoverProps {
  label: string;
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  panelClassName?: string;
  side?: 'above' | 'below';
  disabled?: boolean;
  pressed?: boolean;
}

/** Place a disclosure in its trigger's document, including a Document PiP window. */
export function Popover({ label, trigger, children, className, panelClassName = '', side = 'below', disabled, pressed }: PopoverProps) {
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    const button = anchor.current;
    const element = panel.current;
    const win = button?.ownerDocument.defaultView;
    if (!open || !element || !button || !win) return;
    element.showPopover?.();
    const position = () => {
      if (!button.getClientRects().length) { close(); return; }
      const rect = button.getBoundingClientRect();
      const gap = 6;
      const margin = 8;
      const below = win.innerHeight - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      element.style.maxHeight = `${Math.max(0, Math.max(above, below))}px`;
      const height = element.offsetHeight;
      const placeAbove = side === 'above' ? above >= height || above > below : below < height && above > below;
      element.style.top = `${placeAbove ? Math.max(margin, rect.top - height - gap) : rect.bottom + gap}px`;
      element.style.left = `${Math.max(margin, Math.min(rect.right - element.offsetWidth, win.innerWidth - element.offsetWidth - margin))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(element);
    observer.observe(button);
    win.addEventListener('resize', position);
    win.addEventListener('scroll', position, true);
    return () => {
      observer.disconnect();
      win.removeEventListener('resize', position);
      win.removeEventListener('scroll', position, true);
    };
  }, [close, open, side]);

  useLayoutEffect(() => {
    const element = panel.current;
    const button = anchor.current;
    if (!open || !element) return;
    return () => {
      if (element.contains(element.ownerDocument.activeElement)) button?.focus({ preventScroll: true });
      if (element.hidePopover && element.matches(':popover-open')) element.hidePopover();
    };
  }, [open]);

  useEffect(() => {
    const element = panel.current;
    if (!open || !element) return;
    const doc = element.ownerDocument;
    const outside = (event: Event) => {
      if (!event.composedPath().includes(element) && !event.composedPath().includes(anchor.current!)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !doc.querySelector('dialog:modal')) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    doc.addEventListener('pointerdown', outside);
    doc.addEventListener('focusin', outside);
    element.addEventListener('keydown', escape);
    return () => {
      doc.removeEventListener('pointerdown', outside);
      doc.removeEventListener('focusin', outside);
      element.removeEventListener('keydown', escape);
    };
  }, [open, close]);

  return <>
    <button type="button" ref={anchor} title={label} aria-label={label} disabled={disabled} className={className}
      aria-controls={id} aria-expanded={open} aria-pressed={pressed}
      onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); close(); } }}
      onClick={() => { if (open) close(); else setOpen(true); }}>{trigger}</button>
    {open && <div ref={panel} id={id} popover="auto" role="group" aria-label={label} data-glass="dropdown"
      onToggle={event => { if (event.newState === 'closed') setOpen(false); }}
      className={`anchored-popover ${panelClassName}`}>{typeof children === 'function' ? children(close) : children}</div>}
  </>;
}
