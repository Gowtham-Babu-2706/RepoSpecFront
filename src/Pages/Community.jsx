import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import {
  fetchChatMessages,
  postChatMessage,
  connectCommunityStomp,
} from "../utils/axios/chatApi";
import { useNavigate } from "react-router-dom";

/* ─── Helpers ──────────────────────────────────────────────────────────────── */

/** Generate initials + a deterministic HSL color from a username string. */
const getAvatarData = (username = "") => {
  const initials = username.slice(0, 2).toUpperCase() || "??";
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return { initials, color: `hsl(${hue}, 65%, 55%)` };
};

/** Format a datetime string into a human-readable relative time. */
const formatTime = (dateStr) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return date.toLocaleDateString();
};

/* ─── Sub-components ───────────────────────────────────────────────────────── */

const Avatar = ({ username, size = 32 }) => {
  const { initials, color } = getAvatarData(username);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: color,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.35,
        fontWeight: 700,
        color: "#fff",
        flexShrink: 0,
        letterSpacing: "0.5px",
      }}
    >
      {initials}
    </div>
  );
};

const getMessageAuthor = (msg) =>
  msg?.username ||
  (msg?.userId ? `User ${String(msg.userId).slice(0, 6)}` : "Member");

const MessageBubble = ({ msg, isOwn }) => {
  const author = getMessageAuthor(msg);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: isOwn ? "row-reverse" : "row",
        alignItems: "flex-end",
        gap: 8,
        marginBottom: 4,
        animation: "fadeSlideIn 0.25s ease-out",
      }}
    >
      {/* Avatar */}
      {!isOwn && <Avatar username={author} size={30} />}

      <div style={{ maxWidth: "65%", display: "flex", flexDirection: "column", alignItems: isOwn ? "flex-end" : "flex-start" }}>
        {/* Name + time */}
        {!isOwn && (
          <span style={{ fontSize: 11, color: "#94a3b8", marginBottom: 3, paddingLeft: 4, fontWeight: 600 }}>
            {author}
          </span>
        )}

        {/* Bubble */}
        <div
          style={{
            background: isOwn
              ? "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)"
              : "rgba(255,255,255,0.07)",
            border: isOwn ? "none" : "1px solid rgba(255,255,255,0.1)",
            borderRadius: isOwn ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
            padding: "10px 14px",
            color: isOwn ? "#fff" : "#e2e8f0",
            fontSize: 14,
            lineHeight: 1.5,
            wordBreak: "break-word",
            backdropFilter: "blur(8px)",
            boxShadow: isOwn
              ? "0 4px 15px rgba(34,197,94,0.3)"
              : "0 2px 8px rgba(0,0,0,0.3)",
          }}
        >
          {msg.content}
        </div>

        {/* Timestamp */}
        <span style={{ fontSize: 10, color: "#64748b", marginTop: 3, paddingRight: isOwn ? 4 : 0, paddingLeft: isOwn ? 0 : 4 }}>
          {formatTime(msg.createdAt)}
        </span>
      </div>

      {isOwn && <Avatar username={author} size={30} />}
    </div>
  );
};

/* ─── Divider with date label ─────────────────────────────────────────────── */
const DateDivider = ({ label }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "16px 0 8px" }}>
    <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
    <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600, whiteSpace: "nowrap" }}>{label}</span>
    <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
  </div>
);

const SKELETON_WIDTHS = ["45%", "58%", "38%", "52%", "42%"];

/* ─── Main Community Component ─────────────────────────────────────────────── */

const Community = () => {
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const stompClientRef = useRef(null);

  /* Scroll to the latest message */
  const scrollToBottom = useCallback((behavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  /* Load initial history via REST + connect STOMP WebSocket */
  useEffect(() => {
    if (!user || !token) return;

    let active = true;
    const initChat = async () => {
      setLoading(true);
      try {
        const data = await fetchChatMessages();
        if (!active) return;
        setMessages(Array.isArray(data) ? data : []);
        setError(null);
        setTimeout(() => scrollToBottom("auto"), 50);
      } catch {
        if (active) setError("Could not load chat history.");
      } finally {
        if (active) setLoading(false);
      }
    };

    initChat();

    const client = connectCommunityStomp({
      token,
      onConnect: () => {
        if (!active) return;
        setWsConnected(true);
        setError(null);
      },
      onDisconnect: () => {
        if (active) setWsConnected(false);
      },
      onError: () => {
        if (active) setWsConnected(false);
      },
      onMessage: (incoming) => {
        if (!active || !incoming) return;
        setMessages((prev) => {
          const withoutOptimistic = prev.filter(
            (m) =>
              !(
                m.optimistic &&
                m.userId === incoming.userId &&
                m.content === incoming.content
              )
          );
          if (incoming.id && withoutOptimistic.some((m) => m.id === incoming.id)) {
            return withoutOptimistic;
          }
          return [...withoutOptimistic, incoming];
        });
        setTimeout(() => scrollToBottom(), 50);
      },
    });

    stompClientRef.current = client;

    return () => {
      active = false;
      client.disconnect();
      stompClientRef.current = null;
      setWsConnected(false);
    };
  }, [user, token, scrollToBottom]);

  /* Send message handler */
  const handleSend = async () => {
    const content = inputValue.trim();
    if (!content || sending || !user) return;

    setSending(true);
    setInputValue("");
    setError(null);

    const optimisticMsg = {
      id: `temp-${Date.now()}`,
      content,
      userId: user.id,
      username: user.username,
      createdAt: new Date().toISOString(),
      optimistic: true,
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom(), 50);

    try {
      const sentViaWs = stompClientRef.current?.sendMessage(content, user.username);
      if (!sentViaWs) {
        const saved = await postChatMessage(content, user.username);
        setMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== optimisticMsg.id);
          if (saved?.id && filtered.some((m) => m.id === saved.id)) {
            return filtered;
          }
          return [...filtered, saved];
        });
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      setInputValue(content);
      setError("Failed to send message. Please try again.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  /* Enter key to send (Shift+Enter for newline) */
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  /* Group messages with date dividers */
  const renderMessages = () => {
    const items = [];
    let lastDate = null;

    messages.forEach((msg) => {
      const msgDate = msg.createdAt ? new Date(msg.createdAt).toDateString() : null;
      if (msgDate && msgDate !== lastDate) {
        lastDate = msgDate;
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        const label = msgDate === today ? "Today" : msgDate === yesterday ? "Yesterday" : new Date(msg.createdAt).toLocaleDateString();
        items.push(<DateDivider key={`div-${msg.id}`} label={label} />);
      }

      const isOwn = user && msg.userId === user.id;
      items.push(<MessageBubble key={msg.id} msg={msg} isOwn={isOwn} />);
    });

    return items;
  };

  /* ─── Render ─────────────────────────────────────────────────────────────── */
  return (
    <>
      {/* Global keyframe animations */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.6; transform: scale(1.3); }
        }
        @keyframes shimmer {
          0%   { background-position: -400px 0; }
          100% { background-position: 400px 0; }
        }

        .chat-input:focus {
          outline: none;
          border-color: #22c55e !important;
          box-shadow: 0 0 0 3px rgba(34,197,94,0.15) !important;
        }
        .send-btn:hover:not(:disabled) {
          background: linear-gradient(135deg, #16a34a 0%, #15803d 100%) !important;
          transform: scale(1.05);
        }
        .send-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .chat-scrollbar::-webkit-scrollbar { width: 4px; }
        .chat-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .chat-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
        .chat-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }

        .skeleton-line {
          background: linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.09) 50%, rgba(255,255,255,0.04) 75%);
          background-size: 400px 100%;
          animation: shimmer 1.5s infinite;
          border-radius: 8px;
        }
      `}</style>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100vh",
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)",
          fontFamily: "'Inter', sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Background decorative orbs */}
        <div style={{ position: "absolute", top: -100, right: -100, width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle, rgba(34,197,94,0.08) 0%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: -50, left: -50, width: 300, height: 300, borderRadius: "50%", background: "radial-gradient(circle, rgba(99,102,241,0.06) 0%, transparent 70%)", pointerEvents: "none" }} />

        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <div
          style={{
            background: "rgba(255,255,255,0.04)",
            backdropFilter: "blur(20px)",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
            padding: "16px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
            zIndex: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {/* Icon */}
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 15px rgba(34,197,94,0.4)",
              }}
            >
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24">
                <path d="M17 8C17 5.24 14.76 3 12 3S7 5.24 7 8c0 2.43 1.68 4.46 3.93 4.88L10 14h4l-.93-1.12C15.32 12.46 17 10.43 17 8z" fill="white" opacity="0.9" />
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z" fill="white" />
              </svg>
            </div>

            <div>
              <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#f1f5f9", letterSpacing: "-0.3px" }}>
                Community Chat
              </h1>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: wsConnected ? "#22c55e" : "#f59e0b",
                    animation: "pulse-dot 2s ease-in-out infinite",
                    boxShadow: wsConnected
                      ? "0 0 6px rgba(34,197,94,0.6)"
                      : "0 0 6px rgba(245,158,11,0.6)",
                  }}
                />
                <span style={{ fontSize: 12, color: "#94a3b8", fontWeight: 500 }}>
                  {user
                    ? wsConnected
                      ? "Live WebSocket connected"
                      : "Connecting to live chat…"
                    : "Sign in to chat"}
                </span>
              </div>
            </div>
          </div>

          {/* Right side: user chip */}
          {user && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 20,
                padding: "6px 12px 6px 6px",
              }}
            >
              <Avatar username={user.username} size={24} />
              <span style={{ fontSize: 12, fontWeight: 600, color: "#cbd5e1" }}>{user.username}</span>
            </div>
          )}
        </div>

        {/* ── Messages Area ───────────────────────────────────────────────────── */}
        <div
          className="chat-scrollbar"
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "16px 20px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Not logged in */}
          {!user && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
              <div style={{ fontSize: 48 }}>💬</div>
              <p style={{ color: "#94a3b8", fontSize: 16, textAlign: "center" }}>
                Please <strong style={{ color: "#22c55e", cursor: "pointer" }} onClick={() => navigate("/login")}>log in</strong> to join the community chat.
              </p>
            </div>
          )}

          {/* Loading skeleton */}
          {user && loading && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 8 }}>
              {SKELETON_WIDTHS.map((width, i) => (
                <div key={i} style={{ display: "flex", gap: 10, flexDirection: i % 2 === 0 ? "row" : "row-reverse" }}>
                  <div className="skeleton-line" style={{ width: 30, height: 30, borderRadius: "50%", flexShrink: 0 }} />
                  <div className="skeleton-line" style={{ width, height: 44, borderRadius: 12 }} />
                </div>
              ))}
            </div>
          )}

          {/* Error state */}
          {user && error && !loading && (
            <div
              style={{
                background: "rgba(239,68,68,0.1)",
                border: "1px solid rgba(239,68,68,0.3)",
                borderRadius: 12,
                padding: "12px 16px",
                color: "#fca5a5",
                fontSize: 13,
                textAlign: "center",
                margin: "8px 0",
              }}
            >
              {error}
            </div>
          )}

          {/* Empty state */}
          {user && !loading && messages.length === 0 && !error && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: 0.6 }}>
              <div style={{ fontSize: 48 }}>🌱</div>
              <p style={{ color: "#64748b", fontSize: 15, textAlign: "center" }}>
                No messages yet. Be the first to say hello!
              </p>
            </div>
          )}

          {/* Messages */}
          {user && !loading && messages.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {renderMessages()}
            </div>
          )}

          {/* Scroll anchor */}
          <div ref={messagesEndRef} style={{ height: 1 }} />
        </div>

        {/* ── Input Bar ──────────────────────────────────────────────────────── */}
        <div
          style={{
            background: "rgba(255,255,255,0.04)",
            backdropFilter: "blur(20px)",
            borderTop: "1px solid rgba(255,255,255,0.08)",
            padding: "14px 20px",
            flexShrink: 0,
            zIndex: 10,
          }}
        >
          {!user ? (
            <div style={{ textAlign: "center", color: "#475569", fontSize: 13, padding: "6px 0" }}>
              <span
                style={{ color: "#22c55e", cursor: "pointer", fontWeight: 600 }}
                onClick={() => navigate("/login")}
              >
                Log in
              </span>{" "}
              to send messages
            </div>
          ) : (
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
              <Avatar username={user.username} size={34} />

              <div style={{ flex: 1, position: "relative" }}>
                <textarea
                  id="chat-message-input"
                  ref={inputRef}
                  className="chat-input"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Send a message to the community…"
                  rows={1}
                  maxLength={1000}
                  style={{
                    width: "100%",
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 12,
                    padding: "10px 14px",
                    color: "#e2e8f0",
                    fontSize: 14,
                    fontFamily: "'Inter', sans-serif",
                    resize: "none",
                    boxSizing: "border-box",
                    transition: "border-color 0.2s, box-shadow 0.2s",
                    lineHeight: 1.5,
                    maxHeight: 120,
                    overflowY: "auto",
                  }}
                  onInput={(e) => {
                    e.target.style.height = "auto";
                    e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
                  }}
                />
                {inputValue.length > 900 && (
                  <span style={{ position: "absolute", bottom: -18, right: 4, fontSize: 10, color: inputValue.length >= 1000 ? "#ef4444" : "#64748b" }}>
                    {inputValue.length}/1000
                  </span>
                )}
              </div>

              {/* Send Button */}
              <button
                id="chat-send-button"
                className="send-btn"
                onClick={handleSend}
                disabled={!inputValue.trim() || sending}
                title="Send message (Enter)"
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)",
                  border: "none",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  boxShadow: "0 4px 12px rgba(34,197,94,0.35)",
                  transition: "all 0.2s ease",
                }}
              >
                {sending ? (
                  <div
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: "50%",
                      border: "2px solid rgba(255,255,255,0.3)",
                      borderTopColor: "#fff",
                      animation: "spin 0.6s linear infinite",
                    }}
                  />
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" fill="white" />
                  </svg>
                )}
              </button>
            </div>
          )}

          {/* Hint */}
          {user && (
            <p style={{ margin: "8px 0 0 44px", fontSize: 11, color: "#475569" }}>
              Press <kbd style={{ background: "rgba(255,255,255,0.08)", padding: "1px 4px", borderRadius: 4, fontSize: 10 }}>Enter</kbd> to send
              &nbsp;·&nbsp;
              <kbd style={{ background: "rgba(255,255,255,0.08)", padding: "1px 4px", borderRadius: 4, fontSize: 10 }}>Shift+Enter</kbd> for new line
            </p>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
};

export default Community;