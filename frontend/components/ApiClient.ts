export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

const DEFAULT_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000";

let apiKey: string | null = null;

export function setApiKey(key: string) {
  apiKey = key;
  if (typeof window !== "undefined") {
    window.localStorage.setItem("admin_api_key", key);
  }
}

export function getApiKey(): string | null {
  if (apiKey) return apiKey;
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem("admin_api_key");
  apiKey = stored;
  return apiKey;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: HttpMethod;
    body?: any;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const baseUrl = DEFAULT_BASE_URL.replace(/\/+$/, "");
  const url = `${baseUrl}${path}`;
  const method = options.method ?? "GET";

  const headers: Record<string, string> = {};
  const key = getApiKey();
  if (key) {
    headers["Authorization"] = `Bearer ${key}`;
  }

  let body: BodyInit | undefined;
  if (options.isFormData && options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const res = await fetch(url, {
    method,
    headers,
    body
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Request failed (${res.status}): ${text || res.statusText}`
    );
  }

  return (await res.json()) as T;
}

