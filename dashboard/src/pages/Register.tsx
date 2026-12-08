import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api, errorMessage } from '../api';
import { BRAND } from '../components/common';
import { Button } from '../components/Button';
import { LEGAL } from '../components/landing/site';
import { AuthShell, PasswordInput } from '../components/AuthShell';

type FormState = {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  businessType: string;
  message: string;
  password: string;
  confirm: string;
  website: string;
};

type FieldKey = keyof FormState;

function passwordStrength(pw: string): { level: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { level: 0, label: '' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  const level = Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;
  const labels = ['', 'weak', 'fair', 'good', 'strong'] as const;
  return { level, label: labels[level] };
}

/** Public advertiser registration. The account works only after our team approves it. */
export function RegisterPage() {
  const [f, setF] = useState<FormState>({
    companyName: '', contactName: '', email: '', phone: '', city: '', businessType: '', message: '', password: '', confirm: '', website: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [done, setDone] = useState(false);

  const baseId = useId();
  const id = (k: string) => `${baseId}-${k}`;
  const alertRef = useRef<HTMLDivElement>(null);
  const refs = {
    companyName: useRef<HTMLInputElement>(null),
    contactName: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    phone: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };

  useEffect(() => {
    const prev = document.title;
    document.title = `Register · ${BRAND}`;
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [error]);

  const set = (k: FieldKey) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setF((s) => ({ ...s, [k]: value }));
    if (fieldErrors[k]) setFieldErrors((errs) => ({ ...errs, [k]: undefined }));
  };

  const strength = passwordStrength(f.password);
  const hasConfirm = f.confirm.length > 0;
  const matches = hasConfirm && f.password === f.confirm;
  const mismatch = hasConfirm && f.password !== f.confirm;

  const isFormValid =
    f.companyName.trim().length > 0 &&
    f.contactName.trim().length > 0 &&
    /^\S+@\S+\.\S+$/.test(f.email.trim()) &&
    f.phone.trim().length > 0 &&
    f.password.length >= 8 &&
    f.confirm === f.password;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Partial<Record<FieldKey, string>> = {};
    if (!f.companyName.trim()) errs.companyName = 'Business name is required.';
    if (!f.contactName.trim()) errs.contactName = 'Your name is required.';
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) errs.email = 'Enter a valid email address.';
    if (!f.phone.trim()) errs.phone = 'Phone number is required.';
    if (f.password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (f.password !== f.confirm) errs.confirm = 'Passwords don’t match.';

    setFieldErrors(errs);
    const order: (keyof typeof refs)[] = ['companyName', 'contactName', 'email', 'phone', 'password', 'confirm'];
    const firstBad = order.find((k) => errs[k]);
    if (firstBad) {
      if (errs.password || errs.confirm) setError(errs.password || errs.confirm || null);
      refs[firstBad].current?.focus();
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await api.register({
        companyName: f.companyName.trim(),
        contactName: f.contactName.trim(),
        email: f.email.trim(),
        phone: f.phone.trim(),
        password: f.password,
        city: f.city.trim() || undefined,
        businessType: f.businessType.trim() || undefined,
        message: f.message.trim() || undefined,
        website: f.website || undefined,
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
      <AuthShell>
        <div className="auth-panel auth-done" role="status">
          <div className="done-icon" aria-hidden><Check size={26} strokeWidth={2.5} /></div>
          <h1>Thanks, we’ve got your <em>details</em></h1>
          <p className="auth-lead">
            Our team will review your registration shortly. Once it’s approved you can sign in with <strong>{f.email.trim()}</strong> and
            the password you chose, then upload your first ad.
          </p>
          <div className="register-actions">
            <Button to="/" variant="secondary">Back to home</Button>
            <Button to="/login" variant="primary">Go to sign in</Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell wide align="top">
      <div className="auth-back-row">
        <Link to="/" className="auth-back">
          <ArrowLeft size={14} aria-hidden /> Back to home
        </Link>
      </div>
      <div className="auth-head">
        <h1>Register as an <em>advertiser</em></h1>
        <p className="auth-lead">Tell us about your business. We’ll approve your account, then you can upload ads and track plays.</p>
      </div>
      <form className="form register-form" onSubmit={submit} noValidate>
        {error && (
          <div ref={alertRef} className="auth-alert" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{error}</span>
          </div>
        )}

        <div className="form-section-label">Your business</div>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor={id('company')}>Business name *</label>
            <input
              ref={refs.companyName}
              id={id('company')}
              className="input"
              required
              maxLength={255}
              value={f.companyName}
              onChange={set('companyName')}
              autoFocus
              autoComplete="organization"
              aria-invalid={Boolean(fieldErrors.companyName)}
              aria-describedby={fieldErrors.companyName ? id('company-err') : undefined}
            />
            {fieldErrors.companyName && <span id={id('company-err')} className="field-error" role="alert">{fieldErrors.companyName}</span>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor={id('name')}>Your name *</label>
            <input
              ref={refs.contactName}
              id={id('name')}
              className="input"
              required
              maxLength={255}
              value={f.contactName}
              onChange={set('contactName')}
              autoComplete="name"
              aria-invalid={Boolean(fieldErrors.contactName)}
              aria-describedby={fieldErrors.contactName ? id('name-err') : undefined}
            />
            {fieldErrors.contactName && <span id={id('name-err')} className="field-error" role="alert">{fieldErrors.contactName}</span>}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor={id('city')}>City <span className="field-opt">(optional)</span></label>
            <input id={id('city')} className="input" maxLength={120} value={f.city} onChange={set('city')} autoComplete="address-level2" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor={id('type')}>Type of business <span className="field-opt">(optional)</span></label>
            <input id={id('type')} className="input" maxLength={255} value={f.businessType} onChange={set('businessType')} placeholder="e.g. Restaurant, Clinic, Retail" />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={id('msg')}>What would you like to advertise? <span className="field-opt">(optional)</span></label>
          <textarea id={id('msg')} className="input" rows={2} maxLength={1000} value={f.message} onChange={set('message')} />
        </div>

        <div className="form-section-label">Your login</div>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor={id('email')}>Email (your username) *</label>
            <input
              ref={refs.email}
              id={id('email')}
              className="input"
              type="email"
              required
              maxLength={255}
              value={f.email}
              onChange={set('email')}
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? id('email-err') : undefined}
            />
            {fieldErrors.email && <span id={id('email-err')} className="field-error" role="alert">{fieldErrors.email}</span>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor={id('phone')}>Phone *</label>
            <input
              ref={refs.phone}
              id={id('phone')}
              className="input"
              type="tel"
              inputMode="tel"
              required
              maxLength={20}
              value={f.phone}
              onChange={set('phone')}
              autoComplete="tel"
              placeholder="+91 98765 43210"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={fieldErrors.phone ? id('phone-err') : undefined}
            />
            {fieldErrors.phone && <span id={id('phone-err')} className="field-error" role="alert">{fieldErrors.phone}</span>}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label className="field-label" htmlFor={id('pw')}>Password *</label>
            <PasswordInput
              ref={refs.password}
              id={id('pw')}
              required
              minLength={8}
              value={f.password}
              onChange={set('password')}
              autoComplete="new-password"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={`${id('pw-hint')}${fieldErrors.password ? ` ${id('pw-err')}` : ''}`}
            />
            {f.password.length > 0 && (
              <div className="pw-meter" data-level={strength.level} aria-live="polite">
                <div className="pw-bars" aria-hidden>
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={`pw-bar ${strength.level >= n ? 'is-on' : ''}`} />
                  ))}
                </div>
                <span className="pw-label">{strength.label}</span>
              </div>
            )}
            <span className="field-hint" id={id('pw-hint')}>At least 8 characters</span>
            {fieldErrors.password && <span id={id('pw-err')} className="field-error" role="alert">{fieldErrors.password}</span>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor={id('confirm')}>Confirm password *</label>
            <PasswordInput
              ref={refs.confirm}
              id={id('confirm')}
              required
              minLength={8}
              value={f.confirm}
              onChange={set('confirm')}
              autoComplete="new-password"
              aria-invalid={mismatch || Boolean(fieldErrors.confirm)}
              aria-describedby={hasConfirm || fieldErrors.confirm ? id('pw-match') : undefined}
            />
            {matches && (
              <span className="field-match is-ok" id={id('pw-match')} role="status">
                <Check size={13} strokeWidth={2.5} aria-hidden /> Passwords match
              </span>
            )}
            {(mismatch || fieldErrors.confirm) && (
              <span className="field-match is-bad" id={id('pw-match')} role="alert">
                {fieldErrors.confirm || 'Passwords don’t match'}
              </span>
            )}
          </div>
        </div>
        {/* Honeypot for bots: hidden from people. */}
<<<<<<< HEAD
        <input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} name="website" />
=======
        <input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden value={f.website} onChange={set('website')} name="hp_extra_field" data-lpignore="true" data-1p-ignore />
>>>>>>> 5d72257 (Register: don't reject autofilled honeypot, rename field)

        <p className="auth-terms">
          By creating an account you agree to our <a href={LEGAL.terms}>Terms</a> and <a href={LEGAL.privacy}>Privacy Policy</a>.
        </p>

        <div className="auth-submit-sticky">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            block
            arrow
            loading={busy}
            disabled={!isFormValid}
            className="auth-submit"
          >
            <span>Create my account</span>
            <ArrowRight size={18} aria-hidden />
          </Button>
        </div>
      </form>
      <p className="auth-alt">Already have an account? <Link to="/login">Sign in</Link></p>
    </AuthShell>
  );
}
