import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { SafeZoneProvider, useSafeZone } from './context/SafeZoneContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Sidebar } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/Toast';
import { Dashboard } from './pages/Dashboard';
import { TrustedContacts } from './pages/TrustedContacts';
import { MessagePreview } from './pages/MessagePreview';
import { SafetySetup } from './pages/SafetySetup';
import { Profile } from './pages/Profile';
import { HelpSupport } from './pages/HelpSupport';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { AdminRecovery } from './pages/AdminRecovery';

const ROUTE_TITLES: Record<string, string> = {
  '/': 'SOS Home Dashboard',
  '/contacts': 'Emergency Contacts',
  '/sos-preview': 'SOS Alert & Message Center',
  '/setup': 'Safety Setup',
  '/profile': 'Profile & Security',
  '/help': 'Help & Support',
  '/privacy': 'Privacy & Data Practices',
};

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useSafeZone();
  if (authLoading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function PrivacyRoute() {
  const { user, authLoading } = useSafeZone();
  if (authLoading) return null;
  if (user) {
    return <DashboardLayout />;
  }
  return <HelpSupport standalone />;
}

function DashboardLayout() {
  const location = useLocation();
  const { isOffline } = useSafeZone();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'SafeZone';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Navbar
          pageTitle={pageTitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-amber-900 flex items-center gap-2"
          >
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>
              You are currently offline. Saving changes and live provider delivery require an internet connection; direct phone calls and device SMS links remain available.
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/contacts" element={<TrustedContacts />} />
            <Route path="/sos-preview" element={<MessagePreview />} />
            <Route path="/setup" element={<SafetySetup />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/help" element={<HelpSupport />} />
            <Route path="/privacy" element={<HelpSupport />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SafeZoneProvider>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <Register />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPassword />
              </PublicOnlyRoute>
            }
          />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/admin-recovery" element={<AdminRecovery />} />
          <Route path="/privacy" element={<PrivacyRoute />} />

          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          />
        </Routes>
        <ToastContainer />
      </SafeZoneProvider>
    </BrowserRouter>
  );
}
