import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Spinner, ToastHost } from './ui';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import AppShell from './pages/AppShell';
import Admin from './pages/Admin';
import Legal from './pages/Legal';
import { trackPageview, initTracker } from './tracker';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="center-page"><Spinner /></div>;
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

let trackerStarted = false;

export default function App() {
  const loc = useLocation();
  React.useEffect(() => {
    if (!trackerStarted) {
      trackerStarted = true;
      initTracker();
    }
  }, []);
  React.useEffect(() => {
    // the admin console is the operator's own traffic — don't pollute visitor stats
    if (!loc.pathname.startsWith('/admin')) trackPageview(loc.pathname);
  }, [loc.pathname]);
  return (
    <>
      <ToastHost />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
        <Route path="/app/*" element={<RequireAuth><AppShell /></RequireAuth>} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
