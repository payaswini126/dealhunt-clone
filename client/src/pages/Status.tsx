import { useEffect, useState } from 'react';
import CodeChecker from '../components/CodeChecker';
import { api, ago, euro, type Claim, type Service } from '../lib/api';
import { useReveal } from '../lib/motion';

export default function Status() {
  const [services, setServices] = useState<Service[]>([]);
  const [sample, setSample] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.catalog().then((c) => setServices(c.services)).catch((e) => setError(e.message));
    api.claims().then((r: { claims: Claim[] }) => setSample(r.claims[0]?.code)).catch(() => undefined);
  }, []);
  useReveal([services.length]);

  const live = services.filter((s) => s.status === 'live').length;

  return (
    <section className="page status-page" aria-labelledby="status-title">
      <p className="mono hud" data-reveal>LIVE · {live}/{services.length} SERVICES STOCKED · REFRESHED {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
      <h1 id="status-title" className="display display--md" data-reveal>Code <em>status</em> board.</h1>
      <p className="lede" data-reveal>Every number here comes from the vault: codes ready to hand out, when the newest one was tested, and how members say the codes did.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="board" role="table" aria-label="Code status per service">
        <div className="board__row board__row--head mono" role="row">
          <span role="columnheader">Service</span><span role="columnheader">Status</span><span role="columnheader">Ready</span>
          <span role="columnheader">Last tested</span><span role="columnheader">Worked</span><span role="columnheader">Value</span>
        </div>
        {services.map((s, i) => {
          const rate = s.successRate ?? 0;
          return (
            <div key={s.id} className="board__row" role="row" style={{ '--tint': s.color, '--d': `${i * 60}ms` } as React.CSSProperties} data-reveal>
              <span role="cell" className="board__svc"><b className="dot" aria-hidden="true">{s.emoji}</b>{s.name}</span>
              <span role="cell"><span className={`status status--${s.status === 'live' ? 'worked' : 'failed'}`}>{s.status === 'live' ? 'Live' : 'Paused'}</span></span>
              <span role="cell" className="mono">{s.stock}</span>
              <span role="cell">{ago(s.lastTestedAt)}</span>
              <span role="cell" className="board__rate">
                <span className="meter" aria-hidden="true"><span style={{ width: `${rate}%` }} /></span>
                <span className="mono">{s.successRate ?? '—'}%</span>
              </span>
              <span role="cell">{euro(s.valueCents)}</span>
            </div>
          );
        })}
      </div>
      {services.filter((s) => s.note).map((s) => (
        <p key={s.id} className="notice" data-reveal><b>{s.emoji} {s.name}:</b> {s.note}</p>
      ))}
      <div className="check-card" data-reveal>
        <h2 className="display display--sm">Check a <em>code</em></h2>
        <CodeChecker sample={sample} />
      </div>
    </section>
  );
}
