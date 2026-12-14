import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import CrmLayout from './layouts/CrmLayout.jsx';
import CompaniesPage from './pages/CompaniesPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import {
  ProtectedRoute,
  PublicOnlyRoute,
  RoleProtectedRoute,
} from './routes/ProtectedRoute.jsx';
import { CRM_ROLES } from './utils/authRoles.js';

const placeholderPages = [
  { path: 'contacts', title: 'Contacts', description: 'Manage the people connected to your customer accounts.' },
  { path: 'leads', title: 'Leads', description: 'Track prospective customers and their progress.' },
  { path: 'campaigns', title: 'Campaigns', description: 'Plan and review your marketing campaigns.' },
  { path: 'tasks', title: 'Tasks', description: 'Keep follow-ups and team work organized.' },
  { path: 'notifications', title: 'Notifications', description: 'Stay up to date with important CRM activity.' },
  { path: 'settings', title: 'Settings', description: 'Manage your workspace preferences.' },
];

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleProtectedRoute allowedRoles={CRM_ROLES} />}>
              <Route element={<CrmLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route
                  path="dashboard"
                  element={<DashboardPage />}
                />
                <Route
                  path="companies"
                  element={<CompaniesPage />}
                />
                {placeholderPages.map(({ path, title, description }) => (
                  <Route
                    key={path}
                    path={path}
                    element={<PlaceholderPage title={title} description={description} />}
                  />
                ))}
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
