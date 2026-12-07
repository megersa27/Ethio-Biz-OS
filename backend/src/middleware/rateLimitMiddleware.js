// Simple in-memory rate limiter for per-user request throttling.
// Suitable for a single-instance MVP; swap for a shared store (e.g. Redis)
// when the backend is scaled horizontally.

function createRateLimiter({ windowMs, maxRequests, message }) {
  const hits = new Map();

  // Periodically drop stale entries so the map cannot grow without bound.
  function cleanup(now) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }

  return function rateLimit(req, res, next) {
    const key = req.user?.id || req.ip || "anonymous";
    const now = Date.now();

    // Opportunistic cleanup once the map grows large.
    if (hits.size > 1000) {
      cleanup(now);
    }

    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > maxRequests) {
      res.set("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({
        success: false,
        message,
      });
    }

    next();
  };
}

module.exports = { createRateLimiter };
