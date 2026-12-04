"use client";

import { useState } from "react";
import Link from "next/link";
import WaitlistLink from "@/components/waitlist/WaitlistLink";
import { useCharacterVoice } from "@/components/dating/useCharacterVoice";
import { DATING_CHARACTERS } from "@/lib/dating/characters";
import {
  AnimatedGradientText,
  BlurFade,
  BorderBeam,
  MagicCard,
  ShimmerButton,
  ShineBorder,
} from "@/components/ui/magic-ui";

interface MiniReplyOption {
  id: string;
  label: string;
  userText: string;
  action: string;
  reply: string;
  thought: string;
  deltaLabel: string;
}

const HERO_MINI_OPTIONS: MiniReplyOption[] = [
  {
    id: "tease",
    label: "살짝 장난치기",
    userText: "목소리 톤이 너무 차분해서 오히려 제가 긴장되는데요?",
    action: "(컵받침을 만지작거리다 살짝 웃음을 터뜨린다)",
    reply:
      "어, 잠깐만요. 방금 그 말 좀 반칙 아닌가요? 저 사실 지금 안 긴장한 척하느라 엄청 애쓰고 있었는데.",
    thought: "아 큰일났다, 목소리만 듣는데도 귀까지 빨개진 것 같아…",
    deltaLabel: "설렘 +11",
  },
  {
    id: "direct",
    label: "은근히 직진하기",
    userText: "건축 디자이너라면서요. 오늘 여기 조명 점수보다 저랑 대화 점수가 더 궁금해요.",
    action: "(잠깐 말문이 막힌 듯 숨을 삼키더니 목소리가 한 톤 낮아진다)",
    reply:
      "…방금 그 질문, 저 진지하게 대답해도 돼요? 여기 조명보다 지금 테이블 너머 목소리가 훨씬 더 신경 쓰여요.",
    thought: "첫 만남부터 이렇게 훅 들어오시면 내가 어떻게 버텨요.",
    deltaLabel: "설렘 +14",
  },
];

const CAST_VISUAL_META: Record<
  string,
  {
    teaserUrl: string;
    moodLabel: string;
    auraClass: string;
    accentPillClass: string;
    firstLine: string;
    hook: string;
    action: string;
    thought: string;
  }
> = {
  seojun_01: {
    teaserUrl: "/characters/seojun_teaser.webp",
    moodLabel: "비 오는 날 성수동 카페",
    auraClass:
      "from-amber-400/20 via-rose-400/10 to-[#09090B]",
    accentPillClass:
      "border-amber-300/30 bg-amber-300/10 text-amber-200",
    firstLine:
      "목소리만 듣는데도 이상하게 계속 솔직해지네요. 저 좀 성급한가요?",
    hook: "차분한 척하다가, 귀부터 빨개지는 직진남",
    action: "(컵받침을 만지작거리다 헛기침을 한다)",
    thought: "벌써 다음엔 어디서 볼지 계산하고 있다.",
  },
  siwoo_02: {
    teaserUrl: "/characters/siwoo_teaser.webp",
    moodLabel: "여름 햇살 연희동 루프탑",
    auraClass:
      "from-sky-400/20 via-cyan-300/10 to-[#09090B]",
    accentPillClass:
      "border-sky-300/30 bg-sky-300/10 text-sky-200",
    firstLine:
      "가림막 너머로 웃음소리부터 반칙이면 어떡해요. 얼굴 보면 더 큰일 나겠는데.",
    hook: "먼저 놀리다가, 진심 앞에선 약해지는 연하남",
    action: "(필름 카메라 뚜껑을 손끝으로 톡톡 두드리며 쿡 웃는다)",
    thought: "원래 당황시키는 건 내 전문인데, 오늘 좀 이상하다.",
  },
  taeo_03: {
    teaserUrl: "/characters/taeo_teaser.webp",
    moodLabel: "오픈 전 프라이빗 와인바",
    auraClass:
      "from-rose-500/20 via-fuchsia-500/10 to-[#09090B]",
    accentPillClass:
      "border-rose-300/30 bg-rose-400/10 text-rose-200",
    firstLine:
      "좋은 와인도 결국 온도가 맞아야 향이 열리죠. 오늘 우리 온도도 꽤 괜찮은 것 같은데요.",
    hook: "말수는 적은데, 한 마디가 심장에 꽂히는 사람",
    action: "(잔에 얼음이 부딪히는 소리가 작게 난다)",
    thought: "오늘 가게 일찍 비워두길 잘했다.",
  },
};

/** 이름 끝 글자 받침 유무에 따라 "과"/"와" 반환 */
function withParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "와";
  return code % 28 === 0 ? "와" : "과";
}

const FAQ_ITEMS = [
  {
    q: "1화는 정말 로그인 없이 바로 해볼 수 있나요?",
    a: "네. 세 사람 모두와의 1화 블라인드 소개팅(각 6턴), 초반 2턴 속마음, 9:16 결과 카드 저장은 로그인 없이 체험할 수 있어요. 첫 매칭 상대 한 명의 얼굴은 로그인 후 무료로 공개되며, 다른 상대의 얼굴과 2·3화는 시즌 패스로 열려요.",
  },
  {
    q: "3,900원 시즌 1 올인원 패스는 매달 결제되는 구독인가요?",
    a: "아니요. 자동 갱신되는 구독이 아니라 시즌 1 전체 루트와 웹소설을 영구 이용하는 1회 단건 결제입니다.",
  },
  {
    q: "AI가 써주는 웹소설은 어떻게 소장하나요?",
    a: "3화까지 나눈 실제 대화와 기억 단서를 바탕으로 4챕터 로맨스 웹소설(남주인공 1인칭 외전 포함)이 완성되며, 오프라인 HTML 파일로 영구 소장하실 수 있습니다. 하이라이트 장면을 AI 삽화로 남기는 기능은 출시 예정입니다.",
  },
  {
    q: "결제 후 환불 기준은 어떻게 되나요?",
    a: "결제일로부터 7일 이내, 2·3화·유료 속마음·웹소설 등 유료 콘텐츠를 열람하지 않으셨다면 전액 환불이 가능합니다. 자세한 기준은 이용약관에서 확인하실 수 있습니다.",
  },
];

export default function LandingPage() {
  const voice = useCharacterVoice();
  const [selectedMiniId, setSelectedMiniId] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [novelTab, setNovelTab] = useState<"main" | "pov">("pov");
  /** 모바일에서 탭으로 티저(단서 컷)를 열어 둔 출연진 카드 */
  const [peekedCastId, setPeekedCastId] = useState<string | null>(null);

  const activeMini =
    HERO_MINI_OPTIONS.find((opt) => opt.id === selectedMiniId) ?? null;

  return (
    <div className="ny-app relative min-h-screen overflow-x-clip text-zinc-100">
      {/* Subtle romantic ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(254,143,181,0.13),transparent_65%),radial-gradient(ellipse_50%_40%_at_90%_20%,rgba(156,64,255,0.1),transparent_60%)]"
      />

      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#09090B]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <img
              src="/brand/next-is-you-icon.jpg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-lg object-cover"
            />
            <div className="leading-tight">
              <span className="text-sm font-semibold tracking-tight text-white">
                다음은 너
              </span>
              <span className="ml-2 hidden text-[11px] text-zinc-500 sm:inline">
                블라인드 소개팅
              </span>
            </div>
          </Link>

          <nav
            aria-label="페이지 이동"
            className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex"
          >
            <a href="#cast" className="transition hover:text-white">
              세 명의 상대
            </a>
            <a href="#keepsake" className="transition hover:text-white">
              결과 카드·웹소설
            </a>
            <a href="#pricing" className="transition hover:text-white">
              올인원 패스
            </a>
            <a href="#faq" className="transition hover:text-white">
              자주 묻는 질문
            </a>
          </nav>

          <Link
            href="/play"
            className="ny-primary !rounded-xl !px-4 !py-2 !text-xs"
          >
            지금 시작하기
          </Link>
        </div>
      </header>

      <main className="relative z-10">
        {/* 1. HERO — Mobile-First Emotional Copy + Live 1-Turn Mini Blind Date */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pb-24 sm:pt-14">
          <BlurFade>
            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              {/* Left: Focused Editorial Copy (Compact on mobile so preview sits high) */}
              <div className="space-y-6 lg:col-span-6">
                <p className="inline-flex items-center gap-2 rounded-full border border-[#fe8fb5]/25 bg-[#fe8fb5]/[0.07] px-3.5 py-1 text-xs font-medium text-pink-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#fe8fb5]" />
                  시즌 1 · 블라인드 소개팅
                </p>

                <div className="space-y-4">
                  <h1 className="text-3xl font-semibold leading-[1.2] tracking-tight text-white sm:text-5xl">
                    얼굴은 매칭 후에 열립니다.
                    <br />
                    먼저{" "}
                    <AnimatedGradientText>
                      6턴의 대화로 설레어
                    </AnimatedGradientText>{" "}
                    보세요.
                  </h1>
                  <p className="max-w-lg text-sm leading-relaxed text-zinc-400 sm:text-base">
                    외모부터 고르는 뻔한 챗봇 대신, 가림막 너머의 말투와
                    티키타카만으로 상대를 알아가는 5분 블라인드 소개팅. 서로
                    「다음에도 너」를 선택하는 순간, 비로소 얼굴이 공개됩니다.
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <Link href="/play" className="inline-block w-full sm:w-auto">
                    <ShimmerButton
                      type="button"
                      className="w-full !px-7 !py-3.5 !text-sm !font-semibold sm:w-auto"
                    >
                      블라인드 소개팅 시작하기
                    </ShimmerButton>
                  </Link>
                  <p className="text-xs text-zinc-500">
                    로그인·카드 등록 없이 세 사람과의 첫 만남(1화)을 바로
                    시작할 수 있어요.
                  </p>
                </div>
              </div>

              {/* Right: Interactive 1-Turn Mini Demo (NO Face Spoiler, Crisp Webtoon Teaser) */}
              <div className="lg:col-span-6">
                <div className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0D0D12] shadow-2xl">
                  <BorderBeam
                    size={220}
                    duration={12}
                    colorFrom="#ffaa40"
                    colorTo="#fe8fb5"
                  />

                  {/* Top Art Teaser Strip (Neck-down hands/tie/blueprint — proves art quality without spoiling face) */}
                  <div className="relative h-52 w-full overflow-hidden bg-zinc-950 sm:h-60">
                    <img
                      src="/characters/seojun_teaser.webp"
                      alt="윤서준 블라인드 티저 — 셔츠와 도면 위 손"
                      className="h-full w-full object-cover object-center transition duration-700"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0D12] via-[#0D0D12]/35 to-black/35" />

                    <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-md">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                        얼굴 비공개 · 매칭 시 공개
                      </span>
                      <span className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-[11px] text-zinc-300 backdrop-blur-md">
                        1화 미리 체험
                      </span>
                    </div>

                    <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-white">
                          윤서준
                          <span className="ml-2 text-xs font-normal text-zinc-300">
                            29세 · 공간 건축 디자이너
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          비 오는 날 성수동 로스터리 카페 · 잔잔한 저음과 우디 향
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Mini Live Conversation Area */}
                  <div className="space-y-3.5 p-5 sm:p-6">
                    {/* Opening line */}
                    <div className="rounded-2xl rounded-tl-sm border border-white/[0.08] bg-zinc-900/90 px-4 py-3 text-xs leading-relaxed text-zinc-200 sm:text-[13px]">
                      <p className="mb-1 text-[11px] italic text-zinc-400">
                        (가림막 너머로 잔을 내려놓는 소리가 들린다)
                      </p>
                      안녕하세요. 얼굴 못 보고 얘기하는 거라 덜 떨릴 줄 알았는데,
                      오히려 목소리만 들리니까 더 긴장되네요.
                    </div>

                    {!activeMini ? (
                      <div className="space-y-2.5 pt-1">
                        <p className="text-[11px] font-medium text-pink-200/90">
                          지금 한 마디 건네보세요 — 윤서준의 답장과 숨겨둔
                          속마음이 바로 열립니다
                        </p>
                        <div className="grid gap-2">
                          {HERO_MINI_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setSelectedMiniId(opt.id)}
                              className="group flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2.5 text-left text-xs leading-relaxed text-zinc-200 transition hover:border-[#fe8fb5]/45 hover:bg-[#fe8fb5]/[0.07] hover:text-white"
                            >
                              <span>“{opt.userText}”</span>
                              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-400 group-hover:border-[#fe8fb5]/30 group-hover:text-pink-200">
                                {opt.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="ny-bubble-enter space-y-3">
                        {/* User bubble */}
                        <div className="flex justify-end">
                          <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-white px-3.5 py-2.5 text-xs font-medium leading-relaxed text-zinc-950">
                            {activeMini.userText}
                          </div>
                        </div>

                        {/* AI reply + Inner Thought twist */}
                        <div className="space-y-2">
                          <div className="rounded-2xl rounded-tl-sm border border-white/[0.1] bg-zinc-900 px-4 py-3 text-xs leading-relaxed text-zinc-100 sm:text-[13px]">
                            <p className="mb-1 text-[11px] italic text-zinc-400">
                              {activeMini.action}
                            </p>
                            {activeMini.reply}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                                속마음
                              </span>
                              <span className="italic text-zinc-100">
                                “{activeMini.thought}”
                              </span>
                            </div>
                            <span className="rounded-full bg-rose-400/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                              {activeMini.deltaLabel}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Link
                            href="/play?character=seojun_01"
                            className="ny-primary flex-1 !py-2.5 !text-xs"
                          >
                            이 분위기로 윤서준 1화 이어하기
                          </Link>
                          <button
                            type="button"
                            onClick={() => setSelectedMiniId(null)}
                            className="ny-secondary !px-3.5 !py-2.5 !text-xs"
                          >
                            다른 답장 해보기
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </BlurFade>
        </section>

        {/* 2. CAST LINEUP — Distinct Neck-Down Teasers, Moods & Keywords (Zero Face Spoiler!) */}
        <section
          id="cast"
          className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#fe8fb5]">
                시즌 1 블라인드 출연진
              </p>
              <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
                얼굴은 아직 비밀.
                <br />
                말투만 보고 골라보세요
              </h2>
              <p className="text-sm text-zinc-400">
                첫 매칭 상대 한 명은 로그인 후 무료로, 다른 상대는 패스로 얼굴이 담긴 정식
                일러스트가 열려요.
              </p>
              <p className="text-xs text-pink-200/80">
                카드에 마우스를 올리면 단서와 목소리를 만날 수 있어요. 모바일에서는 사진을 눌러 주세요.
              </p>
            </div>
            <Link href="/play" className="ny-secondary !px-4 !py-2.5 !text-xs">
              로비에서 자세히 보기
            </Link>
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={voice.toggle} aria-pressed={voice.enabled && !voice.needsClick} className="rounded-full border border-white/20 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-pink-300">
              {voice.needsClick ? "눌러서 목소리 켜기" : voice.enabled ? "목소리 끄기" : "목소리 켜기"}
            </button>
            <span role="status" className="text-xs text-zinc-400">{voice.error || (voice.playingId ? "목소리 재생 중" : "캐릭터마다 준비된 한마디를 들어보세요")}</span>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {DATING_CHARACTERS.map((char) => {
              const meta = CAST_VISUAL_META[char.id];
              const peeked = peekedCastId === char.id;
              return (
                <MagicCard key={char.id} className="flex flex-col" onPointerEnter={(event) => voice.hover(char.id, event.pointerType)} onPointerLeave={() => voice.stop(char.id)}>
                  {/* Blind silhouette → hover/tap reveals the neck-down clue teaser */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={peeked}
                    aria-label={`${char.name} 단서 컷 ${peeked ? "닫기" : "보기"}`}
                    onClick={() => { setPeekedCastId(peeked ? null : char.id); voice.play(char.id); }}
                    onBlur={() => voice.stop(char.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPeekedCastId(peeked ? null : char.id);
                        voice.play(char.id);
                      }
                    }}
                    className="relative aspect-[4/4.6] w-full cursor-pointer overflow-hidden bg-zinc-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fe8fb5]"
                  >
                    <img
                      src={char.blindPortraitUrl}
                      alt={`${char.name} 블라인드 — 가림막 너머 실루엣`}
                      className="h-full w-full object-cover object-top transition duration-700 group-hover/magic:scale-[1.04]"
                    />
                    {meta?.teaserUrl && (
                      <img
                        src={meta.teaserUrl}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 group-hover/magic:opacity-100 ${
                          peeked ? "opacity-100" : "opacity-0"
                        }`}
                      />
                    )}
                    <div
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
                        meta?.auraClass || "from-[#09090B] via-[#09090B]/40 to-transparent"
                      }`}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/35 to-black/25" />

                    {/* Top lock badge & mood location */}
                    <div className="absolute left-3.5 right-3.5 top-3.5 flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md ${
                          meta?.accentPillClass ||
                          "border-white/15 bg-black/60 text-zinc-200"
                        }`}
                      >
                        {meta?.moodLabel || char.sensoryHints[1]}
                      </span>
                      <span className="rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-md">
                        얼굴 비공개
                      </span>
                    </div>

                    {/* Bottom Name + Keywords */}
                    <div className="absolute inset-x-4 bottom-4 space-y-2.5">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <h3 className="text-xl font-semibold text-white">
                            {char.name}
                          </h3>
                          <span className="text-xs text-zinc-300">
                            {char.age}세 · {char.job}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {char.keywords.map((kw) => (
                          <span
                            key={kw}
                            className="rounded-full border border-white/12 bg-black/55 px-2.5 py-0.5 text-[11px] text-zinc-200 backdrop-blur-sm"
                          >
                            {kw.replace(/_/g, " ")}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Voice Preview & Direct CTA */}
                  <div className="flex flex-1 flex-col justify-between gap-5 p-5">
                    <div className="space-y-3.5">
                      {meta?.hook && (
                        <h4 className="text-base font-semibold leading-snug text-white">
                          {meta.hook}
                        </h4>
                      )}

                      <div className="space-y-2">
                        <div className="w-fit max-w-[95%] rounded-2xl rounded-tl-sm border border-white/[0.1] bg-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
                          {meta?.action && (
                            <p className="mb-1 text-[11px] italic text-zinc-400">
                              {meta.action}
                            </p>
                          )}
                          {meta?.firstLine || char.introQuote}
                        </div>
                        {meta?.thought && (
                          <div className="flex w-fit max-w-[95%] items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2 text-xs">
                            <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                              속마음
                            </span>
                            <span className="italic leading-relaxed text-zinc-100">
                              {meta.thought}
                            </span>
                          </div>
                        )}
                      </div>

                      <p className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-zinc-400">
                          첫인상
                        </span>
                        {char.sensoryHints[2]}
                      </p>
                    </div>

                    <Link
                      href={`/play?character=${char.id}`}
                      className="ny-secondary w-full !py-2.5 !text-xs font-medium"
                    >
                      {char.name}
                      {withParticle(char.name)} 1화 시작하기
                    </Link>
                  </div>
                </MagicCard>
              );
            })}
          </div>
        </section>

        {/* 3. SIGNATURE DOPAMINE MOMENTS — Why It Feels Like a Dating Reality Show */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-amber-300">
              5분이면 빠져드는 이유
            </p>
            <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
              연애 예능 보며 숨 참던 그 장면,
              <br />
              이번엔 당신이 주인공입니다
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {/* 01 — 속마음 반전 */}
            <MagicCard className="p-6">
              <div className="flex h-full flex-col gap-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">01</span>
                  <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                    속마음 반전
                  </span>
                </div>
                <h3 className="text-lg font-semibold leading-snug text-white">
                  입으론 “편하신 대로”,
                  <br />
                  속으론 “제발 나”
                </h3>
                <div className="space-y-2">
                  <div className="w-fit max-w-[92%] rounded-2xl rounded-tl-sm border border-white/[0.1] bg-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
                    괜찮아요, 편하신 대로 하세요.
                  </div>
                  <div className="flex w-fit max-w-[92%] items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2.5 text-xs">
                    <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                      속마음
                    </span>
                    <span className="italic leading-relaxed text-zinc-100">
                      제발 다른 사람 말고 나 선택해 줬으면.
                    </span>
                  </div>
                </div>
                <p className="mt-auto text-xs leading-relaxed text-zinc-400">
                  매 턴, 겉말 뒤에 숨긴 진짜 마음이 열립니다. 그 간극이 곧
                  설렘이에요.
                </p>
              </div>
            </MagicCard>

            {/* 02 — 기억 연결 */}
            <MagicCard className="p-6">
              <div className="flex h-full flex-col gap-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">02</span>
                  <span className="rounded-full border border-[#fe8fb5]/30 bg-[#fe8fb5]/10 px-2.5 py-0.5 text-[11px] text-pink-200">
                    기억 연결
                  </span>
                </div>
                <h3 className="text-lg font-semibold leading-snug text-white">
                  지나가듯 한 말,
                  <br />
                  그는 다 기억하고 있었다
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-white/90 px-3.5 py-2 text-[11px] leading-relaxed text-zinc-900">
                      <span className="mr-1.5 text-[10px] font-semibold text-zinc-500">
                        1화
                      </span>
                      비 오는 날엔 말차라떼요. 너무 달면 별로고.
                    </div>
                  </div>
                  <div className="w-fit max-w-[92%] rounded-2xl rounded-tl-sm border border-white/[0.1] bg-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
                    <span className="mr-1.5 text-[10px] font-semibold text-[#fe8fb5]">
                      2화
                    </span>
                    말차라떼 좋아하신댔잖아요. 오늘은 덜 달게 미리 시켜뒀어요.
                  </div>
                </div>
                <p className="mt-auto text-xs leading-relaxed text-zinc-400">
                  회차가 바뀌어도 대화는 초기화되지 않아요. 당신이 흘린 취향이
                  다음 데이트의 장면이 됩니다.
                </p>
              </div>
            </MagicCard>

            {/* 03 — 환승 분기 & 히든 엔딩 */}
            <MagicCard className="p-6">
              <div className="flex h-full flex-col gap-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">03</span>
                  <span className="rounded-full border border-violet-300/30 bg-violet-400/10 px-2.5 py-0.5 text-[11px] text-violet-200">
                    환승 분기 · 히든 엔딩
                  </span>
                </div>
                <h3 className="text-lg font-semibold leading-snug text-white">
                  다른 사람을 골랐는데,
                  <br />
                  밤 11시에 톡이 왔다
                </h3>
                <div className="rounded-2xl border border-white/[0.1] bg-zinc-900/90 p-3 backdrop-blur">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                    <span className="flex items-center gap-1.5 font-semibold text-zinc-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#fe8fb5]" />
                      백시우
                    </span>
                    <span>오후 11:04</span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-100">
                    잠깐만요. 다른 분 선택하신 거 아는데… 자꾸 생각나서 안
                    되겠어요.
                  </p>
                </div>
                <p className="mt-auto text-xs leading-relaxed text-zinc-400">
                  흔들리는 라이벌, 6턴을 못 기다리고 먼저 애프터를 거는 히든
                  엔딩까지. 결말은 총 6가지예요.
                </p>
              </div>
            </MagicCard>
          </div>

          <div className="mt-8 flex justify-center">
            <Link
              href="/play"
              className="text-xs font-medium text-pink-200 transition hover:text-white"
            >
              이 순간들, 직접 겪어보기 →
            </Link>
          </div>
        </section>

        {/* 4. VISUAL KEEPSAKE PROOF — Show Exactly What 3,900 KRW Unlocks */}
        <section
          id="keepsake"
          className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-[#fe8fb5]">
              대화가 끝나도 남는 것
            </p>
            <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
              당신이 한 말이,
              <br />
              한 권의 로맨스 소설이 됩니다
            </h2>
            <p className="text-sm text-zinc-400">
              매 회차가 끝나면 속마음 카드(무료), 3화를 마치면 둘만의 4챕터
              웹소설(올인원 패스)이 완성돼요.
            </p>
          </div>

          <div className="grid items-stretch gap-6 lg:grid-cols-12">
            {/* Left: Realistic 9:16 Result Card Mockup */}
            <div className="lg:col-span-5">
              <div className="relative h-full overflow-hidden rounded-3xl border border-white/[0.12] bg-[#101016] p-5 shadow-2xl sm:p-6">
                <ShineBorder
                  borderWidth={1}
                  duration={15}
                  shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]}
                />

                <div className="relative z-10 flex h-full flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-zinc-950">
                        9:16 속마음 결과 카드
                      </span>
                      <span className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] text-zinc-300">
                        무료
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold leading-snug text-white">
                      그날 그가 무슨 생각을 했는지,
                      <br />
                      카드 한 장에 남아요
                    </h3>
                  </div>

                  {/* Mini Card Body */}
                  <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#09090B]">
                    <div className="relative h-40 w-full overflow-hidden">
                      <img
                        src="/characters/seojun_teaser.webp"
                        alt="결과 카드 예시"
                        className="h-full w-full object-cover object-center"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/30 to-transparent" />
                      <div className="absolute bottom-3 left-3.5 right-3.5">
                        <p className="text-[11px] font-medium text-amber-300">
                          매칭 성공 · 실제 카드에선 얼굴 공개
                        </p>
                        <p className="text-lg font-semibold text-white">
                          윤서준
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 p-4">
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-center">
                        <p className="text-[10px] font-semibold text-[#fe8fb5]">
                          윤서준의 속마음
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          “목소리만 듣는데도 계속 다음이 떠올랐다.”
                        </p>
                      </div>

                      <div className="space-y-2 rounded-xl border border-white/[0.07] bg-zinc-950 p-3 text-xs">
                        <div className="flex items-center justify-between text-[10px] text-zinc-500">
                          <span>그날 밤 첫 톡</span>
                          <span>오후 11:38</span>
                        </div>
                        <p className="leading-relaxed text-zinc-200">
                          집에는 잘 들어가셨어요? 아까 말씀하신 말차라떼 맛집
                          찾아뒀는데, 금요일 저녁에 같이 갈래요?
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400">
                    회차가 끝날 때마다 이미지로 저장해 간직하거나, 친구에게
                    자랑해 보세요.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Interactive Romance Novel + Male Lead POV Preview */}
            <div className="lg:col-span-7">
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] bg-[#101016] p-6 shadow-2xl sm:p-7">
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold text-amber-300">
                        올인원 패스 · 4챕터 로맨스 웹소설
                      </p>
                      <h3 className="mt-1 text-xl font-semibold tracking-tight text-white">
                        《가림막 너머로 먼저 도착한 마음》
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        세상에 단 한 권, 우리가 나눈 실제 대화로 쓰인 이야기
                      </p>
                    </div>
                    <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300">
                      HTML 파일로 영구 소장
                    </span>
                  </div>

                  {/* Interactive Chapter Preview Switcher */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setNovelTab("pov")}
                      className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                        novelTab === "pov"
                          ? "bg-amber-300 text-zinc-950"
                          : "border border-white/12 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      외전 · 그날, 그의 시점에서
                    </button>
                    <button
                      type="button"
                      onClick={() => setNovelTab("main")}
                      className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                        novelTab === "main"
                          ? "bg-white text-zinc-950"
                          : "border border-white/12 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      2장 · 한강 야경과 말차라떼
                    </button>
                  </div>

                  {/* Excerpt Paper */}
                  <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#09090B]/90 p-5">
                    <p className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-zinc-400">
                        원본 대화
                      </span>
                      {novelTab === "pov"
                        ? "1화 6턴이 끝나고, 선택 버튼을 누르기 직전"
                        : "1화에서 당신이 흘린 한 마디 “말차라떼는 덜 달게요”"}
                    </p>
                    {novelTab === "pov" ? (
                      <>
                        <blockquote className="border-l-2 border-amber-300 pl-3.5 text-sm italic text-amber-100">
                          “사실 가림막이 걷히기도 전에, 이미 다음 주말 일정을
                          비워두고 있었다.”
                        </blockquote>
                        <div className="space-y-3 font-serif text-sm leading-[1.9] text-zinc-300">
                          <p>
                            누구 앞에서 쉽게 귀가 빨개지는 편이 아니라고
                            생각했다. 그런데 테이블 너머로 툭 던진 장난 한
                            마디에, 손에 쥐고 있던 컵받침을 괜히 세 번이나
                            고쳐 잡았다.
                          </p>
                          <p>
                            6턴이 끝나고 선택 버튼을 누르기 전까지가 그날 하루
                            중 가장 길었다. 그쪽도 나와 같은 쪽을 눌러주길
                            바라며, 속으로 몇 번이나 같은 문장을 되뇌었다.
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <blockquote className="border-l-2 border-[#fe8fb5] pl-3.5 text-sm italic text-pink-100">
                          “얼굴을 마주 보고 앉으니, 비 오는 카페에서 들었던
                          목소리가 비로소 한 사람으로 겹쳐졌다.”
                        </blockquote>
                        <div className="space-y-3 font-serif text-sm leading-[1.9] text-zinc-300">
                          <p>
                            강바람이 선선하게 스칠 때쯤, 윤서준이 조심스레
                            종이컵 하나를 건넸다. 지난주 블라인드 소개팅에서
                            지나가듯 흘렸던 말차라떼였다.
                          </p>
                          <p>
                            “덜 달게 드신다고 하셔서요.” 담담하게 말했지만,
                            가로등 불빛 아래로 그의 귀 끝이 살짝 붉어져 있었다.
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Scene Illustration Note */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-xs text-zinc-300">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      출시 예정
                    </span>
                    가장 설렜던 장면을{" "}
                    <strong className="text-white">AI 삽화</strong>로 남기는
                    기능을 준비하고 있어요.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PRICING — Clean 2-Tier Comparison */}
        <section
          id="pricing"
          className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="mx-auto mb-12 max-w-2xl space-y-2 text-center">
            <p className="text-xs font-semibold text-[#fe8fb5]">이용 안내</p>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              먼저 설렘을 확인한 뒤, 원할 때만 단 한 번
            </h2>
            <p className="text-sm text-zinc-400">
              복잡한 하트 충전이나 정기 구독 없이, 2화부터 이어가고 싶을 때
              시즌 1 올인원 패스 하나면 충분합니다.
            </p>
          </div>

          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
            {/* FREE */}
            <MagicCard className="p-7 sm:p-8">
              <div className="flex h-full flex-col justify-between gap-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400">
                      첫 만남 체험
                    </span>
                    <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300">
                      로그인 불필요
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-white">
                      블라인드 1화
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-semibold tracking-tight text-white">
                        0원
                      </span>
                      <span className="text-xs text-zinc-500">
                        세 사람 전원 체험
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-3 border-t border-white/[0.08] pt-5 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                    {[
                      "윤서준 · 백시우 · 강태오 3명 전원 1화 소개팅 (각 6턴)",
                      "초반 2턴 실시간 속마음 미리보기",
                      "로그인 후 첫 매칭 상대 한 명 무료 공개",
                      "9:16 속마음 결과 카드 저장",
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/play"
                  className="ny-secondary w-full !py-3 !text-sm font-medium"
                >
                  블라인드 소개팅 시작하기
                </Link>
              </div>
            </MagicCard>

            {/* SEASON 1 PASS */}
            <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-zinc-950/90 p-7 shadow-[0_24px_70px_-20px_rgba(156,64,255,0.38)] sm:p-8">
              <BorderBeam
                size={220}
                duration={10}
                colorFrom="#ffaa40"
                colorTo="#fe8fb5"
              />
              <ShineBorder
                borderWidth={1}
                duration={14}
                shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]}
              />

              <div className="relative z-10 flex h-full flex-col justify-between gap-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#fe8fb5]">
                      시즌 1 전체 해금
                    </span>
                    <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                      시즌 패스 오픈 예정
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-semibold text-white">
                      시즌 1 올인원 패스
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2.5">
                      <span className="text-4xl font-semibold tracking-tight text-white">
                        3,900원
                      </span>
                      <span className="text-xs text-zinc-400">
                        1회 단건 결제
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-3 border-t border-white/[0.1] pt-5 text-xs leading-relaxed text-zinc-200 sm:text-sm">
                    {[
                      "선택한 상대 2·3화 대면 데이트 + 6종 엔딩 & 그날 밤 첫 톡",
                      "전 회차·전 턴 실시간 속마음 무제한 해금",
                      "미선택 2명 올루트 + 밤 11시 라이벌 환승 분기",
                      "둘만의 4챕터 로맨스 웹소설 (남주인공 1인칭 외전 포함 · HTML 소장)",
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#fe8fb5]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <Link href="/play" className="block w-full">
                    <ShimmerButton
                      type="button"
                      className="w-full !py-3.5 !text-sm !font-semibold"
                    >
                      무료 1화 먼저 체험하기
                    </ShimmerButton>
                  </Link>
                  <WaitlistLink source="landing" />
                  <p className="text-center text-[11px] leading-relaxed text-zinc-500">
                    아직 결제는 열리지 않았어요. 채널 추가로 결제되지 않아요.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. FAQ */}
        <section
          id="faq"
          className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="mb-8 space-y-2 text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              자주 묻는 질문
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-950/75 backdrop-blur-md"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-white transition hover:bg-white/[0.02]"
                  >
                    <span>{item.q}</span>
                    <span className="shrink-0 font-mono text-xs text-zinc-400">
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/[0.06] px-5 py-4 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. CLOSING CTA */}
        <section className="mx-auto max-w-4xl px-4 pb-20 pt-6 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/85 px-6 py-12 text-center shadow-2xl sm:px-12">
            <ShineBorder
              borderWidth={1}
              duration={16}
              shineColor={["#9c40ff", "#fe8fb5", "#ffaa40"]}
            />
            <div className="relative z-10 mx-auto max-w-lg space-y-5">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                오늘 가림막 너머에서,
                <br />
                가장 먼저 마음이 기울 사람은 누구일까요?
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400 sm:text-sm">
                지금 블라인드 로비에서 세 사람의 감각 힌트를 확인하고 첫 대화를
                시작해 보세요.
              </p>
              <div className="pt-1">
                <Link href="/play" className="inline-block">
                  <ShimmerButton
                    type="button"
                    className="!px-7 !py-3.5 !text-sm !font-semibold"
                  >
                    블라인드 소개팅 시작하기
                  </ShimmerButton>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Legal Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#09090B]/95">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-10 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-white">다음은 너</p>
              <p className="mt-1 text-xs text-zinc-500">
                블라인드 인터랙티브 소개팅 & 로맨스 웹소설
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-400">
              <Link href="/play" className="transition hover:text-white">
                블라인드 소개팅 시작하기
              </Link>
              <Link href="/terms" className="transition hover:text-white">
                이용약관 및 환불 규정
              </Link>
              <Link href="/privacy" className="transition hover:text-white">
                개인정보처리방침
              </Link>
            </div>
          </div>

          <div className="border-t border-white/[0.06] pt-5 text-[11px] leading-relaxed text-zinc-500">
            <p>
              고객문의: hobuin07@gmail.com · 유료 결제(시즌 1 올인원 패스
              3,900원)는 1회 단건 결제이며, 결제일로부터 7일 이내 유료 콘텐츠를
              열람하지 않으셨다면 전액 환불이 가능합니다.
            </p>
            <p className="mt-1 text-zinc-600">
              사업자등록정보 및 통신판매업신고번호는 정식 PG 결제 오픈 시 본
              영역에 고지됩니다. · © 2026 NEXT IS YOU.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
