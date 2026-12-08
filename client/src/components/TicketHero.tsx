import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../lib/motion';

/**
 * Interactive masthead: a storm of coupon tickets. Tested ones are bright, expired ones are grey.
 * Cursor pushes them around, you can grab and fling them, scrolling speeds the storm up, and dropping
 * a ticket on the vault slot "snags" it (expired tickets get spat back out, which is the whole product).
 */
interface Ticket {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number;
  color: string; label: string; emoji: string; expired: boolean;
}

const LIVE = [
  { color: '#DFFF3A', label: '€12 OFF', emoji: '🚕' },
  { color: '#F26B5B', label: '€10 OFF', emoji: '🍜' },
  { color: '#F9D65C', label: 'FREE DEL', emoji: '🍕' },
  { color: '#A99BF0', label: '20 MIN', emoji: '🛴' },
  { color: '#F7A8D8', label: '€25 OFF', emoji: '🏡' },
  { color: '#BDEFD5', label: '€8 OFF', emoji: '🚖' },
];

function roundedTicket(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = 12, n = 9; // notch radius on both short sides
  ctx.beginPath();
  ctx.moveTo(-w / 2 + r, -h / 2);
  ctx.lineTo(w / 2 - r, -h / 2);
  ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  ctx.lineTo(w / 2, -n);
  ctx.arc(w / 2, 0, n, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(w / 2, h / 2 - r);
  ctx.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  ctx.lineTo(-w / 2 + r, h / 2);
  ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  ctx.lineTo(-w / 2, n);
  ctx.arc(-w / 2, 0, n, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(-w / 2, -h / 2 + r);
  ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  ctx.closePath();
}

export default function TicketHero() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stats, setStats] = useState({ snagged: 0, rejected: 0, last: 'DRAG A TICKET INTO THE VAULT' });
  const [coords, setCoords] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const c = canvas.current!, box = wrap.current!;
    const ctx = c.getContext('2d')!;
    const still = reducedMotion();
    let W = 0, H = 0, dpr = 1, raf = 0, scrollBoost = 0;
    const mouse = { x: -9999, y: -9999, down: false };
    let held: Ticket | null = null;
    let grabOff = { x: 0, y: 0 }, lastPos = { x: 0, y: 0, t: 0 };
    let tickets: Ticket[] = [];
    let flash = 0, flashColor = '#DFFF3A';

    const slot = () => ({ x: W > 760 ? W * 0.8 : W * 0.5, y: W > 760 ? H * 0.68 : H * 0.8, r: W > 760 ? 70 : 52 });

    const make = (fromTop = false): Ticket => {
      const expired = Math.random() < 0.3;
      const look = LIVE[Math.floor(Math.random() * LIVE.length)];
      const s = W > 760 ? 1 : 0.78;
      return {
        x: Math.random() * W, y: fromTop ? -60 : Math.random() * H,
        vx: (Math.random() - 0.5) * 0.6, vy: 0.2 + Math.random() * 0.5,
        rot: (Math.random() - 0.5) * 0.9, vr: (Math.random() - 0.5) * 0.01,
        w: 128 * s, h: 64 * s, expired,
        color: expired ? '#5b5b5b' : look.color, label: expired ? 'EXPIRED' : look.label, emoji: expired ? '🕸️' : look.emoji,
      };
    };

    const resize = () => {
      const r = box.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      c.width = W * dpr; c.height = H * dpr;
      c.style.width = `${W}px`; c.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = W > 760 ? 18 : 10;
      while (tickets.length < count) tickets.push(make());
      tickets = tickets.slice(0, count);
      if (still) draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const s = slot();
      // vault slot
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = flash > 0 ? flashColor : 'rgba(223,255,58,.65)';
      ctx.beginPath(); ctx.arc(0, 0, s.r + (flash > 0 ? flash * 0.4 : 0), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(223,255,58,.08)';
      ctx.beginPath(); ctx.arc(0, 0, s.r - 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#DFFF3A';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('THE VAULT', 0, 4);
      ctx.restore();

      for (const t of tickets) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.rot);
        ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
        roundedTicket(ctx, t.w, t.h);
        ctx.fillStyle = t.color;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        // perforation
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = t.expired ? 'rgba(255,255,255,.35)' : 'rgba(17,17,17,.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(t.w / 2 - t.w * 0.3, -t.h / 2 + 6); ctx.lineTo(t.w / 2 - t.w * 0.3, t.h / 2 - 6); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = t.expired ? '#d6d6d6' : '#111';
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(t.h * 0.27)}px "Space Grotesk", sans-serif`;
        ctx.fillText(t.label, -t.w / 2 + 14, 2);
        ctx.font = `500 ${Math.round(t.h * 0.15)}px "JetBrains Mono", monospace`;
        ctx.fillText(t.expired ? 'DO NOT USE' : 'TESTED ✓', -t.w / 2 + 14, t.h * 0.3);
        ctx.font = `${Math.round(t.h * 0.34)}px serif`;
        ctx.textAlign = 'center';
        ctx.fillText(t.emoji, t.w / 2 - t.w * 0.15, t.h * 0.12);
        ctx.restore();
      }
    };

    const step = () => {
      const s = slot();
      const speed = 1 + scrollBoost;
      for (const t of tickets) {
        if (t === held) continue;
        const dx = t.x - mouse.x, dy = t.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 130 * 130 && d2 > 1) {
          const d = Math.sqrt(d2), f = (130 - d) / 130;
          t.vx += (dx / d) * f * 0.9; t.vy += (dy / d) * f * 0.9; t.vr += f * 0.004 * Math.sign(dx);
        }
        t.vx *= 0.96; t.vy = t.vy * 0.96 + 0.02;
        t.vr *= 0.98;
        t.x += t.vx * speed; t.y += (t.vy + 0.35) * speed; t.rot += t.vr * speed;
        if (t.x < -80) t.x = W + 60; if (t.x > W + 80) t.x = -60;
        if (t.y > H + 70) Object.assign(t, make(true));
        // an expired ticket drifting into the vault gets pushed out
        const sx = t.x - s.x, sy = t.y - s.y, sd = Math.hypot(sx, sy);
        if (t.expired && sd < s.r + 30 && sd > 0) { t.vx += (sx / sd) * 0.6; t.vy += (sy / sd) * 0.6; }
      }
      if (flash > 0) flash -= 1;
      scrollBoost *= 0.95;
      draw();
      raf = requestAnimationFrame(step);
    };

    const local = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const hit = (p: { x: number; y: number }) => {
      for (let i = tickets.length - 1; i >= 0; i--) {
        const t = tickets[i];
        const cos = Math.cos(-t.rot), sin = Math.sin(-t.rot);
        const lx = (p.x - t.x) * cos - (p.y - t.y) * sin, ly = (p.x - t.x) * sin + (p.y - t.y) * cos;
        if (Math.abs(lx) < t.w / 2 && Math.abs(ly) < t.h / 2) return t;
      }
      return null;
    };
    const onDown = (e: PointerEvent) => {
      const p = local(e);
      const t = hit(p);
      if (!t) return;
      held = t;
      tickets = tickets.filter((x) => x !== t).concat(t); // bring to front
      grabOff = { x: p.x - t.x, y: p.y - t.y };
      lastPos = { x: p.x, y: p.y, t: performance.now() };
      c.setPointerCapture(e.pointerId);
      c.style.cursor = 'grabbing';
      if (still) draw();
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      mouse.x = p.x; mouse.y = p.y;
      setCoords({ x: Math.round(p.x), y: Math.round(p.y) });
      if (held) {
        const now = performance.now(), dt = Math.max(16, now - lastPos.t);
        held.vx = ((p.x - lastPos.x) / dt) * 16; held.vy = ((p.y - lastPos.y) / dt) * 16;
        held.x = p.x - grabOff.x; held.y = p.y - grabOff.y;
        lastPos = { x: p.x, y: p.y, t: now };
        if (still) draw();
      } else {
        c.style.cursor = hit(p) ? 'grab' : 'default';
      }
    };
    const onUp = () => {
      if (!held) return;
      const t = held;
      held = null;
      c.style.cursor = 'default';
      const s = slot();
      if (Math.hypot(t.x - s.x, t.y - s.y) < s.r + 10) {
        if (t.expired) {
          t.vx = (t.x - s.x) * 0.25 || 6; t.vy = -8; flash = 24; flashColor = '#F26B5B';
          setStats((st) => ({ ...st, rejected: st.rejected + 1, last: 'REJECTED · EXPIRED CODE' }));
        } else {
          flash = 24; flashColor = '#DFFF3A';
          setStats((st) => ({ ...st, snagged: st.snagged + 1, last: `SNAGGED · ${t.label}` }));
          Object.assign(t, make(true));
        }
      }
      if (still) draw();
    };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };
    const onScroll = () => { scrollBoost = Math.min(6, scrollBoost + 0.6); };
    const onWheel = (e: WheelEvent) => { scrollBoost = Math.min(6, scrollBoost + Math.abs(e.deltaY) / 120); };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    c.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    if (!still) raf = requestAnimationFrame(step);
    else document.fonts?.ready.then(draw);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      c.removeEventListener('pointerdown', onDown); c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp); c.removeEventListener('pointercancel', onUp);
      c.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll); window.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div className="ticket-hero" ref={wrap}>
      <canvas ref={canvas} role="img" aria-label="Animated coupon tickets. Bright tested tickets can be dragged into the vault; grey expired tickets get rejected." />
      <div className="hud hud--tl mono" aria-hidden="true">
        <span>X {String(coords.x).padStart(4, '0')}</span> <span>Y {String(coords.y).padStart(4, '0')}</span>
      </div>
      <div className="hud hud--tr mono" aria-live="polite">
        <span>SNAGGED {stats.snagged}</span> · <span>REJECTED {stats.rejected}</span>
        <br /><span className="hud__last">{stats.last}</span>
      </div>
      <ol className="hud hud--bl mono" aria-hidden="true">
        <li>DIRECTIONS:</li>
        <li>1. GRAB A BRIGHT TICKET</li>
        <li>2. DROP IT IN THE VAULT</li>
        <li>3. SCROLL TO SPEED UP</li>
      </ol>
    </div>
  );
}
