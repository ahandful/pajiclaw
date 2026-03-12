\"use client\";

import { FormEvent, useEffect, useState } from \"react\";
import { apiFetch, getApiKey, setApiKey } from \"./ApiClient\";

type ApiKey = {
  id: number;
  name: string;
  api_key: string;
  enabled: boolean;
  is_admin: boolean;
  daily_request_limit: number;
  per_minute_request_limit: number;
  created_at: string;
};

type UsageSummary = {
  daily: {
    api_key_id: number;
    name: string;
    api_key: string;
    date: string;
    request_count: number;
  }[];
  perMinute: {
    api_key_id: number;
    name: string;
    requests_last_minute: number;
  }[];
};

type SearchResult = {
  chunk_id: number;
  document_id: number;
  content: string;
  bm25_score: number;
  vector_score: number;
  score: number;
};

function SectionCard(props: { title: string; children: React.ReactNode }) {
  return (
    <section className=\"rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-sm\">
      <h2 className=\"mb-3 text-sm font-semibold uppercase tracking-wide text-slate-300\">
        {props.title}
      </h2>
      <div className=\"space-y-3 text-sm text-slate-100\">{props.children}</div>
    </section>
  );
}

export default function AdminDashboard() {
  const [currentKey, setCurrentKey] = useState<string | \"\">(getApiKey() || \"\");
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState(\"Client App\");
  const [newKeyDailyLimit, setNewKeyDailyLimit] = useState(10000);
  const [newKeyPerMinute, setNewKeyPerMinute] = useState(60);
  const [newKeyIsAdmin, setNewKeyIsAdmin] = useState(false);

  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [reindexing, setReindexing] = useState(false);

  const [searchQuery, setSearchQuery] = useState(\"\");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (currentKey) {
      void refreshAll();
    }
  }, [currentKey]);

  async function refreshAll() {
    setError(null);
    await Promise.all([loadApiKeys(), loadUsage()]);
  }

  async function loadApiKeys() {
    try {
      setLoadingKeys(true);
      const res = await apiFetch<{ items: ApiKey[] }>(\"/api/admin/api-keys\");
      setApiKeys(res.items);
    } catch (e: any) {
      setError(e.message || \"加载 API Keys 失败\");
    } finally {
      setLoadingKeys(false);
    }
  }

  async function loadUsage() {
    try {
      setLoadingUsage(true);
      const res = await apiFetch<UsageSummary>(\"/api/admin/usage/summary\");
      setUsage(res);
    } catch (e: any) {
      setError(e.message || \"加载用量统计失败\");
    } finally {
      setLoadingUsage(false);
    }
  }

  function handleSetKey(e: FormEvent) {
    e.preventDefault();
    const trimmed = currentKey.trim();
    if (!trimmed) {
      setError(\"请输入 Admin API Key\");
      return;
    }
    setApiKey(trimmed);
    setMessage(\"Admin API Key 已保存到本地浏览器\");
  }

  async function handleCreateKey(e: FormEvent) {
    e.preventDefault();
    try {
      setCreatingKey(true);
      setError(null);
      setMessage(null);
      const created = await apiFetch<ApiKey>(\"/api/admin/api-keys\", {
        method: \"POST\",
        body: {
          name: newKeyName,
          daily_request_limit: newKeyDailyLimit,
          per_minute_request_limit: newKeyPerMinute,
          is_admin: newKeyIsAdmin
        }
      });
      setMessage(`创建成功，新 Key：${created.api_key}`);
      await loadApiKeys();
    } catch (e: any) {
      setError(e.message || \"创建 API Key 失败\");
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleToggleKey(key: ApiKey) {
    try {
      await apiFetch<ApiKey>(`/api/admin/api-keys/${key.id}`, {
        method: \"PUT\",
        body: { enabled: !key.enabled }
      });
      await loadApiKeys();
    } catch (e: any) {
      setError(e.message || \"更新 API Key 状态失败\");
    }
  }

  async function handleDeleteKey(id: number) {
    if (!window.confirm(\"确定要删除这个 API Key 吗？\")) return;
    try {
      await apiFetch<void>(`/api/admin/api-keys/${id}`, {
        method: \"DELETE\"
      });
      await loadApiKeys();
    } catch (e: any) {
      setError(e.message || \"删除 API Key 失败\");
    }
  }

  async function handleUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem(\"file\") as HTMLInputElement;

    if (!fileInput.files || fileInput.files.length === 0) {
      setError(\"请选择要上传的 Markdown 文件\");
      return;
    }

    const file = fileInput.files[0];
    const titleInput = form.elements.namedItem(\"title\") as HTMLInputElement;
    const tagsInput = form.elements.namedItem(\"tags\") as HTMLInputElement;

    const fd = new FormData();
    fd.append(\"file\", file);
    if (titleInput.value) fd.append(\"title\", titleInput.value);
    if (tagsInput.value) fd.append(\"tags\", tagsInput.value);

    try {
      setUploading(true);
      setError(null);
      setMessage(null);
      const res = await apiFetch<{ path: string; chunks: number }>(
        \"/api/admin/documents/upload\",
        {
          method: \"POST\",
          body: fd,
          isFormData: true
        }
      );
      setMessage(
        `上传并索引完成：${res.path}，共 ${res.chunks} 个分块。`
      );
      fileInput.value = \"\";
      titleInput.value = \"\";
      tagsInput.value = \"\";
    } catch (e: any) {
      setError(e.message || \"上传文档失败\");
    } finally {
      setUploading(false);
    }
  }

  async function handleReindex() {
    if (
      !window.confirm(
        \"确定要重新索引 /knowledge 下所有 Markdown 文档吗？这可能需要一段时间。\"\n      )
    )
      return;
    try {
      setReindexing(true);
      setError(null);
      setMessage(null);
      const res = await apiFetch<{ count: number }>(
        \"/api/admin/documents/reindex\",
        { method: \"POST\" }
      );
      setMessage(`重新索引完成，共处理 ${res.count} 个文档。`);
    } catch (e: any) {
      setError(e.message || \"重新索引失败\");
    } finally {
      setReindexing(false);
    }
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setError(\"请输入检索 query\");
      return;
    }
    try {
      setSearching(true);
      setError(null);
      setMessage(null);
      const res = await apiFetch<{ results: SearchResult[] }>(
        \"/api/search\",
        {
          method: \"POST\",
          body: { query: searchQuery, topK: 10 }
        }
      );
      setSearchResults(res.results);
    } catch (e: any) {
      setError(e.message || \"检索失败\");
    } finally {
      setSearching(false);
    }
  }

  const latestDaily =
    usage?.daily.length && usage.daily[0]
      ? usage.daily[0].date
      : null;

  return (
    <div className=\"space-y-4\">
      {(error || message) && (
        <div className=\"space-y-1 text-sm\">
          {error && (
            <div className=\"rounded border border-red-500/60 bg-red-950/40 px-3 py-2 text-red-100\">
              {error}
            </div>
          )}
          {message && (
            <div className=\"rounded border border-emerald-500/50 bg-emerald-950/40 px-3 py-2 text-emerald-100\">
              {message}
            </div>
          )}
        </div>
      )}

      <SectionCard title=\"1. Admin API Key 设置\">
        <form
          onSubmit={handleSetKey}
          className=\"flex flex-col gap-3 sm:flex-row sm:items-center\"
        >
          <input
            type=\"password\"
            className=\"flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none ring-sky-500/40 focus:border-sky-500 focus:ring-1\"
            placeholder=\"粘贴后端创建的 Admin API Key\"
            value={currentKey}
            onChange={(e) => setCurrentKey(e.target.value)}
          />
          <button
            type=\"submit\"
            className=\"rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-600\"
          >
            保存
          </button>
        </form>
        <p className=\"text-xs text-slate-400\">
          该 Key 仅保存在当前浏览器的 localStorage 中。
        </p>
      </SectionCard>

      <div className=\"grid gap-4 md:grid-cols-2\">
        <SectionCard title=\"2. API Key 管理\">
          <form
            onSubmit={handleCreateKey}
            className=\"space-y-2 rounded-md border border-slate-800 bg-slate-950/50 p-3\"
          >
            <div className=\"flex flex-col gap-2 sm:flex-row\">
              <input
                className=\"flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs\"
                placeholder=\"名称，如：Web Client\"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
              />
              <label className=\"flex items-center gap-1 text-xs text-slate-300\">
                <input
                  type=\"checkbox\"
                  checked={newKeyIsAdmin}
                  onChange={(e) => setNewKeyIsAdmin(e.target.checked)}
                  className=\"h-3 w-3 rounded border-slate-600 bg-slate-900\"
                />
                Admin
              </label>
            </div>
            <div className=\"flex gap-3 text-xs\">
              <label className=\"flex flex-1 flex-col gap-1\">
                <span className=\"text-slate-400\">日请求上限</span>
                <input
                  type=\"number\"
                  min={1}
                  className=\"rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5\"
                  value={newKeyDailyLimit}
                  onChange={(e) =>
                    setNewKeyDailyLimit(Number(e.target.value) || 1)
                  }
                />
              </label>
              <label className=\"flex flex-1 flex-col gap-1\">
                <span className=\"text-slate-400\">每分钟上限</span>
                <input
                  type=\"number\"
                  min={1}
                  className=\"rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5\"
                  value={newKeyPerMinute}
                  onChange={(e) =>
                    setNewKeyPerMinute(Number(e.target.value) || 1)
                  }
                />
              </label>
            </div>
            <button
              type=\"submit\"
              disabled={creatingKey}
              className=\"mt-1 w-full rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-600\"
            >
              {creatingKey ? \"创建中...\" : \"创建新 API Key\"}
            </button>
          </form>

          <div className=\"mt-3 max-h-64 space-y-2 overflow-auto text-xs\">
            <div className=\"flex items-center justify-between text-slate-400\">
              <span>已有 Keys</span>
              <button
                type=\"button\"
                className=\"text-xs text-sky-400 hover:text-sky-300\"
                onClick={refreshAll}
                disabled={loadingKeys}
              >
                刷新
              </button>
            </div>
            {loadingKeys && <div>加载中...</div>}
            {!loadingKeys && apiKeys.length === 0 && (
              <div className=\"text-slate-500\">暂无 API Key。</div>
            )}
            {apiKeys.map((k) => (
              <div
                key={k.id}
                className=\"flex flex-col gap-1 rounded-md border border-slate-800 bg-slate-950/40 p-2\"
              >
                <div className=\"flex items-center justify-between gap-2\">
                  <div className=\"flex flex-col\">
                    <span className=\"font-medium text-slate-100\">
                      {k.name}
                      {k.is_admin && (
                        <span className=\"ml-1 rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-300\">
                          ADMIN
                        </span>
                      )}
                    </span>
                    <span className=\"font-mono text-[10px] text-slate-400\">
                      {k.api_key}
                    </span>
                  </div>
                  <div className=\"flex flex-col items-end gap-1\">
                    <button
                      type=\"button\"
                      onClick={() => handleToggleKey(k)}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        k.enabled
                          ? \"bg-emerald-600 text-white\"
                          : \"bg-slate-700 text-slate-200\"
                      }`}
                    >
                      {k.enabled ? \"禁用\" : \"启用\"}
                    </button>
                    <button
                      type=\"button\"
                      onClick={() => handleDeleteKey(k.id)}
                      className=\"rounded bg-red-700/80 px-2 py-0.5 text-[10px] text-red-50 hover:bg-red-600\"
                    >
                      删除
                    </button>
                  </div>
                </div>
                <div className=\"flex gap-4 text-[10px] text-slate-400\">
                  <span>日上限: {k.daily_request_limit}</span>
                  <span>每分钟: {k.per_minute_request_limit}</span>
                  <span>创建于: {k.created_at}</span>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title=\"3. 用量统计\">
          <div className=\"flex items-center justify-between text-xs text-slate-400\">
            <span>
              {latestDaily
                ? `最近统计日期：${latestDaily}`
                : \"暂无用量数据\"}
            </span>
            <button
              type=\"button\"
              onClick={loadUsage}
              disabled={loadingUsage}
              className=\"text-sky-400 hover:text-sky-300\"
            >
              刷新
            </button>
          </div>
          {loadingUsage && <div className=\"text-xs\">加载中...</div>}

          {usage && (
            <div className=\"space-y-3 text-xs\">
              <div>
                <div className=\"mb-1 font-semibold text-slate-200\">
                  日请求数（最近几天）
                </div>
                <div className=\"max-h-40 space-y-1 overflow-auto\">
                  {usage.daily.map((d, idx) => (
                    <div
                      key={`${d.api_key_id}-${d.date}-${idx}`}
                      className=\"flex items-center justify-between rounded-md border border-slate-800 bg-slate-950/30 px-2 py-1\"
                    >
                      <div className=\"flex flex-col\">
                        <span className=\"text-slate-100\">
                          {d.name} <span className=\"text-slate-500\">({d.date})</span>
                        </span>
                      </div>
                      <span className=\"font-mono text-emerald-300\">
                        {d.request_count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className=\"mb-1 font-semibold text-slate-200\">
                  最近 1 分钟请求数
                </div>
                <div className=\"space-y-1\">
                  {usage.perMinute.length === 0 && (
                    <div className=\"text-slate-500\">暂无最近请求。</div>
                  )}
                  {usage.perMinute.map((row) => (
                    <div
                      key={row.api_key_id}
                      className=\"flex items-center justify-between rounded-md border border-slate-800 bg-slate-950/30 px-2 py-1\"
                    >
                      <span>{row.name}</span>
                      <span className=\"font-mono text-sky-300\">
                        {row.requests_last_minute}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div className=\"grid gap-4 md:grid-cols-2\">
        <SectionCard title=\"4. 上传 Markdown 文档并索引\">
          <form
            onSubmit={handleUpload}
            className=\"space-y-2 text-xs\"
            encType=\"multipart/form-data\"
          >
            <div className=\"flex flex-col gap-2\">
              <input
                type=\"file\"
                name=\"file\"
                accept=\".md,text/markdown\"
                className=\"text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-100 hover:file:bg-slate-700\"
              />
              <input
                name=\"title\"
                placeholder=\"可选：标题（默认使用文件名或 Markdown 一级标题）\"
                className=\"rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5\"
              />
              <input
                name=\"tags\"
                placeholder=\"可选：标签，逗号分隔，如：knowledge,faq\"
                className=\"rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5\"
              />
            </div>
            <button
              type=\"submit\"
              disabled={uploading}
              className=\"mt-1 w-full rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-600\"
            >
              {uploading ? \"上传并索引中...\" : \"上传并索引文档\"}
            </button>
          </form>
          <button
            type=\"button\"
            disabled={reindexing}
            onClick={handleReindex}
            className=\"mt-3 w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-800\"
          >
            {reindexing ? \"重新索引中...\" : \"重新索引 /knowledge 所有文档\"}
          </button>
        </SectionCard>

        <SectionCard title=\"5. 在线检索测试（混合 BM25 + 向量）\">
          <form onSubmit={handleSearch} className=\"space-y-2 text-xs\">
            <textarea
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              rows={3}
              className=\"w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm\"
              placeholder=\"输入查询问题，例如：如何配置 API 限流？\"
            />
            <button
              type=\"submit\"
              disabled={searching}
              className=\"w-full rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-600\"
            >
              {searching ? \"检索中...\" : \"检索\"}
            </button>
          </form>
          <div className=\"mt-3 max-h-56 space-y-2 overflow-auto text-xs\">
            {searchResults.length === 0 && (
              <div className=\"text-slate-500\">暂无结果。</div>
            )}
            {searchResults.map((r) => (
              <div
                key={r.chunk_id}
                className=\"space-y-1 rounded-md border border-slate-800 bg-slate-950/30 p-2\"
              >
                <pre className=\"whitespace-pre-wrap font-mono text-[11px] text-slate-100\">
                  {r.content}
                </pre>
                <div className=\"flex justify-between text-[10px] text-slate-500\">
                  <span>
                    doc #{r.document_id} · chunk #{r.chunk_id}
                  </span>
                  <span>
                    score {r.score.toFixed(3)} · v {r.vector_score.toFixed(3)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

