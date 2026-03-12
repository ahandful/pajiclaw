import dotenv from "dotenv";
import { createDb } from "../models/db.js";
import { createApiKey } from "../services/apiKeyService.js";

dotenv.config();

async function main() {
  const DB_PATH = process.env.DB_PATH || "./data/knowledge.db";
  const db = createDb(DB_PATH);

  const adminKey = createApiKey(db, {
    name: "Default Admin",
    dailyLimit: 100000,
    perMinuteLimit: 600,
    isAdmin: 1,
  });

  console.log("Admin API Key created:");
  console.log(`ID: ${adminKey.id}`);
  console.log(`Name: ${adminKey.name}`);
  console.log(`Key: ${adminKey.api_key}`);
}

main().catch((err) => {
  console.error("Failed to bootstrap admin key", err);
  process.exit(1);
});

