import fs from "fs";
import path from "path";
import { generateEmbedding } from "../services/embeddingService.js";

export async function indexMarkdownFile(db, knowledgeDir, relativePath, metadata = {}) {
  const fullPath = path.join(knowledgeDir, relativePath);
  const content = fs.readFileSync(fullPath, "utf8");

  const title = metadata.title || extractTitleFromMarkdown(content) || relativePath;
  const tags = (metadata.tags || []).join(",");

  const upsertDoc = db.prepare(
    `INSERT INTO documents (title, path, tags)
     VALUES (?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET
       title = excluded.title,
       tags = excluded.tags,
       updated_at = datetime('now')`
  );
  const info = upsertDoc.run(title, relativePath, tags);

  const docId =
    info.lastInsertRowid ||
    db.prepare("SELECT id FROM documents WHERE path = ?").get(relativePath).id;

  db.prepare("DELETE FROM chunks WHERE document_id = ?").run(docId);

  const chunks = splitIntoChunks(content);
  const insertChunk = db.prepare(
    `INSERT INTO chunks (document_id, chunk_index, content)
     VALUES (?, ?, ?)`
  );
  const insertFts = db.prepare(
    `INSERT INTO chunk_fts (rowid, content)
     VALUES (?, ?)`
  );
  const insertEmbedding = db.prepare(
    `INSERT INTO embeddings (chunk_id, vector_json)
     VALUES (?, ?)`
  );

  const chunkRows = [];
  db.transaction(() => {
    chunks.forEach((chunk, idx) => {
      const info = insertChunk.run(docId, idx, chunk);
      const chunkId = info.lastInsertRowid;
      insertFts.run(chunkId, chunk);
      chunkRows.push({ id: chunkId, content: chunk });
    });
  })();

  for (const row of chunkRows) {
    const embedding = await generateEmbedding(row.content);
    insertEmbedding.run(row.id, JSON.stringify(embedding));
  }

  return { documentId: docId, chunks: chunkRows.length };
}

export async function indexAllMarkdownFiles(db, knowledgeDir) {
  const files = walkMarkdownFiles(knowledgeDir);
  const results = [];
  for (const rel of files) {
    const res = await indexMarkdownFile(db, knowledgeDir, rel);
    results.push({ path: rel, ...res });
  }
  return results;
}

function walkMarkdownFiles(rootDir) {
  const results = [];
  function walk(current, prefix = "") {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      const rel = path.relative(rootDir, full);
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        results.push(rel);
      }
    }
  }
  if (fs.existsSync(rootDir)) {
    walk(rootDir);
  }
  return results;
}

function extractTitleFromMarkdown(content) {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const m = /^#\s+(.+)$/.exec(line.trim());
    if (m) return m[1].trim();
  }
  return null;
}

function splitIntoChunks(content, options = {}) {
  const maxChars = options.maxChars || 800;
  const paragraphs = content.split(/\n{2,}/);
  const chunks = [];
  let current = "";

  for (const para of paragraphs) {
    const block = para.trim();
    if (!block) continue;
    if ((current + "\n\n" + block).length > maxChars && current) {
      chunks.push(current.trim());
      current = block;
    } else {
      current = current ? current + "\n\n" + block : block;
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

