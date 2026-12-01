import Link from "next/link";

export default function Landing() {
  return (
    <section className="space-y-6 py-12">
      <p className="font-mono text-sm text-muted">{"// classes 6–12 · CBSE · ICSE"}</p>
      <h1 className="cursor font-mono text-4xl font-semibold leading-tight sm:text-5xl">learn. practise. master</h1>
      <p className="max-w-xl text-lg text-muted">
        Lesson by lesson, with quizzes that track which skills you have really mastered, and an AI tutor that only
        answers from your lessons.
      </p>
      <Link
        href="/login"
        className="inline-flex rounded-md bg-accent px-5 py-2 font-mono text-sm text-accent-fg hover:brightness-110"
      >
        log in →
      </Link>
    </section>
  );
}
