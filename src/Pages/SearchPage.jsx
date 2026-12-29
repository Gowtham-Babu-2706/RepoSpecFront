import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faFilter,
  faArrowLeft,
  faArrowRight,
  faCompass,
  faXmark,
  faSliders,
  faAngleDown,
  faStar,
  faCodeBranch,
  faCodeCommit,
} from "@fortawesome/free-solid-svg-icons";
import { Card } from "../utils/Card";
import { searchGithubRepositories } from "../utils/axios/userApi";

// ─── Constants ────────────────────────────────────────────────────────────────

const LANGUAGES = [
  "All",
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "Go",
  "Rust",
  "C++",
  "C#",
  "Ruby",
  "PHP",
  "Kotlin",
  "Swift",
  "Dart",
  "Shell",
];

const STAR_OPTIONS = [
  { label: "Any Stars", value: 0 },
  { label: "1+ Stars", value: 1 },
  { label: "10+ Stars", value: 10 },
  { label: "50+ Stars", value: 50 },
  { label: "100+ Stars", value: 100 },
];

const FORK_OPTIONS = [
  { label: "Any Forks", value: 0 },
  { label: "1+ Forks", value: 1 },
  { label: "5+ Forks", value: 5 },
  { label: "20+ Forks", value: 20 },
  { label: "50+ Forks", value: 50 },
];

const FORK_TYPE_OPTIONS = [
  { label: "All Types", value: "all" },
  { label: "Original Only", value: "original" },
  { label: "Forks Only", value: "forks" },
];

const BRANCH_OPTIONS = ["All", "main", "master", "develop"];

const SORT_OPTIONS = [
  { label: "Most Stars", field: "stars", order: "desc" },
  { label: "Least Stars", field: "stars", order: "asc" },
  { label: "Most Forks", field: "forksCount", order: "desc" },
  { label: "Recently Updated", field: "updatedAt", order: "desc" },
  { label: "Oldest Updated", field: "updatedAt", order: "asc" },
];

const PAGE_SIZE = Number(import.meta.env.VITE_DEFAULT_PAGE_SIZE) || 9;

// ─── Skeleton Card ─────────────────────────────────────────────────────────────

const SkeletonCard = () => (
  <div className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col gap-3 min-h-[220px] animate-pulse">
    <div className="flex justify-between items-start gap-2">
      <div className="h-5 bg-gray-200 rounded w-2/3" />
      <div className="h-5 bg-gray-100 rounded-full w-16" />
    </div>
    <div className="h-3 bg-gray-100 rounded w-1/4" />
    <div className="space-y-2 flex-1">
      <div className="h-3 bg-gray-200 rounded w-full" />
      <div className="h-3 bg-gray-200 rounded w-5/6" />
      <div className="h-3 bg-gray-100 rounded w-3/4" />
    </div>
    <div className="border-t border-gray-100 pt-4 flex justify-between items-center">
      <div className="h-5 bg-gray-100 rounded w-20" />
      <div className="h-7 bg-gray-200 rounded-lg w-24" />
    </div>
  </div>
);

// ─── Main Component ────────────────────────────────────────────────────────────

const SearchPage = () => {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("All");
  const [minStars, setMinStars] = useState(0);
  const [minForks, setMinForks] = useState(0);
  const [forkType, setForkType] = useState("all");
  const [branch, setBranch] = useState("All");
  const [sortIdx, setSortIdx] = useState(0);
  const [page, setPage] = useState(0);

  const [allRepos, setAllRepos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [openMenu, setOpenMenu] = useState(null);

  const debounceRef = useRef(null);
  const filtersRef = useRef(null);

  // ── Close dropdowns on outside click ─────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Core fetch ────────────────────────────────────────────────────────────
  const loadRepos = useCallback(async (filters) => {
    setLoading(true);
    setError("");
    try {
      const data = await searchGithubRepositories({
        name: filters.query.trim(),
        language: filters.language === "All" ? "" : filters.language,
        star: filters.minStars,
        forks: filters.minForks,
        isFork:
          filters.forkType === "all"
            ? null
            : filters.forkType === "forks",
        branch: filters.branch === "All" ? "" : filters.branch,
      });
      const list = Array.isArray(data) ? data : (data?.content ?? []);
      setAllRepos(list);
    } catch (err) {
      if (err.response?.status === 401) {
        setError("Please log in to search repositories.");
      } else {
        setError(err.response?.data?.message || "Failed to load repositories.");
      }
      setAllRepos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Debounce search + filter changes, reset page ──────────────────────────
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(0);
      loadRepos({ query, language, minStars, minForks, forkType, branch });
    }, 800);
    return () => clearTimeout(debounceRef.current);
  }, [query, language, minStars, minForks, forkType, branch, loadRepos]);

  // ── Client-side sorting & pagination over search results ──────────────────
  const sortedRepos = useMemo(() => {
    const sort = SORT_OPTIONS[sortIdx];
    const copy = [...allRepos];
    copy.sort((a, b) => {
      if (sort.field === "stars") {
        const va = a.stargazers_count ?? a.stars ?? 0;
        const vb = b.stargazers_count ?? b.stars ?? 0;
        return sort.order === "asc" ? va - vb : vb - va;
      }
      if (sort.field === "forksCount") {
        const va = a.forks_count ?? a.forksCount ?? a.forks ?? 0;
        const vb = b.forks_count ?? b.forksCount ?? b.forks ?? 0;
        return sort.order === "asc" ? va - vb : vb - va;
      }
      const ta = new Date(a.updated_at || a.updatedAt || 0).getTime();
      const tb = new Date(b.updated_at || b.updatedAt || 0).getTime();
      return sort.order === "asc" ? ta - tb : tb - ta;
    });
    return copy;
  }, [allRepos, sortIdx]);

  const totalElements = sortedRepos.length;
  const totalPages = Math.ceil(totalElements / PAGE_SIZE);
  const repos = useMemo(
    () => sortedRepos.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [sortedRepos, page]
  );

  const handleClearSearch = () => { setQuery(""); };
  const handleClearAllFilters = () => {
    setQuery("");
    setLanguage("All");
    setMinStars(0);
    setMinForks(0);
    setForkType("all");
    setBranch("All");
    setPage(0);
  };

  const hasActiveFilters =
    Boolean(query) ||
    language !== "All" ||
    minStars > 0 ||
    minForks > 0 ||
    forkType !== "all" ||
    branch !== "All";

  const activeLang = language === "All" ? "Language" : language;
  const activeStar = STAR_OPTIONS.find((opt) => opt.value === minStars)?.label || `${minStars}+ Stars`;
  const activeFork = FORK_OPTIONS.find((opt) => opt.value === minForks)?.label || `${minForks}+ Forks`;
  const activeForkType = FORK_TYPE_OPTIONS.find((opt) => opt.value === forkType)?.label || "All Types";
  const activeBranch = branch === "All" ? "Branch" : branch;
  const activeSort = SORT_OPTIONS[sortIdx].label;

  const toggleMenu = (name) => setOpenMenu((prev) => (prev === name ? null : name));

  // ── Pagination helpers ────────────────────────────────────────────────────
  const renderPageButtons = () =>
    Array.from({ length: totalPages }, (_, i) => i).map((pg) => {
      const isCurrent = pg === page;
      const nearCurrent = Math.abs(pg - page) <= 2;
      const isEdge = pg === 0 || pg === totalPages - 1;

      if (!nearCurrent && !isEdge) {
        if (pg === 1 || pg === totalPages - 2)
          return <span key={pg} className="text-slate-400 text-sm px-1">…</span>;
        return null;
      }
      return (
        <button
          key={pg}
          onClick={() => setPage(pg)}
          className={`w-9 h-9 rounded-lg text-sm font-semibold transition cursor-pointer ${isCurrent
              ? "bg-green-600 text-white shadow-sm shadow-green-200"
              : "bg-white border border-slate-200 text-slate-600 hover:border-green-400 hover:text-green-700"
            }`}
        >
          {pg + 1}
        </button>
      );
    });

  return (
    <div className="min-h-screen bg-slate-50">

      {/* ── Hero / Header ───────────────────────────────────────────────────── */}
      <div className="bg-white border-b border-slate-100 px-8 pt-10 pb-8">
        <div className="max-w-5xl mx-auto">

          {/* Title */}
          <div className="flex items-center gap-3 mb-1">
            <div className="w-9 h-9 rounded-xl bg-green-600 flex items-center justify-center shadow-sm shadow-green-200">
              <FontAwesomeIcon icon={faCompass} className="text-white text-sm" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Discover Repositories
            </h1>
          </div>
          <p className="text-slate-500 text-sm ml-12 mb-7">
            Explore public repositories shared by the community
          </p>

          {/* Search Bar */}
          <div className="relative">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none"
            />
            <input
              id="search-input"
              type="text"
              placeholder="Search repositories by name, description…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-11 pr-10 py-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent transition shadow-sm"
            />
            {query && (
              <button
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-1 cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}
          </div>

          {/* Filter Row */}
          <div ref={filtersRef} className="flex flex-wrap items-center gap-3 mt-4">

            {/* Language dropdown */}
            <div className="relative">
              <button
                id="language-filter-btn"
                onClick={() => toggleMenu("lang")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                <FontAwesomeIcon icon={faFilter} className="text-xs" />
                {activeLang}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "lang" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "lang" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[160px] max-h-64 overflow-y-auto">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      onClick={() => { setLanguage(lang); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${language === lang
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Min stars dropdown */}
            <div className="relative">
              <button
                id="stars-filter-btn"
                onClick={() => toggleMenu("star")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                <FontAwesomeIcon icon={faStar} className="text-xs text-yellow-500" />
                {activeStar}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "star" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "star" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[160px]">
                  {STAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => { setMinStars(opt.value); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${minStars === opt.value
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Min forks dropdown */}
            <div className="relative">
              <button
                id="forks-filter-btn"
                onClick={() => toggleMenu("fork")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                <FontAwesomeIcon icon={faCodeBranch} className="text-xs text-slate-500" />
                {activeFork}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "fork" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "fork" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[160px]">
                  {FORK_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => { setMinForks(opt.value); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${minForks === opt.value
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Repo type (original vs fork) dropdown */}
            <div className="relative">
              <button
                id="fork-type-filter-btn"
                onClick={() => toggleMenu("type")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                {activeForkType}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "type" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "type" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[160px]">
                  {FORK_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => { setForkType(opt.value); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${forkType === opt.value
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Default branch dropdown */}
            <div className="relative">
              <button
                id="branch-filter-btn"
                onClick={() => toggleMenu("branch")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                <FontAwesomeIcon icon={faCodeCommit} className="text-xs text-slate-500" />
                {activeBranch}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "branch" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "branch" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[140px]">
                  {BRANCH_OPTIONS.map((b) => (
                    <button
                      key={b}
                      onClick={() => { setBranch(b); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${branch === b
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sort dropdown */}
            <div className="relative">
              <button
                id="sort-btn"
                onClick={() => toggleMenu("sort")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 transition shadow-xs cursor-pointer"
              >
                <FontAwesomeIcon icon={faSliders} className="text-xs" />
                {activeSort}
                <FontAwesomeIcon
                  icon={faAngleDown}
                  className={`text-xs transition-transform ${openMenu === "sort" ? "rotate-180" : ""}`}
                />
              </button>
              {openMenu === "sort" && (
                <div className="absolute top-full mt-2 left-0 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1 min-w-[195px]">
                  {SORT_OPTIONS.map((opt, idx) => (
                    <button
                      key={idx}
                      onClick={() => { setSortIdx(idx); setOpenMenu(null); setPage(0); }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition cursor-pointer ${sortIdx === idx
                          ? "bg-green-50 text-green-700 font-semibold"
                          : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active filter chips */}
            {language !== "All" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-full text-xs font-semibold">
                {language}
                <button
                  onClick={() => { setLanguage("All"); setPage(0); }}
                  className="hover:text-green-900 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </span>
            )}

            {minStars > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-yellow-50 text-yellow-700 border border-yellow-200 rounded-full text-xs font-semibold">
                {minStars}+ Stars
                <button
                  onClick={() => { setMinStars(0); setPage(0); }}
                  className="hover:text-yellow-900 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </span>
            )}

            {minForks > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-semibold">
                {minForks}+ Forks
                <button
                  onClick={() => { setMinForks(0); setPage(0); }}
                  className="hover:text-blue-900 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </span>
            )}

            {forkType !== "all" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-full text-xs font-semibold">
                {activeForkType}
                <button
                  onClick={() => { setForkType("all"); setPage(0); }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </span>
            )}

            {branch !== "All" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-xs font-semibold">
                branch: {branch}
                <button
                  onClick={() => { setBranch("All"); setPage(0); }}
                  className="hover:text-purple-900 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </span>
            )}

            {/* Results count */}
            {!loading && totalElements > 0 && (
              <span className="ml-auto text-xs text-slate-400 font-medium">
                {totalElements.toLocaleString()}{" "}
                {totalElements === 1 ? "repo" : "repos"} found
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      <div className="max-w-5xl mx-auto px-8 py-8">

        {/* Error banner */}
        {error && !loading && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-5 py-4 mb-6 text-sm">
            <span className="text-lg">⚠️</span>
            {error}
          </div>
        )}

        {/* Loading skeleton grid */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: PAGE_SIZE }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && repos.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-5">
              <FontAwesomeIcon icon={faMagnifyingGlass} className="text-slate-400 text-2xl" />
            </div>
            <h3 className="text-slate-700 font-semibold text-lg mb-1">No repositories found</h3>
            <p className="text-slate-400 text-sm max-w-xs">
              {query
                ? `No results for "${query}". Try a different keyword or remove filters.`
                : "No public repositories available yet. Check back later!"}
            </p>
            {hasActiveFilters && (
              <button
                onClick={handleClearAllFilters}
                className="mt-5 px-5 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold hover:bg-slate-800 transition cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Repo card grid */}
        {!loading && repos.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {repos.map((repo, i) => (
                <Card key={repo.id ?? repo.githubId ?? i} repo={repo} />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-10">
                <button
                  id="prev-page-btn"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-xs"
                >
                  <FontAwesomeIcon icon={faArrowLeft} className="text-xs" />
                  Prev
                </button>

                <div className="flex items-center gap-1">
                  {renderPageButtons()}
                </div>

                <button
                  id="next-page-btn"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:border-green-400 hover:text-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-xs"
                >
                  Next
                  <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
                </button>
              </div>
            )}

            <p className="text-center text-xs text-slate-400 mt-3">
              Page {page + 1} of {totalPages}
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default SearchPage;
