// Builds earlier landing designs from git history as self-contained bundles in public/designs/<name>/.
// Each is isolated (own CSS, hash router) so old class names never clash with the current landing.
//   node scripts/build-legacy-designs.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const DESIGNS = [
  { name: 'original', commit: 'a5fb19a', label: 'Original' },
  { name: 'dark-v1', commit: '3000cd3', label: 'Dark v1' },
  { name: 'dark-v2', commit: '07944fb', label: 'Dark v2' },
  { name: 'cinematic', commit: 'de2a0b8', label: 'Cinematic' },
];
const dash = path.resolve('.');
const repo = path.resolve('..');
const sh = (cmd, cwd = dash) => execSync(cmd, { cwd, stdio: 'inherit' });

const SWITCH_CSS = `.dsw{position:fixed;left:16px;bottom:16px;z-index:99999;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:rgba(22,11,38,.88);border:1px solid rgba(255,255,255,.16);box-shadow:0 12px 32px -12px rgba(0,0,0,.6);font:600 12px/1 system-ui,sans-serif}.dsw span{padding:0 8px 0 10px;color:rgba(255,255,255,.55);letter-spacing:.06em;text-transform:uppercase;font-size:10px}.dsw a{padding:8px 12px;border-radius:999px;color:rgba(255,255,255,.8);text-decoration:none}.dsw a:hover{background:rgba(255,255,255,.1);color:#fff}.dsw a.on{background:#fff;color:#1a0d2c}`;

for (const d of DESIGNS) {
  const tmp = path.join(dash, '.legacy', d.name);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  sh(`git archive ${d.commit} dashboard/src dashboard/index.html dashboard/tsconfig.json | tar -x -C "${tmp}" --strip-components=1`, repo);
  const mainPath = path.join(tmp, 'src', 'main.tsx');
  const cssImports = fs.readFileSync(mainPath, 'utf8').split('\n').filter((l) => /^import '.*\.css';$/.test(l)).join('\n');
  const links = [['New', '/'], ['Classic', '/classic'], ...DESIGNS.map((x) => [x.label, `/designs/${x.name}/index.html`])];
  fs.writeFileSync(mainPath, `import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { LandingPage } from './pages/Landing';
${cssImports}

/** Links that leave the landing (login, register) go to the real app. */
function Leave() {
  useEffect(() => { window.location.replace(window.location.hash.replace(/^#/, '') || '/'); }, []);
  return null;
}
const LINKS: [string, string][] = ${JSON.stringify(links)};
function Switch() {
  const here = window.location.pathname;
  return (
    <nav className="dsw" aria-label="Landing design">
      <span>Design</span>
      {LINKS.map(([label, href]) => <a key={href} href={href} className={here === href ? 'on' : undefined}>{label}</a>)}
    </nav>
  );
}
const style = document.createElement('style');
style.textContent = ${JSON.stringify(SWITCH_CSS)};
document.head.appendChild(style);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route index element={<LandingPage />} />
        <Route path="*" element={<Leave />} />
      </Routes>
    </HashRouter>
    <Switch />
  </StrictMode>,
);
`);
  const out = path.join(dash, 'public', 'designs', d.name);
  sh(`npx vite build "${tmp}" --base /designs/${d.name}/ --outDir "${out}" --emptyOutDir`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
fs.rmSync(path.join(dash, '.legacy'), { recursive: true, force: true });
