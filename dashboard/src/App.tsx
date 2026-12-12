import { Suspense, lazy, type ComponentType } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Loading } from './components/common';

function lazyExport<T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
) {
  return lazy(() => loader().then((mod) => ({ default: mod[key] as ComponentType })));
}

const LandingPage = lazyExport(() => import('./pages/Landing'), 'LandingPage');
// Alternative landing designs are split out so their code (GSAP for Cinematic) never loads on the main page.
const LandingClassicPage = lazyExport(() => import('./pages/LandingClassic'), 'LandingClassicPage');
const LandingCinematicPage = lazyExport(() => import('./pages/LandingCinematic'), 'LandingCinematicPage');
const Layout = lazyExport(() => import('./components/Layout'), 'Layout');
const LoginPage = lazyExport(() => import('./pages/Login'), 'LoginPage');
const RegisterPage = lazyExport(() => import('./pages/Register'), 'RegisterPage');
const OverviewPage = lazyExport(() => import('./pages/Overview'), 'OverviewPage');
const ScreensPage = lazyExport(() => import('./pages/Screens'), 'ScreensPage');
const ScreenDetailPage = lazyExport(() => import('./pages/ScreenDetail'), 'ScreenDetailPage');
const AdvertiserDetailPage = lazyExport(() => import('./pages/AdvertiserDetail'), 'AdvertiserDetailPage');
const AdvertisersPage = lazyExport(() => import('./pages/Advertisers'), 'AdvertisersPage');
const LeadsPage = lazyExport(() => import('./pages/Leads'), 'LeadsPage');
const TeamPage = lazyExport(() => import('./pages/Team'), 'TeamPage');
const ReportsPage = lazyExport(() => import('./pages/Reports'), 'ReportsPage');
const SettingsPage = lazyExport(() => import('./pages/Settings'), 'SettingsPage');
const ApprovalsPage = lazyExport(() => import('./pages/Approvals'), 'ApprovalsPage');
const ClientAdsPage = lazyExport(() => import('./pages/ClientAds'), 'ClientAdsPage');
const ClientAnalyticsPage = lazyExport(() => import('./pages/ClientAnalytics'), 'ClientAnalyticsPage');

function RouteFallback() {
  return <div className="center-screen"><Loading /></div>;
}

export function App() {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <RouteFallback />;

  if (!user) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route index element={<LandingPage />} />
          <Route path="/cinematic" element={<LandingCinematicPage />} />
          <Route path="/classic" element={<LandingClassicPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
        </Routes>
      </Suspense>
    );
  }

  // Advertiser logins get only their own portal.
  if (user.role === 'client') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route element={<Layout />}>
            <Route index element={<ClientAdsPage />} />
            <Route path="analytics" element={<ClientAnalyticsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<RouteFallback />}>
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
    </Suspense>
  );
}
