import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseUserFromRequest } from "@/lib/supabaseServer";
import { claimReveal, getRevealAccess, verifyMatchProof } from "@/lib/revealServer";
import { getCharacterById } from "@/lib/dating/characters";

export async function GET(request: Request) {
  try {
    const user = await getSupabaseUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "로그인해 주세요.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json(await getRevealAccess(user.id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "공개 권한을 확인하지 못했어요." }, { status: 503 });
  }
}
const Body = z.object({ characterId: z.string().max(64).nullable(), proof: z.string().max(2000).optional(), legacyIds: z.array(z.string().max(64)).max(3).default([]) });
export async function POST(request: Request) {
  try {
    const user = await getSupabaseUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "얼굴을 보려면 카카오로 로그인해 주세요.", code: "AUTH_REQUIRED" }, { status: 401 });
    const body = Body.parse(await request.json());
    if (body.characterId && (!getCharacterById(body.characterId) || !verifyMatchProof(body.proof ?? "", body.characterId))) {
      return NextResponse.json({ error: "매칭 성공 기록을 확인할 수 없어요." }, { status: 400 });
    }
    // One-time compatibility import for faces unlocked before this feature.
    // 기록이 브라우저 localStorage에서 오므로 검증할 수 없다: 무료 1명분으로만 인정한다.
    const legacyIds = [...new Set(body.legacyIds)].filter(id => getCharacterById(id)).slice(0, 1);
    const access = await claimReveal(user.id, body.characterId, legacyIds);
    if (body.characterId && !access.unlockedCharacterIds.includes(body.characterId)) {
      return NextResponse.json({ ...access, code: "PAYMENT_REQUIRED", error: "첫 매칭 상대 한 명은 무료예요. 다른 상대의 얼굴은 패스로 열 수 있어요." }, { status: 402 });
    }
    return NextResponse.json(access);
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? "공개 요청이 올바르지 않아요." : "얼굴 공개 기록을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}
