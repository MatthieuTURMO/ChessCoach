import { useId } from 'react';

interface Props<T extends string> {
  legend: string;
  value: T;
  options: readonly { value: NoInfer<T>; label: string }[];
  disabled?: boolean;
  onChange(value: NoInfer<T>): void;
}

/** Groupe de boutons radio présentés comme un sélecteur segmenté. */
export function Choice<T extends string>({ legend, value, options, disabled, onChange }: Props<T>) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="disabled:opacity-40">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex gap-1 rounded-lg bg-raised p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex-1 cursor-pointer rounded-md px-2 py-1.5 text-center text-sm whitespace-nowrap has-checked:bg-accent has-checked:font-semibold has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
