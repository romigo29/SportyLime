import { AppRouter } from "./router.jsx";
import { AuthProvider } from "../features/auth/AuthContext.jsx";

export function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}

