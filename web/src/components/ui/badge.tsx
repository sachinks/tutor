import clsx from "clsx";

type Props = React.HTMLAttributes<HTMLSpanElement> & { tone?: "accent" | "muted" | "danger" };

export function Badge({ tone = "muted", className, ...props }: Props) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center rounded border px-2 py-0.5 font-mono text-xs",
        tone === "accent" && "border-accent text-accent",
        tone === "muted" && "border-border text-muted",
        tone === "danger" && "border-danger text-danger",
        className,
      )}
      {...props}
    />
  );
}
