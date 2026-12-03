import clsx from "clsx";

/** A one-line status message: loading, empty or error. Errors are announced to screen readers. */
export function Notice({ tone = "muted", children }: { tone?: "muted" | "danger"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "danger" ? "alert" : undefined}
      className={clsx(
        "text-sm",
        tone === "danger" ? "rounded-lg bg-danger-soft px-3 py-2 text-danger" : "text-muted",
      )}
    >
      {children}
    </p>
  );
}
