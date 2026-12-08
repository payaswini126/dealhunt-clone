import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ago, euro, type Claim, type Member, type Plan, type Service } from '../lib/api';
import { useCountUp, useReveal, withTransition } from '../lib/motion';

type Filter = 'all' | 'pending' | 'worked' | 'failed';
const FILTERS: [Filter, string][] = [['all', 'All'], ['pending', 'Needs feedback'], ['worked', 'Worked'], ['failed', 'Retired']];

function Gauge({ left, total }: { left: number; total: number }) {
  const r = 52, c = 2 * Math.PI * r, frac = total ? left / total : 0;
  return (
    <svg viewBox="0 0 140 140" className="gauge" role="img" aria-label={`${left} of ${total} codes left this period`}>
      <circle cx="70" cy="70" r={r} className="gauge__track" />
      <circle cx="70" cy="70" r={r} className="gauge__fill" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      <text x="70" y="70" textAnchor="middle" className="gauge__num">{left}</text>
      <text x="70" y="92" textAnchor="middle" className="gauge__lbl">of {total} left</text>
    </svg>
  );
}

function Money({ cents }: { cents: number }) {
  const [v, ref] = useCountUp(Math.round(cents / 100));
  return <strong ref={ref as React.RefObject<HTMLElement>}>€{v.toLocaleString('en-IE')}</strong>;
}

export default function Dashboard() {
  const [member, setMember] = useState<Member | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [fresh, setFresh] = useState<Claim | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const [m, c, cl] = await Promise.all([api.me(), api.catalog(), api.claims()]);
    setMember(m); setServices(c.services); setPlans(c.plans); setClaims(cl.claims);
  }, []);

  useEffect(() => { load().catch((e) => setToast({ tone: 'bad', text: e.message })); }, [load]);
  useReveal([member?.id, services.length]);

  const say = (tone: 'good' | 'bad', text: string) => { setToast({ tone, text }); window.setTimeout(() => setToast(null), 4200); };

  const snag = async (s: Service) => {
    setBusy(s.id);
    try {
      const r = await api.claim(s.id);
      withTransition(() => { setFresh(r.claim); setMember(r.member); setClaims((c) => [r.claim, ...c]); setCopied(false); });
      api.catalog().then((c) => setServices(c.services)).catch(() => undefined);
    } catch (e) {
      say('bad', (e as Error).message);
    } finally { setBusy(null); }
  };

  const report = async (claim: Claim, worked: boolean) => {
    setBusy(`r${claim.id}`);
    try {
      const r = await api.report(claim.id, worked);
      withTransition(() => {
        setMember(r.member);
        setClaims((list) => list.map((c) => (c.id === claim.id ? r.claim : c)));
        if (fresh?.id === claim.id) setFresh(r.claim);
      });
      say(worked ? 'good' : 'bad', worked ? `Nice! ${euro(claim.valueCents)} added to your savings.` : 'Sorry about that. Your credit is back and the code is retired for everyone.');
      api.catalog().then((c) => setServices(c.services)).catch(() => undefined);
    } catch (e) { say('bad', (e as Error).message); } finally { setBusy(null); }
  };

  const switchPlan = async (planId: string | null) => {
    setBusy('plan');
    try {
      const m = planId ? await api.subscribe(planId, member?.billing ?? 'monthly') : await api.cancel();
      withTransition(() => setMember(m));
      say('good', planId ? `You’re on ${m.plan?.name} now.` : 'Plan cancelled. Your history stays here.');
    } catch (e) { say('bad', (e as Error).message); } finally { setBusy(null); }
  };

  const reset = async () => {
    setBusy('reset');
    try { await api.reset(); setFresh(null); await load(); say('good', 'Demo reset to a fresh member.'); } catch (e) { say('bad', (e as Error).message); } finally { setBusy(null); }
  };

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); say('bad', 'Copy failed: select the code and copy it by hand.'); }
  };

  const shown = useMemo(() => claims.filter((c) => filter === 'all' || (filter === 'pending' ? !c.outcome : c.outcome === filter)), [claims, filter]);
  const maxMonth = Math.max(1, ...(member?.months.map((m) => m.savedCents) ?? [1]));

  if (!member) {
    return <section className="page dash"><p className="mono hud">LOADING YOUR VAULT…</p>{toast && <p className="error" role="alert">{toast.text}</p>}</section>;
  }

  const inPlan = new Set(member.plan?.services ?? []);
  const ratio = member.paidCents ? member.savedCents / member.paidCents : 0;

  return (
    <section className="page dash" aria-labelledby="dash-title">
      <div className="dash__head" data-reveal>
        <div>
          <p className="mono hud">MEMBER {member.id.toUpperCase()} · PERIOD ENDS {new Date(member.periodEnds).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase()}</p>
          <h1 id="dash-title" className="display display--md">Your <em>codes</em>.</h1>
        </div>
        <div className="dash__plan">
          <div className="seg" role="radiogroup" aria-label="Your plan">
            {plans.map((p) => (
              <button key={p.id} role="radio" aria-checked={member.plan?.id === p.id} className="seg__opt" disabled={busy === 'plan'} onClick={() => member.plan?.id !== p.id && switchPlan(p.id)}>
                {p.name} · {euro(p.priceCents)}
              </button>
            ))}
          </div>
          <div className="dash__mini">
            {member.plan && <button className="linkish" onClick={() => switchPlan(null)} disabled={busy === 'plan'}>Cancel plan</button>}
            <button className="linkish" onClick={reset} disabled={busy === 'reset'}>Reset demo</button>
          </div>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi kpi--ink" data-reveal>
          <Gauge left={member.credits.left} total={member.credits.total} />
          <p>codes left this period</p>
        </div>
        <div className="kpi kpi--lime" data-reveal>
          <span className="kpi__icon" aria-hidden="true">💸</span>
          <Money cents={member.savedCents} />
          <p>saved across {member.workedCount} codes that worked</p>
        </div>
        <div className="kpi kpi--lilac" data-reveal>
          <span className="kpi__icon" aria-hidden="true">📈</span>
          <strong>{ratio ? `${ratio.toFixed(1)}×` : '—'}</strong>
          <p>back on what you’ve paid ({euro(member.paidCents)})</p>
        </div>
        <div className="kpi kpi--chart" data-reveal>
          <p className="mono">SAVED PER MONTH</p>
          <div className="bars" role="img" aria-label={member.months.map((m) => `${m.month}: ${euro(m.savedCents)}`).join(', ')}>
            {member.months.map((m, i) => (
              <div key={m.month} className="bar">
                <span className="bar__fill" style={{ '--h': `${Math.max(6, (m.savedCents / maxMonth) * 100)}%`, '--d': `${i * 80}ms` } as React.CSSProperties} />
                <span className="bar__lbl mono">{new Date(`${m.month}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {fresh && (
        <div className="fresh ticket" style={{ '--tint': fresh.color } as React.CSSProperties} aria-live="polite">
          <div className="fresh__main">
            <p className="mono">{fresh.emoji} {fresh.serviceName.toUpperCase()} · {fresh.perk.toUpperCase()}</p>
            <p className="fresh__code mono">{fresh.code}</p>
            <p className="fresh__meta">Tested {ago(fresh.testedAt)} · use before {new Date(fresh.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</p>
          </div>
          <div className="fresh__actions">
            <button className="btn btn--ink" onClick={() => copy(fresh.code)}>{copied ? 'Copied ✓' : 'Copy code'}</button>
            {!fresh.outcome ? (
              <>
                <button className="btn btn--white" onClick={() => report(fresh, true)} disabled={busy !== null}>It worked</button>
                <button className="btn btn--white" onClick={() => report(fresh, false)} disabled={busy !== null}>Didn’t work</button>
              </>
            ) : <span className="pill pill--ink">{fresh.outcome === 'worked' ? 'Saved ✓' : 'Retired · credit back'}</span>}
          </div>
        </div>
      )}

      <h2 className="display display--sm" data-reveal>Snag a <em>code</em></h2>
      {!member.plan && (
        <p className="notice" data-reveal>You don’t have a plan right now. Pick one above (demo, no card) or <Link to="/#pricing">compare plans</Link>.</p>
      )}
      <div className="snag-grid">
        {services.map((s, i) => {
          const covered = inPlan.has(s.id);
          const disabled = !member.plan || !covered || s.status !== 'live' || member.credits.left <= 0 || busy !== null;
          const why = !member.plan ? 'No plan' : !covered ? 'Not in your plan' : s.status !== 'live' ? 'Restocking' : member.credits.left <= 0 ? 'No credits left' : null;
          return (
            <article key={s.id} className={`snag ${!covered || s.status !== 'live' ? 'snag--dim' : ''}`} style={{ '--tint': s.color, '--d': `${i * 60}ms` } as React.CSSProperties} data-reveal>
              <span className="snag__emoji" aria-hidden="true">{s.emoji}</span>
              <div>
                <h3>{s.name}</h3>
                <p>{s.perk}</p>
                <p className="mono snag__meta">{s.status === 'live' ? `${s.stock} ready · ${s.successRate ?? '—'}% worked` : 'paused'}</p>
              </div>
              <button className="btn btn--ink btn--sm" onClick={() => snag(s)} disabled={disabled} aria-label={`Snag a ${s.name} code${why ? ` (${why})` : ''}`}>
                {busy === s.id ? 'Snagging…' : why ?? 'Snag code'}
              </button>
              {s.status !== 'live' && s.note && covered && <p className="snag__note">{s.note}</p>}
            </article>
          );
        })}
      </div>

      <div className="history" data-reveal>
        <div className="history__head">
          <h2 className="display display--sm">History</h2>
          <div className="seg seg--small" role="tablist" aria-label="Filter history">
            {FILTERS.map(([f, label]) => (
              <button key={f} role="tab" aria-selected={filter === f} className="seg__opt" onClick={() => withTransition(() => setFilter(f))}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <ul className="claims">
          {shown.length === 0 && <li className="claims__empty">Nothing here yet.</li>}
          {shown.map((c) => (
            <li key={c.id} className="claim" style={{ '--tint': c.color, viewTransitionName: `claim-${c.id}` } as React.CSSProperties}>
              <span className="claim__emoji" aria-hidden="true">{c.emoji}</span>
              <div className="claim__body">
                <strong>{c.serviceName}</strong> <span className="mono claim__code">{c.code}</span>
                <span className="claim__when">{new Date(c.claimedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
              {c.outcome ? (
                <span className={`status status--${c.outcome}`}>{c.outcome === 'worked' ? `Saved ${euro(c.valueCents)}` : 'Retired · refunded'}</span>
              ) : (
                <span className="claim__ask">
                  <button className="pill pill--ok" onClick={() => report(c, true)} disabled={busy !== null}>Worked</button>
                  <button className="pill pill--no" onClick={() => report(c, false)} disabled={busy !== null}>Didn’t</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {toast && <div className={`toast toast--${toast.tone}`} role="status">{toast.text}</div>}
    </section>
  );
}
