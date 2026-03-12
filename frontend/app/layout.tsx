import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "OpenClaw-style Admin",
  description: "Hybrid knowledge search admin dashboard"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-50">
        <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6">
          <header className="mb-6 flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-50">
                OpenClaw-style Admin
              </h1>
              <p className="text-sm text-slate-400">
                API Key 管理、知识库索引与检索控制台
              </p>
            </div>
          </header>
          <main className="flex-1 pb-6">{children}</main>
          <footer className="border-t border-slate-800 pt-4 text-xs text-slate-500">
            Hybrid Markdown + SQLite + BM25 + Vector Search
          </footer>
        </div>
      </body>
    </html>
  );
}

