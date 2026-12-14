import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <section className="not-found-page">
      <p className="page-kicker">404 · Page not found</p>
      <h2>We can’t find that page</h2>
      <p>The address may be outdated, or the page may have moved.</p>
      <Link className="button button-primary" to="/dashboard">Back to dashboard</Link>
    </section>
  );
}

export default NotFoundPage;
