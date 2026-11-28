/**
 * A number input that keeps what the user is typing while it has focus ("41." stays "41.", "" stays empty) and shows
 * the formatted value otherwise. Without this a controlled input re-formats on every keystroke and swallows the
 * decimal point (typing "41.5" gave "415").
 */
import { useState, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number | null;
  format: (n: number | null) => string;
  parse: (s: string) => number | null;
  onValue: (n: number | null) => void;
};

export function DraftInput({ value, format, parse, onValue, onBlur, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      inputMode="decimal"
      {...rest}
      value={draft ?? format(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        onValue(parse(e.target.value));
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
