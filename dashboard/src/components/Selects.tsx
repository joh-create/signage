import type { SelectHTMLAttributes } from 'react';

interface Option { id: number; name: string }
type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  options: Option[];
  value: number | null | '';
  onChange: (v: number | null) => void;
  emptyLabel?: string;
};

/** <select> over a list of {id,name}; empty string maps to null. */
export function IdSelect({ options, value, onChange, emptyLabel = '— None —', className = 'input', ...rest }: Props) {
  return (
    <select
      {...rest}
      className={className}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">{emptyLabel}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
    </select>
  );
}
