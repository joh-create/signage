import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { Loading } from './components/common';
import { LoginPage } from './pages/Login';
import { LandingPage } from './pages/Landing';
import { RegisterPage } from './pages/Register';
import { OverviewPage } from './pages/Overview';
import { ScreensPage } from './pages/Screens';
import { ScreenDetailPage } from './pages/ScreenDetail';
import { AdvertiserDetailPage } from './pages/AdvertiserDetail';
import { AdvertisersPage } from './pages/Advertisers';
import { LeadsPage } from './pages/Leads';
import { TeamPage } from './pages/Team';
import { ReportsPage } from './pages/Reports';
import { SettingsPage } from './pages/Settings';
import { ApprovalsPage } from './pages/Approvals';
import { ClientAdsPage } from './pages/ClientAds';
import { ClientAnalyticsPage } from './pages/ClientAnalytics';

export function App() {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <div className="center-screen"><Loading /></div>;

  if (!user) {
    return (
      <Routes>
        <Route index element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    );
  }

  // Advertiser logins get only their own portal.
  if (user.role === 'client') {
    return (
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route element={<Layout />}>
          <Route index element={<ClientAdsPage />} />
          <Route path="analytics" element={<ClientAnalyticsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="screens" element={<ScreensPage />} />
        <Route path="screens/:id" element={<ScreenDetailPage />} />
        <Route path="ads" element={<Navigate to="/advertisers" replace />} />
        <Route path="media" element={<Navigate to="/advertisers" replace />} />
        <Route path="advertisers" element={<AdvertisersPage />} />
        <Route path="advertisers/:id" element={<AdvertiserDetailPage />} />
        <Route path="leads" element={<LeadsPage />} />
        {(user.role === 'admin' || user.role === 'manager') && <Route path="team" element={<TeamPage />} />}
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
