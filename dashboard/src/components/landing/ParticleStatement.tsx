import { useEffect, useRef } from 'react';
import { useMotionValueEvent, type MotionValue } from 'framer-motion';

/**
 * Scroll-driven particle typography for the hero's brand statement.
 * `progress` (0..1) is the statement's own timeline, mapped from scroll position by the hero:
 *
 *   line 1 forms   0.04 -> 0.30      glowing dots converge into the words while the line scales up
 *   line 2 forms   0.18 -> 0.44
 *   line 3 forms   0.32 -> 0.58
 *   hold           0.58 -> 0.74      text is crisp, dots twinkle, the block grows very slightly
 *   disperse       0.74 -> 0.94      dots fly outward and the text fades
 *
 * Nothing runs on a timer: scrolling back plays it in reverse. The canvas is only drawn while
 * progress is inside (0, 0.94); a small rAF loop runs then for the twinkle.
 */

export const STATEMENT: [string, string][] = [['REAL', 'SCREENS.'], ['REAL', 'PEOPLE.'], ['REAL', 'STORIES.']];

const MINT = '#34d399';
const LINE_START = [0.04, 0.18, 0.32];
const FORM = 0.26;
const HOLD_END = 0.74;
const DISP_END = 0.94;

interface P { tx: number; ty: number; sx: number; sy: number; delay: number; curve: number; dx: number; dy: number; r: number; ph: number; mint: boolean }
interface Line { a: string; b: string; aW: number; totalW: number; cy: number; pts: P[] }
interface Layout { W: number; H: number; font: string; ls: number; fontPx: number; lineOffH: number; lines: Line[] }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut3 = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn2 = (t: number) => t * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Soft glowing dot, drawn once and stamped per particle. */
export function glowSprite(color: string) {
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

type Ctx2D = CanvasRenderingContext2D & { letterSpacing?: string };

function build(canvas: HTMLCanvasElement, maxPerLine: number): Layout | null {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!W || !H) return null;
  const family = getComputedStyle(canvas).fontFamily;
  const fontPx = Math.round(Math.max(34, Math.min(W * (W < 640 ? 0.1 : 0.085), H * 0.13, 132)));
  const font = `800 ${fontPx}px ${family}`;
  const ls = -0.04 * fontPx;
  const lineOffH = Math.ceil(fontPx * 1.3);
  const lineGap = fontPx * 1.02;

  const off = document.createElement('canvas');
  off.width = W;
  off.height = lineOffH;
  const g = off.getContext('2d', { willReadFrequently: true }) as Ctx2D;
  g.font = font;
  g.letterSpacing = `${ls}px`;
  const base = lineOffH / 2 + g.measureText('H').actualBoundingBoxAscent / 2;
  const step0 = Math.max(2, fontPx / 17);

  const lines = STATEMENT.map(([a, b], i): Line => {
    const aW = g.measureText(`${a} `).width;
    const totalW = g.measureText(`${a} ${b}`).width;
    const x0 = (W - totalW) / 2;
    g.clearRect(0, 0, W, lineOffH);
    g.fillStyle = '#fff';
    g.fillText(`${a} ${b}`, x0, base);
    const data = g.getImageData(0, 0, W, lineOffH).data;
    const collect = (step: number) => {
      const out: [number, number][] = [];
      for (let y = step / 2; y < lineOffH; y += step)
        for (let x = step / 2; x < W; x += step)
          if (data[((y | 0) * W + (x | 0)) * 4 + 3] > 140) out.push([x + (Math.random() - 0.5) * step * 0.5, y + (Math.random() - 0.5) * step * 0.5]);
      return out;
    };
    let step = step0;
    let pts = collect(step);
    if (pts.length > maxPerLine) { step *= Math.sqrt(pts.length / maxPerLine); pts = collect(step); }
    const cy = H / 2 + (i - 1) * lineGap;
    return {
      a, b, aW, totalW, cy,
      pts: pts.map(([x, y]): P => {
        const tx = x - W / 2;
        const ty = y - lineOffH / 2;
        const ang = Math.random() * Math.PI * 2;
        const rad = (0.35 + Math.random() * 0.45) * Math.max(W, H) * 0.6;
        return {
          tx, ty,
          sx: W / 2 + Math.cos(ang) * rad,
          sy: cy + Math.sin(ang) * rad * 0.6,
          delay: Math.random() * 0.3,
          curve: (Math.random() - 0.5) * fontPx * 1.6,
          dx: tx * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * W * 0.25,
          dy: ty * 2 + (Math.random() - 0.5) * H * 0.55,
          r: 0.7 + Math.random() * 1.1,
          ph: Math.random() * Math.PI * 2,
          mint: x >= x0 + aW - step,
        };
      }),
    };
  });
  return { W, H, font, ls, fontPx, lineOffH, lines };
}

export function ParticleStatement({ progress, lite, className }: { progress: MotionValue<number>; lite: boolean; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ kick: () => void } | null>(null);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d') as Ctx2D;
    const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2);
    const mint = glowSprite(MINT);
    const white = glowSprite('#e9e3ff');
    const maxPerLine = lite ? 360 : 760;
    let layout: Layout | null = null;
    let alive = true;
    let raf = 0;
    let clock = 0;
    let last = 0;

    const prep = () => {
      const l = build(canvas, maxPerLine);
      if (!l) return;
      layout = l;
      canvas.width = Math.round(l.W * dpr);
      canvas.height = Math.round(l.H * dpr);
    };

    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const l = layout;
      const s = progress.get();
      if (!l || s <= 0 || s >= DISP_END) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = l.W / 2;
      const disp = smooth(HOLD_END, DISP_END, s);
      const growth = 0.05 * smooth(0.58, HOLD_END, s) + 0.1 * disp;

      l.lines.forEach((line, i) => {
        const u = clamp01((s - LINE_START[i]) / FORM);
        if (u <= 0) return;
        const scale = 0.42 + 0.58 * easeOut3(u) + growth;
        const textA = smooth(0.6, 1, u) * (1 - smooth(0, 0.5, disp));

        ctx.globalCompositeOperation = 'lighter';
        for (const p of line.pts) {
          const local = clamp01((u - p.delay) / 0.7);
          if (local <= 0) continue;
          const e = easeOut3(local);
          const gx = cx + p.tx * scale;
          const gy = line.cy + p.ty * scale;
          let x = p.sx + (gx - p.sx) * e;
          let y = p.sy + (gy - p.sy) * e + Math.sin(local * Math.PI) * p.curve * (1 - e);
          let a: number;
          if (disp > 0) {
            const d = easeIn2(disp);
            x = gx + p.dx * d;
            y = gy + p.dy * d;
            a = 0.85 * (1 - disp) * (1 - disp);
          } else if (local >= 1) {
            a = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(clock * 2.6 + p.ph));
          } else {
            a = clamp01(local * 2.5) * 0.95;
          }
          if (a <= 0.01) continue;
          const sz = p.r * l.fontPx * 0.075;
          ctx.globalAlpha = Math.min(1, a);
          ctx.drawImage(p.mint ? mint : white, x - sz / 2, y - sz / 2, sz, sz);
        }

        if (textA > 0.01) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.translate(cx, line.cy);
          ctx.scale(scale, scale);
          ctx.font = l.font;
          ctx.letterSpacing = `${l.ls}px`;
          ctx.textBaseline = 'middle';
          const x0 = -line.totalW / 2;
          ctx.globalAlpha = textA;
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = 'rgba(167, 139, 250, 0.45)';
          ctx.shadowBlur = l.fontPx * 0.25;
          ctx.fillText(`${line.a} `, x0, l.fontPx * 0.04);
          ctx.fillStyle = MINT;
          ctx.shadowColor = 'rgba(52, 211, 153, 0.75)';
          ctx.shadowBlur = l.fontPx * 0.35;
          ctx.fillText(line.b, x0 + line.aW, l.fontPx * 0.04);
          ctx.restore();
        }
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const frame = (now: number) => {
      clock += Math.min(0.05, (now - last) / 1000);
      last = now;
      draw();
      const s = progress.get();
      raf = s > 0 && s < DISP_END && alive ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => {
      if (raf || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    api.current = { kick };

    const init = async () => {
      try { await document.fonts.load(`800 64px "Bricolage Grotesque"`); await document.fonts.ready; } catch { /* fallback metrics */ }
      if (!alive) return;
      prep();
      kick();
    };
    void init();

    let rt = 0;
    const ro = new ResizeObserver(() => { window.clearTimeout(rt); rt = window.setTimeout(() => { if (alive) { prep(); kick(); } }, 120); });
    ro.observe(canvas);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      raf = 0;
      api.current = null;
      ro.disconnect();
      window.clearTimeout(rt);
    };
  }, [progress, lite]);

  useMotionValueEvent(progress, 'change', () => api.current?.kick());

  return <canvas ref={cv} className={`cx-st-canvas ${className ?? ''}`} aria-hidden="true" />;
}
