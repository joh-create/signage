import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { useAuth } from '../auth';
import { errorMessage } from '../api';
import { BRAND } from '../components/common';
import { Button } from '../components/Button';
import { AuthShell, PasswordInput } from '../components/AuthShell';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const emailId = useId();
  const emailErrId = useId();
  const pwId = useId();
  const pwErrId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = `Sign in · ${BRAND}`;
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [error]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrs: { email?: string; password?: string } = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) nextErrs.email = 'Enter a valid email address.';
    if (!password) nextErrs.password = 'Enter your password.';
    setFieldErrors(nextErrs);
    if (nextErrs.email) { emailRef.current?.focus(); return; }
    if (nextErrs.password) { pwRef.current?.focus(); return; }

    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="auth-back-row">
        <Link to="/" className="auth-back">
          <ArrowLeft size={14} aria-hidden /> Back to home
        </Link>
      </div>
      <div className="auth-head">
        <h1>Welcome <em>back</em></h1>
        <p className="auth-lead">Advertisers and team members sign in here.</p>
      </div>
      <form className="form" onSubmit={submit} noValidate>
        {error && (
          <div ref={alertRef} className="auth-alert" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{error}</span>
          </div>
        )}
        <div className="field">
          <label className="field-label" htmlFor={emailId}>Email</label>
          <span className="input-lead">
            <Mail size={18} className="input-lead-icon" aria-hidden />
            <input
              ref={emailRef}
              id={emailId}
              className="input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((s) => ({ ...s, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? emailErrId : undefined}
              autoFocus
              placeholder="you@company.com"
            />
          </span>
          {fieldErrors.email && <span id={emailErrId} className="field-error" role="alert">{fieldErrors.email}</span>}
        </div>
        <div className="field">
          <label className="field-label" htmlFor={pwId}>Password</label>
          <PasswordInput
            ref={pwRef}
            id={pwId}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((s) => ({ ...s, password: undefined }));
            }}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? pwErrId : undefined}
          />
          {fieldErrors.password && <span id={pwErrId} className="field-error" role="alert">{fieldErrors.password}</span>}
        </div>
        <Button type="submit" variant="primary" size="lg" block arrow loading={busy} className="auth-submit">
          <span>Sign in</span>
          <ArrowRight size={18} aria-hidden />
        </Button>
      </form>
      <p className="auth-alt">New advertiser? <Link to="/register">Create an account</Link></p>
    </AuthShell>
  );
}
