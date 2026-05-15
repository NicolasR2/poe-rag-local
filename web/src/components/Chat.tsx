import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "../types";

interface Props {
  messages: ChatMessage[];
  loading: boolean;
  onAsk: (text: string) => void;
}

export function Chat({ messages, loading, onAsk }: Props) {
  const [value, setValue] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, loading]);

  const submit = () => {
    const text = value.trim();
    if (!text || loading) return;
    onAsk(text);
    setValue("");
  };

  return (
    <div className="chat">
      <div className="chat-log" ref={logRef}>
        {messages.length === 0 && (
          <div className="empty-state">
            // RAG ready. ask anything about the indexed corpus.
            <br />
            // example: ¿qué le pasó a Leonora en "El cuervo"?
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <span className="prefix">{m.role === "user" ? ">" : "←"}</span>
            <div>
              <div className="body">{m.content}</div>
              {m.sources && m.sources.length > 0 && (
                <div className="sources">
                  <span className="tag">sources:</span> {m.sources.join(" • ")}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="msg assistant">
            <span className="prefix">←</span>
            <div className="body dim">
              thinking<span className="caret" />
            </div>
          </div>
        )}
      </div>
      <div className="chat-input">
        <div className="prompt">
          <textarea
            value={value}
            placeholder="type a question — enter to send, shift+enter for newline"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
        </div>
        <button className="btn-accent" onClick={submit} disabled={loading || !value.trim()}>
          send
        </button>
      </div>
    </div>
  );
}
