import { animate, motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Animated number that counts up/down to its value on change.
export function CountUp({
  value,
  format,
  className,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const controls = animate(from, value, {
      duration: 0.8,
      ease: "easeOut",
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = format(v);
      },
    });
    return () => controls.stop();
  }, [value, format]);

  return (
    <span ref={ref} className={`num ${className ?? ""}`}>
      {format(value)}
    </span>
  );
}

export function Card({
  children,
  className,
  glow,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`rounded-xl bg-card border border-hairline p-5 ${glow ? "glow-ring" : ""} ${className ?? ""}`}
    >
      {children}
    </motion.div>
  );
}

export function SectionTitle({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <h2 className="text-sm font-semibold uppercase tracking-widest text-ink2 flex items-center gap-2">
      {color && <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: color }} />}
      {children}
    </h2>
  );
}

// Inline-editable number: renders as text, click to edit, Enter/blur commits.
export function EditableNumber({
  value,
  onCommit,
  format,
  className,
  step,
}: {
  value: number;
  onCommit: (n: number) => void;
  format: (n: number) => string;
  className?: string;
  step?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!editing) {
    return (
      <button
        className={`num text-right hover:bg-card2 rounded px-1.5 py-0.5 cursor-text border border-transparent hover:border-hairline transition-colors ${className ?? ""}`}
        onClick={() => {
          setDraft(String(value));
          setEditing(true);
        }}
        title="Click to edit"
      >
        {format(value)}
      </button>
    );
  }

  const commit = () => {
    setEditing(false);
    const n = Number(draft);
    if (!Number.isNaN(n) && n !== value) onCommit(n);
  };

  return (
    <input
      autoFocus
      type="number"
      step={step ?? 0.01}
      className="num w-28 text-right bg-card2 border border-accent/60 rounded px-1.5 py-0.5 outline-none"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
    />
  );
}

// Inline-editable text. With allowEmpty the value can be cleared, and an empty
// value shows the placeholder (only while the row is hovered).
export function EditableText({
  value,
  onCommit,
  className,
  allowEmpty,
  placeholder,
}: {
  value: string;
  onCommit: (s: string) => void;
  className?: string;
  allowEmpty?: boolean;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!editing) {
    return (
      <button
        className={`text-left hover:bg-card2 rounded px-1.5 py-0.5 cursor-text border border-transparent hover:border-hairline transition-colors ${className ?? ""}`}
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        title="Click to edit"
      >
        {value || (placeholder && <span className="opacity-0 group-hover:opacity-100 transition-opacity">{placeholder}</span>)}
      </button>
    );
  }

  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if ((next || allowEmpty) && next !== value) onCommit(next);
  };

  return (
    <input
      autoFocus
      className={`bg-card2 border border-accent/60 rounded px-1.5 py-0.5 outline-none ${className ?? ""}`}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
    />
  );
}

// Bucket progress bar: actual % vs a target band, band drawn as a brighter zone.
export function BucketBar({
  pct,
  targetLow,
  targetHigh,
  color,
}: {
  pct: number;
  targetLow: number;
  targetHigh: number;
  color: string;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  return (
    <div className="relative h-3 rounded-full bg-card2 overflow-hidden" role="img"
      aria-label={`${(pct * 100).toFixed(1)}% of take-home; target ${targetLow * 100}–${targetHigh * 100}%`}>
      <div
        className="absolute inset-y-0 opacity-25"
        style={{
          left: `${clamp(targetLow) * 100}%`,
          width: `${(clamp(targetHigh) - clamp(targetLow)) * 100}%`,
          background: color,
        }}
      />
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${clamp(pct) * 100}%` }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      />
      <div
        className="absolute inset-y-0 w-0.5 bg-ink/70"
        style={{ left: `${clamp(targetLow) * 100}%` }}
      />
      <div
        className="absolute inset-y-0 w-0.5 bg-ink/70"
        style={{ left: `${clamp(targetHigh) * 100}%` }}
      />
    </div>
  );
}

export const BUCKET_COLORS: Record<string, string> = {
  fixed: "var(--color-fixedc)",
  investments: "var(--color-invest)",
  savings: "var(--color-save)",
  guiltFree: "var(--color-fun)",
};

// Joint / per-person picker used to tag rows with an owner.
export function OwnerSelect({
  value,
  options,
  label,
  onChange,
}: {
  value: string;
  options: string[];
  label: (owner: string) => string;
  onChange: (owner: string) => void;
}) {
  return (
    <select
      className="bg-card2 border border-hairline rounded px-2 py-0.5 text-xs text-ink2"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Owner"
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {label(o)}
        </option>
      ))}
    </select>
  );
}
