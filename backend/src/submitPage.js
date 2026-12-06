// Self-contained mobile page served at /submit/:token — the destination of each screen's QR code.
// No build step and no SPA dependency, so the QR works on its own. The dashboard redesign can
// restyle this later; it already does the full upload → submit flow against /api/v1/public.
export const submitPageHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>Submit your ad</title>
<style>
  :root { --bg:#0b1020; --card:#151b2e; --ink:#eef2ff; --muted:#9aa4c4; --line:#263050; --brand:#6366f1; --ok:#22c55e; --bad:#ef4444; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:480px; margin:0 auto; padding:24px 18px 48px; }
  h1 { font-size:22px; margin:8px 0 2px; }
  .sub { color:var(--muted); font-size:14px; margin:0 0 20px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:18px; }
  label { display:block; font-size:13px; color:var(--muted); margin:14px 0 6px; }
  input, select { width:100%; padding:12px 14px; border-radius:10px; border:1px solid var(--line); background:#0e1428; color:var(--ink); font-size:16px; }
  input:focus, select:focus { outline:2px solid var(--brand); border-color:var(--brand); }
  .file { padding:16px; border:1.5px dashed var(--line); border-radius:12px; text-align:center; color:var(--muted); }
  button { width:100%; margin-top:20px; padding:14px; border:0; border-radius:12px; background:var(--brand); color:#fff; font-size:16px; font-weight:600; }
  button:disabled { opacity:.5; }
  .bar { height:8px; background:#0e1428; border-radius:6px; overflow:hidden; margin-top:14px; display:none; }
  .bar > i { display:block; height:100%; width:0; background:var(--brand); transition:width .2s; }
  .msg { margin-top:16px; padding:12px 14px; border-radius:10px; font-size:14px; display:none; }
  .msg.ok { background:rgba(34,197,94,.12); color:#86efac; display:block; }
  .msg.bad { background:rgba(239,68,68,.12); color:#fca5a5; display:block; }
  .req { color:#f87171; }
  .center { text-align:center; padding:40px 0; color:var(--muted); }
</style>
</head>
<body>
<div class="wrap">
  <div id="app" class="center">Loading…</div>
</div>
<script>
const token = decodeURIComponent(location.pathname.replace(/^\\/submit\\//, '').replace(/\\/$/, ''));
const API = '/api/v1/public/screen/' + encodeURIComponent(token);
const el = (id) => document.getElementById(id);

async function init() {
  let info;
  try {
    const res = await fetch(API);
    if (!res.ok) throw 0;
    info = await res.json();
  } catch { el('app').innerHTML = '<h1>Code not active</h1><p class="sub">This screen is not accepting submissions right now.</p>'; return; }
  const maxMb = Math.round(info.maxBytes / 1048576);
  el('app').innerHTML = \`
    <h1>Advertise on this screen</h1>
    <p class="sub">Submitting for <b>\${esc(info.screenName)}</b>\${info.venueName ? ' · ' + esc(info.venueName) : ''}. We review every ad; approved ads play on this screen shortly.</p>
    <div class="card">
      <label>Your name <span class="req">*</span></label><input id="contactName" maxlength="255" />
      <label>Phone <span class="req">*</span></label><input id="phone" inputmode="tel" maxlength="40" />
      <label>Email</label><input id="email" type="email" maxlength="255" />
      <label>Company name</label><input id="companyName" maxlength="255" />
      <label>Type of business</label><input id="businessType" maxlength="255" placeholder="e.g. Cafe, Gym, Salon" />
      <label>Your ad (image or video up to \${info.maxVideoSeconds}s, max \${maxMb} MB) <span class="req">*</span></label>
      <label class="file" for="file" id="fileLabel">Tap to choose an image or video</label>
      <input id="file" type="file" accept="\${info.accept.join(',')}" style="display:none" />
      <div class="bar" id="bar"><i id="barFill"></i></div>
      <button id="go">Submit my ad</button>
      <div class="msg" id="msg"></div>
    </div>\`;
  el('file').addEventListener('change', () => {
    const f = el('file').files[0];
    el('fileLabel').textContent = f ? f.name + ' · ' + (f.size/1048576).toFixed(1) + ' MB' : 'Tap to choose an image or video';
  });
  el('go').addEventListener('click', () => submit(info));
}

function esc(s){ return String(s).replace(/[&<>"']/g, (c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function show(kind, text){ const m = el('msg'); m.className = 'msg ' + kind; m.textContent = text; }

async function videoDuration(file){
  return new Promise((resolve)=>{
    const v = document.createElement('video'); v.preload='metadata';
    v.onloadedmetadata = ()=>{ URL.revokeObjectURL(v.src); resolve(Math.round((v.duration||0)*1000)); };
    v.onerror = ()=>resolve(null); v.src = URL.createObjectURL(file);
  });
}

function putFile(url, headers, file){
  return new Promise((resolve, reject)=>{
    const xhr = new XMLHttpRequest(); xhr.open('PUT', url);
    for (const k in headers) xhr.setRequestHeader(k, headers[k]);
    xhr.upload.onprogress = (e)=>{ if(e.lengthComputable){ el('bar').style.display='block'; el('barFill').style.width = Math.round(e.loaded/e.total*100)+'%'; } };
    xhr.onload = ()=> (xhr.status>=200 && xhr.status<300) ? resolve() : reject(new Error('Upload failed'));
    xhr.onerror = ()=>reject(new Error('Upload failed')); xhr.send(file);
  });
}

async function submit(info){
  const file = el('file').files[0];
  const contactName = el('contactName').value.trim();
  const phone = el('phone').value.trim();
  if (!contactName || !phone) return show('bad', 'Please enter your name and phone.');
  if (!file) return show('bad', 'Please choose your ad image or video.');
  if (file.size > info.maxBytes) return show('bad', 'That file is too large.');
  const go = el('go'); go.disabled = true; show('ok', 'Uploading…');
  try {
    const u = await (await fetch(API + '/upload-url', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ filename:file.name, mimeType:file.type, sizeBytes:file.size }) })).json();
    if (u.error) throw new Error(u.error.message);
    await putFile(u.uploadUrl, u.headers, file);
    const durationMs = file.type.startsWith('video/') ? await videoDuration(file) : undefined;
    const res = await fetch(API + '/submit', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ submissionId:u.submissionId, contactName, phone, email:el('email').value.trim(),
        companyName:el('companyName').value.trim(), businessType:el('businessType').value.trim(), durationMs }) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error ? out.error.message : 'Submission failed');
    el('app').innerHTML = '<h1>Thank you! 🎉</h1><p class="sub">Your ad has been received. Our team will review it, and once approved it will play on this screen shortly. We may contact you about advertising with us.</p>';
  } catch (e) {
    show('bad', e.message || 'Something went wrong. Please try again.'); go.disabled = false;
  }
}
init();
</script>
</body>
</html>`;
