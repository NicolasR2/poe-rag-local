import type { ChatResponse, DocumentInfo, JobEvent, Notebook } from "../types";

const BASE = ""; // proxied by Vite in dev; same-origin in prod

export async function ask(
  question: string,
  notebook_id: string,
  k = 4,
  k_candidates = 8,
): Promise<ChatResponse> {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, k, k_candidates, show_context: true, notebook_id }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`chat failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function listDocuments(notebook_id?: string): Promise<DocumentInfo[]> {
  const url = new URL(`${BASE}/api/documents`, window.location.origin);
  if (notebook_id) url.searchParams.set("notebook_id", notebook_id);
  url.searchParams.set("_", Date.now().toString());
  const res = await fetch(url.pathname + url.search, {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache" },
  });
  if (!res.ok) throw new Error(`list failed: ${res.status}`);
  return res.json();
}

export async function listNotebooks(): Promise<Notebook[]> {
  const res = await fetch(`${BASE}/api/notebooks?_=${Date.now()}`, {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache" },
  });
  if (!res.ok) throw new Error(`notebooks list failed: ${res.status}`);
  return res.json();
}

export async function createNotebook(name: string): Promise<Notebook> {
  const res = await fetch(`${BASE}/api/notebooks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`create notebook failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function deleteNotebook(notebook_id: string): Promise<void> {
  const res = await fetch(`${BASE}/api/notebooks/${encodeURIComponent(notebook_id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete notebook failed: ${res.status} ${text}`);
  }
}

export async function deleteDocument(
  filename: string,
  notebook_id?: string,
  purge = false,
): Promise<{
  filename: string;
  removed: Record<string, unknown>;
  chroma_deleted: number;
  chroma_error: string | null;
}> {
  const url = new URL(
    `${BASE}/api/documents/${encodeURIComponent(filename)}`,
    window.location.origin,
  );
  if (notebook_id) url.searchParams.set("notebook_id", notebook_id);
  if (purge) url.searchParams.set("purge", "true");
  const res = await fetch(url.pathname + url.search, {
    method: "DELETE",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function uploadDocument(
  file: File,
  notebook_ids: string[],
): Promise<{ job_id: string; filename: string }> {
  const fd = new FormData();
  fd.append("file", file);
  for (const id of notebook_ids) fd.append("notebook_ids", id);
  const res = await fetch(`${BASE}/api/documents`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`upload failed: ${res.status} ${text}`);
  }
  return res.json();
}

export function subscribeJob(
  jobId: string,
  onEvent: (e: JobEvent) => void,
  onError?: (err: Event) => void,
): () => void {
  const src = new EventSource(`${BASE}/api/documents/jobs/${jobId}/stream`);
  let terminated = false;
  src.onmessage = (m) => {
    try {
      const ev = JSON.parse(m.data) as JobEvent;
      onEvent(ev);
      if (ev.stage === "complete" || ev.stage === "error" || ev.status === "error") {
        terminated = true;
        src.close();
      }
    } catch {
      // ignore
    }
  };
  src.onerror = (err) => {
    if (terminated) return; // expected close after a terminal event
    onError?.(err);
    src.close();
  };
  return () => {
    terminated = true;
    src.close();
  };
}
