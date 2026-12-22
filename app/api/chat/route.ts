import type { ChatErrorCode, ChatEvent } from "@/lib/contract";
import { getProvider } from "@/lib/providers";
import { toNdjson } from "@/lib/server/ndjson";
import { chatRequestSchema } from "@/lib/validate";

const MAX_BODY_BYTES = 8_000_000;

const reject = (status: number, message: string, code: ChatErrorCode = "unknown") => {
  const event: ChatEvent = { type: "error", code, message };
  return new Response(JSON.stringify(event) + "\n", { status, headers: { "content-type": "application/x-ndjson" } });
};

/** Reads the body, giving up as soon as it is too big. */
async function readLimited(request: Request): Promise<string | null> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  if (!request.body) return text;
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export async function POST(request: Request) {
  // Requiring JSON makes browsers block other websites from sending messages as you.
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
    return reject(415, "Send JSON.");

  const body = await readLimited(request);
  if (body === null) return reject(413, "This request is too big.", "too_long");

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return reject(400, "The request was not valid JSON.");
  }
  const parsed = chatRequestSchema.safeParse(json);
  if (!parsed.success) return reject(400, "The request had missing or wrong parts.");

  return new Response(
    toNdjson((signal) => getProvider().chat(parsed.data, signal)),
    { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-accel-buffering": "no" } },
  );
}
