import { useAuth } from '../context/AuthContext.jsx';

function AccessDeniedPage() {
  const { logout } = useAuth();

  return (
    <main className="access-denied-page">
      <section>
        <p className="page-kicker">Access denied</p>
        <h1>This page is not available for your role.</h1>
        <p>Contact your workspace administrator if you believe you should have access.</p>
        <button className="button button-primary" type="button" onClick={logout}>
          Sign out
        </button>
      </section>
    </main>
  );
}

export default AccessDeniedPage;
