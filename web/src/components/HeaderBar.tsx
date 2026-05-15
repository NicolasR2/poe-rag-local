import { useEffect, useState } from "react";

export function HeaderBar() {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch("/api/health");
        if (!cancelled) setOnline(res.ok);
      } catch {
        if (!cancelled) setOnline(false);
      }
    };
    check();
    const t = setInterval(check, 15_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  return (
    <header className="header">
      <div className="brand">
        POE-RAG <span className="dim">:: LOCAL</span>
      </div>
      <div className={`status ${online === null ? "" : online ? "ok" : "err"}`}>
        {online === null ? "[--] checking api" : online ? "[OK] api online" : "[!!] api offline"}
      </div>
    </header>
  );
}
