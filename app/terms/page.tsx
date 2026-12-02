import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "이용약관 및 환불 규정 — 다음은 너 (Next Is You)",
  description: "다음은 너 서비스 이용약관 및 디지털 콘텐츠 결제·환불 정책",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-200">
      <header className="border-b border-white/[0.08] bg-[#09090B]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="text-sm font-semibold tracking-tight text-white hover:text-zinc-300"
          >
            다음은 너 · 홈으로
          </Link>
          <Link
            href="/play"
            className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            1화 무료 시작
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
        <div className="space-y-2 border-b border-white/[0.08] pb-6">
          <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500">
            TERMS OF SERVICE & REFUND POLICY
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            이용약관 및 유료 콘텐츠 환불 규정
          </h1>
          <p className="text-xs text-zinc-500">시행일: 2026년 12월 1일</p>
        </div>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            제1조 (서비스의 내용)
          </h2>
          <p>
            「다음은 너 (Next Is You)」(이하 &ldquo;서비스&rdquo;)는 AI 캐릭터와
            블라인드 소개팅 대화(1화 무료) 및 대면 데이트·실시간 속마음·로맨스
            웹소설·AI 장면 삽화(유료 패스)를 제공하는 인터랙티브 디지털 콘텐츠
            서비스입니다.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            제2조 (유료 상품 및 결제)
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-400">
            <li>
              <strong className="text-zinc-200">무료 제공 범위</strong>: 시즌 1
              출연진 3명의 1화 블라인드 소개팅(각 6턴), 초반 2턴 속마음 맛보기,
              매칭 성공 시 얼굴 공개(Reveal) 및 9:16 결과 카드 저장.
            </li>
            <li>
              <strong className="text-zinc-200">
                시즌 1 올인원 패스 (단건 3,900원 · 얼리버드 / 정가 5,900원)
              </strong>
              : 2·3화 대면 데이트, 전 턴 실시간 속마음 무제한, 미선택 캐릭터
              올루트 및 환승 분기, 둘만의 4챕터 로맨스 웹소설(HTML 소장 포함),
              AI 장면 삽화 생성권 2장을 제공합니다.
            </li>
            <li>
              본 상품은 정기 자동결제(구독)가 아닌 1회 단건 결제 상품입니다.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            제3조 (청약철회 및 환불 규정)
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-400">
            <li>
              이용자는 결제일로부터 <strong className="text-zinc-200">7일 이내</strong>에
              유료 콘텐츠(2·3화 에피소드 입장, 유료 속마음 열람, 웹소설 생성,
              AI 삽화 생성)를 전혀 개시하지 않은 경우 전액 환불을 요청할 수
              있습니다.
            </li>
            <li>
              「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항
              제5호에 따라 디지털 콘텐츠의 제공(열람 또는 AI 생성 호출)이 개시된
              이후에는 청약철회가 제한됩니다.
            </li>
            <li>
              서비스의 중대한 장애로 인해 정상적인 유료 콘텐츠 이용이 불가능한
              경우, 확인 절차를 거쳐 결제 금액을 환불하거나 이용권을 복구해
              드립니다.
            </li>
            <li>
              환불 문의: support@nextisyou.kr (영업일 기준 2~3일 이내 처리)
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            제4조 (AI 생성 콘텐츠 안내 및 이용 제한)
          </h2>
          <p className="text-zinc-400">
            서비스 내 모든 대화·웹소설·삽화는 생성형 AI를 통해 실시간 제작되는
            가상의 픽션입니다. 욕설, 성희롱, 혐오 표현, 비정상적 자동화 호출 등
            운영 정책을 위반하는 경우 세션이 조기 종료되거나 서비스 이용이
            제한될 수 있습니다.
          </p>
        </section>

        <div className="border-t border-white/[0.08] pt-6 text-xs text-zinc-500">
          <p>
            고객문의: support@nextisyou.kr · 사업자등록정보 및
            통신판매업신고번호는 정식 PG 결제 오픈 시 본 영역에 고지됩니다.
          </p>
        </div>
      </main>
    </div>
  );
}
