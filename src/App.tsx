import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/useApp';
import { MainLayout } from './layouts/MainLayout';
import { AdminIntegrationsPage } from './pages/AdminIntegrationsPage';
import { BoardPage } from './pages/BoardPage';
import { CaregiverPage } from './pages/CaregiverPage';
import { EmergencyDashboardPage } from './pages/EmergencyDashboardPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HomePage } from './pages/HomePage';
import { PhrasesPage } from './pages/PhrasesPage';
import { SentenceBuilderPage } from './pages/SentenceBuilderPage';
import { SettingsPage } from './pages/SettingsPage';
import { WelcomePage } from './pages/WelcomePage';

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
