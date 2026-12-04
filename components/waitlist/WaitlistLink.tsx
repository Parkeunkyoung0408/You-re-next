"use client";

import { track } from "@/lib/analytics";

/** Optional channel link; never starts login or verifies membership. */
export default function WaitlistLink({
  source,
  characterId,
  episode,
  intent,
  label = "카카오톡으로 오픈 소식 받기",
}: {
  source: "landing" | "episode2_paywall";
  characterId?: string;
  episode?: number;
  intent?: "couple_space";
  label?: string;
}) {
  return <div className="space-y-2">
    <a href="/api/waitlist" target="_blank" rel="noopener noreferrer" onClick={() => track("waitlist_channel_click", { source, character_id: characterId, episode, intent })} className="block rounded-xl bg-[#FEE500] px-4 py-3 text-center text-sm font-semibold text-[#191919] transition hover:bg-[#ffed4a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200">{label}<span className="sr-only"> (새 창)</span></a>
    <p className="text-center text-xs leading-relaxed text-zinc-400">채널 추가는 선택이며, 무료 체험은 바로 이용할 수 있어요.<br />사이트에서 추가 로그인 없이 카카오톡 채널로 이동해요.</p>
  </div>;
}
