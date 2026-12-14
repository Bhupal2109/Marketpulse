import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import AccessDeniedPage from '../pages/AccessDeniedPage.jsx';
import { hasRoleAccess } from '../utils/authRoles.js';

function SessionLoadingScreen() {
  return (
    <main className="auth-loading-page" role="status" aria-live="polite">
      <div className="auth-loading-card">
        <span className="auth-loading-spinner" aria-hidden="true" />
        <p>Checking your session…</p>
      </div>
    </main>
  );
}

export function PublicOnlyRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <SessionLoadingScreen />;
  if (!isAuthenticated) return <Outlet />;

  const destination = location.state?.from;
  const target = destination?.pathname?.startsWith('/')
    && !destination.pathname.startsWith('//')
    && destination.pathname !== '/login'
    && destination.pathname !== '/register'
    ? `${destination.pathname}${destination.search ?? ''}${destination.hash ?? ''}`
    : '/dashboard';

  return <Navigate to={target} replace />;
}

export function ProtectedRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <SessionLoadingScreen />;
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

export function RoleProtectedRoute({ allowedRoles }) {
  const { user } = useAuth();
  if (!hasRoleAccess(user, allowedRoles)) return <AccessDeniedPage />;
  return <Outlet />;
}
