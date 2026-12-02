import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/http.js";

const ACCESS_TOKEN_KEY = "sportylime.accessToken";
const ONBOARDING_TOKEN_KEY = "sportylime.onboardingToken";
const ONBOARDING_USER_KEY = "sportylime.onboardingUser";

const AuthContext = createContext(null);

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY) ?? sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function onboardingRequest(path, options) {
  return apiRequest(path, { ...options, token: sessionStorage.getItem(ONBOARDING_TOKEN_KEY) });
}

function readStoredUser() {
  try {
    return JSON.parse(sessionStorage.getItem(ONBOARDING_USER_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [onboardingUser, setOnboardingUser] = useState(readStoredUser);
  const [onboardingDestination, setOnboardingDestination] = useState("/dashboard");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    apiRequest("/auth/me", { token })
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch(() => {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      })
      .finally(() => setIsLoading(false));
  }, []);

  function storeOnboarding(result) {
    setOnboardingDestination("/dashboard");
    sessionStorage.setItem(ONBOARDING_TOKEN_KEY, result.onboardingToken);
    sessionStorage.setItem(ONBOARDING_USER_KEY, JSON.stringify(result.user));
    setOnboardingUser(result.user);
  }

  async function register(input) {
    const result = await apiRequest("/auth/register", { method: "POST", body: input });
    storeOnboarding(result);
  }

  async function login(input, rememberMe) {
    const result = await apiRequest("/auth/login", { method: "POST", body: input });
    if (result.onboardingRequired) {
      storeOnboarding(result);
      return { onboardingRequired: true };
    }

    const storage = rememberMe ? localStorage : sessionStorage;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    storage.setItem(ACCESS_TOKEN_KEY, result.token);
    setUser(result.user);
    return { onboardingRequired: false };
  }

  async function completeProfile(profile, destination = "/dashboard") {
    const token = sessionStorage.getItem(ONBOARDING_TOKEN_KEY);
    if (!token) {
      throw new Error("Сессия регистрации истекла. Зарегистрируйтесь снова");
    }

    const result = await apiRequest("/auth/profile", {
      method: "POST",
      body: profile,
      token
    });
    localStorage.setItem(ACCESS_TOKEN_KEY, result.token);
    sessionStorage.removeItem(ONBOARDING_TOKEN_KEY);
    sessionStorage.removeItem(ONBOARDING_USER_KEY);
    setOnboardingDestination(destination);
    setOnboardingUser(null);
    setUser(result.user);
  }

  function logout() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    setUser(null);
  }

  const value = useMemo(
    () => ({
      user,
      onboardingUser,
      onboardingDestination,
      hasOnboardingSession: Boolean(sessionStorage.getItem(ONBOARDING_TOKEN_KEY)),
      isLoading,
      register,
      login,
      completeProfile,
      setUser,
      logout
    }),
    [user, onboardingUser, onboardingDestination, isLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth должен использоваться внутри AuthProvider");
  }
  return context;
}
