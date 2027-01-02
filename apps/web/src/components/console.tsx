import Link from "next/link";
import type { ReactNode } from "react";
import "./console.css";

export function Console({
  children,
  scope,
}: {
  children: ReactNode;
  scope: string;
}) {
  return (
    <main className="console">
      <div className="shell">
        <header className="mast">
          <Link className="brand" href="/" aria-label="QNTM home">
            <svg
              viewBox="0 0 40 40"
              width="34"
              fill="none"
              stroke="currentColor"
              strokeWidth="7"
              aria-hidden="true"
            >
              <circle cx="18" cy="18" r="14" />
              <path d="M17 17 37 37" />
            </svg>
            QNTM
          </Link>
          <strong>{scope}</strong>
        </header>
        {children}
      </div>
    </main>
  );
}

export function Highlight({
  label,
  value,
  total,
  caption,
  children,
  report = false,
}: {
  label: string;
  value?: number;
  total: number;
  caption: string;
  children: ReactNode;
  report?: boolean;
}) {
  return (
    <div className="highlight">
      <div className={report ? "metric score" : "metric"}>
        <small>{label}</small>
        <div className="number">
          {value ?? "—"}
          {value != null && <span> / {total}</span>}
        </div>
        {value != null && (
          <div className="meter" aria-hidden>
            <i style={{ width: (value / total) * 100 + "%" }} />
          </div>
        )}
        <p>{caption}</p>
      </div>
      <div className="next">{children}</div>
    </div>
  );
}
