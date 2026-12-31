import api, { WS_COMMUNITY_URL } from "./api";

export const fetchChatMessages = async () => {
  const resp = await api.get("community/messages");
  return resp.data;
};

export const postChatMessage = async (content, username) => {
  const resp = await api.post("community/messages", { content, username });
  return resp.data;
};

const formatStompFrame = (command, headers = {}, body = "") => {
  const headerLines = Object.entries(headers).map(([k, v]) => `${k}:${v}`);
  return `${command}\n${headerLines.join("\n")}\n\n${body}\u0000`;
};

const parseStompFrames = (raw) => {
  const parts = raw.split("\u0000");
  const frames = [];
  for (const part of parts) {
    const trimmed = part.replace(/^\r?\n+/, "");
    if (!trimmed) continue;
    const sepIdx = trimmed.indexOf("\n\n");
    const headerSection = sepIdx >= 0 ? trimmed.slice(0, sepIdx) : trimmed;
    const body = sepIdx >= 0 ? trimmed.slice(sepIdx + 2) : "";
    const lines = headerSection.split(/\r?\n/);
    const command = lines[0];
    frames.push({ command, body });
  }
  return frames;
};

export const connectCommunityStomp = ({
  token,
  onMessage,
  onConnect,
  onDisconnect,
  onError,
}) => {
  let socket = null;
  let connected = false;
  let manuallyClosed = false;
  let reconnectTimer = null;
  let heartbeatTimer = null;

  const stopHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const connect = () => {
    if (manuallyClosed || !token) return;

    socket = new WebSocket(WS_COMMUNITY_URL);

    socket.onopen = () => {
      socket.send(
        formatStompFrame("CONNECT", {
          "accept-version": "1.2,1.1,1.0",
          "heart-beat": "10000,0",
          Authorization: `Bearer ${token}`,
        })
      );
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      const frames = parseStompFrames(event.data);
      for (const frame of frames) {
        if (frame.command === "CONNECTED") {
          connected = true;
          socket.send(
            formatStompFrame("SUBSCRIBE", {
              id: "sub-community",
              destination: "/topic/community",
            })
          );
          stopHeartbeat();
          heartbeatTimer = setInterval(() => {
            if (socket && socket.readyState === WebSocket.OPEN) {
              socket.send("\n");
            }
          }, 10000);
          onConnect?.();
        } else if (frame.command === "MESSAGE" && frame.body) {
          try {
            const payload = JSON.parse(frame.body);
            onMessage?.(payload);
          } catch (err) {
            console.error("Failed to parse STOMP message:", err);
          }
        } else if (frame.command === "ERROR") {
          onError?.(frame.body || "WebSocket error");
        }
      }
    };

    socket.onerror = () => {
      onError?.("WebSocket connection error");
    };

    socket.onclose = () => {
      connected = false;
      stopHeartbeat();
      onDisconnect?.();
      if (!manuallyClosed) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    };
  };

  connect();

  return {
    isConnected: () => connected && socket?.readyState === WebSocket.OPEN,
    sendMessage: (content, username) => {
      if (!connected || !socket || socket.readyState !== WebSocket.OPEN) {
        return false;
      }
      const body = JSON.stringify({ content, username });
      const byteLength = new TextEncoder().encode(body).length;
      socket.send(
        formatStompFrame(
          "SEND",
          {
            destination: "/app/community/send",
            "content-type": "application/json",
            "content-length": String(byteLength),
          },
          body
        )
      );
      return true;
    },
    disconnect: () => {
      manuallyClosed = true;
      stopHeartbeat();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && socket.readyState === WebSocket.OPEN && connected) {
        socket.send(formatStompFrame("DISCONNECT", {}));
      }
      socket?.close();
    },
  };
};
