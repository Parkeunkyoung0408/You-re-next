import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "개인정보처리방침 — 다음은 너 (Next Is You)",
  description: "다음은 너 서비스 개인정보 수집·이용 및 보관 정책",
};

export default function PrivacyPage() {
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
            href="/terms"
            className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            이용약관 보기
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
        <div className="space-y-2 border-b border-white/[0.08] pb-6">
          <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500">
            PRIVACY POLICY
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            개인정보처리방침
          </h1>
          <p className="text-xs text-zinc-500">시행일: 2026년 12월 1일</p>
        </div>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            1. 수집하는 개인정보 항목
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-400">
            <li>
              <strong className="text-zinc-200">무료 체험(1화)</strong>: 별도
              회원가입 없이 브라우저 저장소(localStorage)에 진행 기록이
              저장됩니다.
            </li>
            <li>
              <strong className="text-zinc-200">유료 결제 및 로그인 시</strong>:
              소셜 로그인 식별자(이메일·닉네임), 결제 승인 기록(주문번호·결제
              금액·결제 상태 — 카드번호 등 민감 결제 정보는 PG사에서 직접
              처리하며 당사 서버에 저장하지 않습니다).
            </li>
            <li>
              <strong className="text-zinc-200">서비스 이용 기록</strong>: AI
              응답 생성을 위한 대화 텍스트, 에피소드 기억 요약, 웹소설·삽화
              저장 데이터.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            2. 개인정보의 이용 목적 및 보관 기간
          </h2>
          <p className="text-zinc-400">
            수집된 정보는 이용자 식별, 시즌 패스 권한 부여, 회차 간 기억 연결 및
            웹소설·삽화 보관, 결제 취소·환불 처리 및 부정 이용 방지를 위해서만
            사용됩니다. 회원 탈퇴 시 지체 없이 파기하되, 전자상거래법에 따른
            대금결제 및 재화 공급 기록은 5년간 보관합니다.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            3. 외부 처리 위탁 안내
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-400">
            <li>AI 대화·소설·삽화 생성: Google Gemini API</li>
            <li>인증·데이터베이스·이미지 보관: Supabase</li>
            <li>결제 대행(PG): 토스페이먼츠 / 포트원</li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            4. 개인정보 보호책임자 및 문의처
          </h2>
          <p className="text-zinc-400">
            개인정보 열람·정정·삭제 요청 및 문의는 support@nextisyou.kr로
            연락해 주시면 신속히 답변드리겠습니다.
          </p>
        </section>
      </main>
    </div>
  );
}
