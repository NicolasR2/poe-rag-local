export interface ContextChunk {
  index: number;
  text: string;
  metadata: Record<string, unknown>;
}

export interface ChatResponse {
  answer: string;
  sources: string[];
  context_chunks: ContextChunk[];
}

export interface DocumentInfo {
  filename: string;
  stem: string;
  has_silver: boolean;
  has_chunked: boolean;
  has_gold: boolean;
  size_bytes: number;
}

export interface Notebook {
  id: string;
  name: string;
  collection_name: string;
  documents: string[];
  created_at: number;
}

export type Stage = "parsing" | "chunking" | "enriching" | "indexing" | "complete" | "error";
export type StageStatus = "idle" | "running" | "done" | "error";

export interface JobEvent {
  stage: Stage;
  status?: StageStatus;
  progress?: number;
  message?: string;
  total_chunks?: number;
  added?: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  context_chunks?: ContextChunk[];
}
