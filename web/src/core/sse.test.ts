import { describe, expect, it } from "vitest";

import { readSse, type SseEvent } from "./sse";

function streamOf(...chunks: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(typeof c === "string" ? encoder.encode(c) : c);
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const events: SseEvent[] = [];
  await readSse(stream, (e) => events.push(e));
  return events;
}

describe("readSse", () => {
  it("reads named events with JSON data", async () => {
    const events = await collect(streamOf('event: meta\ndata: {"mode":"explain"}\n\nevent: delta\ndata: {"text":"Hi"}\n\n'));
    expect(events).toEqual([
      { event: "meta", data: '{"mode":"explain"}' },
      { event: "delta", data: '{"text":"Hi"}' },
    ]);
  });

  it("joins events split across network chunks, even inside a character", async () => {
    const bytes = new TextEncoder().encode('event: delta\ndata: {"text":"₹ ok"}\n\n');
    const cut = bytes.indexOf(0xe2) + 1; // in the middle of the 3-byte ₹
    const events = await collect(streamOf(bytes.slice(0, 5), bytes.slice(5, cut), bytes.slice(cut)));
    expect(events).toEqual([{ event: "delta", data: '{"text":"₹ ok"}' }]);
  });

  it("handles CRLF, comments, multi-line data and a missing final blank line", async () => {
    const events = await collect(streamOf(": keep-alive\r\nevent: final\r\ndata: line 1\r\ndata: line 2"));
    expect(events).toEqual([{ event: "final", data: "line 1\nline 2" }]);
  });

  it("defaults the event name to message", async () => {
    expect(await collect(streamOf("data: x\n\n"))).toEqual([{ event: "message", data: "x" }]);
  });
});
