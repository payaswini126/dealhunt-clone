import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, euro, type Plan, type Service } from '../lib/api';
import { withTransition } from '../lib/motion';

const TINTS: Record<string, string> = { rides: '#DFFF3A', food: '#F26B5B', everything: '#A99BF0' };

export default function Pricing({ plans, services }: { plans: Plan[]; services: Service[] }) {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const byId = new Map(services.map((s) => [s.id, s]));

  const choose = async (plan: Plan) => {
    setBusy(plan.id); setError(null);
    try {
      await api.subscribe(plan.id, billing);
      withTransition(() => navigate('/app'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pricing">
      <div className="toggle" role="radiogroup" aria-label="Billing period" data-value={billing}>
        <span className="toggle__thumb" aria-hidden="true" />
        {(['monthly', 'yearly'] as const).map((b) => (
          <button key={b} role="radio" aria-checked={billing === b} className="toggle__opt" onClick={() => withTransition(() => setBilling(b))}>
            {b === 'monthly' ? 'Monthly' : 'Yearly · 2 months free'}
          </button>
        ))}
      </div>
      <div className="plans">
        {plans.map((p, i) => (
          <article key={p.id} className={`plan ticket ${p.id === 'everything' ? 'plan--hot' : ''}`} style={{ '--tint': TINTS[p.id] ?? '#BDEFD5', '--d': `${i * 90}ms` } as React.CSSProperties} data-reveal>
            {p.id === 'everything' && <span className="sticker sticker--yellow">best value</span>}
            <p className="mono plan__kicker">PLAN {String(i + 1).padStart(2, '0')}</p>
            <h3>{p.name}</h3>
            <p className="plan__blurb">{p.blurb}</p>
            <p className="plan__price" style={{ viewTransitionName: `price-${p.id}` }}>
              <strong>{billing === 'monthly' ? euro(p.priceCents) : euro(p.yearlyCents)}</strong>
              <span>/{billing === 'monthly' ? 'month' : 'year'}</span>
            </p>
            <p className="plan__codes"><b>{p.monthlyCodes}</b> fresh codes every month</p>
            <ul className="chips">
              {p.services.map((id) => {
                const s = byId.get(id);
                return s ? <li key={id} className={`chip ${s.status === 'paused' ? 'chip--off' : ''}`}>{s.emoji} {s.name}</li> : null;
              })}
            </ul>
            <button className="btn btn--ink magnetic" onClick={() => choose(p)} disabled={busy !== null}>
              {busy === p.id ? 'Setting up…' : `Start ${p.name}`}
            </button>
          </article>
        ))}
      </div>
      <p className="pricing__fine">Demo checkout: no card, no charge. Cancel any time from your dashboard.</p>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
