const store = new Map();
const WINDOW_MS = 15 * 1000;
const MAX_REQUESTS = 5;

function checkRateLimit(id) {
  const now = Date.now();
  const key = String(id || "anon");
  const arr = (store.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_REQUESTS) {
    const retryAfterMs = WINDOW_MS - (now - arr[0]);
    return { allowed: false, retryAfterMs };
  }
  arr.push(now);
  store.set(key, arr);
  return { allowed: true, retryAfterMs: 0 };
}

function pruneRateLimitStore() {
  const now = Date.now();
  for (const [k, arr] of store) {
    const trimmed = arr.filter((t) => now - t < WINDOW_MS);
    if (trimmed.length) store.set(k, trimmed);
    else store.delete(k);
  }
}

module.exports = { checkRateLimit, pruneRateLimitStore };
