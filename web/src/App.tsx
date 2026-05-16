import { useCallback, useEffect, useState } from "react";
import {
  ask,
  createNotebook,
  deleteDocument,
  deleteNotebook,
  listDocuments,
  listNotebooks,
  subscribeJob,
  uploadDocument,
} from "./api/client";
import { Chat } from "./components/Chat";
import { ContextRail } from "./components/ContextRail";
import { DocumentRail } from "./components/DocumentRail";
import { HeaderBar } from "./components/HeaderBar";
import { JobMonitor, applyEvent, initialJob, type JobView } from "./components/JobMonitor";
import { NotebookSwitcher } from "./components/NotebookSwitcher";
import type { ChatMessage, ContextChunk, DocumentInfo, Notebook } from "./types";

const ACTIVE_NB_KEY = "poe_rag.active_notebook";

export default function App() {
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(
    () => localStorage.getItem(ACTIVE_NB_KEY) ?? null,
  );
  const [docs, setDocs] = useState<DocumentInfo[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [contextChunks, setContextChunks] = useState<ContextChunk[]>([]);
  const [asking, setAsking] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (activeNotebookId) localStorage.setItem(ACTIVE_NB_KEY, activeNotebookId);
  }, [activeNotebookId]);

  const refreshNotebooks = useCallback(async (): Promise<Notebook[]> => {
    const nbs = await listNotebooks();
    setNotebooks(nbs);
    setActiveNotebookId((current) => {
      if (current && nbs.some((n) => n.id === current)) return current;
      return nbs[0]?.id ?? null;
    });
    return nbs;
  }, []);

  const refreshDocs = useCallback(
    async (nbId: string | null) => {
      try {
        setDocs(nbId ? await listDocuments(nbId) : []);
      } catch {
        // ignore
      }
    },
    [],
  );

  useEffect(() => {
    refreshNotebooks().catch(() => {});
  }, [refreshNotebooks]);

  useEffect(() => {
    refreshDocs(activeNotebookId);
  }, [activeNotebookId, refreshDocs]);

  const handleAsk = async (q: string) => {
    if (!activeNotebookId) return;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setAsking(true);
    try {
      const res = await ask(q, activeNotebookId);
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: res.answer,
          sources: res.sources,
          context_chunks: res.context_chunks,
        },
      ]);
      setContextChunks(res.context_chunks);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: `[!!] error: ${(err as Error).message}` },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleDelete = async (filename: string) => {
    if (!activeNotebookId) return;
    try {
      await deleteDocument(filename, activeNotebookId);
      await refreshDocs(activeNotebookId);
      await refreshNotebooks();
    } catch (err) {
      window.alert(`No se pudo borrar:\n${(err as Error).message}`);
    }
  };

  const handlePick = async (file: File, notebookIds: string[]) => {
    if (notebookIds.length === 0) {
      window.alert("Elige al menos un notebook destino.");
      return;
    }
    setUploading(true);
    setJob(initialJob(file.name));
    try {
      const { job_id, filename } = await uploadDocument(file, notebookIds);
      setJob(initialJob(filename));
      const close = subscribeJob(
        job_id,
        (ev) => {
          setJob((cur) => (cur ? applyEvent(cur, ev) : cur));
          if (ev.stage === "complete" || ev.stage === "error") {
            setUploading(false);
            refreshDocs(activeNotebookId);
            refreshNotebooks();
            close();
          }
        },
        () => setUploading(false),
      );
    } catch (err) {
      setJob((cur) =>
        cur
          ? applyEvent(cur, {
              stage: "error",
              status: "error",
              message: (err as Error).message,
            })
          : cur,
      );
      setUploading(false);
    }
  };

  const handleCreateNotebook = async (name: string) => {
    const nb = await createNotebook(name);
    await refreshNotebooks();
    setActiveNotebookId(nb.id);
  };

  const handleDeleteNotebook = async (id: string) => {
    await deleteNotebook(id);
    const nbs = await refreshNotebooks();
    if (activeNotebookId === id) {
      setActiveNotebookId(nbs[0]?.id ?? null);
    }
  };

  return (
    <div className="app">
      <HeaderBar />
      <div className="cols">
        <div className="col">
          <div className="col-section">
            <NotebookSwitcher
              notebooks={notebooks}
              activeId={activeNotebookId}
              onSelect={setActiveNotebookId}
              onCreate={handleCreateNotebook}
              onDelete={handleDeleteNotebook}
            />
          </div>
          <DocumentRail
            documents={docs}
            notebooks={notebooks}
            activeNotebookId={activeNotebookId}
            onPick={handlePick}
            onRefresh={() => refreshDocs(activeNotebookId)}
            onDelete={handleDelete}
            uploading={uploading}
          />
        </div>
        <div className="col">
          {job && (
            <div className="col-section">
              <div className="panel-title">ingestion pipeline</div>
              <JobMonitor view={job} />
            </div>
          )}
          <div className="col-section flex" style={{ padding: 0 }}>
            <Chat messages={messages} loading={asking} onAsk={handleAsk} />
          </div>
        </div>
        <ContextRail chunks={contextChunks} />
      </div>
    </div>
  );
}
