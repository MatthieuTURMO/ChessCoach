import type { ReactNode } from 'react';

interface Props {
  label: string;
  disabled?: boolean;
  onClick(): void;
  children: ReactNode;
}

export function IconButton({ label, disabled, onClick, children }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 flex-1 items-center justify-center rounded-lg bg-raised text-lg hover:bg-accent/40 disabled:opacity-35 disabled:hover:bg-raised"
    >
      {children}
    </button>
  );
}
