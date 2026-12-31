/**
 * api.js — Preconfigured Axios instance for all backend requests.
 *
 * Base URL : http://localhost:8080/api/v1 (via api-gateway)
 * Timeout  : 20 seconds
 *
 * Interceptors:
 *  Request  — Automatically attaches the JWT from localStorage as a Bearer token.
 *  Response — On 401/403, clears auth state and redirects to /login (unless already there).
 */
import axios from "axios";

export const GATEWAY_ORIGIN = import.meta.env.VITE_API_ORIGIN || "http://localhost:8080";
export const GITHUB_OAUTH_PATH = import.meta.env.VITE_GITHUB_OAUTH_PATH || "/oauth2/authorization/github";
export const WS_COMMUNITY_URL =
    import.meta.env.VITE_WS_COMMUNITY_URL ||
    `${GATEWAY_ORIGIN.replace(/^http/, "ws")}${import.meta.env.VITE_WS_COMMUNITY_PATH || "/ws-native"}`;

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || `${GATEWAY_ORIGIN}/api/v1`,
    timeout: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 20000,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    }
});

// ─── Request Interceptor ──────────────────────────────────────────────────────
// Runs before every request: reads the JWT stored by AuthContext and injects it.
// This means all API functions in userApi.js are automatically authenticated.
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem("token");
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// ─── Response Interceptor ─────────────────────────────────────────────────────
// Runs after every response: handles session expiration.
// 401 = token missing / invalid  |  403 = token valid but access denied
// In both cases we clear storage and redirect to login to force re-authentication.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && (error.response.status === 401 || error.response.status === 403)) {
            const path = window.location.pathname;
            const requestUrl = error.config?.url || "";
            const isAuthAttempt = requestUrl.includes("auth/login") || requestUrl.includes("auth/register");
            const isHealthPing = requestUrl.includes("/internal/") || requestUrl.includes("/health/");

            if (!isAuthAttempt && !isHealthPing) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
            }

            // Only redirect if we're not on public pages or hitting public endpoints
            const isPublicRoute =
                path === "/" ||
                path === "/login" ||
                path === "/register" ||
                path === "/search" ||
                path.startsWith("/repo-detail");
            const isPublicEndpoint =
                requestUrl.includes("repo/public") ||
                requestUrl.includes("github/repositories/search") ||
                isAuthAttempt ||
                isHealthPing;

            if (!isPublicRoute && !isPublicEndpoint) {
                window.location.href = "/login?error=session_expired";
            }
        }
        return Promise.reject(error);
    }
);

export default api;