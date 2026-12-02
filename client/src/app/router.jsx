import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext.jsx";
import { GuestRoute, OnboardingRoute, ProtectedRoute } from "../features/auth/RouteGuards.jsx";
import { DashboardLayout, DashboardPage } from "../pages/DashboardPage/DashboardPage.jsx";
import { AdminPage } from "../features/training/AdminPage.jsx";
import { CalendarPage } from "../features/training/CalendarPage.jsx";
import { ExercisesPage } from "../features/training/ExercisesPage.jsx";
import { GoalsPage } from "../features/training/GoalsPage.jsx";
import { HistoryPage, ProgressPage } from "../features/training/ProgressPage.jsx";
import { ProfilePage } from "../features/training/ProfilePage.jsx";
import { SessionPage } from "../features/training/SessionPage.jsx";
import { WorkoutEditorPage, WorkoutsPage } from "../features/training/WorkoutsPage.jsx";
import { WeekPlanPage } from "../features/training/WeekPlanPage.jsx";
import { MuscleLoadPage } from "../features/training/MuscleLoadPage.jsx";
import { LoginPage } from "../pages/LoginPage/LoginPage.jsx";
import { ProfileSetupPage } from "../pages/ProfileSetupPage/ProfileSetupPage.jsx";
import { RegisterPage } from "../pages/RegisterPage/RegisterPage.jsx";
import { WelcomePage } from "../pages/WelcomePage/WelcomePage.jsx";

function DashboardHome() {
  const { user } = useAuth();
  return user.role === "admin" ? <Navigate to="/dashboard/admin" replace /> : <DashboardPage />;
}

// Route declarations stay in one place so pages remain independent of navigation setup.
export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<WelcomePage />} />
      <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/setup-profile" element={<OnboardingRoute><ProfileSetupPage /></OnboardingRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<DashboardHome />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="workouts" element={<WorkoutsPage />} />
        <Route path="workouts/new" element={<WorkoutEditorPage />} />
        <Route path="workouts/week" element={<WeekPlanPage />} />
        <Route path="workouts/:workoutId/edit" element={<WorkoutEditorPage />} />
        <Route path="exercises" element={<ExercisesPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="calendar/session/:sessionId" element={<SessionPage key="active-session" />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="history/load" element={<MuscleLoadPage />} />
        <Route path="history/:sessionId" element={<SessionPage key="history-session" readOnly />} />
        <Route path="admin" element={<Navigate to="/dashboard/admin/stats" replace />} />
        <Route path="admin/:section" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

