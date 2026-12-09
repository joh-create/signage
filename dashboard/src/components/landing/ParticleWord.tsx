import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Particle typography for the rotating headline word.
 * Glowing dots fly in from the left and right, assemble the word (which also scales up from ~60%),
 * hold, then disperse outward and the next word forms. One small canvas, confined to the word box
 * (plus a thin margin); a hidden DOM sizer keeps the box a constant width so nothing reflows.
 *
 * Timeline per word:  FORM 1.1s  ->  HOLD 1.35s  ->  DISPERSE 0.55s  = a new word every 3s.
 */

const FORM = 1.1;
const HOLD = 1.35;
const DISP = 0.55;
const LEAD_IN = -0.9; // first word waits for the hero entrance
const MINT = '#34d399';

interface P { tx: number; ty: number; sx: number; sy: number; delay: number; curve: number; dx: number; dy: number; r: number; ph: number; violet: boolean }
interface Word { text: string; pts: P[] }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut3 = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOut2 = (t: number) => 1 - (1 - t) * (1 - t);
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function sprite(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.5, color + '55');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 48, 48);
  return c;
}

interface Layout { W: number; H: number; padX: number; padY: number; font: string; ls: string; base: number; words: Word[] }

function build(phrases: string[], box: HTMLElement, maxN: number): Layout | null {
  const r = box.getBoundingClientRect();
  const W = Math.round(box.offsetWidth || r.width);
  const H = Math.round(box.offsetHeight || r.height);
  if (!W || !H) return null;
  const cs = getComputedStyle(box);
  const fontPx = parseFloat(cs.fontSize);
  const font = `${cs.fontWeight} ${fontPx}px ${cs.fontFamily}`;
  const ls = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
  const padX = Math.round(W * 0.18);
  const padY = Math.round(H * 0.35);

  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const g = off.getContext('2d', { willReadFrequently: true })!;
  g.font = font;
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = ls;
  const base = H / 2 + g.measureText('H').actualBoundingBoxAscent / 2;

  const words = phrases.map((text) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.fillText(text, 0, base);
    const data = g.getImageData(0, 0, W, H).data;
    const collect = (step: number) => {
      const out: [number, number][] = [];
      for (let y = step / 2; y < H; y += step) {
        for (let x = step / 2; x < W; x += step) {
          if (data[((y | 0) * W + (x | 0)) * 4 + 3] > 140) out.push([x + (Math.random() - 0.5) * step * 0.5, y + (Math.random() - 0.5) * step * 0.5]);
        }
      }
      return out;
    };
    let step = Math.max(2, fontPx / 24);
    let pts = collect(step);
    if (pts.length > maxN) { step *= Math.sqrt(pts.length / maxN); pts = collect(step); }
    const cx = W / 2;
    return {
      text,
      pts: pts.map(([tx, ty]): P => {
        const side = Math.random() < 0.5 ? -1 : 1;
        const out = Math.sign(tx - cx) || side;
        return {
          tx, ty,
          sx: side < 0 ? -padX * (0.55 + Math.random() * 0.45) : W + padX * (0.55 + Math.random() * 0.45),
          sy: -padY * 0.5 + Math.random() * (H + padY),
          delay: Math.random() * 0.3,
          curve: (Math.random() - 0.5) * H * 0.9,
          dx: out * (padX * 0.5 + Math.random() * padX * 0.9),
          dy: (Math.random() - 0.5) * (H + padY) * 1.2,
          r: 0.8 + Math.random() * 1.1,
          ph: Math.random() * Math.PI * 2,
          violet: Math.random() < 0.18,
        };
      }),
    };
  });
  return { W, H, padX, padY, font, ls, base, words };
}

export function ParticleWord({ phrases, running, paused, lite, reduced, onIndex }: { phrases: string[]; running: boolean; paused: boolean; lite: boolean; reduced: boolean; /** Called when a new word starts forming (and once at start), so the rest of the headline can follow. */ onIndex?: (i: number) => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const runRef = useRef(running);
  runRef.current = running;
  const loop = useRef<{ start: () => void; stop: () => void } | null>(null);
  const onIndexRef = useRef(onIndex);
  onIndexRef.current = onIndex;

  useEffect(() => {
    if (reduced) return;
    const el = box.current;
    const canvas = cv.current;
    if (!el || !canvas) return;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2);
    const mint = sprite(MINT);
    const violet = sprite('#a78bfa');
    const maxN = lite ? 420 : 900;

    let layout: Layout | null = null;
    let alive = true;
    let raf = 0;
    let last = 0;
    const st = { i: 0, t: LEAD_IN, clock: 0 };

    const prep = () => {
      const l = build(phrases, el, maxN);
      if (!l) return;
      layout = l;
      canvas.width = Math.ceil((l.W + l.padX * 2) * dpr);
      canvas.height = Math.ceil((l.H + l.padY * 2) * dpr);
      canvas.style.width = `${l.W + l.padX * 2}px`;
      canvas.style.height = `${l.H + l.padY * 2}px`;
      canvas.style.left = `${-l.padX}px`;
      canvas.style.top = `${-l.padY}px`;
    };

    const draw = () => {
      const l = layout;
      if (!l) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (st.t < 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, l.padX * dpr, l.padY * dpr);
      const word = l.words[st.i];
      const cx = l.W / 2;
      const cy = l.H / 2;
      const phase = st.t < FORM ? 0 : st.t < FORM + HOLD ? 1 : 2;
      const uForm = clamp01(st.t / FORM);
      const uDisp = clamp01((st.t - FORM - HOLD) / DISP);
      const scale = phase === 0 ? 0.6 + 0.4 * easeOut3(uForm) : 1;
      let textA = phase === 0 ? smooth(0.55, 1, uForm) : phase === 1 ? 1 : 1 - smooth(0, 0.35, uDisp);

      ctx.globalCompositeOperation = 'lighter';
      for (const p of word.pts) {
        let x: number, y: number, a: number;
        if (phase === 0) {
          const local = clamp01((st.t - p.delay) / (FORM - 0.4));
          const e = easeOut3(local);
          const tx = cx + (p.tx - cx) * scale;
          const ty = cy + (p.ty - cy) * scale;
          x = p.sx + (tx - p.sx) * e;
          y = p.sy + (ty - p.sy) * e + Math.sin(local * Math.PI) * p.curve * (1 - e);
          a = clamp01(local * 3) * (0.55 + 0.45 * (1 - textA));
        } else if (phase === 1) {
          x = p.tx + Math.sin(st.clock * 1.7 + p.ph) * 0.5;
          y = p.ty + Math.cos(st.clock * 1.3 + p.ph) * 0.5;
          a = 0.2 + 0.28 * (0.5 + 0.5 * Math.sin(st.clock * 2.4 + p.ph));
        } else {
          const e = easeOut2(uDisp);
          x = p.tx + p.dx * e;
          y = p.ty + p.dy * e;
          a = 0.5 * (1 - uDisp) * (1 - uDisp) + 0.0;
        }
        if (a <= 0.01) continue;
        const s = p.r * 5.2;
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(p.violet ? violet : mint, x - s / 2, y - s / 2, s, s);
      }

      if (textA > 0.01) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = textA;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.translate(-cx, -cy);
        ctx.font = l.font;
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = l.ls;
        ctx.fillStyle = MINT;
        ctx.fillText(word.text, 0, l.base);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (pausedRef.current) return;
      st.t += dt;
      st.clock += dt;
      if (st.t >= FORM + HOLD + DISP) { st.i = (st.i + 1) % phrases.length; st.t = 0; onIndexRef.current?.(st.i); }
      draw();
    };
    loop.current = {
      start: () => { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(frame); } },
      stop: () => { cancelAnimationFrame(raf); raf = 0; },
    };

    const init = async () => {
      try { await document.fonts.load(`700 48px "Bricolage Grotesque"`); await document.fonts.ready; } catch { /* use fallback metrics */ }
      if (!alive) return;
      prep();
      onIndexRef.current?.(st.i);
      if (runRef.current) loop.current?.start();
    };
    void init();

    let rt = 0;
    const ro = new ResizeObserver(() => { window.clearTimeout(rt); rt = window.setTimeout(() => { if (alive) { prep(); draw(); } }, 160); });
    ro.observe(el);

    return () => {
      alive = false;
      loop.current?.stop();
      loop.current = null;
      ro.disconnect();
      window.clearTimeout(rt);
    };
  }, [phrases, lite, reduced]);

  // reduced motion: no particles, just a gentle cross-fade between the words every 3s
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!reduced || !running) return;
    const id = window.setInterval(() => setIdx((i) => { const n = (i + 1) % phrases.length; onIndexRef.current?.(n); return n; }), 3000);
    return () => window.clearInterval(id);
  }, [reduced, running, phrases.length]);

  useEffect(() => {
    if (running) loop.current?.start();
    else loop.current?.stop();
  }, [running]);

  return (
    <span ref={box} className={`cx-phrase ${reduced ? 'is-static' : ''}`} aria-hidden="true">
      {phrases.map((p) => <span key={p} className="cx-phrase-size">{p}</span>)}
      {!reduced && <canvas ref={cv} className="cx-pw-canvas" />}
      {reduced && (
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={phrases[idx]} className="cx-phrase-live" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>{phrases[idx]}</motion.span>
        </AnimatePresence>
      )}
    </span>
  );
}
