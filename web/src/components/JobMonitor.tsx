import type { JobEvent, Stage, StageStatus } from "../types";
import { StageRow } from "./StageRow";

interface StageState {
  status: StageStatus;
  progress: number;
  message?: string;
}

export interface JobView {
  filename: string;
  stages: Record<Exclude<Stage, "complete" | "error">, StageState>;
  done: boolean;
  errored: boolean;
}

export function initialJob(filename: string): JobView {
  const idle: StageState = { status: "idle", progress: 0 };
  return {
    filename,
    stages: {
      parsing: { ...idle },
      chunking: { ...idle },
      indexing: { ...idle },
      enriching: { ...idle },
    },
    done: false,
    errored: false,
  };
}

export function applyEvent(view: JobView, e: JobEvent): JobView {
  const next: JobView = {
    ...view,
    stages: { ...view.stages },
  };
  if (e.stage === "complete") {
    next.done = true;
    return next;
  }
  if (e.stage === "error") {
    next.errored = true;
    return next;
  }
  const key = e.stage as Exclude<Stage, "complete" | "error">;
  const prev = next.stages[key];
  next.stages[key] = {
    status: (e.status as StageStatus) ?? prev.status,
    progress:
      typeof e.progress === "number"
        ? e.progress
        : e.status === "done"
          ? 1
          : prev.progress,
    message: e.message ?? prev.message,
  };
  return next;
}

interface Props {
  view: JobView | null;
}

export function JobMonitor({ view }: Props) {
  if (!view) return null;
  return (
    <div className="job-monitor">
      <div className="header-line">
        <span>ingest // {view.filename}</span>
        <span>
          {view.errored ? "[!!] FAILED" : view.done ? "[OK] DONE" : "[..] RUNNING"}
        </span>
      </div>
      <StageRow label="parsing" {...view.stages.parsing} />
      <StageRow label="chunking" {...view.stages.chunking} />
      <StageRow label="enriching" {...view.stages.enriching} />
      <StageRow label="indexing" {...view.stages.indexing} />
    </div>
  );
}
