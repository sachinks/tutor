"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Card } from "@/components/ui/card";
import { useMe } from "@/core/auth";

export default function HomePage() {
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    if (me.data === null) router.replace("/login");
  }, [me.data, router]);

  if (!me.data) return <p className="font-mono text-muted">loading…</p>;

  return (
    <div className="space-y-6">
      <h1 className="font-mono text-2xl font-semibold">
        hello, <span className="text-accent">{me.data.full_name.split(" ")[0]}</span>
      </h1>
      <Card>
        <p className="font-mono text-sm text-muted">{"// your courses and today's plan arrive in the next step"}</p>
      </Card>
    </div>
  );
}
