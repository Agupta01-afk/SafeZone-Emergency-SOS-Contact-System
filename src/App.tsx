import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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

const ROUTE_TITLES: Record<string, string> = {
  '/': 'SOS Home Dashboard',
  '/contacts': 'Emergency Contacts',
  '/sos-preview': 'SOS Message Preview',
  '/setup': 'Safety Setup',
  '/profile': 'Profile',
  '/help': 'Help & Support',
};

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useSafeZone();
  if (authLoading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function DashboardLayout() {
  const location = useLocation();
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

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/contacts" element={<TrustedContacts />} />
            <Route path="/sos-preview" element={<MessagePreview />} />
            <Route path="/setup" element={<SafetySetup />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/help" element={<HelpSupport />} />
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
