// Keep only an opaque key and a digest in this tab, never form contents.
const pending = new Map();

async function mutation(path, data, owner) {
  const bytes = new TextEncoder().encode(JSON.stringify([owner, path, data]));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const name = "request:" + Array.from(new Uint8Array(hash)).join("-");
  let key = pending.get(name);
  try { key ||= sessionStorage.getItem(name); } catch { /* memory fallback */ }
  key ||= crypto.randomUUID();
  pending.set(name, key);
  try { sessionStorage.setItem(name, key); } catch { /* memory fallback */ }

  function clear() {
    pending.delete(name);
    try { sessionStorage.removeItem(name); } catch { /* memory fallback */ }
  }
  try {
    const response = await request(path, data, undefined, key);
    clear();
    return response;
  } catch (error) {
    if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) clear();
    throw error;
  }
}

function unavailable(code) {
  if (code?.startsWith("CONFIG_")) return "Account setup is incomplete. Please contact the site owner.";
  if (code === "DB_AUTH" || code === "DB_ROLE") return "The server cannot access the database. Please contact the site owner.";
  if (code?.startsWith("DB_")) return "The database is unavailable. Please try again.";
  if (code === "AUTH_UNAVAILABLE") return "The account service is unavailable. Please try again.";
}

async function request(path, body, signal, key) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, body ? 45000 : 15000);
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort);
  try {
    const res = await fetch("/api/v1" + path, {
      signal: controller.signal,
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
        body: JSON.stringify(body),
      }),
    });
    const data = await res.json().catch(error => {
      if (controller.signal.aborted || res.ok) throw error;
      return null;
    });
    if (!res.ok || !data || typeof data !== "object" || Array.isArray(data)) {
      const retryAfter = Number(res.headers.get("Retry-After"));
      const message = res.status === 429 && retryAfter
        ? "Too many requests. Try again in " + retryAfter + " seconds."
        : (res.status === 503 && unavailable(data?.code)) || data?.message || "Service unavailable. Please try again.";
      throw Object.assign(new Error(message), { status: res.status, code: data?.code, retryAfter });
    }
    return data;
  } catch (error) {
    if (error.status || signal?.aborted) throw error;
    const reason = !navigator.onLine ? "You’re offline." :
      controller.signal.aborted ? "The request timed out." : "Could not reach the server.";
    throw new Error(reason + (body ? " We couldn't confirm the result. Check your account or retry the same details." :
      " Check your connection and try again."), { cause: error });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export const api = {
  workspace: (action, query) => request("/auth/workspace/" + action + "?" + query),
  updateWorkspace: (action, data, owner) => mutation("/auth/workspace/" + action, data, owner),
  auth: (action, data) => request("/auth/" + action, data),
  list: (params, signal) => request("/listings?" + new URLSearchParams(params), null, signal),
  detail: (id, signal) => request("/listings/" + encodeURIComponent(id), null, signal),
  create: (data, owner) => mutation("/listings", data, owner),
  reserve: (data, owner) => mutation("/orders/reserve", data, owner),
  inquire: (data, owner) => mutation("/inquiries", data, owner),
};
