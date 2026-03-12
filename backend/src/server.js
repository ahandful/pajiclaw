import dotenv from "dotenv";
import express from "express";
import cors from "cors";

import { createDb } from "../models/db.js";
import { registerRoutes } from "../routes/index.js";

dotenv.config();

const PORT = process.env.PORT || 4000;
const KNOWLEDGE_DIR = process.env.KNOWLEDGE_DIR || "../knowledge";
const DB_PATH = process.env.DB_PATH || "./data/knowledge.db";

async function main() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  const db = createDb(DB_PATH);

  await registerRoutes(app, db, {
    knowledgeDir: KNOWLEDGE_DIR,
  });

  app.listen(PORT, () => {
    console.log(`Backend listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("Fatal error starting server", err);
  process.exit(1);
});

