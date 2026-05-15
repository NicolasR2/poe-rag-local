import type { StageStatus } from "../types";

interface Props {
  label: string;
  status: StageStatus;
  progress?: number;
  message?: string;
}

const BAR_WIDTH = 16;

function bar(progress: number, status: StageStatus): string {
  if (status === "done") return "[" + "█".repeat(BAR_WIDTH) + "] OK";
  if (status === "error") return "[" + "x".repeat(BAR_WIDTH) + "] !!";
  if (status === "idle") return "[" + "·".repeat(BAR_WIDTH) + "] --";
  const filled = Math.max(0, Math.min(BAR_WIDTH, Math.round(progress * BAR_WIDTH)));
  const empty = BAR_WIDTH - filled;
  const pct = Math.round(progress * 100).toString().padStart(3, " ");
  return "[" + "█".repeat(filled) + "░".repeat(empty) + `] ${pct}%`;
}

export function StageRow({ label, status, progress = 0, message }: Props) {
  const cls = status === "done" ? "done" : status === "error" ? "error" : status === "running" ? "running" : "";
  return (
    <div className="stage-row">
      <span className={`label ${cls}`}>{`[${label.toUpperCase()}]`}</span>
      <span className="bar">{bar(progress, status)}</span>
      <span className="msg">{message ?? ""}</span>
    </div>
  );
}
