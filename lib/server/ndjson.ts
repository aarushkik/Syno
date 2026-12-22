import type { ChatEvent } from "@/lib/contract";

const encoder = new TextEncoder();

/**
 * Turns a provider's events into one JSON object per line, and guarantees the stream
 * ends with exactly one "done" or "error", whatever the provider does.
 */
export function toNdjson(start: (signal: AbortSignal) => AsyncIterable<ChatEvent>): ReadableStream<Uint8Array> {
  const abort = new AbortController();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      let ended = false;
      try {
        for await (const event of start(abort.signal)) {
          if (abort.signal.aborted) return;
          send(event);
          if (event.type !== "text") {
            ended = true;
            break;
          }
        }
      } catch {
        // The provider's own error could contain a key or message text, so it is neither sent nor logged.
      }
      if (abort.signal.aborted) return;
      if (!ended) send({ type: "error", code: "unknown", message: "The answer stopped unexpectedly." });
      controller.close();
    },
    cancel() {
      abort.abort();
    },
  });
}
