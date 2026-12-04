import Link from "next/link";

import { SignupLink } from "@/components/signup-link";
import { buttonClass } from "@/components/ui/button";
import { Page } from "@/components/ui/page";

export default function Landing() {
  return (
    <Page className="space-y-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-wider text-accent">Classes 6–12 · CBSE · ICSE</p>
      <h1 className="max-w-2xl font-heading text-4xl font-semibold leading-tight sm:text-5xl">
        Read a chapter. Ask while you read. Master every skill.
      </h1>
      <p className="max-w-xl text-lg text-fg-soft">
        Lessons chapter by chapter, quizzes that show which skills you have really mastered, and an AI tutor beside
        every chapter that answers only from your lessons.
      </p>
      <div className="flex flex-wrap gap-3">
        <SignupLink className={buttonClass("primary")} />
        <Link href="/courses" className={buttonClass("secondary")}>
          Browse courses
        </Link>
        <Link href="/explore" className={buttonClass("ghost")}>
          Take the interest check
        </Link>
      </div>
      <Link href="/path" className="inline-block font-semibold text-accent hover:text-accent-hover">
        See the five-stage learning path →
      </Link>
      <p className="text-fg-soft">
        A teacher?{" "}
        <Link href="/teach-with-us" className="font-semibold text-accent hover:text-accent-hover">
          Teach with TUTOR →
        </Link>
      </p>
    </Page>
  );
}
