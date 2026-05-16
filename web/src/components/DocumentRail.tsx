import { useEffect, useState } from "react";
import type { DocumentInfo, Notebook } from "../types";
import { UploadButton } from "./UploadButton";

interface Props {
  documents: DocumentInfo[];
  notebooks: Notebook[];
  activeNotebookId: string | null;
  onPick: (file: File, notebookIds: string[]) => void;
  onRefresh: () => void;
  onDelete: (filename: string) => void;
  uploading: boolean;
}

function fmtSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function DocumentRail({
  documents,
  notebooks,
  activeNotebookId,
  onPick,
  onRefresh,
  onDelete,
  uploading,
}: Props) {
  const [destinations, setDestinations] = useState<Set<string>>(new Set());

  // El destino default es el notebook activo; se resincroniza si cambia.
  useEffect(() => {
    if (activeNotebookId) setDestinations(new Set([activeNotebookId]));
  }, [activeNotebookId]);

  const toggleDest = (id: string) => {
    setDestinations((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePick = (file: File) => {
    const ids = Array.from(destinations);
    onPick(file, ids.length ? ids : activeNotebookId ? [activeNotebookId] : []);
  };

  return (
    <>
      <div className="col-section">
        <div className="panel-title">destination</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>
          {notebooks.map((nb) => {
            const checked = destinations.has(nb.id);
            return (
              <label
                key={nb.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: "var(--fs-sm)",
                  color: checked ? "var(--accent)" : "var(--fg-dim)",
                  cursor: uploading ? "not-allowed" : "pointer",
                  userSelect: "none",
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={uploading}
                  onChange={() => toggleDest(nb.id)}
                  style={{ accentColor: "var(--accent)" }}
                />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {nb.name}
                </span>
              </label>
            );
          })}
        </div>
        <UploadButton onPick={handlePick} disabled={uploading || destinations.size === 0} />
      </div>
      <div className="col-section flex">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            color: "var(--fg-dim)",
            fontSize: "var(--fs-sm)",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          <span>corpus ({documents.length})</span>
          <button
            onClick={onRefresh}
            title="refresh corpus"
            style={{
              padding: "0 8px",
              fontSize: "var(--fs-xs)",
              border: "1px solid var(--border-strong)",
              background: "transparent",
              color: "var(--fg-dim)",
              cursor: "pointer",
            }}
          >
            ↻ refresh
          </button>
        </div>
        {documents.length === 0 ? (
          <div className="empty-state">// no documents indexed</div>
        ) : (
          <ul className="doc-list">
            {documents.map((d) => (
              <li key={d.filename} className="doc-row">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 6,
                  }}
                >
                  <span className="name" title={d.filename} style={{ flex: 1, minWidth: 0 }}>
                    {d.filename}
                  </span>
                  <button
                    className="doc-del"
                    title="quitar documento"
                    disabled={uploading}
                    onClick={() => {
                      if (window.confirm(`Quitar "${d.filename}" del corpus?\nEsto borra los archivos en bronze/silver/gold y los chunks en ChromaDB.`)) {
                        onDelete(d.filename);
                      }
                    }}
                  >
                    ✕
                  </button>
                </div>
                <span className="meta">
                  <span className="badge dim">{fmtSize(d.size_bytes)}</span>
                  <span className={`badge ${d.has_silver ? "on" : ""}`}>silver</span>
                  <span className={`badge ${d.has_chunked ? "on" : ""}`}>chunk</span>
                  <span className={`badge ${d.has_gold ? "on" : ""}`}>gold</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
