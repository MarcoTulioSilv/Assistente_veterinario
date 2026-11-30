'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

const TITLE_ID = 'modal-title';

export function Modal({ open, onClose, title, children, className }: ModalProps): React.ReactElement | null {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? TITLE_ID : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full max-w-lg bg-surface rounded-lg shadow-modal border border-border p-6',
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between mb-4">
            <h2 id={TITLE_ID} className="text-lg font-medium text-text-primary">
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
        {children}
      </div>
    </div>
  );
}
