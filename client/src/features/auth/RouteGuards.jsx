import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

function LoadingScreen() {
  return <div role="status" aria-live="polite">Загрузка…</div>;
}

export function ProtectedRoute({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

export function GuestRoute({ children }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

export function OnboardingRoute({ children }) {
  const { user, hasOnboardingSession, isLoading, onboardingDestination } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (user) return <Navigate to={onboardingDestination} replace />;
  if (!hasOnboardingSession) return <Navigate to="/register" replace />;
  return children;
}
