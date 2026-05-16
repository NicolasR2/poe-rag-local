import { useEffect, useState } from "react";
import { ask, deleteDocument, listDocuments, subscribeJob, uploadDocument } from "./api/client";
import { Chat } from "./components/Chat";
import { ContextRail } from "./components/ContextRail";
import { DocumentRail } from "./components/DocumentRail";
import { HeaderBar } from "./components/HeaderBar";
import { JobMonitor, applyEvent, initialJob, type JobView } from "./components/JobMonitor";
import type { ChatMessage, ContextChunk, DocumentInfo } from "./types";

export default function App() {
  const [docs, setDocs] = useState<DocumentInfo[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [contextChunks, setContextChunks] = useState<ContextChunk[]>([]);
  const [asking, setAsking] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [uploading, setUploading] = useState(false);

  const refresh = async () => {
    try {
      setDocs(await listDocuments());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleAsk = async (q: string) => {
    setMessages((m) => [...m, { role: "user", content: q }]);
    setAsking(true);
    try {
      const res = await ask(q);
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
    try {
      await deleteDocument(filename);
      await refresh();
    } catch (err) {
      window.alert(`No se pudo borrar:\n${(err as Error).message}`);
    }
  };

  const handlePick = async (file: File) => {
    setUploading(true);
    setJob(initialJob(file.name));
    try {
      const { job_id, filename } = await uploadDocument(file);
      setJob(initialJob(filename));
      const close = subscribeJob(
        job_id,
        (ev) => {
          setJob((cur) => (cur ? applyEvent(cur, ev) : cur));
          if (ev.stage === "complete" || ev.stage === "error") {
            setUploading(false);
            refresh();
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

  return (
    <div className="app">
      <HeaderBar />
      <div className="cols">
        <DocumentRail
          documents={docs}
          onPick={handlePick}
          onRefresh={refresh}
          onDelete={handleDelete}
          uploading={uploading}
        />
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
