const AppError = require('../utils/AppError');

/**
 * Lightweight in-memory sliding-window rate limiter middleware.
 * Supports custom key extraction and cleanup for long-running servers.
 */
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  message = 'Too many requests. Please try again later.',
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) {
  const hits = new Map();

  // Periodically prune expired entries to avoid unbounded memory growth
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const valid = timestamps.filter((t) => now - t < windowMs);
      if (valid.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, valid);
      }
    }
  }, Math.max(windowMs, 60_000));

  if (typeof pruneTimer.unref === 'function') {
    pruneTimer.unref();
  }

  const middleware = (req, res, next) => {
    const key = String(keyGenerator(req));
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((windowMs - (now - oldest)) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return next(new AppError(message, 429));
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };

  middleware.reset = () => hits.clear();

  return middleware;
}

module.exports = { createRateLimiter };
