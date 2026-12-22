/**
 * AuthContext.jsx — Global authentication state for the RepoSpec frontend.
 *
 * What it stores:
 *   user  : { id, username, email, githubUsername } | null
 *   token : JWT string | null
 *
 * Persistence:
 *   Both token and user are mirrored in localStorage so that a page refresh
 *   restores the session and verifies it with GET /api/v1/auth/me.
 *
 * Login flows:
 *   1. Email/password: Login.jsx calls login() → POST /api/v1/auth/login
 *   2. GitHub OAuth:   OAuthSuccessHandler redirects after connecting GitHub
 *   3. Registration:   Register.jsx calls register() → POST /api/v1/auth/register
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { loginUserApi, registerUser, fetchCurrentUser } from "../utils/axios/userApi";

const AuthContext = createContext(null);

const mapAuthResponseToUser = (data) => ({
  id: data.userid ?? data.id ?? null,
  username: data.username ?? "",
  email: data.email ?? "",
  githubUsername: data.githubUsername ?? null,
  githubConnected: Boolean(data.githubConnected ?? data.githubUsername),
});

/**
 * AuthProvider — wraps the entire app (in App.jsx) to make auth state
 * available to any descendant via useAuth().
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser]       = useState(null);
  const [token, setToken]     = useState(null);
  const [loading, setLoading] = useState(true); // true during hydration from localStorage

  /**
   * On mount: hydrate state from localStorage and validate token via /auth/me.
   */
  useEffect(() => {
    let active = true;

    const hydrateSession = async () => {
      const storedToken = localStorage.getItem("token");
      const storedUser  = localStorage.getItem("user");

      if (!storedToken) {
        if (active) setLoading(false);
        return;
      }

      setToken(storedToken);
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {
          localStorage.removeItem("user");
        }
      }

      try {
        const me = await fetchCurrentUser();
        if (!active) return;
        const userInfo = mapAuthResponseToUser(me);
        setUser(userInfo);
        localStorage.setItem("user", JSON.stringify(userInfo));
      } catch (err) {
        if (!active) return;
        if (err.response && (err.response.status === 401 || err.response.status === 403)) {
          setToken(null);
          setUser(null);
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    hydrateSession();
    return () => {
      active = false;
    };
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem("token");
    if (!storedToken) return null;
    const me = await fetchCurrentUser();
    const userInfo = mapAuthResponseToUser(me);
    setUser(userInfo);
    localStorage.setItem("user", JSON.stringify(userInfo));
    return userInfo;
  }, []);

  /**
   * Authenticates with email/password via the REST API.
   * On success, stores token + user in both state and localStorage.
   *
   * @param {{ email: string, password: string }} credentials
   * @returns {{ id, username, email, githubUsername, githubConnected }} the stored user info
   * @throws Axios error on invalid credentials (handled by Login.jsx)
   */
  const login = useCallback(async (credentials) => {
    setLoading(true);
    try {
      const data = await loginUserApi(credentials);
      setToken(data.token);
      const userInfo = mapAuthResponseToUser(data);
      setUser(userInfo);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(userInfo));
      return userInfo;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Registers a new account and immediately logs the user in.
   * Same behaviour as login() — sets token + user everywhere.
   *
   * @param {{ username: string, email: string, password: string }} payload
   * @returns {{ id, username, email, githubUsername, githubConnected }}
   */
  const register = useCallback(async (payload) => {
    setLoading(true);
    try {
      const data = await registerUser(payload);
      setToken(data.token);
      const userInfo = mapAuthResponseToUser(data);
      setUser(userInfo);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(userInfo));
      return userInfo;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Clears all auth state and removes localStorage entries.
   * Called by NavBar's Logout button.
   */
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }, []);

  /**
   * Called by LoginSuccess.jsx after a GitHub OAuth redirect.
   * The backend sends token + user info as URL query params;
   * LoginSuccess extracts them and calls this to hydrate state.
   *
   * @param {{ token: string, id: number|string, username: string, githubUsername: string }} params
   */
  const loginWithToken = useCallback(({ token, id, username, githubUsername }) => {
    const userInfo = {
      id,
      username,
      githubUsername: githubUsername ?? null,
      githubConnected: Boolean(githubUsername),
    };
    setToken(token);
    setUser(userInfo);
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(userInfo));
  }, []);

  /**
   * Patches the githubUsername in the stored user object without a full re-login.
   * Used after a user successfully links their GitHub account post-registration.
   *
   * @param {string} githubUsername
   */
  const updateGithubUsername = useCallback((githubUsername) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = {
        ...prev,
        githubUsername,
        githubConnected: Boolean(githubUsername),
      };
      localStorage.setItem("user", JSON.stringify(updated));
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, login, loginWithToken, register, logout, refreshUser, loading, updateGithubUsername }}>
      {children}
    </AuthContext.Provider>
  );
};

/**
 * useAuth — convenience hook.
 * Must be used inside an <AuthProvider> (throws if not).
 *
 * @returns {{ user, token, login, loginWithToken, register, logout, loading, updateGithubUsername }}
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

