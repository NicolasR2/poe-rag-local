import { useState } from "react";
import type { Notebook } from "../types";

interface Props {
  notebooks: Notebook[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function NotebookSwitcher({
  notebooks,
  activeId,
  onSelect,
  onCreate,
  onDelete,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const v = name.trim();
    if (!v) return;
    setBusy(true);
    try {
      await onCreate(v);
      setName("");
      setCreating(false);
    } finally {
      setBusy(false);
    }
  };

  const active = notebooks.find((n) => n.id === activeId);

  return (
    <div>
      <div className="panel-title">notebook</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
        <select
          value={activeId ?? ""}
          onChange={(e) => onSelect(e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            padding: "4px 6px",
            background: "var(--bg-elev)",
            border: "1px solid var(--border-strong)",
            color: "var(--fg)",
            fontFamily: "var(--font-mono)",
            fontSize: "var(--fs-sm)",
          }}
        >
          {notebooks.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name} ({n.documents.length})
            </option>
          ))}
        </select>
        {active && active.id !== "default" && (
          <button
            className="doc-del"
            title={`borrar notebook "${active.name}" (incluye su colección en Chroma)`}
            onClick={async () => {
              if (
                window.confirm(
                  `Borrar notebook "${active.name}"?\nSe eliminará su colección en ChromaDB. Los archivos PDF NO se borran.`,
                )
              ) {
                await onDelete(active.id);
              }
            }}
          >
            ✕
          </button>
        )}
      </div>

      {creating ? (
        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") {
                setCreating(false);
                setName("");
              }
            }}
            placeholder="nombre del notebook"
            style={{ flex: 1, padding: "4px 6px", fontSize: "var(--fs-sm)" }}
          />
          <button onClick={submit} disabled={busy || !name.trim()} className="btn-accent">
            ok
          </button>
        </div>
      ) : (
        <button
          onClick={() => setCreating(true)}
          style={{
            width: "100%",
            padding: "4px 6px",
            fontSize: "var(--fs-sm)",
            color: "var(--fg-dim)",
            border: "1px dashed var(--border-strong)",
            background: "transparent",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <span style={{ color: "var(--accent)", marginRight: 4 }}>+</span> new notebook
        </button>
      )}
    </div>
  );
}
