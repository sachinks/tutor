import clsx from "clsx";
import { forwardRef, useId } from "react";

type Props = React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string };

/** A labelled native select (best on phones), styled like Field. */
export const Select = forwardRef<HTMLSelectElement, Props>(function Select({ label, error, className, children, ...props }, ref) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-fg-soft">
        {label}
      </label>
      <select
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={clsx(
          "min-h-11 w-full rounded-lg border bg-surface px-3 text-base text-fg outline-none transition",
          "focus:border-accent focus:ring-2 focus:ring-accent-soft",
          error ? "border-danger" : "border-border-strong",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
});
