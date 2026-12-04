import WaitlistLink from "@/components/waitlist/WaitlistLink";

/**
 * "둘만의 공간"(매칭 후 1:1 커플 대화) 예고.
 * 아직 만들지 않은 기능이므로 항상 "준비 중"을 표시하고, 오픈 알림 신청만 받는다.
 * 시즌 패스 혜택이나 오픈 날짜로 약속하지 않는다.
 */

const PREVIEW = [
  { from: "him", text: "오늘 하늘 봤어요? 보자마자 그쪽 생각났어요." },
  { from: "me", text: "벌써 보고 싶었던 거예요?" },
  { from: "him", text: "가림막 너머에서 들은 건, 하나도 안 잊었어요." },
] as const;

function withParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "와";
  return code % 28 === 0 ? "와" : "과";
}

function MessengerPreview({ compact = false, name = "서준" }: { compact?: boolean; name?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative mx-auto w-full overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#0f0f14] ${
        compact ? "max-w-xs" : "max-w-sm"
      }`}
    >
      <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
        <span className="h-7 w-7 rounded-full bg-gradient-to-br from-[#fe8fb5] to-[#b07cff]" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">{name}</p>
          <p className="text-[10px] text-zinc-500">둘만의 공간</p>
        </div>
        <span className="rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
          준비 중
        </span>
      </div>
      <div className="space-y-2.5 px-4 py-4 text-xs leading-relaxed">
        {PREVIEW.map((m, i) => (
          <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            <span
              className={
                m.from === "me"
                  ? "max-w-[80%] rounded-2xl rounded-tr-sm bg-white px-3 py-2 text-zinc-950"
                  : "max-w-[80%] rounded-2xl rounded-tl-sm bg-white/[0.08] px-3 py-2 text-zinc-100"
              }
            >
              {m.text}
            </span>
          </div>
        ))}
        <p className="pt-1 text-center text-[10px] text-zinc-600">오후 11:38</p>
      </div>
    </div>
  );
}

/** 랜딩 페이지 섹션 */
export function CoupleSpaceSection() {
  return (
    <section
      id="couple-space"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="grid items-center gap-10 md:grid-cols-2">
        <div className="max-w-md space-y-4">
          <p className="text-xs font-semibold text-amber-300">둘만의 공간 · 준비 중</p>
          <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
            가림막이 걷힌 다음 날,
            <br />
            그의 메신저에 내 이름이 생겼다.
          </h2>
          <p className="text-sm text-zinc-400">
            매칭된 그와 이어 가는 1:1 대화를 만들고 있어요.
          </p>
          <div className="max-w-xs pt-1">
            <WaitlistLink source="landing" intent="couple_space" label="열리면 가장 먼저 알림 받기" />
          </div>
        </div>
        <MessengerPreview />
      </div>
    </section>
  );
}

/** 매칭 완료 화면용 작은 카드 */
export function CoupleSpaceCard({
  characterId,
  characterName,
}: {
  characterId: string;
  characterName: string;
}) {
  return (
    <div className="grid items-center gap-6 border-t border-white/[0.08] pt-8 sm:grid-cols-2">
      <div className="space-y-3">
        <p className="text-xs font-semibold text-amber-300">둘만의 공간 · 준비 중</p>
        <p className="text-lg font-semibold leading-snug text-white">
          {characterName}
          {withParticle(characterName)}의 이야기,
          <br />
          여기서 끝내지 않아도 돼요.
        </p>
        <p className="text-xs text-zinc-400">
          둘만의 대화 공간이 열리면 가장 먼저 알려 드릴게요.
        </p>
        <div className="max-w-xs pt-1">
          <WaitlistLink
            source="landing"
            intent="couple_space"
            characterId={characterId}
            label="열리면 알림 받기"
          />
        </div>
      </div>
      <MessengerPreview compact name={characterName.slice(1)} />
    </div>
  );
}
