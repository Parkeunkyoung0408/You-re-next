import Link from "next/link";
import WaitlistLink from "@/components/waitlist/WaitlistLink";

export default function WaitlistPage() {
  return <main className="flex min-h-screen items-center justify-center bg-[#09090B] px-4 py-12 text-zinc-100">
    <section className="w-full max-w-md space-y-5 rounded-3xl border border-white/15 bg-[#0D0D12] p-7">
      <h1 className="text-2xl font-semibold">오픈 소식을 이메일로 받아보세요</h1>
      <p className="text-sm leading-relaxed text-zinc-300">시즌 패스가 열리면 알려 드릴게요. 무료 1화는 지금 바로 체험할 수 있어요.</p>
      <WaitlistLink source="landing" />
      <Link href="/play" className="block text-center text-sm text-pink-200">무료 1화 체험하기</Link>
      <Link href="/#pricing" className="block text-center text-sm text-zinc-400">홈으로 돌아가기</Link>
    </section>
  </main>;
}
