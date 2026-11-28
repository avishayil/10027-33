/**
 * "ייצוא לאקסל": the analysed snapshot as an .xlsx workbook — inputs, assumptions with sources, formulas and results.
 * Built in the browser and saved as a download; nothing is sent anywhere. The builder is loaded only when used.
 */
import { MicrosoftExcelLogo } from '@phosphor-icons/react';
import { useState } from 'react';
import type { AnalysisSnapshot } from '../../hooks/useDecisionEngine';

export function ExportButton({ analysis, soleHome, build, disabled }: { analysis: AnalysisSnapshot | null; soleHome: string; build: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    if (!analysis) return;
    setBusy(true);
    setError(null);
    try {
      const { buildWorkbook } = await import('../../export/workbook');
      const bytes = buildWorkbook({ ...analysis, build, soleHome });
      const blob = new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mimush-chacham-${analysis.computedAt.slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(`הייצוא נכשל: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="btn-secondary btn-export" onClick={run} disabled={disabled || busy || !analysis} aria-busy={busy || undefined}>
        <MicrosoftExcelLogo size={20} weight="duotone" aria-hidden="true" />
        {busy ? 'מכין את הקובץ…' : 'ייצוא לאקסל'}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
