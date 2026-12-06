import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';

/** Public advertiser registration. The account works only after our team approves it. */
export function RegisterPage() {
  const [f, setF] = useState({
    companyName: '', contactName: '', email: '', phone: '', city: '', businessType: '', message: '', password: '', confirm: '', website: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.password.length < 8) return setError('Password must be at least 8 characters.');
    if (f.password !== f.confirm) return setError('The two passwords don’t match.');
    setBusy(true);
    setError(null);
    try {
      await api.register({
        companyName: f.companyName.trim(), contactName: f.contactName.trim(), email: f.email.trim(), phone: f.phone.trim(),
        password: f.password, city: f.city.trim() || undefined, businessType: f.businessType.trim() || undefined,
        message: f.message.trim() || undefined, website: f.website || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err).replace(/^\w+: /, ''));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="center-screen login-bg">
        <div className="card login-card register-card">
          <div className="register-done-icon" aria-hidden>✓</div>
          <h1>Thanks, we’ve got your details</h1>
          <p className="muted">
            Our team will review your registration shortly. Once it’s approved you can sign in with <strong>{f.email.trim()}</strong> and
            the password you chose, then upload your first ad.
          </p>
          <div className="register-actions">
            <Link to="/" className="btn">Back to home</Link>
            <Link to="/login" className="btn btn-primary">Go to sign in</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="center-screen login-bg">
      <form className="card login-card register-card" onSubmit={submit}>
        <Link to="/" className="small">← Back to home</Link>
        <h1>Register as an advertiser</h1>
        <p className="muted">Tell us about your business. We’ll approve your account, then you can upload ads and track their plays.</p>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="form-row">
          <label className="field">
            <span className="field-label">Business name</span>
            <input className="input" required maxLength={255} value={f.companyName} onChange={set('companyName')} autoFocus autoComplete="organization" />
          </label>
          <label className="field">
            <span className="field-label">Your name</span>
            <input className="input" required maxLength={255} value={f.contactName} onChange={set('contactName')} autoComplete="name" />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            <span className="field-label">Email (your username)</span>
            <input className="input" type="email" required maxLength={255} value={f.email} onChange={set('email')} autoComplete="email" />
          </label>
          <label className="field">
            <span className="field-label">Phone</span>
            <input className="input" type="tel" required maxLength={20} value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="+91 98765 43210" />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            <span className="field-label">City <span className="muted">(optional)</span></span>
            <input className="input" maxLength={120} value={f.city} onChange={set('city')} autoComplete="address-level2" />
          </label>
          <label className="field">
            <span className="field-label">Type of business <span className="muted">(optional)</span></span>
            <input className="input" maxLength={255} value={f.businessType} onChange={set('businessType')} placeholder="e.g. Restaurant, Clinic, Retail" />
          </label>
        </div>
        <label className="field">
          <span className="field-label">What would you like to advertise? <span className="muted">(optional)</span></span>
          <textarea className="input" rows={2} maxLength={1000} value={f.message} onChange={set('message')} />
        </label>
        <div className="form-row">
          <label className="field">
            <span className="field-label">Password</span>
            <input className="input" type="password" required minLength={8} value={f.password} onChange={set('password')} autoComplete="new-password" />
            <span className="field-hint">At least 8 characters</span>
          </label>
          <label className="field">
            <span className="field-label">Confirm password</span>
            <input className="input" type="password" required minLength={8} value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
          </label>
        </div>
        {/* Honeypot for bots: hidden from people. */}
        <input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden value={f.website} onChange={set('website')} name="website" />

        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Register'}</button>
        <p className="small muted login-alt">Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
