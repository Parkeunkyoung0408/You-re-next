import Link from "next/link";
import { redirect } from "next/navigation";
import { waitlistConfig } from "@/lib/waitlistServer";

export const dynamic = "force-dynamic";

/** Compatibility for saved links; new buttons go straight through the redirect route. */
export default function WaitlistPage() {
  const { channelUrl } = waitlistConfig();
  if (channelUrl) redirect(channelUrl);
  return <main className="flex min-h-screen items-center justify-center bg-[#09090B] px-4 py-12 text-zinc-100">
    <section className="w-full max-w-md space-y-5 rounded-3xl border border-white/15 bg-[#0D0D12] p-7">
      <h1 className="text-2xl font-semibold">오픈 알림 채널을 준비 중이에요</h1>
      <p className="text-sm leading-relaxed text-zinc-300">채널 추가는 선택이며, 무료 체험은 바로 이용할 수 있어요. 채널이 준비되면 별도 신청 없이 카카오톡에서 오픈 소식을 받아보실 수 있어요.</p>
      <Link href="/play" className="block rounded-xl bg-pink-300 px-4 py-3 text-center text-sm font-semibold text-zinc-950">무료 1화 체험하기</Link>
      <Link href="/#pricing" className="block text-center text-sm text-zinc-400">홈으로 돌아가기</Link>
    </section>
  </main>;
}
