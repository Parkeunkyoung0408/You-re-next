"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { track } from "@/lib/analytics";

export default function WaitlistLink({ source, characterId, episode, intent,
  label = "이메일로 오픈 소식 받기",
}: {
  source: "landing" | "episode2_paywall";
  characterId?: string;
  episode?: number;
  intent?: "couple_space";
  label?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const params = { source, character_id: characterId, episode, intent: intent ?? "season_pass" };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setStatus("saving");
    setError("");
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent, source, characterId, episode, intent: intent ?? "season_pass" }),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json();
      if (!response.ok || result.subscribed !== true) throw new Error(result.error || "신청을 저장하지 못했어요.");
      setStatus("done");
      setEmail("");
      track("waitlist_signup", params);
    } catch (e) {
      setStatus("idle");
      setError(e instanceof Error && e.name !== "TimeoutError" && e.name !== "TypeError" ? e.message : "연결을 확인하고 다시 신청해 주세요.");
    } finally { submitting.current = false; }
  }
  const buttonClass = "block w-full rounded-xl bg-pink-300 px-4 py-3 text-center text-sm font-semibold text-zinc-950 transition hover:bg-pink-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-200 disabled:opacity-50";
  if (status === "done") return <div role="status" className="rounded-xl border border-pink-300/25 bg-pink-300/10 p-4 text-sm text-pink-100">알림 신청이 완료됐어요. 오픈하면 이메일로 알려 드릴게요.<p className="mt-2 text-xs text-zinc-400">같은 이메일로 이미 신청했다면 기존 신청이 유지돼요.</p></div>;
  return <div className="space-y-3">
    {!open ? <button type="button" className={buttonClass} aria-expanded={false} onClick={() => { setOpen(true); track("waitlist_click", params); }}>{label}</button> :
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor={`${id}-email`} className="block text-left text-xs text-zinc-300">오픈 소식을 받을 이메일</label>
        <input id={`${id}-email`} type="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} disabled={status === "saving"} placeholder="you@example.com" className="w-full rounded-xl border border-white/20 bg-zinc-950 px-4 py-3 text-sm text-white placeholder:text-zinc-500" />
        <p id={`${id}-notice`} className="text-left text-xs leading-relaxed text-zinc-400">이메일과 신청 정보는 선택한 기능의 오픈 알림 발송에 사용하며, 발송 완료 또는 신청 후 180일 중 먼저 도래하는 시점에 삭제해요. 동의하지 않아도 무료 체험은 이용할 수 있어요.</p>
        <label className="flex items-start gap-2 text-left text-xs leading-relaxed text-zinc-300">
          <input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} disabled={status === "saving"} aria-describedby={`${id}-notice`} className="mt-0.5 shrink-0 accent-pink-300" />
          <span>오픈 알림을 위한 개인정보 수집·이용에 동의해요. <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">자세히 보기 (새 창)</a></span>
        </label>
        {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
        <button type="submit" disabled={status === "saving"} className={buttonClass}>{status === "saving" ? "신청 저장 중…" : "이메일 알림 신청하기"}</button>
        <p className="text-left text-xs text-zinc-500">신청 취소·삭제: <a href="mailto:hobuin07@gmail.com" className="underline">hobuin07@gmail.com</a></p>
      </form>}
    <p className="text-center text-xs text-zinc-400">로그인 없이 신청할 수 있어요. 알림 신청은 선택이에요.</p>
  </div>;
}
