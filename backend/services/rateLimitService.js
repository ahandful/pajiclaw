export async function checkRateLimitAndRecord(db, apiKey, endpoint) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);

  const startOfMinute = new Date(now);
  startOfMinute.setSeconds(startOfMinute.getSeconds() - 60);
  const minuteIso = startOfMinute.toISOString();

  const minuteCountRow = db
    .prepare(
      `SELECT COUNT(*) as count
       FROM api_usage_logs
       WHERE api_key_id = ? AND timestamp >= ?`
    )
    .get(apiKey.id, minuteIso);

  const minuteCount = minuteCountRow?.count ?? 0;
  if (minuteCount >= apiKey.per_minute_request_limit) {
    const err = new Error("Too many requests per minute");
    err.code = "RATE_LIMIT";
    throw err;
  }

  const dailyRow = db
    .prepare(
      `SELECT id, request_count
       FROM api_usage_daily
       WHERE api_key_id = ? AND date = ?`
    )
    .get(apiKey.id, dateStr);

  if (dailyRow && dailyRow.request_count >= apiKey.daily_request_limit) {
    const err = new Error("Daily request limit exceeded");
    err.code = "RATE_LIMIT";
    throw err;
  }

  const start = Date.now();
  const end = Date.now();
  const latencyMs = end - start;

  const insertLog = db.prepare(
    `INSERT INTO api_usage_logs (api_key_id, endpoint, status_code, latency_ms)
     VALUES (?, ?, ?, ?)`
  );
  insertLog.run(apiKey.id, endpoint, 200, latencyMs);

  if (dailyRow) {
    db.prepare(
      `UPDATE api_usage_daily
       SET request_count = request_count + 1
       WHERE id = ?`
    ).run(dailyRow.id);
  } else {
    db.prepare(
      `INSERT INTO api_usage_daily (api_key_id, date, request_count)
       VALUES (?, ?, 1)`
    ).run(apiKey.id, dateStr);
  }
}

