import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import PasswordField from '../components/PasswordField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import { ApiError } from '../services/api.js';
import { validateLogin } from '../utils/authValidation.js';

function LoginPage() {
  const location = useLocation();
  const { login, loading: authLoading, sessionError, restoreSession } = useAuth();
  const [email, setEmail] = useState(location.state?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const formErrors = validateLogin({ email, password });
    setErrors(formErrors);
    setRequestError('');
    if (Object.keys(formErrors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      setPassword('');
    } catch (error) {
      setRequestError(error instanceof ApiError
        ? error.message
        : 'Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const registeredEmail = location.state?.registeredEmail;

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to your workspace"
      description="Use your MarketPulse account to continue."
      footer={(
        <p className="auth-switch">
          New to MarketPulse? <Link to="/register">Create an account</Link>
        </p>
      )}
    >
      {registeredEmail && (
        <div className="form-notice" role="status">
          Account created for {registeredEmail}. Sign in to continue.
        </div>
      )}
      {sessionError && (
        <div className="form-alert" role="alert">
          <p>{sessionError}</p>
          <button className="text-button" type="button" onClick={() => void restoreSession()}>
            Retry session check
          </button>
        </div>
      )}
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {requestError && <div className="form-alert" role="alert">{requestError}</div>}
        <div className="form-field">
          <label className="form-label" htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            name="email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            autoComplete="email"
            maxLength={254}
            required
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
          />
          {errors.email && <p className="field-error" id="login-email-error">{errors.email}</p>}
        </div>
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={event => setPassword(event.target.value)}
          autoComplete="current-password"
          error={errors.password}
        />
        <button className="button button-primary auth-submit" type="submit" disabled={submitting || authLoading}>
          {submitting || authLoading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}

export default LoginPage;
