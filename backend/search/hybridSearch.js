import { generateEmbedding } from "../services/embeddingService.js";

export async function hybridSearch(db, query, { topK = 10 } = {}) {
  const queryEmbedding = await generateEmbedding(query);

  const bm25Stmt = db.prepare(
    `SELECT c.id, c.document_id, c.content, bm25(chunk_fts) AS bm25_score
     FROM chunk_fts
     JOIN chunks c ON c.id = chunk_fts.rowid
     WHERE chunk_fts MATCH ?
     ORDER BY bm25_score ASC
     LIMIT 100`
  );
  const bm25Rows = bm25Stmt.all(query);

  if (bm25Rows.length === 0) {
    return [];
  }

  const ids = bm25Rows.map((r) => r.id);
  const embeddingsStmt = db.prepare(
    `SELECT chunk_id, vector_json
     FROM embeddings
     WHERE chunk_id IN (${ids.map(() => "?").join(",")})`
  );
  const embeddingRows = embeddingsStmt.all(...ids);
  const embeddingMap = new Map();
  for (const row of embeddingRows) {
    try {
      embeddingMap.set(row.chunk_id, JSON.parse(row.vector_json));
    } catch {
      embeddingMap.set(row.chunk_id, []);
    }
  }

  const results = [];
  let maxBm25 = 0;
  for (const row of bm25Rows) {
    if (row.bm25_score > maxBm25) maxBm25 = row.bm25_score;
  }
  const alpha = 0.5;

  for (const row of bm25Rows) {
    const docEmbedding = embeddingMap.get(row.id) || [];
    const sim = cosineSimilarity(queryEmbedding, docEmbedding);
    const bm25Norm = maxBm25 > 0 ? 1 - row.bm25_score / maxBm25 : 0;
    const score = alpha * bm25Norm + (1 - alpha) * sim;

    results.push({
      chunk_id: row.id,
      document_id: row.document_id,
      content: row.content,
      bm25_score: row.bm25_score,
      vector_score: sim,
      score,
    });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, topK);
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

