'use client';

import { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';

export interface SwitchProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> {
  label: React.ReactNode;
  className?: string;
}

/**
 * Interruptor liga/desliga acessível (review da #66, 2ª rodada, menor):
 * antes era um `<input type="checkbox">` estilizado como pílula, sem
 * `role="switch"` e só mudando de cor de fundo -- sem bolinha indicando a
 * posição, a diferença liga/desliga dependia só de perceber a cor.
 */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, id, checked, className, ...props },
  ref,
) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <label htmlFor={switchId} className={cn('flex items-center justify-between gap-3 text-sm', className)}>
      <span className="font-medium text-text-primary">{label}</span>
      <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
        <input
          ref={ref}
          id={switchId}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          className="peer sr-only"
          {...props}
        />
        <span
          aria-hidden="true"
          className="h-5 w-9 cursor-pointer rounded-full bg-border transition-colors peer-checked:bg-brand-dark peer-focus-visible:ring-2 peer-focus-visible:ring-brand-dark peer-focus-visible:ring-offset-2"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-4"
        />
      </span>
    </label>
  );
});
