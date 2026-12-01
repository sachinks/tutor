import { RichText } from "@/components/rich-text";
import type { Block, Section } from "@/core/lesson";

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "text":
      return block.text ? (
        <div className="space-y-3">
          <RichText text={block.text} />
        </div>
      ) : null;
    case "example":
      return block.text ? (
        <aside className="space-y-2 rounded-md border-l-2 border-accent bg-bg/60 p-4">
          <p className="font-mono text-xs uppercase tracking-wider text-accent">example</p>
          <RichText text={block.text} />
        </aside>
      ) : null;
    case "image":
      // Lesson images are not served to the web app yet; show what the picture is about.
      return (
        <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted">
          [image{block.alt ? `: ${block.alt}` : ""}]
        </p>
      );
    default:
      return null; // a block type this version of the app doesn't know yet
  }
}

export function LessonContent({ sections }: { sections: Section[] }) {
  return (
    <div className="space-y-8">
      {sections.map((section, i) => (
        <section key={i} className="space-y-3">
          {section.heading ? (
            <h2 className="font-mono text-lg font-semibold">
              <span className="text-accent">#</span> {section.heading}
            </h2>
          ) : null}
          {(section.blocks ?? []).map((block, j) => (
            <BlockView key={j} block={block} />
          ))}
        </section>
      ))}
    </div>
  );
}
