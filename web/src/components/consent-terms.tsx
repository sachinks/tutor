/** The consent text exactly as the server holds it, scrollable, with its version (D10, D54). */
export function ConsentTerms({ text, version }: { text: string; version: string }) {
  return (
    <div className="space-y-2">
      <h2 className="font-heading text-lg font-semibold">What you&apos;re agreeing to</h2>
      <div
        tabIndex={0}
        aria-label="Consent text"
        className="max-h-64 space-y-2 overflow-y-auto rounded-lg bg-subtle p-4 text-[15px] leading-relaxed whitespace-pre-line text-fg-soft"
      >
        {text}
      </div>
      <p className="text-xs text-muted">Version {version}</p>
    </div>
  );
}
