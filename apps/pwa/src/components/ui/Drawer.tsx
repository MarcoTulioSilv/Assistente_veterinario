'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

const TITLE_ID = 'drawer-title';

export function Drawer({ open, onClose, title, children, className }: DrawerProps): React.ReactElement | null {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    // Guarda quem tinha foco antes de abrir, pra devolver ao fechar, e move
    // o foco pro painel (tabIndex={-1}: focável via JS, fora da ordem de tab).
    previousActiveElement.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    document.body.classList.add('overflow-hidden');

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('overflow-hidden');
      previousActiveElement.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? TITLE_ID : undefined}
        tabIndex={-1}
        className={cn(
          'w-full max-w-lg bg-surface rounded-t-lg shadow-modal border-t border-border',
          'pb-[env(safe-area-inset-bottom)]',
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-2" />
        {title && (
          <div className="px-4 pb-2 flex items-center justify-between">
            <h2 id={TITLE_ID} className="text-base font-medium text-text-primary">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-text-muted hover:text-text-primary transition-colors"
            >
              <span aria-hidden="true">&times;</span>
            </button>
          </div>
        )}
        <div className="px-4 pb-4">{children}</div>
      </div>
    </div>
  );
}
