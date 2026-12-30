import type { ReactNode } from 'react';

interface Props {
  label: string;
  value: string;
  onChange(value: string): void;
  children: ReactNode;
}

export function Select({ label, value, onChange, children }: Props) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md bg-raised px-2 py-2"
      >
        {children}
      </select>
    </label>
  );
}
