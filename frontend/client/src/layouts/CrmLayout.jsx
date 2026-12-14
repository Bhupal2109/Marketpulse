import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const navigation = [
  { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
  { label: 'Companies', path: '/companies', icon: 'companies' },
  { label: 'Contacts', path: '/contacts', icon: 'contacts' },
  { label: 'Leads', path: '/leads', icon: 'leads' },
  { label: 'Campaigns', path: '/campaigns', icon: 'campaigns' },
  { label: 'Tasks', path: '/tasks', icon: 'tasks' },
  { label: 'Notifications', path: '/notifications', icon: 'notifications' },
  { label: 'Settings', path: '/settings', icon: 'settings' },
];

function NavigationIcon({ name }) {
  const paths = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    companies: <><path d="M4 21V5a2 2 0 0 1 2-2h8v18" /><path d="M14 9h4a2 2 0 0 1 2 2v10M8 7h2M8 11h2M8 15h2M17 13h.01M17 17h.01M2 21h20" /></>,
    contacts: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" /></>,
    leads: <><path d="M4 19V5M4 19h16" /><path d="m7 15 4-4 3 2 5-6" /><path d="M15 7h4v4" /></>,
    campaigns: <><path d="m3 11 18-5-5 18-4-8-9-5Z" /><path d="m12 16 4-5" /></>,
    tasks: <><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M9 4.5h6M8 11h8M8 15h5" /></>,
    notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.2 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.2a7 7 0 0 1 0 1.9Z" /></>,
  };

  return (
    <svg aria-hidden="true" className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function pageTitle(pathname) {
  return navigation.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))?.label ?? 'Not found';
}

function CrmLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const location = useLocation();
  const { user, logout } = useAuth();
  const userInitials = user?.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase() || 'U';

  return (
    <div className={`crm-shell${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-sidebar-open' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <Link className="brand" to="/dashboard" aria-label="MarketPulse CRM home">
          <span className="brand-mark">M</span>
          <span className="brand-name">MarketPulse<span>CRM</span></span>
        </Link>

        <div className="sidebar-section-label">Workspace</div>
        <nav className="sidebar-nav" aria-label="Workspace">
          {navigation.map(({ label, path, icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/dashboard'}
              aria-label={label}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? label : undefined}
            >
              <NavigationIcon name={icon} />
              <span className="nav-link-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help-mark" aria-hidden="true">?</div>
          <div className="sidebar-help-copy">
            <strong>Need a hand?</strong>
            <span>Help center</span>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <button
          className="sidebar-scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              className="icon-button desktop-sidebar-toggle"
              type="button"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(value => !value)}
            >
              <span aria-hidden="true">{collapsed ? '›' : '‹'}</span>
            </button>
            <button
              className="icon-button mobile-menu-toggle"
              type="button"
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(value => !value)}
            >
              <span aria-hidden="true">☰</span>
            </button>
            <div>
              <p className="topbar-eyebrow">Workspace</p>
              <h1 className="topbar-title">{pageTitle(location.pathname)}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <span className="topbar-date">Sales &amp; marketing workspace</span>
            <div className="account-menu">
              <button
                className="user-menu-placeholder"
                type="button"
                aria-label="Open account menu"
                aria-expanded={userMenuOpen}
                aria-controls="account-menu-panel"
                onClick={() => setUserMenuOpen(open => !open)}
              >
                <span className="user-avatar">{userInitials}</span>
                <span className="user-menu-label">{user?.name ?? 'Account'}</span>
                <span className="user-menu-chevron" aria-hidden="true">⌄</span>
              </button>
              {userMenuOpen && (
                <div className="user-menu-panel" id="account-menu-panel">
                  <strong>{user?.name}</strong>
                  <span>{user?.email}</span>
                  <button
                    className="logout-button"
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default CrmLayout;
