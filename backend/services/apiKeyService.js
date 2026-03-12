import crypto from "crypto";

export function listApiKeys(db) {
  const rows = db
    .prepare(
      "SELECT id, name, api_key, enabled, is_admin, daily_request_limit, per_minute_request_limit, created_at, updated_at FROM api_keys ORDER BY created_at DESC"
    )
    .all();
  return rows.map(normalizeApiKeyRow);
}

export function getApiKeyById(db, id) {
  const row = db
    .prepare(
      "SELECT id, name, api_key, enabled, is_admin, daily_request_limit, per_minute_request_limit, created_at, updated_at FROM api_keys WHERE id = ?"
    )
    .get(id);
  return row ? normalizeApiKeyRow(row) : null;
}

export function getApiKeyByToken(db, token) {
  const row = db
    .prepare(
      "SELECT id, name, api_key, enabled, is_admin, daily_request_limit, per_minute_request_limit, created_at, updated_at FROM api_keys WHERE api_key = ?"
    )
    .get(token);
  return row ? normalizeApiKeyRow(row) : null;
}

export function createApiKey(db, { name, dailyLimit, perMinuteLimit, isAdmin = 0 }) {
  const key = generateApiKey();
  const stmt = db.prepare(
    `INSERT INTO api_keys (name, api_key, enabled, is_admin, daily_request_limit, per_minute_request_limit)
     VALUES (?, ?, 1, ?, ?, ?)`
  );
  const info = stmt.run(name, key, isAdmin ? 1 : 0, dailyLimit, perMinuteLimit);
  return getApiKeyById(db, info.lastInsertRowid);
}

export function updateApiKey(db, id, { name, enabled, dailyLimit, perMinuteLimit, isAdmin }) {
  const current = getApiKeyById(db, id);
  if (!current) return null;

  const stmt = db.prepare(
    `UPDATE api_keys
     SET name = ?, enabled = ?, is_admin = ?, daily_request_limit = ?, per_minute_request_limit = ?, updated_at = datetime('now')
     WHERE id = ?`
  );
  stmt.run(
    name ?? current.name,
    enabled !== undefined ? (enabled ? 1 : 0) : (current.enabled ? 1 : 0),
    isAdmin !== undefined ? (isAdmin ? 1 : 0) : (current.is_admin ? 1 : 0),
    dailyLimit ?? current.daily_request_limit,
    perMinuteLimit ?? current.per_minute_request_limit,
    id
  );
  return getApiKeyById(db, id);
}

export function deleteApiKey(db, id) {
  const stmt = db.prepare("DELETE FROM api_keys WHERE id = ?");
  const info = stmt.run(id);
  return info.changes > 0;
}

function generateApiKey() {
  return crypto.randomBytes(24).toString("hex");
}

function normalizeApiKeyRow(row) {
  return {
    id: row.id,
    name: row.name,
    api_key: row.api_key,
    enabled: !!row.enabled,
    is_admin: !!row.is_admin,
    daily_request_limit: row.daily_request_limit,
    per_minute_request_limit: row.per_minute_request_limit,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

