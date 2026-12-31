import api from "./api";

// ─── Service Wake-Up ──────────────────────────────────────────────────────────

export const wakeUpServices = async () => {
  try {
    await Promise.allSettled([
      api.get("/internal/auth/health"),
      api.get("/internal/github/health"),
      api.get("/internal/community/health"),
    ]);
  } catch (error) {
    console.error("Wake-up request failed", error);
  }
};

// ─── Authentication APIs ──────────────────────────────────────────────────────

export const registerUser = async (data) => {
  const resp = await api.post("auth/register", data);
  return resp.data;
};

export const loginUserApi = async (data) => {
  const resp = await api.post("auth/login", data);
  return resp.data;
};

export const fetchCurrentUser = async () => {
  const resp = await api.get("auth/me");
  return resp.data;
};

export const changePasswordApi = async (data) => {
  const resp = await api.post("auth/change-password", data);
  return resp.data;
};

export const initiateGithubConnect = async () => {
  const resp = await api.get("auth/github/connect");
  return resp.data;
};

// ─── Repository APIs ──────────────────────────────────────────────────────────

export const fetchUserRepos = async ({
  search = "",
  language = "",
  page = 0,
  size = 9,
  sortField = "stars",
  sortOrder = "desc",
} = {}) => {
  // Spring Data Pageable expects sort as "field,direction" (e.g. "stars,desc")
  const sortParam = `${sortField},${sortOrder}`;
  const resp = await api.get("repo", {
    params: { search, language, page, size, sort: sortParam },
  });
  return resp.data;
};

export const fetchPublicRepos = async ({
  search = "",
  language = "",
  page = 0,
  size = 9,
  sortField = "stars",
  sortOrder = "desc",
} = {}) => {
  const sortParam = `${sortField},${sortOrder}`;
  const resp = await api.get("repo/public", {
    params: { search, language, page, size, sort: sortParam },
  });
  return resp.data;
};

export const fetchRepoStats = async () => {
  const resp = await api.get("repo/stats");
  return resp.data;
};

export const createRepoData = async (data) => {
  const resp = await api.post("repo", data);
  return resp.data;
};

export const connectGitHub = async (data) => {
  const resp = await api.post("github/connect", data);
  return resp.data;
};

export const fetchGitHubRepos = async () => {
  const resp = await api.post("github/repositories/fetch");
  return resp.data;
};

export const fetchSavedGithubRepositories = async () => {
  const resp = await api.get("github/repositories");
  return resp.data;
};

export const fetchSavedGithubRepositoryById = async (id) => {
  const resp = await api.get(`github/repositories/${id}`);
  return resp.data;
};

export const searchGithubRepositories = async ({
  name = "",
  language = "",
  star = null,
  forks = null,
  isFork = null,
  branch = "",
} = {}) => {
  const params = {};
  if (name) params.name = name;
  if (language) params.language = language;
  if (star !== null && star > 0) params.star = star;
  if (forks !== null && forks > 0) params.forks = forks;
  if (isFork !== null) params.isFork = isFork;
  if (branch) params.branch = branch;

  const resp = await api.get("github/repositories/search", { params });
  return resp.data;
};

export const saveGithubRepository = async (repo) => {
  const resp = await api.post("github/repositories/save", repo);
  return resp.data;
};


export const deleteSavedGithubRepository = async (id) => {
  const resp = await api.delete(`github/repositories/${id}`);
  return resp.data;
};

export const fetchGitHubStatus = async () => {
  const resp = await api.get("auth/me");
  return {
    connected: Boolean(resp.data?.githubConnected),
    githubUsername: resp.data?.githubUsername || "",
  };
};

// ─── Comment APIs ──────────────────────────────────────────────────────────

export const fetchComments = async (repoId) => {
  const resp = await api.get(`github/repositories/${repoId}/comments`);
  return resp.data;
};

export const postComment = async (repoId, payload) => {
  const body = typeof payload === "string" ? { content: payload } : payload;
  const resp = await api.post(`github/repositories/${repoId}/comments`, body);
  return resp.data;
};

export const deleteComment = async (repoId, commentId) => {
  const resp = await api.delete(`github/repositories/${repoId}/comments/${commentId}`);
  return resp.data;
};

export const updateComment = async (repoId, commentId, payload) => {
  const body = typeof payload === "string" ? { content: payload } : payload;
  const resp = await api.put(`github/repositories/${repoId}/comments/${commentId}`, body);
  return resp.data;
};

// ─── Comment Reply APIs ────────────────────────────────────────────────────

export const fetchCommentReplies = async (commentId) => {
  const resp = await api.get(`comment/${commentId}/reply`);
  return resp.data;
};

export const postCommentReply = async (commentId, content) => {
  const resp = await api.post(`comment/${commentId}/reply`, { content });
  return resp.data;
};

export const deleteCommentReply = async (commentId, replyId) => {
  const resp = await api.delete(`comment/${commentId}/reply/${replyId}`);
  return resp.data;
};

// ─── Like / Dislike Reaction APIs ───────────────────────────────────────────

export const fetchRepoLikeStatus = async (repoId) => {
  const resp = await api.get(`github/repositories/${repoId}/reactions`);
  return resp.data;
};

export const likeRepo = async (repoId) => {
  const resp = await api.post(`github/repositories/${repoId}/reactions/like`);
  return resp.data;
};

export const dislikeRepo = async (repoId) => {
  const resp = await api.post(`github/repositories/${repoId}/reactions/dislike`);
  return resp.data;
};

export const unlikeRepo = async (repoId) => {
  const resp = await api.delete(`github/repositories/${repoId}/reactions`);
  return resp.data;
};

export const fetchRepoLikes = fetchRepoLikeStatus;

export const fetchUserLikedRepos = async () => {
  const resp = await api.get("likes/me");
  return resp.data;
};