import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, Check, Pause, Play, PlayCircle, Radio, ShieldCheck, Upload, X } from 'lucide-react';
import { EASE_OUT, getLenis } from './kit';
import { usePrefersReducedMotion } from './motion';

/** 20-second animated montage (no video asset exists): upload → approve → play → report, 5s each. */
const CHAPTERS = [
  { k: 'Upload', icon: Upload, line: 'Drop in a photo or video' },
  { k: 'Approve', icon: ShieldCheck, line: 'A real person reviews it' },
  { k: 'Play', icon: Radio, line: 'It goes live on real screens' },
  { k: 'Report', icon: BarChart3, line: 'Every play lands in your portal' },
] as const;
const CHAPTER_MS = 5000;

function ChapterArt({ i }: { i: number }) {
  if (i === 0) {
    return (
      <div className="rl-art rl-upload">
        <span className="rl-file"><b>summer-menu.mp4</b><i className="rl-file-bar" /></span>
        <span className="rl-drop" />
      </div>
    );
  }
  if (i === 1) {
    return (
      <div className="rl-art rl-approve">
        <ul>{['Format', 'Content', 'Schedule'].map((c, j) => <li key={c} style={{ animationDelay: `${0.4 + j * 0.5}s` }}><Check size={14} /> {c}</li>)}</ul>
        <span className="rl-stamp">Approved</span>
      </div>
    );
  }
  if (i === 2) {
    return (
      <div className="rl-art rl-play">
        {[0, 1, 2].map((j) => <span key={j} className="rl-screen" style={{ animationDelay: `${0.3 + j * 0.45}s` }}><b>Brewed.</b></span>)}
      </div>
    );
  }
  return (
    <div className="rl-art rl-report">
      {[38, 52, 46, 64, 58, 76, 88].map((h, j) => <i key={j} style={{ height: `${h}%`, animationDelay: `${j * 0.12}s` }} />)}
      <strong className="rl-total">4,128 plays</strong>
    </div>
  );
}

export function ReelButton() {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!open || !playing || reduced) return;
    const t = window.setTimeout(() => setChapter((c) => (c + 1) % CHAPTERS.length), CHAPTER_MS);
    return () => window.clearTimeout(t);
  }, [open, playing, chapter, reduced]);

  const show = () => { setChapter(0); setPlaying(!reduced); setOpen(true); getLenis()?.stop(); ref.current?.showModal(); };
  const close = () => { ref.current?.close(); };

  return (
    <>
      <button type="button" className="rl-pill" onClick={show} data-cursor="Play">
        <span className="rl-pill-icon"><PlayCircle size={16} aria-hidden /></span>
        Watch the 20s reel
      </button>
      <dialog
        ref={ref}
        className="rl-dialog"
        aria-labelledby="rl-title"
        onClose={() => { setOpen(false); getLenis()?.start(); }}
        onClick={(e) => { if (e.target === ref.current) close(); }}
      >
        {open && (
          <div className="rl-frame elb-dark">
            <div className="rl-top">
              <h2 id="rl-title" className="lp-mono">ELB in 20 seconds</h2>
              <button type="button" className="lp-icon-btn rl-close" onClick={close} aria-label="Close reel"><X size={20} aria-hidden /></button>
            </div>
            <div className={`rl-stage ${playing ? '' : 'is-paused'}`}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={chapter}
                  className="rl-chapter"
                  initial={reduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, y: -20 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                >
                  <ChapterArt i={chapter} />
                  <p className="rl-caption" aria-live="polite">
                    <span className="lp-mono">0{chapter + 1} · {CHAPTERS[chapter].k}</span>
                    {CHAPTERS[chapter].line}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="rl-controls">
              <button type="button" className="lp-icon-btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause reel' : 'Play reel'} disabled={reduced}>
                {playing && !reduced ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
              </button>
              <ol className="rl-chapters">
                {CHAPTERS.map((c, i) => (
                  <li key={c.k}>
                    <button type="button" onClick={() => setChapter(i)} aria-current={i === chapter ? 'step' : undefined}>
                      <span className="rl-seg"><i key={`${chapter}-${playing}`} className={i < chapter ? 'is-full' : i === chapter && playing && !reduced ? 'is-run' : i === chapter ? 'is-full' : ''} /></span>
                      <c.icon size={14} aria-hidden /> {c.k}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
