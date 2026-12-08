import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import TicketHero from '../components/TicketHero';
import Pricing from '../components/Pricing';
import CodeChecker from '../components/CodeChecker';
import { api, ago, euro, type Activity, type Plan, type Service } from '../lib/api';
import { useCountUp, useReveal } from '../lib/motion';

const FAQ = [
  ['Why not just google a coupon?', 'Because most coupon pages are graveyards: codes that expired months ago, or never worked. Every Snagly code is tested shortly before it is handed out, and a member report pulls a bad one from the vault for everyone.'],
  ['What happens if a code doesn’t work?', 'Tap “Didn’t work” on the code. The credit goes straight back to your month and the code is retired, so nobody else gets it.'],
  ['What if a service runs dry?', 'It happens. The service is marked paused on the status board with a short note, and your credits work on every other service in your plan in the meantime.'],
  ['Is there a contract?', 'No. Plans are monthly or yearly, and you can switch or cancel from the dashboard at any time.'],
];

function Stat({ value, label, prefix = '', suffix = '' }: { value: number; label: string; prefix?: string; suffix?: string }) {
  const [v, ref] = useCountUp(value);
  return (
    <div className="stat" data-reveal>
      <strong ref={ref as React.RefObject<HTMLElement>}>{prefix}{v.toLocaleString('en-IE')}{suffix}</strong>
      <span>{label}</span>
    </div>
  );
}

export default function Landing() {
  const [services, setServices] = useState<Service[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.catalog().then((c) => { setServices(c.services); setPlans(c.plans); }).catch((e) => setError(e.message));
    api.activity().then((a) => setActivity(a.activity)).catch(() => undefined);
  }, []);
  useReveal([services.length, plans.length]);

  const worked = services.reduce((n, s) => n + s.worked, 0);
  const failed = services.reduce((n, s) => n + s.failed, 0);
  const rate = worked + failed ? Math.round((worked / (worked + failed)) * 100) : 0;
  const ticker = activity.length ? activity : [];

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <TicketHero />
        <div className="hero__copy">
          <p className="mono hud hero__edition">2026 EDITION · ISSUE NO.007 · LAT 59.33 N · LON 18.07 E</p>
          <h1 id="hero-title" className="display">
            Promo codes that <em>actually</em> work.
          </h1>
          <p className="hero__lede">
            Snagly is a small monthly plan that hands you freshly tested discount codes for rides, food delivery and stays.
            No expired junk, no endless coupon tabs. Grab a code, use it, save.
          </p>
          <div className="hero__cta">
            <Link to="/app" className="btn btn--lime magnetic">Open the demo dashboard</Link>
            <a href="#pricing" className="btn btn--ghost">See plans from €5</a>
          </div>
          <span className="sticker sticker--pink s1" aria-hidden="true">tested today ✓</span>
          <span className="sticker sticker--yellow s2" aria-hidden="true">no expired junk</span>
        </div>
        <a href="#story" className="scroll-cue mono"><span aria-hidden="true" className="scroll-cue__dot" />Scroll to continue</a>
      </section>

      <div className="marquee" aria-label="Recent member activity">
        <div className="marquee__track">
          {[0, 1].map((k) => (
            <ul key={k} aria-hidden={k === 1}>
              {(ticker.length ? ticker : services.map((s) => ({ at: '', outcome: 'worked', valueCents: s.valueCents, service: s.name, emoji: s.emoji }))).map((a, i) => (
                <li key={`${k}-${i}`}>
                  {a.emoji} {a.service} {a.outcome === 'failed' ? 'code retired' : `saved ${euro(a.valueCents)}`}
                  {a.at && <span className="mono"> · {ago(a.at)}</span>}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <section id="story" className="story page">
        <p className="mono hud" data-reveal>01 · THE PROBLEM</p>
        <h2 className="display display--md" data-reveal>
          Coupon sites are <em>graveyards</em>. You type five dead codes before dinner gets cold.
        </h2>
        <div className="story__grid">
          <p data-reveal>Search “food delivery code” and you get pages of codes that expired last spring, codes that were never real, and pop-ups. You lose ten minutes and still pay full price.</p>
          <p data-reveal>Snagly flips it. We keep a vault of codes per service, test them before they go out, hand each one to exactly one member, and pull any code a member reports as broken.</p>
        </div>
        <div className="stats">
          <Stat value={services.reduce((n, s) => n + s.stock, 0)} label="tested codes in the vault" />
          <Stat value={rate} suffix="%" label="of reported codes worked" />
          <Stat value={worked} label="codes that saved members money" />
        </div>
      </section>

      <section className="how page" aria-labelledby="how-title">
        <p className="mono hud" data-reveal>02 · HOW IT WORKS</p>
        <h2 id="how-title" className="display display--md" data-reveal>Three taps from <em>full price</em> to fair price.</h2>
        <ol className="steps">
          {[
            ['Pick a plan', 'Ride Pack, Food Pack or Everything. Each one refills a set number of codes every month.', '#DFFF3A'],
            ['Snag a code', 'Choose a service on your dashboard. You get the freshest tested code in the vault, yours alone.', '#F9D65C'],
            ['Tell us how it went', 'Worked? It adds to your savings. Didn’t? Your credit comes back and the code is retired.', '#F7A8D8'],
          ].map(([t, d, c], i) => (
            <li key={t} className="step wipe" style={{ '--tint': c, '--d': `${i * 120}ms` } as React.CSSProperties} data-reveal>
              <span className="step__n mono">{String(i + 1).padStart(2, '0')}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="services page" aria-labelledby="svc-title">
        <p className="mono hud" data-reveal>03 · WHAT’S IN THE VAULT</p>
        <h2 id="svc-title" className="display display--md" data-reveal>Six services, <em>live</em> stock.</h2>
        {error && <p className="error" role="alert">Couldn’t load the vault: {error}</p>}
        <div className="bento">
          {services.map((s, i) => (
            <article key={s.id} className={`tile ${s.status === 'paused' ? 'tile--paused' : ''}`} style={{ '--tint': s.color, '--d': `${i * 70}ms` } as React.CSSProperties} data-reveal>
              <span className="tile__emoji" aria-hidden="true">{s.emoji}</span>
              <p className="mono tile__cat">{s.category.toUpperCase()}</p>
              <h3>{s.name}</h3>
              <p className="tile__perk">{s.perk}</p>
              <p className="tile__meta mono">
                {s.status === 'paused' ? 'PAUSED · RESTOCKING' : `${s.stock} READY · TESTED ${ago(s.lastTestedAt).toUpperCase()}`}
              </p>
            </article>
          ))}
        </div>
        <Link to="/status" className="btn btn--ghost-dark">Full code status board →</Link>
      </section>

      <section id="pricing" className="page pricing-wrap" aria-labelledby="price-title">
        <p className="mono hud" data-reveal>04 · PLANS</p>
        <h2 id="price-title" className="display display--md" data-reveal>Pays for itself with <em>one</em> code.</h2>
        {plans.length > 0 && <Pricing plans={plans} services={services} />}
      </section>

      <section className="page check-wrap" aria-labelledby="check-title">
        <div className="check-card" data-reveal>
          <p className="mono hud">05 · CODE CHECKER</p>
          <h2 id="check-title" className="display display--sm">Got a code from somewhere? <em>Check it.</em></h2>
          <CodeChecker />
        </div>
      </section>

      <section className="page faq" aria-labelledby="faq-title">
        <p className="mono hud" data-reveal>06 · QUESTIONS</p>
        <h2 id="faq-title" className="display display--md" data-reveal>Good to <em>know</em>.</h2>
        <div className="faq__list">
          {FAQ.map(([q, a]) => (
            <details key={q} data-reveal>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
