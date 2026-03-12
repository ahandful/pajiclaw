import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MODEL = process.env.EMBEDDING_MODEL || "text-embedding-3-small";

export async function generateEmbedding(text) {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is required for embedding generation");
  }

  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const response = await client.embeddings.create({
    model: MODEL,
    input: cleaned,
  });

  const embedding = response.data[0]?.embedding || [];
  return embedding;
}

