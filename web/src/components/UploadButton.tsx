import { useState } from "react";

interface Props {
  onPick: (file: File) => void;
  disabled?: boolean;
}

export function UploadButton({ onPick, disabled }: Props) {
  const [drag, setDrag] = useState(false);

  return (
    <label
      className={`upload-zone ${drag ? "drag" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (disabled) return;
        const f = e.dataTransfer.files?.[0];
        if (f) onPick(f);
      }}
    >
      <span className="plus">+</span>
      {disabled ? "procesando…" : "add document (.pdf)"}
      <input
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
