/** One Server-Sent Event: the `event:` name (default "message") and its `data:` lines joined by newlines. */
export type SseEvent = { event: string; data: string };

/** Reads an SSE byte stream and calls onEvent for each complete event, as soon as it arrives.
 * Network chunks can split an event anywhere (even inside a UTF-8 character), so text is buffered until a blank
 * line ends the event. Follows the SSE format: comments (":") and unknown fields are ignored, "\r\n" works too. */
export async function readSse(stream: ReadableStream<Uint8Array>, onEvent: (event: SseEvent) => void): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder(); // stream: true keeps a character split across chunks for the next chunk
  let buffer = "";
  let event = "message";
  let data: string[] = [];

  const line = (raw: string) => {
    if (raw === "") {
      if (data.length) onEvent({ event, data: data.join("\n") });
      event = "message";
      data = [];
      return;
    }
    if (raw.startsWith(":")) return;
    const colon = raw.indexOf(":");
    const field = colon === -1 ? raw : raw.slice(0, colon);
    let value = colon === -1 ? "" : raw.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffer.search(/\r\n|\r|\n/)) !== -1) {
      const newline = buffer.startsWith("\r\n", end) ? 2 : 1;
      line(buffer.slice(0, end));
      buffer = buffer.slice(end + newline);
    }
  }
  buffer += decoder.decode();
  if (buffer) line(buffer);
  line(""); // a stream that ends without a final blank line still delivers its last event
}
