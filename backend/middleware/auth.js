import { getApiKeyByToken } from "../services/apiKeyService.js";
import { checkRateLimitAndRecord } from "../services/rateLimitService.js";

export function authMiddleware(db) {
  return async function auth(req, res, next) {
    try {
      const header = req.headers["authorization"];
      if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing Authorization: Bearer <API_KEY>" });
      }

      const token = header.slice("Bearer ".length).trim();
      if (!token) {
        return res.status(401).json({ error: "Invalid Authorization header" });
      }

      const apiKey = getApiKeyByToken(db, token);
      if (!apiKey) {
        return res.status(401).json({ error: "Invalid API key" });
      }
      if (!apiKey.enabled) {
        return res.status(403).json({ error: "API key disabled" });
      }

      // rate limiting + usage logging
      const start = Date.now();
      try {
        await checkRateLimitAndRecord(db, apiKey, req.path);
      } catch (err) {
        if (err.code === "RATE_LIMIT") {
          return res.status(429).json({ error: err.message });
        }
        throw err;
      }

      req.apiKey = apiKey;
      req.requestStartTime = start;
      next();
    } catch (err) {
      console.error("Auth middleware error", err);
      res.status(500).json({ error: "Internal server error" });
    }
  };
}

export function requireAdmin(req, res, next) {
  if (!req.apiKey || !req.apiKey.is_admin) {
    return res.status(403).json({ error: "Admin API key required" });
  }
  next();
}

