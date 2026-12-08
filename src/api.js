export const API_URL = (process.env.REACT_APP_API_URL || "https://college-chatbot-backend-77i2.onrender.com").replace(/\/$/, "");

export async function api(path, { token, json, body, method } = {}) {
  const headers = {};
  if (token) headers.Authorization = token;
  if (json) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(API_URL + path, {
      method: method || (json || body ? "POST" : "GET"),
      headers,
      body: json ? JSON.stringify(json) : body,
    });
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token) window.dispatchEvent(new Event("session-expired"));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

// Reads the Server-Sent Events reply from /chat/stream.
export async function streamChat(payload, onToken) {
  const response = await fetch(API_URL + "/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "The assistant is unavailable right now.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop();
    for (const event of events) {
      if (!event.startsWith("data: ")) continue;
      const data = JSON.parse(event.slice(6));
      if (data.token) onToken(data.token);
      if (data.error) throw new Error(data.error);
      if (data.done) return data.done;
    }
  }
  throw new Error("The connection dropped. Please try again.");
}
