import { useMemo, useState } from "react";
import { faArrowRightLong, faSpinner, faFolderOpen, faCloudArrowDown, faCheckDouble } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useGitHubRepos, useSavedGithubRepos } from "../utils/axios/useUser";
import { saveGithubRepositoriesBulk } from "../utils/axios/userApi";
import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";
import { Card, MyReposPageCard } from "../utils/Card";

const MyReposPage = () => {
  const { user, loading: authLoading } = useAuth();
  const canFetch = Boolean(user && user.githubConnected);

  const {
    data: savedRepos,
    loading: savedLoading,
    error: savedError,
    refetch: refetchSaved,
  } = useSavedGithubRepos(Boolean(user));

  const {
    data: githubRepos,
    loading: githubLoading,
    error: githubError,
    refetch: refetchGithub,
  } = useGitHubRepos(canFetch);

  const [activeTab, setActiveTab] = useState("github"); // "github" | "saved"
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkError, setBulkError] = useState("");

  const savedIds = useMemo(
    () => new Set(savedRepos.map((r) => r.id)),
    [savedRepos]
  );

  const unsavedRepos = useMemo(
    () => githubRepos.filter((r) => !savedIds.has(r.id)),
    [githubRepos, savedIds]
  );

  const handleBulkImport = async () => {
    if (unsavedRepos.length === 0 || bulkLoading) return;
    setBulkLoading(true);
    setBulkMessage("");
    setBulkError("");
    try {
      await saveGithubRepositoriesBulk(unsavedRepos);
      await refetchSaved();
      setBulkMessage(`Imported ${unsavedRepos.length} repositories.`);
    } catch (err) {
      const data = err.response?.data;
      setBulkError(
        data?.message ||
          (typeof data === "string" ? data : "Bulk import failed.")
      );
    } finally {
      setBulkLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex justify-center items-center py-20">
        <FontAwesomeIcon icon={faSpinner} className="animate-spin text-green-600 text-2xl mr-3" />
        <span className="text-gray-600 font-medium">Loading account...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <section className="py-16 px-7 bg-white">
        <div className="text-center py-16 px-4 bg-gray-50 rounded-xl border border-gray-200 max-w-xl mx-auto">
          <FontAwesomeIcon icon={faFolderOpen} className="text-gray-400 text-4xl mb-3" />
          <p className="text-gray-800 font-semibold mb-1">Sign in to view your repositories</p>
          <p className="text-xs text-gray-500 mb-5">Log in with email and password to fetch and import your GitHub repositories.</p>
          <Link to="/login" className="inline-block px-5 py-2.5 bg-black text-white rounded-lg text-sm font-semibold hover:bg-gray-800 transition">
            Go to Login
          </Link>
        </div>
      </section>
    );
  }

  const isGithubTab = activeTab === "github";
  const loading = isGithubTab ? githubLoading : savedLoading;
  const error = isGithubTab ? githubError : savedError;
  const data = isGithubTab ? githubRepos : savedRepos;
  const refetch = isGithubTab ? refetchGithub : refetchSaved;

  return (
    <section className="py-12 px-7 lg:py-16 bg-white">
      <div className="flex flex-wrap justify-between items-center gap-4 px-1 md:px-10">
        <div>
          <p className="text-lg md:text-xl font-semibold text-gray-900">My Repositories</p>
          <p className="text-sm text-gray-600">
            Fetch repositories from GitHub or manage your imported RepoSpec projects
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isGithubTab && canFetch && unsavedRepos.length > 0 && (
            <button
              onClick={handleBulkImport}
              disabled={bulkLoading}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              <FontAwesomeIcon icon={bulkLoading ? faSpinner : faCheckDouble} className={bulkLoading ? "animate-spin" : ""} />
              {bulkLoading ? "Importing..." : `Import All (${unsavedRepos.length})`}
            </button>
          )}
          <Link to={"/search"} className="text-sm font-semibold text-green-600 hover:text-green-700 flex items-center gap-1.5">
            View All <FontAwesomeIcon icon={faArrowRightLong} />
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 px-1 md:px-10 mt-6">
        <button
          onClick={() => setActiveTab("github")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
            isGithubTab
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          GitHub Repos ({githubRepos.length})
        </button>
        <button
          onClick={() => setActiveTab("saved")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
            !isGithubTab
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          Saved in RepoSpec ({savedRepos.length})
        </button>
      </div>

      {bulkMessage && (
        <div className="mx-1 md:mx-10 mt-4 px-4 py-2.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-xs font-medium">
          {bulkMessage}
        </div>
      )}
      {bulkError && (
        <div className="mx-1 md:mx-10 mt-4 px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
          {bulkError}
        </div>
      )}

      {isGithubTab && !canFetch ? (
        <div className="text-center py-16 px-4 bg-amber-50 rounded-xl border border-amber-200 my-8 max-w-2xl mx-auto">
          <FontAwesomeIcon icon={faCloudArrowDown} className="text-amber-500 text-4xl mb-3" />
          <p className="text-gray-800 font-semibold mb-1">GitHub account not connected</p>
          <p className="text-xs text-gray-600">
            Click <strong>Connect GitHub</strong> in the banner above to fetch and import your GitHub repositories.
          </p>
        </div>
      ) : loading && data.length === 0 ? (
        <div className="flex justify-center items-center py-20">
          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-green-600 text-2xl mr-3" />
          <span className="text-gray-600 font-medium">Loading repositories...</span>
        </div>
      ) : error ? (
        <div className="text-center py-16 px-4 bg-red-50 rounded-xl border border-red-100 my-8 max-w-2xl mx-auto">
          <p className="text-red-600 font-semibold mb-2">Failed to load repositories</p>
          <p className="text-xs text-red-500 mb-4">{error}</p>
          <button onClick={refetch} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition cursor-pointer">
            Try Again
          </button>
        </div>
      ) : data.length === 0 ? (
        <div className="text-center py-16 px-4 bg-gray-50 rounded-xl border border-gray-200 my-8 max-w-2xl mx-auto">
          <FontAwesomeIcon icon={faFolderOpen} className="text-gray-400 text-4xl mb-3" />
          <p className="text-gray-800 font-semibold mb-1">No repositories found</p>
          <p className="text-xs text-gray-500 mb-4">
            {isGithubTab
              ? "No repositories returned from GitHub."
              : "Import repositories from the GitHub Repos tab to save them here."}
          </p>
        </div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 pt-10 px-1 md:px-10">
            {isGithubTab
              ? data.map((repo, idx) => (
                  <MyReposPageCard
                    key={repo.id ?? idx}
                    repo={repo}
                    isImported={savedIds.has(repo.id)}
                    onImported={() => refetchSaved()}
                  />
                ))
              : data.map((repo, idx) => (
                  <Card key={repo.id ?? idx} repo={repo} />
                ))}
          </div>
          <div className="flex justify-center mt-10">
            <button
              onClick={refetch}
              disabled={loading}
              className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {loading && <FontAwesomeIcon icon={faSpinner} className="animate-spin" />}
              <span>Refresh Repositories</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
};

export default MyReposPage;




