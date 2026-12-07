import { z } from "zod";

export const WAITLIST_CONSENT_VERSION = "email-launch-2026-12-07";
export const WaitlistSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  consent: z.literal(true),
  source: z.enum(["landing", "episode2_paywall"]),
  intent: z.enum(["season_pass", "couple_space"]).default("season_pass"),
  characterId: z.enum(["seojun_01", "siwoo_02", "taeo_03"]).optional(),
  episode: z.number().int().min(1).max(3).optional(),
});

export async function saveEmailWaitlist(input: z.infer<typeof WaitlistSchema>): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) throw new Error("WAITLIST_UNAVAILABLE");
  // Atomic deduplication. Never disclose whether an address is already registered.
  const response = await fetch(`${url}/rest/v1/email_launch_waitlist?on_conflict=email,intent`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ email: input.email, intent: input.intent, source: input.source,
      character_id: input.characterId ?? null, episode: input.episode ?? null,
      consent_version: WAITLIST_CONSENT_VERSION }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("WAITLIST_UNAVAILABLE");
}
