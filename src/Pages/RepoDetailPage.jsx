/**
 * RepoDetailPage — displays full details for a single repository.
 *
 * Comment section with nested replies (right panel):
 *   - Fetches comments from GET /api/v3/repos/{repoId}/comments
 *   - Sends new root comments via POST /api/v3/repos/{repoId}/comments
 *   - Supports nested replies per comment via:
 *       GET  /api/v3/comment/{id}/reply
 *       POST /api/v3/comment/{id}/reply
 *       DELETE /api/v3/comment/{id}/reply/{replyId}
 *   - Supports comment deletion via DELETE /api/v3/repos/{repoId}/comments/{id}
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCodeBranch,
  faStar,
  faThumbsUp,
  faThumbsDown,
  faComment,
  faShare,
  faCheck,
  faGlobe,
  faLock,
  faPaperPlane,
  faCircle,
  faSpinner,
  faReply,
  faTrash,
  faChevronDown,
  faChevronUp,
  faEllipsisVertical,
  faPen,
} from "@fortawesome/free-solid-svg-icons";
import {
  fetchComments,
  postComment,
  updateComment,
  deleteComment,
  fetchCommentReplies,
  postCommentReply,
  deleteCommentReply,
  fetchSavedGithubRepositoryById,
} from "../utils/axios/userApi";
import { useAuth } from "../context/AuthContext";
import { useRepoLikes } from "../utils/axios/useUser";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ─── Helpers ─────────────────────────────────────────────────── */
const getAvatarColor = (username = "") => {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 60%, 50%)`;
};

const formatTime = (createdAt) => {
  if (!createdAt) return "just now";
  const date = new Date(createdAt);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

const GITHUB_WEB_URL = import.meta.env.VITE_GITHUB_WEB_URL || "https://github.com";

/* ─── Language badge colours ─────────────────────────────────── */
const LANG_COLORS = {
  Rust:       "bg-orange-100 text-orange-700 border-orange-200",
  JavaScript: "bg-yellow-100 text-yellow-700 border-yellow-200",
  TypeScript: "bg-blue-100   text-blue-700   border-blue-200",
  Java:       "bg-red-100    text-red-700    border-red-200",
  Python:     "bg-green-100  text-green-700  border-green-200",
  default:    "bg-gray-100   text-gray-700   border-gray-200",
};

/* ═══════════════════════════════════════════════════════════════ */
const RepoDetailPage = () => {
  const { state } = useLocation();
  const { id: routeRepoId } = useParams();
  const navigate = useNavigate();
  const [fetchedRepo, setFetchedRepo] = useState(null);
  const [repoLoading, setRepoLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Auth context
  const { user } = useAuth();

  const [messages, setMessages] = useState([]);
  const [repliesMap, setRepliesMap] = useState({}); // { [commentId]: Reply[] }
  const [openReplies, setOpenReplies] = useState({}); // { [commentId]: boolean }
  const [activeReplyId, setActiveReplyId] = useState(null); // commentId currently being replied to
  const [replyInput, setReplyInput] = useState("");
  const [replySending, setReplySending] = useState(false);

  const [msgInput, setMsgInput] = useState("");
  const [commLoading, setCommLoading] = useState(false);
  const [commError, setCommError] = useState("");
  const [sending, setSending] = useState(false);

  const [openMenuKey, setOpenMenuKey] = useState(null);
  const [editingCommentKey, setEditingCommentKey] = useState(null);
  const [editInput, setEditInput] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const repo = state?.repo || fetchedRepo;

  useEffect(() => {
    if (state?.repo || !routeRepoId || !UUID_REGEX.test(routeRepoId)) return;

    let active = true;
    const loadRepo = async () => {
      setRepoLoading(true);
      try {
        const data = await fetchSavedGithubRepositoryById(routeRepoId);
        if (active) setFetchedRepo(data);
      } catch (err) {
        console.error("Failed to fetch repository details:", err);
      } finally {
        if (active) setRepoLoading(false);
      }
    };

    loadRepo();
    return () => {
      active = false;
    };
  }, [state?.repo, routeRepoId]);

  const repoId = repo?.id || routeRepoId;
  const hasSavedRepoUuid = Boolean(repoId && UUID_REGEX.test(String(repoId)));
  const {
    likesCount,
    dislikesCount,
    liked,
    disliked,
    loading: reactionLoading,
    toggling,
    error: reactionError,
    toggleLike,
    toggleDislike,
    refetch: refetchReactions,
  } = useRepoLikes(hasSavedRepoUuid ? repoId : null);

  useEffect(() => {
    if (hasSavedRepoUuid) {
      refetchReactions();
    }
  }, [user?.id, hasSavedRepoUuid, refetchReactions]);

  const chatBottomRef = useRef(null);

  const repoName = repo?.repoName || repo?.name || repo?.full_name || repo?.fullName || "Repository";
  const description = repo?.description || "No description provided.";
  const stars = repo?.stars ?? repo?.stargazers_count ?? 0;
  const forks = repo?.forksCount ?? repo?.forks_count ?? repo?.forks ?? 0;
  const language = repo?.language || "JavaScript";
  const isPrivate = repo?.visibility === "private" || Boolean(repo?.private) || Boolean(repo?.isPrivate);
  const visibility = repo?.visibility || (isPrivate ? "private" : "public");
  const owner = repo?.owner || (repo?.full_name || repo?.fullName || "").split("/")[0] || "unknown";
  const fullLink = repo?.fullLink || repo?.html_url || repo?.htmlUrl;
  const cloneUrl = repo?.clone_url || repo?.cloneUrl || fullLink || `${GITHUB_WEB_URL}/${owner}/${repoName}`;
  const langColor = LANG_COLORS[language] || LANG_COLORS.default;

  // Close comment three-dot menu on outside click
  useEffect(() => {
    const handleOutsideClick = () => setOpenMenuKey(null);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Load all replies for a given comment
  const loadReplies = useCallback(async (commentId) => {
    try {
      const data = await fetchCommentReplies(commentId);
      setRepliesMap((prev) => ({ ...prev, [commentId]: data }));
    } catch {
      // Reply service may not be configured yet
    }
  }, []);

  // Fetch comments on mount
  useEffect(() => {
    if (!hasSavedRepoUuid) return;

    const loadComments = async () => {
      setCommLoading(true);
      setCommError("");
      try {
        const data = await fetchComments(repoId);
        const list = Array.isArray(data) ? data : [];
        setMessages(list);

        list.forEach((c) => {
          if (c.id) {
            loadReplies(c.id);
          }
        });
      } catch (err) {
        const status = err.response?.status;
        if (status === 401) {
          setCommError("Please log in to view comments.");
        } else {
          setCommError(err.response?.data?.message || "Failed to load comments.");
        }
        console.error("Comment fetch error:", err);
      } finally {
        setCommLoading(false);
      }
    };

    loadComments();
  }, [repoId, hasSavedRepoUuid, loadReplies]);

  // Post top-level comment
  const sendMessage = async () => {
    if (!msgInput.trim() || !hasSavedRepoUuid || !user) return;

    const content = msgInput.trim();
    setSending(true);
    setCommError("");
    setMsgInput("");

    try {
      const saved = await postComment(repoId, { content });
      setMessages((prev) => [...prev, saved]);
      setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setCommError(err.response?.data?.message || "Failed to send comment. Please try again.");
      setMsgInput(content);
      console.error("Comment post error:", err);
    } finally {
      setSending(false);
    }
  };

  // Start editing a comment
  const handleStartEdit = (commentKey, comment) => {
    setOpenMenuKey(null);
    setCommError("");
    setEditingCommentKey(commentKey);
    setEditInput(comment.content || "");
  };

  // Save edited comment
  const handleSaveEdit = async (commentId, commentKey) => {
    const trimmed = editInput.trim();
    if (!trimmed || editSaving) return;
    if (!commentId) {
      setCommError("Cannot edit comment: missing comment id from backend response.");
      return;
    }

    setEditSaving(true);
    setCommError("");
    try {
      const updated = await updateComment(repoId, commentId, { content: trimmed });
      setMessages((prev) =>
        prev.map((c, idx) => {
          const key = c.id ?? c.commentId ?? `idx-${idx}`;
          if (key !== commentKey) return c;
          return updated && typeof updated === "object"
            ? { ...c, ...updated, content: updated.content ?? trimmed }
            : { ...c, content: trimmed };
        })
      );
      setEditingCommentKey(null);
      setEditInput("");
    } catch (err) {
      setCommError(err.response?.data?.message || "Failed to update comment.");
      console.error("Failed to update comment:", err);
    } finally {
      setEditSaving(false);
    }
  };

  // Delete top-level comment
  const handleDeleteComment = async (commentId, commentKey) => {
    setOpenMenuKey(null);
    if (!hasSavedRepoUuid) return;
    if (!commentId) {
      setCommError("Cannot delete comment: missing comment id from backend response.");
      return;
    }
    setCommError("");
    try {
      await deleteComment(repoId, commentId);
      setMessages((prev) =>
        prev.filter((c, idx) => (c.id ?? c.commentId ?? `idx-${idx}`) !== commentKey)
      );
      setRepliesMap((prev) => {
        const copy = { ...prev };
        delete copy[commentId];
        return copy;
      });
    } catch (err) {
      setCommError(err.response?.data?.message || "Failed to delete comment.");
      console.error("Failed to delete comment:", err);
    }
  };

  // Post reply to a specific comment
  const handleSendReply = async (commentId) => {
    if (!replyInput.trim() || !commentId || !user) return;

    const content = replyInput.trim();
    setReplySending(true);
    setReplyInput("");

    try {
      const saved = await postCommentReply(commentId, content);
      setRepliesMap((prev) => ({
        ...prev,
        [commentId]: [...(prev[commentId] || []), saved],
      }));
      // Automatically expand replies section for this comment
      setOpenReplies((prev) => ({ ...prev, [commentId]: true }));
      setActiveReplyId(null);
    } catch (err) {
      setReplyInput(content);
      console.error("Failed to post reply:", err);
    } finally {
      setReplySending(false);
    }
  };

  // Delete reply
  const handleDeleteReply = async (commentId, replyId) => {
    try {
      await deleteCommentReply(commentId, replyId);
      setRepliesMap((prev) => ({
        ...prev,
        [commentId]: (prev[commentId] || []).filter((r) => r.id !== replyId),
      }));
    } catch (err) {
      console.error("Failed to delete reply:", err);
    }
  };

  // Toggle open / close replies
  const toggleRepliesView = (commentId) => {
    setOpenReplies((prev) => {
      const nextState = !prev[commentId];
      if (nextState && !repliesMap[commentId]) {
        loadReplies(commentId);
      }
      return { ...prev, [commentId]: nextState };
    });
  };

  const handleReactionClick = async (type) => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (!hasSavedRepoUuid) return;
    try {
      if (type === "LIKE") {
        await toggleLike();
      } else {
        await toggleDislike();
      }
    } catch (err) {
      console.error("Reaction toggle error:", err);
    }
  };

  const handleShareClick = async () => {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (repoLoading && !repo) {
    return (
      <div className="flex justify-center items-center h-full bg-slate-50">
        <FontAwesomeIcon icon={faSpinner} className="animate-spin text-green-600 text-2xl mr-3" />
        <span className="text-slate-600 font-medium">Loading repository...</span>
      </div>
    );
  }

  return (
    <div className="flex h-full bg-slate-50 overflow-hidden">
      {/* ── MAIN CONTENT ──────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto flex flex-col min-w-0">
        {/* Sticky repo header */}
        <div className="bg-white border-b border-slate-100 px-6 py-3 flex items-center justify-between sticky top-0 z-10 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {repoName[0]?.toUpperCase()}
            </div>
            <div>
              <div className="font-semibold text-slate-900 text-[15px] leading-tight">{repoName}</div>
              <div className="text-[11px] text-slate-400">by @{owner}</div>
            </div>
            <span
              className={[
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ml-1",
                visibility === "private"
                  ? "bg-red-50 text-red-600 border-red-200"
                  : "bg-slate-50 text-slate-500 border-slate-200",
              ].join(" ")}
            >
              <FontAwesomeIcon icon={visibility === "private" ? faLock : faGlobe} className="text-[9px]" />
              {visibility}
            </span>
          </div>

          {/* Stat pills */}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-yellow-50 text-yellow-600 border border-yellow-100">
              <FontAwesomeIcon icon={faStar} />
              {stars}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-600 border border-blue-100">
              <FontAwesomeIcon icon={faCodeBranch} />
              {forks}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-green-50 text-green-600 border border-green-100">
              <FontAwesomeIcon icon={faCircle} className="text-[8px]" />
              Good health
            </span>
          </div>
        </div>

        {/* Social actions bar */}
        <div className="bg-white border-b border-slate-100 px-6 py-2.5 flex flex-wrap items-center gap-4">
          <button
            onClick={() => handleReactionClick("LIKE")}
            disabled={toggling || reactionLoading || !hasSavedRepoUuid}
            title={!hasSavedRepoUuid ? "Save repository to react" : liked ? "Remove like" : "Like"}
            className={[
              "flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium transition-colors cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed",
              liked
                ? "bg-green-50 text-green-700 border-green-200"
                : "bg-transparent text-slate-500 border-transparent hover:bg-slate-50 hover:text-green-600",
            ].join(" ")}
          >
            <FontAwesomeIcon icon={faThumbsUp} />
            {likesCount} {likesCount === 1 ? "Like" : "Likes"}
          </button>
          <button
            onClick={() => handleReactionClick("DISLIKE")}
            disabled={toggling || reactionLoading || !hasSavedRepoUuid}
            title={!hasSavedRepoUuid ? "Save repository to react" : disliked ? "Remove dislike" : "Dislike"}
            className={[
              "flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium transition-colors cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed",
              disliked
                ? "bg-rose-50 text-rose-600 border-rose-200"
                : "bg-transparent text-slate-500 border-transparent hover:bg-slate-50 hover:text-rose-500",
            ].join(" ")}
          >
            <FontAwesomeIcon icon={faThumbsDown} />
            {dislikesCount} {dislikesCount === 1 ? "Dislike" : "Dislikes"}
          </button>
          <button className="flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-green-600 transition-colors cursor-pointer border-0 bg-transparent">
            <FontAwesomeIcon icon={faComment} />
            {messages.length} Comment{messages.length !== 1 ? "s" : ""}
          </button>
          <button
            onClick={handleShareClick}
            className="flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-green-600 transition-colors cursor-pointer border-0 bg-transparent"
          >
            <FontAwesomeIcon icon={copiedShare ? faCheck : faShare} />
            {copiedShare ? "Copied" : "Share"}
          </button>
          {reactionError && (
            <span className="ml-auto text-xs text-rose-500 font-medium">
              {reactionError}
            </span>
          )}
          {!hasSavedRepoUuid && (
            <span className="ml-auto text-xs text-amber-600 font-medium">
              Import repository first to like, dislike, or comment.
            </span>
          )}
        </div>

        {/* README card */}
        <div className="p-5 flex-1">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">📄 README.md</span>
              <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${langColor}`}>
                {language}
              </span>
            </div>
            <div className="p-5 text-sm text-slate-600 leading-relaxed space-y-3">
              <h2 className="text-base font-bold text-slate-900">{repoName}</h2>
              <p>{description}</p>
              <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-xs text-slate-700 overflow-x-auto">
                <span className="text-green-600">$</span>{" "}
                git clone {cloneUrl}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── RIGHT PANEL (Comments & Replies) ───────────────────────── */}
      <aside className="w-80 flex-shrink-0 bg-white border-l border-slate-100 flex flex-col overflow-hidden shadow-sm">
        {/* About section */}
        <div className="p-4 border-b border-slate-100">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2.5">About</p>
          <p className="text-xs text-slate-600 leading-relaxed mb-3">{description}</p>

          <div className="flex flex-wrap gap-1.5 mb-3">
            {["open-source", language.toLowerCase(), "dev"].map((tag) => (
              <span key={tag} className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${langColor}`}>
                #{tag}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            {[
              ["Main language", language],
              ["Owner", `@${owner}`],
              ["Visibility", visibility],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{k}</span>
                <span className="font-semibold text-slate-700">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Comment & Reply Thread Section ──────────────────────── */}
        <div className="flex flex-col flex-1 min-h-0">
          <div className="border-b border-slate-100 px-4 py-2.5 flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider m-0">
              Discussion ({messages.length})
            </p>
            {user && (
              <span className="text-[11px] text-green-600 font-medium">@{user.username}</span>
            )}
          </div>

          {/* Messages list */}
          <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-4">
            {commLoading && (
              <div className="flex justify-center items-center py-6 text-slate-400 text-xs">
                <FontAwesomeIcon icon={faSpinner} className="animate-spin mr-2" />
                Loading comments…
              </div>
            )}

            {commError && !commLoading && (
              <div className="text-center text-xs text-red-400 py-4">{commError}</div>
            )}

            {!hasSavedRepoUuid && !commLoading && (
              <div className="text-center text-xs text-slate-400 py-8">
                Import/save this repository to view or post comments.
              </div>
            )}

            {hasSavedRepoUuid && !commLoading && !commError && messages.length === 0 && (
              <div className="text-center text-xs text-slate-300 py-8">
                No comments yet. Start the conversation!
              </div>
            )}

            {/* Comment Cards with nested replies */}
            {messages.map((comment, idx) => {
              const commentId = comment.id ?? comment.commentId ?? null;
              const commentKey = commentId ?? `idx-${idx}`;
              const isOwnComment = Boolean(
                user &&
                  ((comment.userId && user.id && comment.userId === user.id) ||
                    (comment.username && comment.username === user.username))
              );
              const authorName =
                comment.username ||
                (isOwnComment
                  ? user.username
                  : comment.userId
                    ? `User ${String(comment.userId).slice(0, 6)}`
                    : "User");
              const commentReplies = commentId ? repliesMap[commentId] || [] : [];
              const isOpen = commentId ? openReplies[commentId] : false;
              const isReplying = commentId ? activeReplyId === commentId : false;
              const isEditing = editingCommentKey === commentKey;
              const isMenuOpen = openMenuKey === commentKey;
              const avatarColor = getAvatarColor(authorName);

              return (
                <div key={commentKey} className="flex flex-col gap-1.5 border-b border-slate-50 pb-3 last:border-b-0">
                  {/* Top: author + time + three-dot menu */}
                  <div className="flex items-start gap-2.5">
                    <div
                      style={{ backgroundColor: avatarColor }}
                      className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[11px] font-bold text-white shadow-xs"
                    >
                      {authorName[0]?.toUpperCase() || "?"}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {authorName}
                          {isOwnComment && (
                            <span className="ml-1 text-[10px] text-green-600 font-normal">(you)</span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5 relative">
                          <span className="text-[10px] text-slate-400">
                            {formatTime(comment.createdAt)}
                          </span>
                          {isOwnComment && (
                            <div
                              className="relative"
                              onMouseDown={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-label="Comment options"
                                onClick={() =>
                                  setOpenMenuKey((prev) =>
                                    prev === commentKey ? null : commentKey
                                  )
                                }
                                className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-0 bg-transparent cursor-pointer transition-colors"
                              >
                                <FontAwesomeIcon icon={faEllipsisVertical} className="text-[11px]" />
                              </button>

                              {isMenuOpen && (
                                <div className="absolute right-0 top-full mt-1 z-30 w-28 bg-white border border-slate-200 rounded-lg shadow-lg py-1">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(commentKey, comment)}
                                    className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 border-0 bg-transparent cursor-pointer"
                                  >
                                    <FontAwesomeIcon icon={faPen} className="text-[10px] text-slate-500" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(commentId, commentKey)}
                                    className="w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-2 border-0 bg-transparent cursor-pointer"
                                  >
                                    <FontAwesomeIcon icon={faTrash} className="text-[10px]" />
                                    Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Content bubble or inline edit box */}
                      {isEditing ? (
                        <div className="mt-1.5 flex flex-col gap-1.5">
                          <input
                            type="text"
                            value={editInput}
                            onChange={(e) => setEditInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !editSaving) {
                                handleSaveEdit(commentId, commentKey);
                              } else if (e.key === "Escape") {
                                setEditingCommentKey(null);
                                setEditInput("");
                              }
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-green-400 rounded-lg text-xs text-slate-700 outline-none"
                            autoFocus
                          />
                          <div className="flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentKey(null);
                                setEditInput("");
                              }}
                              className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 border-0 bg-transparent cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(commentId, commentKey)}
                              disabled={!editInput.trim() || editSaving}
                              className="px-2.5 py-1 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white rounded text-[11px] font-medium border-0 cursor-pointer flex items-center gap-1"
                            >
                              {editSaving && <FontAwesomeIcon icon={faSpinner} className="animate-spin text-[10px]" />}
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700 leading-relaxed break-words">
                          {comment.content}
                        </div>
                      )}

                      {/* Action buttons under comment */}
                      <div className="flex items-center gap-3 mt-1.5 text-[11px]">
                        {user && commentId && (
                          <button
                            onClick={() => {
                              if (activeReplyId === commentId) {
                                setActiveReplyId(null);
                              } else {
                                setActiveReplyId(commentId);
                                setReplyInput("");
                              }
                            }}
                            className="flex items-center gap-1 text-slate-500 hover:text-green-600 border-0 bg-transparent p-0 cursor-pointer font-medium transition-colors"
                          >
                            <FontAwesomeIcon icon={faReply} className="text-[9px]" />
                            Reply
                          </button>
                        )}

                        {commentReplies.length > 0 && commentId && (
                          <button
                            onClick={() => toggleRepliesView(commentId)}
                            className="flex items-center gap-1 text-green-600 hover:text-green-700 border-0 bg-transparent p-0 cursor-pointer font-medium transition-colors"
                          >
                            <FontAwesomeIcon
                              icon={isOpen ? faChevronUp : faChevronDown}
                              className="text-[9px]"
                            />
                            {commentReplies.length} {commentReplies.length === 1 ? "reply" : "replies"}
                          </button>
                        )}
                      </div>

                      {/* Inline Reply Input Box */}
                      {isReplying && commentId && (
                        <div className="mt-2 pl-2 border-l-2 border-green-500 flex flex-col gap-1.5">
                          <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-1.5">
                            <input
                              type="text"
                              value={replyInput}
                              onChange={(e) => setReplyInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !replySending) {
                                  handleSendReply(commentId);
                                }
                              }}
                              placeholder={`Reply to @${authorName}…`}
                              className="flex-1 bg-transparent border-0 outline-none text-xs text-slate-700 placeholder-slate-400"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSendReply(commentId)}
                              disabled={!replyInput.trim() || replySending}
                              className="px-2.5 py-1 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white rounded text-[11px] font-medium border-0 cursor-pointer flex items-center gap-1"
                            >
                              {replySending && <FontAwesomeIcon icon={faSpinner} className="animate-spin text-[10px]" />}
                              Send
                            </button>
                            <button
                              onClick={() => {
                                setActiveReplyId(null);
                                setReplyInput("");
                              }}
                              className="px-2 py-1 text-slate-400 hover:text-slate-600 text-[11px] border-0 bg-transparent cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Nested Replies List */}
                      {isOpen && commentReplies.length > 0 && commentId && (
                        <div className="mt-2.5 pl-3 border-l-2 border-slate-200 flex flex-col gap-2">
                          {commentReplies.map((reply) => {
                            const isOwnReply = user && (reply.username === user.username || reply.userId === user.id);
                            const replyAvatarColor = getAvatarColor(reply.username);

                            return (
                              <div key={reply.id} className="flex items-start gap-2 bg-slate-50/80 p-2 rounded-lg border border-slate-100">
                                <div
                                  style={{ backgroundColor: replyAvatarColor }}
                                  className="w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-[9px] font-bold text-white"
                                >
                                  {reply.username ? reply.username[0].toUpperCase() : "?"}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-slate-800 truncate">
                                      {reply.username}
                                      {isOwnReply && <span className="ml-1 text-[9px] text-green-600">(you)</span>}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <span className="text-[9px] text-slate-400">
                                        {formatTime(reply.createdAt)}
                                      </span>
                                      {isOwnReply && (
                                        <button
                                          onClick={() => handleDeleteReply(commentId, reply.id)}
                                          title="Delete reply"
                                          className="text-slate-300 hover:text-red-500 border-0 bg-transparent p-0 cursor-pointer ml-1"
                                        >
                                          <FontAwesomeIcon icon={faTrash} className="text-[9px]" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-slate-700 m-0 mt-0.5 leading-normal break-words">
                                    {reply.content}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            <div ref={chatBottomRef} />
          </div>

          {/* Root Comment input */}
          <div className="border-t border-slate-100 p-3 bg-white">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus-within:border-green-400 focus-within:bg-white transition-all shadow-2xs">
              <input
                type="text"
                value={msgInput}
                onChange={(e) => setMsgInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !sending && sendMessage()}
                placeholder={
                  !user
                    ? "Log in to join discussion…"
                    : !hasSavedRepoUuid
                      ? "Save repository to comment…"
                      : "Write a comment…"
                }
                disabled={!user || !hasSavedRepoUuid || sending}
                className="flex-1 bg-transparent border-0 outline-none text-xs text-slate-700 placeholder-slate-400 disabled:opacity-50"
              />
              <button
                onClick={sendMessage}
                disabled={!msgInput.trim() || sending || !user || !hasSavedRepoUuid}
                className={[
                  "w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-all border-0",
                  msgInput.trim() && !sending && user && hasSavedRepoUuid
                    ? "bg-green-500 hover:bg-green-600 text-white cursor-pointer shadow-sm"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed",
                ].join(" ")}
              >
                <FontAwesomeIcon
                  icon={sending ? faSpinner : faPaperPlane}
                  className={`text-[11px] ${sending ? "animate-spin" : ""}`}
                />
              </button>
            </div>
            {!user && (
              <p className="text-[10px] text-slate-400 mt-1.5 text-center">
                <a href="/login" className="underline text-green-600 hover:text-green-700">Log in</a> to participate in discussions.
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};

export default RepoDetailPage;
