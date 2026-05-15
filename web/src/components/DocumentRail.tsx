import type { DocumentInfo } from "../types";
import { UploadButton } from "./UploadButton";

interface Props {
  documents: DocumentInfo[];
  onPick: (file: File) => void;
  uploading: boolean;
}

function fmtSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function DocumentRail({ documents, onPick, uploading }: Props) {
  return (
    <div className="col">
      <div className="col-section">
        <div className="panel-title">documents</div>
        <UploadButton onPick={onPick} disabled={uploading} />
      </div>
      <div className="col-section flex">
        <div className="panel-title">corpus</div>
        {documents.length === 0 ? (
          <div className="empty-state">// no documents indexed</div>
        ) : (
          <ul className="doc-list">
            {documents.map((d) => (
              <li key={d.filename} className="doc-row">
                <span className="name" title={d.filename}>
                  {d.filename}
                </span>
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
    </div>
  );
}
