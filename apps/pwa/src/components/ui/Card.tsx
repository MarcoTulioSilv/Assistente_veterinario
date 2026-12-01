import { cn } from '@/lib/cn';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export function Card({ children, className, onClick }: CardProps): React.ReactElement {
  const classes = cn(
    'bg-surface rounded-md border border-border shadow-card p-4',
    onClick && 'hover:shadow-modal transition-shadow duration-150',
    className,
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn('block w-full text-left', classes)}>
        {children}
      </button>
    );
  }

  return <div className={classes}>{children}</div>;
}
