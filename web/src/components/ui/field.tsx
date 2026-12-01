import clsx from "clsx";
import { forwardRef, useId } from "react";

type Props = React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string };

/** A labelled input with its error message wired up for screen readers. */
export const Field = forwardRef<HTMLInputElement, Props>(function Field({ label, error, className, ...props }, ref) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-mono text-xs uppercase tracking-wider text-muted">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={clsx(
          "w-full rounded-md border bg-bg px-3 py-2 text-fg outline-none transition",
          "focus:border-accent",
          error ? "border-danger" : "border-border",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
});
