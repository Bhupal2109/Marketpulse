import { Link } from 'react-router-dom';

function AuthLayout({ children, eyebrow, title, description, footer }) {
  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link className="auth-brand" to="/login" aria-label="MarketPulse CRM sign in">
          <span className="brand-mark">M</span>
          <span className="brand-name">MarketPulse<span>CRM</span></span>
        </Link>
        <div className="auth-aside-copy">
          <p className="auth-aside-kicker">Sales and marketing intelligence</p>
          <h1>Better relationships start with a clearer picture.</h1>
          <p>Bring your customer work into one calm, focused workspace.</p>
        </div>
        <p className="auth-aside-footer">MarketPulse CRM</p>
      </aside>
      <section className="auth-panel">
        <div className="auth-card">
          <p className="page-kicker">{eyebrow}</p>
          <h2>{title}</h2>
          <p className="auth-description">{description}</p>
          {children}
          {footer}
        </div>
      </section>
    </main>
  );
}

export default AuthLayout;
