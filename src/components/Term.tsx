/** A professional term with its plain explanation behind a tap (ⓘ) — keeps the main text short and friendly. */
import type { ReactNode } from 'react';
import { GLOSSARY, type TermId } from '../content/glossary';
import { InfoTip } from './InfoTip';

export function Term({ id, children }: { id: TermId; children?: ReactNode }) {
  const g = GLOSSARY[id];
  return (
    <InfoTip label={`מה זה ${g.term}?`} content={<><strong>{g.term}:</strong> {g.text}</>}>
      <span className="term">{children ?? g.term}</span>
    </InfoTip>
  );
}
