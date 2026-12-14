import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PasswordField from '../components/PasswordField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import { ApiError } from '../services/api.js';
import { validateRegistration } from '../utils/authValidation.js';

function RegisterPage() {
  const navigate = useNavigate();
  const { register: registerAccount } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const formErrors = validateRegistration({ name, email, password });
    setErrors(formErrors);
    setRequestError('');
    if (Object.keys(formErrors).length > 0) return;

    setLoading(true);
    try {
      const response = await registerAccount({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      const registeredEmail = response?.data?.user?.email;
      if (typeof registeredEmail !== 'string') {
        throw new ApiError('The registration response did not include the new account.', 502);
      }
      setPassword('');
      navigate('/login', { replace: true, state: { registeredEmail } });
    } catch (error) {
      setRequestError(error instanceof ApiError
        ? error.message
        : 'Unable to reach the server. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Get started"
      title="Create your account"
      description="Set up your MarketPulse workspace access."
      footer={(
        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      )}
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {requestError && <div className="form-alert" role="alert">{requestError}</div>}
        <div className="form-field">
          <label className="form-label" htmlFor="register-name">Full name</label>
          <input
            id="register-name"
            name="name"
            type="text"
            value={name}
            onChange={event => setName(event.target.value)}
            autoComplete="name"
            maxLength={120}
            required
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'register-name-error' : undefined}
          />
          {errors.name && <p className="field-error" id="register-name-error">{errors.name}</p>}
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="register-email">Email address</label>
          <input
            id="register-email"
            name="email"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            autoComplete="email"
            maxLength={254}
            required
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
          />
          {errors.email && <p className="field-error" id="register-email-error">{errors.email}</p>}
        </div>
        <PasswordField
          id="register-password"
          label="Password"
          value={password}
          onChange={event => setPassword(event.target.value)}
          autoComplete="new-password"
          error={errors.password}
        />
        <p className="password-hint">Use at least 8 characters. Passwords are never saved in this browser.</p>
        <button className="button button-primary auth-submit" type="submit" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}

export default RegisterPage;
