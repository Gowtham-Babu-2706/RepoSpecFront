import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStar, faCodeBranch, faExternalLinkAlt, faCalendarAlt, faLock, faGlobe, faCheck, faSpinner, faTriangleExclamation, faTrash } from "@fortawesome/free-solid-svg-icons";
import { saveGithubRepository } from "./axios/userApi";


const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getRepoDetailPath = (repo) =>
  repo?.id && UUID_REGEX.test(String(repo.id))
    ? `/repo-detail/${repo.id}`
    : "/repo-detail";

export const Card = ({ repo, onDelete }) => {

  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  if (!repo) return null;

  const repoName = repo.repoName || repo.name || repo.full_name || repo.fullName || "Repository";
  const owner = repo.owner || (repo.full_name || repo.fullName || "").split("/")[0] || "";
  const isPrivate = repo.visibility === "private" || Boolean(repo.private) || Boolean(repo.isPrivate);
  const visibility = repo.visibility || (isPrivate ? "private" : "public");
  const fullLink = repo.fullLink || repo.html_url || repo.htmlUrl || "#";
  const stars = repo.stars ?? repo.stargazers_count ?? 0;
  const forksCount = repo.forksCount ?? repo.forks_count ?? repo.forks ?? 0;
  const rawUpdatedAt = repo.updatedAt || repo.updated_at;

  // Format date safely
  const formattedDate = rawUpdatedAt
    ? new Date(rawUpdatedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Recently";

  return (
    <div
      className="bg-white border-2 border-gray-200 rounded-xl p-6 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full min-h-[220px] cursor-pointer"
      onClick={() => navigate(getRepoDetailPath(repo), { state: { repo } })}
    >
      <div>
        {/* Title and Visibility */}
        <div className="flex items-start justify-between gap-2 mb-2 ">
          <h3 className="font-semibold text-lg text-black tracking-tight line-clamp-1 hover:underline">
            <a
              href={fullLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {repoName}
            </a>
          </h3>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
            isPrivate
              ? "bg-red-50 text-red-700 border-red-200" 
              : "bg-gray-100 text-gray-700 border-gray-200"
          }`}>
            <FontAwesomeIcon icon={isPrivate ? faLock : faGlobe} className="text-[10px]" />
            {visibility}
          </span>
        </div>

        {/* Owner Info */}
        {owner && (
          <p className="text-xs text-gray-500 mb-3">
            by <span className="font-medium">@{owner}</span>
          </p>
        )}

        {/* Description */}
        <p className="text-sm text-gray-600 line-clamp-3 mb-4 leading-relaxed">
          {repo.description || "No description provided."}
        </p>
      </div>

      {/* Footer Details */}
      <div className="space-y-4 pt-4 border-t border-gray-100">
        
        {/* Metadata Details */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600">
          
          {/* Language / Tech stack */}
          {repo.language && (
            <span className="inline-flex items-center gap-1.5 font-medium px-2 py-1 bg-gray-100 rounded text-black">
              {repo.language}
            </span>
          )}

          {/* Stars & Forks */}
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1" title="Stars">
              <FontAwesomeIcon icon={faStar} className="text-yellow-500" />
              {stars}
            </span>
            <span className="flex items-center gap-1" title="Forks">
              <FontAwesomeIcon icon={faCodeBranch} className="text-gray-500" />
              {forksCount}
            </span>
          </div>

        </div>

        {/* Action Button & Date */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Date */}
          <span className="text-[11px] text-gray-400 flex items-center gap-1">
            <FontAwesomeIcon icon={faCalendarAlt} />
            Updated {formattedDate}
          </span>

          {/* GitHub link & optional delete button */}
          <div className="flex items-center gap-2">
            {onDelete && repo.id && (
              <button
                type="button"
                disabled={deleting}
                title="Remove from RepoSpec"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (deleting) return;
                  setDeleting(true);
                  try {
                    await onDelete(repo);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <FontAwesomeIcon icon={deleting ? faSpinner : faTrash} className={`text-[10px] ${deleting ? "animate-spin" : ""}`} />
                Remove
              </button>
            )}
            <a
              href={fullLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black hover:bg-gray-800 text-white rounded-lg text-xs font-semibold transition"
            >
              GitHub
              <FontAwesomeIcon icon={faExternalLinkAlt} className="text-[10px]" />
            </a>
          </div>

        </div>

      </div>
    </div>
  );
};


export const MyReposPageCard = ({ repo, isImported = false, onImported }) => {

  const navigate = useNavigate();
  const [importState, setImportState] = useState("idle"); // "idle" | "loading" | "success" | "error"
  const [importError, setImportError] = useState("");

  if (!repo) return null;

  const effectiveState = isImported ? "success" : importState;
  const repoName = repo.repoName || repo.name || repo.full_name || repo.fullName || "Repository";
  const isPrivate = repo.visibility === "private" || Boolean(repo.private) || Boolean(repo.isPrivate);
  const visibility = repo.visibility || (isPrivate ? "private" : "public");
  const fullLink = repo.html_url || repo.htmlUrl || repo.fullLink || "#";
  const stars = repo.stargazers_count ?? repo.stars ?? 0;
  const forksCount = repo.forks_count ?? repo.forks ?? repo.forksCount ?? 0;
  const rawUpdatedAt = repo.updated_at || repo.updatedAt;

  const handleImport = async (e) => {
    e.stopPropagation();
    if (effectiveState === "loading" || effectiveState === "success") return;
    setImportState("loading");
    setImportError("");
    try {
      await saveGithubRepository({
        id: repo.id ?? repo.githubRepositoryId ?? repo.githubId,
        name: repo.name || repo.repoName,
        full_name: repo.full_name || repo.fullName || repo.name,
        html_url: repo.html_url || repo.htmlUrl || repo.fullLink,
        clone_url: repo.clone_url || repo.cloneUrl || null,
        private: isPrivate,
        size: repo.size ?? 0,
        description: repo.description || null,
        language: repo.language || null,
        stargazers_count: stars,
        forks_count: forksCount,
        open_issues_count: repo.open_issues_count ?? repo.openIssues ?? 0,
        created_at: repo.created_at || repo.createdAt || null,
        updated_at: rawUpdatedAt || null,
        pushed_at: repo.pushed_at || repo.pushedAt || null,
        default_branch: repo.default_branch || repo.defaultBranch || null,
        fork: Boolean(repo.fork ?? repo.isFork),
      });
      setImportState("success");
      onImported?.(repo);
    } catch (err) {
      setImportError(err.response?.data?.message || err.message || "Import failed");
      setImportState("error");
      setTimeout(() => setImportState("idle"), 3000);
    }
  };

  // Format date safely
  const formattedDate = rawUpdatedAt
    ? new Date(rawUpdatedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Recently";

  return (
    <div
      onClick={() => navigate(getRepoDetailPath(repo), { state: { repo } })}
      className="bg-white border border-gray-200 rounded-xl p-6 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full min-h-[220px] cursor-pointer"
    >
      <div>
        {/* Title and Visibility */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="font-semibold text-lg text-black tracking-tight line-clamp-1 hover:underline">
            <a
              href={fullLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {repoName}
            </a>
          </h3>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
            isPrivate
              ? "bg-red-50 text-red-700 border-red-200"
              : "bg-gray-100 text-gray-700 border-gray-200"
          }`}>
            <FontAwesomeIcon icon={isPrivate ? faLock : faGlobe} className="text-[10px]" />
            {visibility}
          </span>
        </div>


        {/* Description */}
        <p className="text-sm text-gray-600 line-clamp-3 mb-4 leading-relaxed">
          {repo.description || "No description provided."}
        </p>
      </div>

      {/* Footer Details */}
      <div className="space-y-4 pt-4 border-t border-gray-100">
        
        {/* Metadata Details */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600">
          
          {/* Language / Tech stack */}
          {repo.language && (
            <span className="inline-flex items-center gap-1.5 font-medium px-2 py-1 bg-gray-100 rounded text-black">
              {repo.language}
            </span>
          )}

          {/* Stars & Forks */}
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1" title="Stars">
              <FontAwesomeIcon icon={faStar} className="text-yellow-500" />
              {stars}
            </span>
            <span className="flex items-center gap-1" title="Forks">
              <FontAwesomeIcon icon={faCodeBranch} className="text-gray-500" />
              {forksCount}
            </span>
          </div>

        </div>

        {/* Action Button & Date */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Date */}
          <span className="text-[11px] text-gray-400 flex items-center gap-1">
            <FontAwesomeIcon icon={faCalendarAlt} />
            Updated {formattedDate}
          </span>

          <button
            onClick={handleImport}
            disabled={effectiveState === "loading" || effectiveState === "success"}
            title={effectiveState === "error" ? importError : undefined}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
              effectiveState === "success"
                ? "bg-green-600 text-white"
                : effectiveState === "error"
                ? "bg-red-600 text-white"
                : "bg-slate-900 hover:bg-slate-800 text-white"
            }`}
          >
            {effectiveState === "loading" && <FontAwesomeIcon icon={faSpinner} className="animate-spin" />}
            {effectiveState === "success" && <FontAwesomeIcon icon={faCheck} />}
            {effectiveState === "error"   && <FontAwesomeIcon icon={faTriangleExclamation} />}
            {effectiveState === "loading"  ? "Importing…"
              : effectiveState === "success" ? "Imported"
              : effectiveState === "error"   ? "Failed"
              : "Import"}
          </button>
        </div>

      </div>
    </div>
  );
};
