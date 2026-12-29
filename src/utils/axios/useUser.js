/**
 * useUser.js — Custom React hooks that wrap the userApi.js functions.
 *
 * Each hook encapsulates its own loading/error state so components stay clean.
 * All hooks rely on the JWT being stored in localStorage; the api.js interceptor
 * picks it up automatically, so no token is passed explicitly here.
 *
 * Exported hooks:
 *   useUser         — paginated repo list with search, filter, and sort
 *   useRepoStats    — aggregate statistics for the user's repos
 *   useCreateRepo   — creates a manual repo record
 *   useGitHubStatus — checks whether the user's GitHub account is linked
 *   useConnectGitHub— connects a GitHub account
 *   useSyncRepos    — triggers a full GitHub → DB sync
 */
import { useState, useEffect, useCallback } from "react";
import {
  fetchUserRepos,
  fetchPublicRepos,
  fetchRepoStats,
  createRepoData,
  connectGitHub,
  fetchGitHubStatus,
  fetchGitHubRepos,
  fetchSavedGithubRepositories,
  fetchRepoLikeStatus,
  likeRepo,
  dislikeRepo,
  fetchUserLikedRepos,
} from "./userApi";

const extractErrorMessage = (err, fallback) => {
  const data = err.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object" && data.message) return data.message;
  return err.message || fallback;
};

/**
 * useUser — fetches and paginates the authenticated user's repositories.
 *
 * Supports server-side filtering (search, language) and sorting (stars, name, etc.).
 * Re-fetches automatically whenever params change.
 *
 * @param {Object} initialParams — overrides for the default params below.
 * @returns {{
 *   data: ResponseDto[],        — current page of repos
 *   loading: boolean,
 *   error: string,
 *   page: number,               — current 0-based page index
 *   totalPages: number,
 *   totalElements: number,
 *   params: Object,             — current filter/sort params
 *   setFilter: Function,        — merge new params and re-fetch from page 0
 *   nextPage: Function,
 *   prevPage: Function,
 *   refetch: Function           — re-fetch the current page
 * }}
 */
export const useUser = (initialParams = {}) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [params, setParams] = useState({
    search: "",
    language: "",
    sortField: "stars",
    sortOrder: "desc",
    size: Number(import.meta.env.VITE_DEFAULT_PAGE_SIZE) || 9,
    ...initialParams
  });

  const getRepos = useCallback(async (pageNum = 0, currentParams = params) => {
    try {
      setLoading(true);
      setError("");
      const res = await fetchUserRepos({
        ...currentParams,
        page: pageNum
      });
      setData(res.content || []);
      setPage(res.number || 0);
      setTotalPages(res.totalPages || 0);
      setTotalElements(res.totalElements || 0);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load repositories"));
    } finally {
      setLoading(false);
    }
  }, [params]);

  // Refetch when params change
  useEffect(() => {
    getRepos(0, params);
  }, [params, getRepos]);

  const setFilter = (newParams) => {
    setParams((prev) => ({ ...prev, ...newParams }));
  };

  const nextPage = () => {
    if (page + 1 < totalPages) {
      getRepos(page + 1);
    }
  };

  const prevPage = () => {
    if (page > 0) {
      getRepos(page - 1);
    }
  };

  return {
    data,
    loading,
    error,
    page,
    totalPages,
    totalElements,
    params,
    setFilter,
    nextPage,
    prevPage,
    refetch: () => getRepos(page)
  };
};

/**
 * usePublicRepos — fetches and paginates public repositories across the platform.
 * Does NOT require authentication.
 */
export const usePublicRepos = (initialParams = {}) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [params, setParams] = useState({
    search: "",
    language: "",
    sortField: "stars",
    sortOrder: "desc",
    size: Number(import.meta.env.VITE_DEFAULT_PAGE_SIZE) || 9,
    ...initialParams
  });

  const getPublic = useCallback(async (pageNum = 0, currentParams = params) => {
    try {
      setLoading(true);
      setError("");
      const res = await fetchPublicRepos({
        ...currentParams,
        page: pageNum
      });
      setData(res.content || []);
      setPage(res.number || 0);
      setTotalPages(res.totalPages || 0);
      setTotalElements(res.totalElements || 0);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load public repositories"));
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    getPublic(0, params);
  }, [params, getPublic]);

  const setFilter = (newParams) => {
    setParams((prev) => ({ ...prev, ...newParams }));
  };

  const nextPage = () => {
    if (page + 1 < totalPages) {
      getPublic(page + 1);
    }
  };

  const prevPage = () => {
    if (page > 0) {
      getPublic(page - 1);
    }
  };

  return {
    data,
    loading,
    error,
    page,
    totalPages,
    totalElements,
    params,
    setFilter,
    nextPage,
    prevPage,
    refetch: () => getPublic(page)
  };
};

// Hook to fetch repository stats
export const useRepoStats = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getStats = async () => {
    try {
      setLoading(true);
      setError("");
      const data = await fetchRepoStats();
      setStats(data);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load statistics"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getStats();
  }, []);

  return { stats, loading, error, refetch: getStats };
};

// Hook to create manual repositories
export const useCreateRepo = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const createRepo = async (payload) => {
    try {
      setLoading(true);
      setError("");
      setSuccess(false);
      const res = await createRepoData(payload);
      setSuccess(true);
      return res;
    } catch (err) {
      setError(extractErrorMessage(err, "Upload failed"));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return { createRepo, loading, error, success };
};

// Hook to query GitHub status
export const useGitHubStatus = () => {
  const [status, setStatus] = useState({ connected: false, githubUsername: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getStatus = async () => {
    try {
      setLoading(true);
      const res = await fetchGitHubStatus();
      setStatus(res);
    } catch (err) {
      setError(err.message || "Failed to fetch GitHub status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getStatus();
  }, []);

  return { status, loading, error, refetch: getStatus };
};

// Hook to connect GitHub account
export const useConnectGitHub = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const connect = async (payload) => {
    try {
      setLoading(true);
      setError("");
      setSuccess(false);
      const res = await connectGitHub(payload);
      setSuccess(true);
      return res;
    } catch (err) {
      setError(extractErrorMessage(err, "Connection failed"));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return { connect, loading, error, success };
};

// Hook to trigger manual Repository Synchronization
export const useSyncRepos = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [data, setData] = useState([]);

  const sync = async () => {
    try {
      setLoading(true);
      setError("");
      setSuccess(false);
      const res = await fetchGitHubRepos();
      setSuccess(true);
      setData(res)
      return res;
    } catch (err) {
      setError(extractErrorMessage(err, "Sync failed"));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return { sync, loading, error, success, data };
};

// Hook to fetch GitHub repos from GitHub API via github-service (no DB save)
export const useGitHubRepos = (enabled = true) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetchGitHubRepos();
      setData(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load GitHub repositories"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) {
      load();
    }
  }, [enabled, load]);

  return { data, loading, error, refetch: load };
};

// Hook to fetch saved repositories from github-service DB
export const useSavedGithubRepos = (enabled = true) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetchSavedGithubRepositories();
      setData(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load saved repositories"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) {
      load();
    }
  }, [enabled, load]);

  return { data, loading, error, refetch: load };
};

// Hook to manage likes and dislikes for a repository
export const useRepoLikes = (repoId) => {
  const [likesCount, setLikesCount] = useState(0);
  const [dislikesCount, setDislikesCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState("");

  const applyServerState = (res) => {
    setLikesCount(res?.likesCount ?? 0);
    setDislikesCount(res?.dislikesCount ?? 0);
    setLiked(Boolean(res?.liked));
    setDisliked(Boolean(res?.disliked));
  };

  const loadStatus = useCallback(async () => {
    if (!repoId) {
      setLikesCount(0);
      setDislikesCount(0);
      setLiked(false);
      setDisliked(false);
      setError("");
      return;
    }
    try {
      setLoading(true);
      setError("");
      const res = await fetchRepoLikeStatus(repoId);
      applyServerState(res);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load reaction status"));
      console.error("Failed to load repo reaction status:", err);
    } finally {
      setLoading(false);
    }
  }, [repoId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const toggleReaction = async (type) => {
    if (!repoId || toggling) return;

    const prev = { likesCount, dislikesCount, liked, disliked };
    const isLike = type === "LIKE";

    if (isLike) {
      const nextLiked = !prev.liked;
      setLiked(nextLiked);
      setLikesCount(nextLiked ? prev.likesCount + 1 : Math.max(0, prev.likesCount - 1));
      if (nextLiked && prev.disliked) {
        setDisliked(false);
        setDislikesCount(Math.max(0, prev.dislikesCount - 1));
      }
    } else {
      const nextDisliked = !prev.disliked;
      setDisliked(nextDisliked);
      setDislikesCount(nextDisliked ? prev.dislikesCount + 1 : Math.max(0, prev.dislikesCount - 1));
      if (nextDisliked && prev.liked) {
        setLiked(false);
        setLikesCount(Math.max(0, prev.likesCount - 1));
      }
    }

    setToggling(true);
    setError("");
    try {
      const res = isLike ? await likeRepo(repoId) : await dislikeRepo(repoId);
      applyServerState(res);
    } catch (err) {
      setLikesCount(prev.likesCount);
      setDislikesCount(prev.dislikesCount);
      setLiked(prev.liked);
      setDisliked(prev.disliked);
      setError(err.response?.data?.message || err.message || "Failed to update reaction");
      throw err;
    } finally {
      setToggling(false);
    }
  };

  return {
    likesCount,
    dislikesCount,
    liked,
    disliked,
    loading,
    toggling,
    error,
    toggleLike: () => toggleReaction("LIKE"),
    toggleDislike: () => toggleReaction("DISLIKE"),
    refetch: loadStatus,
  };
};

// Hook to fetch user's liked repositories
export const useLikedRepos = () => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getLiked = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetchUserLikedRepos();
      setData(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load liked repositories"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getLiked();
  }, [getLiked]);

  return { data, loading, error, refetch: getLiked };
};

