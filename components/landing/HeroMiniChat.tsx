"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

/**
 * 랜딩 히어로의 미니 블라인드 소개팅.
 * 사용자가 직접 입력하지 않고, "나"와 서준이 가림막 너머로 대화하는 장면이 자동으로 흘러간다.
 * 양쪽 모두 입력 중 표시 → 메시지 → (내 메시지) 읽음 → 서준 답장 → 속마음 해금·설렘 상승. 끝나면 잠시 후 처음부터 반복.
 * 대화 내용은 미리 정해 둔 예시이며 AI를 호출하지 않는다.
 */

type Message =
  | { id: string; from: "him"; action: string; text: string }
  | { id: string; from: "me"; text: string }
  | { id: string; from: "thought"; text: string; delta: string };

/** 각 줄: 앞사람 메시지 뒤 기다리는 시간(ms), 입력 중 표시 시간(ms) */
type Step = { msg: Message; waitMs: number; typingMs: number; affinity?: number };

const START_AFFINITY = 45;

const SCRIPT: Step[] = [
  {
    waitMs: 500,
    typingMs: 1200,
    msg: {
      id: "opening",
      from: "him",
      action: "(가림막 너머로 잔을 내려놓는 소리가 들린다)",
      text: "안녕하세요. 얼굴 못 보고 얘기하는 거라 덜 떨릴 줄 알았는데, 오히려 목소리만 들리니까 더 긴장되네요.",
    },
  },
  {
    waitMs: 1300,
    typingMs: 1300,
    msg: { id: "me-1", from: "me", text: "목소리 톤이 너무 차분해서 오히려 제가 긴장되는데요?" },
  },
  {
    waitMs: 900,
    typingMs: 1500,
    msg: {
      id: "him-1",
      from: "him",
      action: "(컵받침을 만지작거리다 살짝 웃음을 터뜨린다)",
      text: "어, 잠깐만요. 방금 그 말 좀 반칙 아닌가요? 저 사실 안 긴장한 척하느라 엄청 애쓰고 있었는데.",
    },
  },
  {
    waitMs: 700,
    typingMs: 0,
    affinity: 56,
    msg: {
      id: "thought-1",
      from: "thought",
      text: "아 큰일났다, 목소리만 듣는데도 귀까지 빨개진 것 같아…",
      delta: "설렘 +11",
    },
  },
  {
    waitMs: 1500,
    typingMs: 1300,
    msg: { id: "me-2", from: "me", text: "건축 디자이너라면서요. 여기 조명은 몇 점이에요?" },
  },
  {
    waitMs: 900,
    typingMs: 1600,
    msg: {
      id: "him-2",
      from: "him",
      action: "(잠깐 말이 끊기더니 목소리가 한 톤 낮아진다)",
      text: "음… 조명은 70점이요. 근데 지금 테이블 너머 목소리는, 점수를 못 매기겠네요.",
    },
  },
  {
    waitMs: 700,
    typingMs: 0,
    affinity: 70,
    msg: {
      id: "thought-2",
      from: "thought",
      text: "첫 만남부터 이러면 내가 어떻게 버텨요.",
      delta: "설렘 +14",
    },
  },
];

/** 대화가 끝난 뒤 다시 처음부터 시작하기까지 */
const LOOP_PAUSE_MS = 4500;

function TypingBubble({ side }: { side: "him" | "me" }) {
  const mine = side === "me";
  return (
    <div className={`ny-bubble-enter flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
      {!mine && (
        <span className="pl-1 text-[10px] font-medium text-zinc-300 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">
          서준
        </span>
      )}
      <div
        className={
          mine
            ? "rounded-2xl rounded-tr-sm bg-white/90 px-4 py-3"
            : "rounded-2xl rounded-tl-sm border border-white/[0.1] bg-black/60 px-4 py-3"
        }
      >
        <span
          className="ny-typing-dots"
          aria-label={mine ? "내가 입력 중" : "윤서준이 입력 중"}
        >
          <span />
          <span />
          <span />
        </span>
      </div>
    </div>
  );
}

export default function HeroMiniChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState<"him" | "me" | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [affinity, setAffinity] = useState(START_AFFINITY);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const clearTimers = () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };

    // 동작 줄이기 설정: 애니메이션 없이 대화 전체를 바로 보여준다
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMessages(SCRIPT.map((s) => s.msg));
      setReadIds(SCRIPT.filter((s) => s.msg.from === "me").map((s) => s.msg.id));
      setAffinity(SCRIPT.reduce((a, s) => s.affinity ?? a, START_AFFINITY));
      return;
    }

    const at = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(fn, ms));
    };

    const play = () => {
      clearTimers();
      setMessages([]);
      setReadIds([]);
      setTyping(null);
      setAffinity(START_AFFINITY);

      let t = 0;
      SCRIPT.forEach((step) => {
        t += step.waitMs;
        const side = step.msg.from === "me" ? "me" : "him";
        if (step.typingMs > 0) {
          at(t, () => setTyping(side));
          t += step.typingMs;
        }
        const msg = step.msg;
        at(t, () => {
          setTyping(null);
          setMessages((m) => [...m, msg]);
          if (step.affinity) setAffinity(step.affinity);
        });
        // 내 메시지는 잠시 뒤 서준이 읽음
        if (msg.from === "me") at(t + 600, () => setReadIds((r) => [...r, msg.id]));
      });
      at(t + LOOP_PAUSE_MS, play);
    };

    play();
    return clearTimers;
  }, []);

  return (
    <div className="flex flex-col">
      {/* 채팅 로그: 높이 고정, 새 메시지가 아래에서 올라오고 이전 메시지는 위로 밀려 사라진다 */}
      <div className="relative h-[330px] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_16%)] sm:h-[340px]">
        <div
          className="absolute inset-x-5 bottom-0 flex flex-col justify-end gap-3 pb-4 sm:inset-x-6"
          aria-live="polite"
        >
          {messages.map((msg) => {
            if (msg.from === "him") {
              return (
                <div key={msg.id} className="ny-bubble-enter flex flex-col items-start gap-1">
                  <span className="pl-1 text-[10px] font-medium text-zinc-300 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]">
                    서준
                  </span>
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-white/[0.1] bg-black/60 px-4 py-3 text-xs leading-relaxed text-zinc-100 backdrop-blur-[2px] sm:text-[13px]">
                    <p className="mb-1 text-[11px] italic text-zinc-400">{msg.action}</p>
                    {msg.text}
                  </div>
                </div>
              );
            }
            if (msg.from === "me") {
              return (
                <div key={msg.id} className="ny-bubble-enter flex items-end justify-end gap-1.5">
                  <span
                    className={`pb-0.5 text-[10px] font-medium text-pink-200 transition-opacity duration-300 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)] ${
                      readIds.includes(msg.id) ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    읽음
                  </span>
                  <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-white px-3.5 py-2.5 text-xs font-medium leading-relaxed text-zinc-950">
                    {msg.text}
                  </div>
                </div>
              );
            }
            return (
              <div
                key={msg.id}
                className="ny-bubble-enter flex items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-black/65 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                    속마음 해금
                  </span>
                  <span className="italic text-zinc-100">“{msg.text}”</span>
                </div>
                <span className="shrink-0 rounded-full bg-rose-400/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                  {msg.delta}
                </span>
              </div>
            );
          })}
          {typing && <TypingBubble side={typing} />}
        </div>
      </div>

      {/* 하단: 설렘 게이지 + 직접 대화 시작 */}
      <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.1] bg-black/55 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 motion-reduce:animate-none" />
              가림막 너머 대화 중 · 서준의 설렘
            </span>
            <span className="font-semibold tabular-nums text-pink-200">{affinity}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#fe8fb5] to-[#b07cff] transition-[width] duration-700 ease-out"
              style={{ width: `${affinity}%` }}
            />
          </div>
        </div>
        <Link
          href="/play?character=seojun_01"
          className="ny-primary shrink-0 !px-4 !py-2.5 !text-xs"
        >
          나도 서준과 대화하기
        </Link>
      </div>
    </div>
  );
}
