import { useState } from 'react';
import { api, ago, type CheckResult } from '../lib/api';

const VERDICT: Record<CheckResult['verdict'], { label: string; tone: string }> = {
  ready: { label: 'Tested · in the vault', tone: 'good' },
  claimed: { label: 'Tested · assigned', tone: 'good' },
  expired: { label: 'Expired', tone: 'warn' },
  dud: { label: 'Reported dud', tone: 'bad' },
  unknown: { label: 'Not one of ours', tone: 'warn' },
  typo: { label: 'Looks mistyped', tone: 'bad' },
};

export default function CodeChecker({ sample }: { sample?: string }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 3) return;
    setBusy(true); setError(null);
    try { setResult(await api.check(code)); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <form className="checker" onSubmit={run}>
      <label htmlFor="code-input" className="mono">IS THIS CODE STILL GOOD?</label>
      <div className="checker__row">
        <input id="code-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. MUN-ABCD-EF-G" autoComplete="off" spellCheck={false} />
        <button className="btn btn--lime" disabled={busy}>{busy ? 'Checking…' : 'Check'}</button>
      </div>
      {sample && <button type="button" className="linkish" onClick={() => setCode(sample)}>Try one of your codes: {sample}</button>}
      <div aria-live="polite">
        {result && (
          <div className={`verdict verdict--${VERDICT[result.verdict].tone}`}>
            <strong>{result.emoji ? `${result.emoji} ` : ''}{VERDICT[result.verdict].label}</strong>
            <span className="mono">{result.code}{result.service ? ` · ${result.service}` : ''}{result.testedAt ? ` · tested ${ago(result.testedAt)}` : ''}</span>
            <p>{result.message}</p>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </form>
  );
}
