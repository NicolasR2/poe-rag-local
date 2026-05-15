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
  const res = await fetch(`${BASE}/api/documents`);
  if (!res.ok) throw new Error(`list failed: ${res.status}`);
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
  src.onmessage = (m) => {
    try {
      onEvent(JSON.parse(m.data));
    } catch {
      // ignore
    }
  };
  src.onerror = (err) => {
    onError?.(err);
    src.close();
  };
  return () => src.close();
}
