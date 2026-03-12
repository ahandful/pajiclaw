import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { requireAdmin } from "../middleware/auth.js";
import {
  listApiKeys,
  createApiKey,
  updateApiKey,
  deleteApiKey,
  getApiKeyById,
} from "../services/apiKeyService.js";
import { indexMarkdownFile, indexAllMarkdownFiles } from "../indexing/indexer.js";

const upload = multer({ storage: multer.memoryStorage() });

export function adminRouter(db, { knowledgeDir }) {
  const router = express.Router();

  router.use(requireAdmin);

  router.get("/api-keys", (_req, res) => {
    const keys = listApiKeys(db);
    res.json({ items: keys });
  });

  router.post("/api-keys", (req, res) => {
    const { name, daily_request_limit, per_minute_request_limit, is_admin } = req.body || {};
    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }
    const dailyLimit = daily_request_limit ?? 10000;
    const perMinuteLimit = per_minute_request_limit ?? 60;
    const key = createApiKey(db, {
      name,
      dailyLimit,
      perMinuteLimit,
      isAdmin: is_admin ? 1 : 0,
    });
    res.status(201).json(key);
  });

  router.put("/api-keys/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid id" });
    const updated = updateApiKey(db, id, {
      name: req.body?.name,
      enabled: req.body?.enabled,
      dailyLimit: req.body?.daily_request_limit,
      perMinuteLimit: req.body?.per_minute_request_limit,
      isAdmin: req.body?.is_admin,
    });
    if (!updated) return res.status(404).json({ error: "Not found" });
    res.json(updated);
  });

  router.delete("/api-keys/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid id" });
    const ok = deleteApiKey(db, id);
    if (!ok) return res.status(404).json({ error: "Not found" });
    res.status(204).end();
  });

  router.post(
    "/documents/upload",
    upload.single("file"),
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: "file is required" });
        }
        const title = req.body?.title || req.file.originalname;
        const tags = req.body?.tags ? String(req.body.tags).split(",").map((t) => t.trim()) : [];

        if (!fs.existsSync(knowledgeDir)) {
          fs.mkdirSync(knowledgeDir, { recursive: true });
        }
        const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
        const relPath = safeName.endsWith(".md") ? safeName : `${safeName}.md`;
        const fullPath = path.join(knowledgeDir, relPath);
        fs.writeFileSync(fullPath, req.file.buffer);

        const result = await indexMarkdownFile(db, knowledgeDir, relPath, {
          title,
          tags,
        });

        res.status(201).json({ path: relPath, ...result });
      } catch (err) {
        console.error("Upload index error", err);
        res.status(500).json({ error: "Failed to upload and index document" });
      }
    }
  );

  router.post("/documents/reindex", async (_req, res) => {
    try {
      const results = await indexAllMarkdownFiles(db, knowledgeDir);
      res.json({ count: results.length, results });
    } catch (err) {
      console.error("Reindex error", err);
      res.status(500).json({ error: "Failed to reindex documents" });
    }
  });

  router.get("/usage/summary", (_req, res) => {
    const daily = db
      .prepare(
        `SELECT a.id as api_key_id, a.name, a.api_key, d.date, d.request_count
         FROM api_usage_daily d
         JOIN api_keys a ON a.id = d.api_key_id
         ORDER BY d.date DESC, a.id ASC`
      )
      .all();

    const perMinute = db
      .prepare(
        `SELECT a.id as api_key_id, a.name, COUNT(l.id) as requests_last_minute
         FROM api_usage_logs l
         JOIN api_keys a ON a.id = l.api_key_id
         WHERE l.timestamp >= datetime('now', '-60 seconds')
         GROUP BY a.id, a.name`
      )
      .all();

    res.json({ daily, perMinute });
  });

  router.get("/usage/logs", (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = db
      .prepare(
        `SELECT l.id, l.timestamp, l.endpoint, l.status_code, l.latency_ms,
                a.id as api_key_id, a.name
         FROM api_usage_logs l
         JOIN api_keys a ON a.id = l.api_key_id
         ORDER BY l.timestamp DESC
         LIMIT ?`
      )
      .all(limit);
    res.json({ items: logs });
  });

  router.get("/api-keys/:id/usage", (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid id" });
    const apiKey = getApiKeyById(db, id);
    if (!apiKey) return res.status(404).json({ error: "Not found" });

    const daily = db
      .prepare(
        `SELECT date, request_count
         FROM api_usage_daily
         WHERE api_key_id = ?
         ORDER BY date DESC
         LIMIT 30`
      )
      .all(id);

    const recentLogs = db
      .prepare(
        `SELECT id, timestamp, endpoint, status_code, latency_ms
         FROM api_usage_logs
         WHERE api_key_id = ?
         ORDER BY timestamp DESC
         LIMIT 100`
      )
      .all(id);

    res.json({ apiKey, daily, recentLogs });
  });

  return router;
}

