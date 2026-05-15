import type { ContextChunk } from "../types";

interface Props {
  chunks: ContextChunk[];
}

export function ContextRail({ chunks }: Props) {
  return (
    <div className="col">
      <div className="col-section flex">
        <div className="panel-title">retrieved chunks</div>
        {chunks.length === 0 ? (
          <div className="empty-state">// ask something to see the retrieved fragments here.</div>
        ) : (
          chunks.map((c) => {
            const meta = c.metadata as Record<string, unknown>;
            const src = (meta.title as string) || (meta.source as string) || "—";
            const chunkId = (meta.chunk_id as string) || "";
            return (
              <div className="context-chunk" key={c.index}>
                <div className="ix">#{c.index.toString().padStart(2, "0")}</div>
                <div>{c.text}</div>
                <div className="src">
                  source: {src}
                  {chunkId ? ` · ${chunkId}` : ""}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
