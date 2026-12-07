import { useState } from 'react';
import { BarChart3, Check, FileVideo, ShieldCheck, Upload } from 'lucide-react';
import { SectionHead } from './SectionHead';
import { useInView, useInterval } from './motion';

const STEPS = [
  { n: '01', icon: Upload, title: 'Register & upload', text: 'Create your account, add a photo or video, and choose the screens, dates and hours.' },
  { n: '02', icon: ShieldCheck, title: 'We review it', text: 'A person on our team checks every ad so it looks right on the big screen before it goes live.' },
  { n: '03', icon: BarChart3, title: 'It plays, you track it', text: 'Your ad runs in rotation and every play is logged by day, screen and location.' },
];

const CHECKS = ['Format 1920×1080', 'Content guidelines', 'Schedule confirmed'];

function UploadUi() {
  return (
    <div className="hw-ui hw-upload" aria-hidden>
      <div className="hw-drop"><Upload size={18} /><span>Drop photo or video</span></div>
      <div className="hw-file">
        <span className="hw-file-icon"><FileVideo size={15} /></span>
        <span className="hw-file-meta"><b>summer-menu.mp4</b><small>12.4 MB · 0:15</small></span>
        <span className="hw-file-bar"><span /></span>
      </div>
    </div>
  );
}

function ApprovalUi() {
  return (
    <ul className="hw-ui hw-checks" aria-hidden>
      {CHECKS.map((c, i) => (
        <li key={c} style={{ ['--d' as string]: `${300 + i * 380}ms` }}><span className="hw-tick"><Check size={12} strokeWidth={3} /></span>{c}</li>
      ))}
      <li className="hw-approved" style={{ ['--d' as string]: '1500ms' }}><span className="lp-live-dot" /> Approved · ELB-CAFE-014</li>
    </ul>
  );
}

function CounterUi({ active }: { active: boolean }) {
  const [n, setN] = useState(1284);
  useInterval(() => setN((v) => v + 1), 1600, active);
  return (
    <div className="hw-ui hw-counter" aria-hidden>
      <span className="hw-counter-top"><span className="lp-live-dot" /> On air · Screen 3</span>
      <strong key={n} className="hw-num">{n.toLocaleString('en-IN')}</strong>
      <small>plays logged this week</small>
    </div>
  );
}

/** Three-step timeline: dashed connector draws on scroll, glowing nodes, mini UI per step. */
export function HowItWorks() {
  const [ref, seen] = useInView<HTMLOListElement>(0.25);
  return (
    <section className="lp-section lp-how" id="how" aria-labelledby="how-title">
      <div className="lp-container">
        <SectionHead
          id="how-title"
          eyebrow="How it works"
          title={<>From upload to <em>on air</em> in three steps</>}
          intro="No agencies and no paperwork. You stay in control of what plays, where and when."
        />
        <ol ref={ref} className={`hw-line ${seen ? 'is-in' : ''}`}>
          <span className="hw-connector" aria-hidden />
          {STEPS.map((s, i) => (
            <li key={s.n} className="hw-step" style={{ ['--i' as string]: i }}>
              <div className="hw-node-row">
                <span className="hw-node" aria-hidden><s.icon size={18} strokeWidth={1.8} /></span>
                <span className="hw-n" aria-hidden>{s.n}</span>
              </div>
              <h3><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
              <p>{s.text}</p>
              {i === 0 && <UploadUi />}
              {i === 1 && <ApprovalUi />}
              {i === 2 && <CounterUi active={seen} />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
