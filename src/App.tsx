import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/useApp';
import { MainLayout } from './layouts/MainLayout';
import { HomePage } from './pages/HomePage';
import { WelcomePage } from './pages/WelcomePage';

const BoardPage = lazy(() =>
  import('./pages/BoardPage').then((m) => ({ default: m.BoardPage })),
);
const SentenceBuilderPage = lazy(() =>
  import('./pages/SentenceBuilderPage').then((m) => ({
    default: m.SentenceBuilderPage,
  })),
);
const FavoritesPage = lazy(() =>
  import('./pages/FavoritesPage').then((m) => ({ default: m.FavoritesPage })),
);
const PhrasesPage = lazy(() =>
  import('./pages/PhrasesPage').then((m) => ({ default: m.PhrasesPage })),
);
const CaregiverPage = lazy(() =>
  import('./pages/CaregiverPage').then((m) => ({ default: m.CaregiverPage })),
);
const EmergencyDashboardPage = lazy(() =>
  import('./pages/EmergencyDashboardPage').then((m) => ({
    default: m.EmergencyDashboardPage,
  })),
);
const AdminIntegrationsPage = lazy(() =>
  import('./pages/AdminIntegrationsPage').then((m) => ({
    default: m.AdminIntegrationsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center text-base font-bold text-[var(--se-text-muted)]"
    >
      Loading…
    </div>
  );
}

function AppRoutes() {
  const { isReady, profile } = useApp();

  if (!isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--se-bg)] text-lg font-bold text-slate-900">
        SpeakEase…
      </div>
    );
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route
          path="/"
          element={
            profile.setupCompleted ? <Navigate to="/home" replace /> : <WelcomePage />
          }
        />
        <Route path="/setup" element={<WelcomePage />} />
        <Route element={<MainLayout />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/board/:categoryId" element={<BoardPage />} />
          <Route path="/builder" element={<SentenceBuilderPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/phrases" element={<PhrasesPage />} />
          <Route path="/caregiver" element={<CaregiverPage />} />
          <Route path="/emergency" element={<EmergencyDashboardPage />} />
          <Route path="/admin/integrations" element={<AdminIntegrationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
