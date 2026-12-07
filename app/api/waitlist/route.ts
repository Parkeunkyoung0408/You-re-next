import { readRequest, validateOrigin } from "@/lib/aiServer";
import { checkRateLimit } from "@/lib/rateLimit";
import { saveEmailWaitlist, WaitlistSchema } from "@/lib/waitlistServer";

const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  return new Response(null, { status: 307, headers: { ...headers, Location: new URL("/waitlist", request.url).toString() } });
}
export async function POST(request: Request) {
  try { validateOrigin(request); }
  catch { return Response.json({ error: "사이트에서 다시 신청해 주세요." }, { status: 403, headers }); }
  const limit = checkRateLimit(request, { bucket: "email-waitlist", maxRequests: 5, windowMs: 60_000 });
  if (!limit.allowed) return Response.json({ error: "잠시 후 다시 신청해 주세요." }, {
    status: 429, headers: { ...headers, "Retry-After": String(limit.retryAfterSeconds) },
  });
  let body: unknown;
  try { body = await readRequest(request, 2048); }
  catch { return Response.json({ error: "신청 내용을 확인해 주세요." }, { status: 400, headers }); }
  const parsed = WaitlistSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "이메일 주소와 수집·이용 동의를 확인해 주세요." }, { status: 400, headers });
  try {
    await saveEmailWaitlist(parsed.data);
    return Response.json({ subscribed: true }, { headers });
  } catch {
    return Response.json({ error: "신청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 503, headers });
  }
}
