import { waitlistConfig } from "@/lib/waitlistServer";

export async function GET(request: Request) {
  const { channelUrl } = waitlistConfig();
  return new Response(null, {
    status: 307,
    headers: {
      Location: channelUrl ?? new URL("/waitlist", request.url).toString(),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

/** Retired signup endpoint: old clients must not create member-linked records. */
export async function POST() {
  return Response.json({ error: "별도 신청 없이 카카오톡 채널에서 오픈 소식을 받아보세요." }, {
    status: 410, headers: { "Cache-Control": "no-store" },
  });
}
