import api from "./api";

export const fetchChatMessages = async () => {
  const resp = await api.get("chat");
  return resp.data;
};


export const postChatMessage = async (content) => {
  const resp = await api.post("chat", { content });
  return resp.data;
};
