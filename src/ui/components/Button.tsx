import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'plain' | 'danger' | 'variation';

const STYLES: Record<Variant, string> = {
  primary: 'bg-accent font-semibold text-on-accent hover:brightness-110',
  plain: 'bg-raised hover:bg-accent/40',
  danger: 'border border-danger text-danger hover:bg-danger/10',
  variation: 'border border-variation/60 text-variation hover:bg-variation/10',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = 'plain', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`rounded-lg px-3 py-2 text-sm disabled:pointer-events-none disabled:opacity-40 ${STYLES[variant]} ${className}`}
      {...props}
    />
  );
}
