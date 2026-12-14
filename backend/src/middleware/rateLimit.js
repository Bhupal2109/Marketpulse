const MAX_TRACKED_CLIENTS = 10_000;

export function createRateLimiter({ limit, windowMs }) {
  if (!Number.isSafeInteger(limit) || limit < 1
      || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError('Rate limiter requires a positive integer limit and window.');
  }

  const clients = new Map();
  const removeExpiredClients = (now) => {
    for (const [clientId, client] of clients) {
      if (client.resetAt <= now) clients.delete(clientId);
    }
  };
  const cleanupTimer = setInterval(
    () => removeExpiredClients(Date.now()),
    Math.min(windowMs, 60_000),
  );
  cleanupTimer.unref();

  return function rateLimit(request, response, next) {
    const now = Date.now();
    const clientId = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    let client = clients.get(clientId);

    if (!client || client.resetAt <= now) {
      if (clients.size >= MAX_TRACKED_CLIENTS) removeExpiredClients(now);
      if (clients.size >= MAX_TRACKED_CLIENTS) {
        return rejectRequest(response, windowMs);
      }

      client = { count: 0, resetAt: now + windowMs };
      clients.set(clientId, client);
    }

    if (client.count >= limit) {
      return rejectRequest(response, client.resetAt - now);
    }

    client.count += 1;
    return next();
  };
}

function rejectRequest(response, retryAfterMs) {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return response
    .set('Retry-After', String(retryAfterSeconds))
    .status(429)
    .json({ status: 'error', message: 'Too many requests. Please try again later.' });
}
