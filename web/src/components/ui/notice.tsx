import clsx from "clsx";

/** A one-line status message: loading, empty or error. Errors are announced to screen readers. */
export function Notice({ tone = "muted", children }: { tone?: "muted" | "danger"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "danger" ? "alert" : undefined}
      className={clsx("font-mono text-sm", tone === "danger" ? "text-danger" : "text-muted")}
    >
      {children}
    </p>
  );
}
