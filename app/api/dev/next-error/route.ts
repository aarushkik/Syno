import { z } from "zod";
import { devMenuEnabled, getFakeProvider } from "@/lib/providers";
import { ERROR_CODES } from "@/lib/validate";

const schema = z.strictObject({ code: z.enum(ERROR_CODES), afterSomeText: z.boolean() });

/** Developer menu only: makes the demo AI fail once. */
export async function POST(request: Request) {
  if (!devMenuEnabled()) return new Response(null, { status: 404 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  getFakeProvider().failNext(parsed.data.code, parsed.data.afterSomeText);
  return new Response(null, { status: 204 });
}
