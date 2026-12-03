import clsx from "clsx";

type Props = React.HTMLAttributes<HTMLSpanElement> & { tone?: "accent" | "muted" | "danger" | "success" | "warn" };

/** A small pill: lesson state, course facts, skill level. */
export function Badge({ tone = "muted", className, ...props }: Props) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone === "accent" && "bg-accent-soft text-accent-hover",
        tone === "muted" && "bg-subtle text-fg-soft",
        tone === "danger" && "bg-danger-soft text-danger",
        tone === "success" && "bg-success-soft text-success",
        tone === "warn" && "bg-warn-soft text-warn",
        className,
      )}
      {...props}
    />
  );
}
