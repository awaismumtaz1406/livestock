const base = import.meta.env.VITE_API_URL || "http://localhost:3000/api/v1";
async function request(path, body, signal) {
  const res = await fetch(
    (path.startsWith("/auth/") ? "/api/v1" : base) + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { signal },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw Object.assign(new Error(data?.message || "Service unavailable. Please try again."), {
      status: res.status, code: data?.code, retryAfter: Number(res.headers.get("Retry-After")),
    });
  }
  return data;
}
export const api = {
  auth: (action, data) => request("/auth/" + action, data),
  list: (params, signal) =>
    request("/listings?" + new URLSearchParams(params), null, signal),
  detail: (id) => request("/listings/" + id),
  create: (data) => request("/listings", data),
  reserve: (data) => request("/orders/reserve", data),
  inquire: (data) => request("/inquiries", data),
};
