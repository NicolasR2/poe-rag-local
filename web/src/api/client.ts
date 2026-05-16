import type { ChatResponse, DocumentInfo, JobEvent } from "../types";

const BASE = ""; // proxied by Vite in dev; same-origin in prod

export async function ask(question: string, k = 4, k_candidates = 8): Promise<ChatResponse> {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, k, k_candidates, show_context: true }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`chat failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function listDocuments(): Promise<DocumentInfo[]> {
  const res = await fetch(`${BASE}/api/documents?_=${Date.now()}`, {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache" },
  });
  if (!res.ok) throw new Error(`list failed: ${res.status}`);
  return res.json();
}

export async function deleteDocument(filename: string): Promise<{
  filename: string;
  removed: Record<string, unknown>;
  chroma_deleted: number;
  chroma_error: string | null;
}> {
  const res = await fetch(`${BASE}/api/documents/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function uploadDocument(file: File): Promise<{ job_id: string; filename: string }> {
  const fd = new FormData();
  fd.append("file", file);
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
