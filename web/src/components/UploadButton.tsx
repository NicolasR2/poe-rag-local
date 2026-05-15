import { useRef, useState } from "react";

interface Props {
  onPick: (file: File) => void;
  disabled?: boolean;
}

export function UploadButton({ onPick, disabled }: Props) {
  const ref = useRef<HTMLInputElement>(null);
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
      onClick={() => !disabled && ref.current?.click()}
    >
      <span className="plus">+</span>
      {disabled ? "procesando…" : "add document (.pdf)"}
      <input
        ref={ref}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
