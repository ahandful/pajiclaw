import express from "express";
import { hybridSearch } from "../search/hybridSearch.js";

export function searchRouter(db) {
  const router = express.Router();

  router.post("/", async (req, res) => {
    try {
      const { query, topK } = req.body || {};
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "Missing query" });
      }
      const k = typeof topK === "number" ? topK : 10;
      const results = await hybridSearch(db, query, { topK: k });

      res.json({ results });
    } catch (err) {
      console.error("Search error", err);
      res.status(500).json({ error: "Search failed" });
    }
  });

  return router;
}

