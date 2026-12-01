import clsx from "clsx";

type Variant = "primary" | "ghost";
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

/** Button styles, also used for links that look like buttons (next/link). */
export function buttonClass(variant: Variant = "primary", className?: string) {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 font-mono text-sm transition",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" && "bg-accent text-accent-fg hover:brightness-110",
    variant === "ghost" && "border border-border text-fg hover:border-accent hover:text-accent",
    className,
  );
}

export function Button({ variant = "primary", className, ...props }: Props) {
  return <button className={buttonClass(variant, className)} {...props} />;
}
