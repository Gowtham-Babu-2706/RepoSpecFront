import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import Home from "./Pages/FirstPage/Home";
import NavBar from "./utils/NavBar";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import LoginSuccess from "./Pages/LoginSuccess";
import SearchPage from "./Pages/SearchPage";
import RepoDetailPage from "./Pages/RepoDetailPage";
import MyReposPage from "./Pages/MyReposPage";
import Community from "./Pages/Community";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { initiateGithubConnect, wakeUpServices } from "./utils/axios/userApi";
import { GATEWAY_ORIGIN, GITHUB_OAUTH_PATH } from "./utils/axios/api";

const GithubConnectBanner = () => {
  const { user, loading } = useAuth();
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");

  if (loading || !user || user.githubConnected) {
    return null;
  }

  const handleConnectGithub = async () => {
    setConnecting(true);
    setConnectError("");
    try {
      const data = await initiateGithubConnect();
      const authUrl = data?.authorizationUrl || GITHUB_OAUTH_PATH;
      const targetUrl = authUrl.startsWith("http")
        ? authUrl
        : `${GATEWAY_ORIGIN}${authUrl}`;
      window.location.href = targetUrl;
    } catch (err) {
      const data = err.response?.data;
      setConnectError(
        data?.message ||
          (typeof data === "string"
            ? data
            : "Failed to start GitHub connection.")
      );
      setConnecting(false);
    }
  };

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm text-amber-900">
        <span className="font-semibold">Connect your GitHub account</span> to
        sync and import your repositories.
        {connectError && (
          <span className="ml-2 text-red-600 font-medium">{connectError}</span>
        )}
      </div>
      <button
        onClick={handleConnectGithub}
        disabled={connecting}
        className="inline-flex items-center gap-2 px-4 py-1.5 bg-black hover:bg-gray-800 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50 cursor-pointer"
      >
        {connecting ? "Redirecting to GitHub..." : "Connect GitHub"}
      </button>
    </div>
  );
};

const App = () => {
  useEffect(() => {
    wakeUpServices();
  }, []);

  return (
    <AuthProvider>
      <div className="flex h-screen overflow-hidden bg-slate-50">
        <NavBar />
        <div className="flex-1 overflow-y-auto">
          <GithubConnectBanner />
          <Routes>
            <Route path="/"                 element={<Home />} />
            <Route path="/login"            element={<Login />} />
            <Route path="/register"         element={<Register />} />
            <Route path="/login-success"    element={<LoginSuccess />} />
            <Route path="/github-connected" element={<LoginSuccess />} />
            <Route path="/repo-detail"      element={<RepoDetailPage />} />
            <Route path="/repo-detail/:id"  element={<RepoDetailPage />} />
            <Route path="/my-repos"         element={<MyReposPage />} />
            <Route path="/search"           element={<SearchPage />} />
            <Route path="/community"        element={<Community />} />
          </Routes>
        </div>
      </div>
    </AuthProvider>
  );
};

export default App;