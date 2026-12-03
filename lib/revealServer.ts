import { createHmac, timingSafeEqual } from "node:crypto";
import { fetchUserEntitlement } from "./supabaseServer";
import type { RevealAccess } from "./dating/revealAccess";
import type { DatingChatResponse } from "./dating/types";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) throw new Error("얼굴 공개 저장 설정이 아직 준비되지 않았어요.");
  return { url, key };
}

export function signMatchResult(payload: DatingChatResponse): DatingChatResponse {
  const card = payload.resultCard;
  if (!card?.matched) return payload;
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) return payload;
  const data = Buffer.from(JSON.stringify({ characterId: card.characterId, createdAt: card.createdAt })).toString("base64url");
  const signature = createHmac("sha256", key).update(`reveal:${data}`).digest("base64url");
  return { ...payload, resultCard: { ...card, revealProof: `${data}.${signature}` } };
}

export function verifyMatchProof(proof: string, characterId: string): boolean {
  try {
    const { key } = config();
    const [data, signature, extra] = proof.split(".");
    if (!data || !signature || extra) return false;
    const expected = createHmac("sha256", key).update(`reveal:${data}`).digest();
    const actual = Buffer.from(signature, "base64url");
    return actual.length === expected.length && timingSafeEqual(actual, expected)
      && JSON.parse(Buffer.from(data, "base64url").toString()).characterId === characterId;
  } catch { return false; }
}

interface RevealRow { free_character_id: string | null; unlocked_character_ids: string[] }

export async function getRevealAccess(userId: string): Promise<RevealAccess> {
  const { url, key } = config();
  const [response, entitlement] = await Promise.all([
    fetch(`${url}/rest/v1/reveal_access?user_id=eq.${encodeURIComponent(userId)}&select=free_character_id,unlocked_character_ids`, { headers: { apikey: key }, cache: "no-store" }),
    fetchUserEntitlement(userId),
  ]);
  if (!response.ok) throw new Error("얼굴 공개 기록을 불러오지 못했어요. 서버 저장 설정을 확인해 주세요.");
  const [row] = await response.json() as RevealRow[];
  return { userId, freeCharacterId: row?.free_character_id ?? null, unlockedCharacterIds: row?.unlocked_character_ids ?? [], hasPass: Boolean(entitlement?.season_1_pass) };
}

export async function claimReveal(userId: string, characterId: string | null, legacyIds: string[]): Promise<RevealAccess> {
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/rpc/claim_character_reveal`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user_id: userId, p_character_id: characterId, p_legacy_ids: legacyIds }),
  });
  if (!response.ok) throw new Error("얼굴 공개 기록을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  return getRevealAccess(userId);
}
