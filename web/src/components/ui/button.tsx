import clsx from "clsx";

type Variant = "primary" | "secondary" | "ghost";
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

/** Button styles, also used for links that look like buttons (next/link). Touch targets stay at least 44 px. */
export function buttonClass(variant: Variant = "primary", className?: string) {
  return clsx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-[15px] font-semibold transition",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" && "bg-accent text-accent-fg hover:bg-accent-hover",
    variant === "secondary" && "border border-border bg-surface text-fg hover:border-accent hover:text-accent",
    variant === "ghost" && "text-accent hover:bg-accent-soft",
    className,
  );
}

export function Button({ variant = "primary", className, ...props }: Props) {
  return <button className={buttonClass(variant, className)} {...props} />;
}
