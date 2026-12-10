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
          <p className="text-xs text-zinc-500">시행일: 2026년 12월 7일</p>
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
              카카오 로그인 식별자(회원번호·닉네임·프로필 이미지), 결제 승인 기록(주문번호·결제
              금액·결제 상태 — 카드번호 등 민감 결제 정보는 PG사에서 직접
              처리하며 당사 서버에 저장하지 않습니다).
            </li>
            <li>
              <strong className="text-zinc-200">서비스 이용 기록</strong>: AI
              응답 생성을 위한 대화 텍스트, 에피소드 기억 요약, 웹소설 저장
              데이터.
            </li>
            <li>
              <strong className="text-zinc-200">자동 수집 정보</strong>: 쿠키,
              접속 기기·브라우저 정보, 방문 경로(유입 링크), 서비스 내 이용
              단계(회차 시작·종료, 결제 진행 단계 등). 대화 내용·이름·연락처는
              분석 도구로 전송하지 않습니다.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            2. 개인정보의 이용 목적 및 보관 기간
          </h2>
          <p className="text-zinc-400">
            수집된 정보는 이용자 식별, 시즌 패스 권한 부여, 회차 간 기억 연결 및
            웹소설 보관, 서비스 이용 통계 분석 및 개선, 결제 취소·환불 처리 및 부정 이용 방지를 위해서만
            사용됩니다. 회원 탈퇴 시 지체 없이 파기하되, 전자상거래법에 따른
            대금결제 및 재화 공급 기록은 5년간 보관합니다.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">이메일 오픈 알림 신청 (선택)</h2>
          <p className="text-zinc-400">선택한 기능의 오픈 알림을 보내기 위해 이메일 주소, 신청 대상(시즌 패스 또는 둘만의 공간), 신청 화면·캐릭터·회차, 동의 버전과 신청 시각을 저장합니다. 로그인은 필요하지 않으며, 이메일 주소는 Google Analytics로 전송하지 않습니다.</p>
          <p className="text-zinc-400">알림 발송 완료 또는 신청 후 180일 중 먼저 도래하는 시점에 신청 정보를 삭제합니다. 신청은 선택이며 동의하지 않아도 무료 체험을 이용할 수 있습니다. 신청 취소 및 삭제는 hobuin07@gmail.com으로 요청할 수 있습니다. 신청 정보는 Supabase에 저장하며, 별도의 상시 뉴스레터 구독에는 사용하지 않습니다.</p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            3. 외부 처리 위탁 안내
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-400">
            <li>AI 대화·소설 생성: Google Gemini API</li>
            <li>인증·데이터베이스·이미지 보관: Supabase</li>
            <li>결제 대행: 카카오페이</li>
            <li>이용 통계 분석: Google Analytics (Google LLC)</li>
            <li>방문자·페이지 조회 통계: Vercel Web Analytics (Vercel Inc.)</li>
          </ul>
          <p className="text-zinc-500">
            Gemini API와 Google Analytics는 Google의 해외 서버에서 처리될 수
            있습니다.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            4. 쿠키 및 행태정보의 수집과 거부
          </h2>
          <p className="text-zinc-400">
            서비스는 방문 경로와 이용 단계를 통계적으로 분석하기 위해 Google
            Analytics 쿠키를 사용합니다. 수집된 정보는 개인을 식별하지 않는
            통계 형태로만 활용합니다. 브라우저 설정에서 쿠키 저장을 거부하거나,
            Google 애널리틱스 차단 브라우저 부가기능
            (tools.google.com/dlpage/gaoptout)을 설치해 수집을 거부할 수
            있습니다.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-semibold text-white">
            5. 개인정보 보호책임자 및 문의처
          </h2>
          <p className="text-zinc-400">
            개인정보 열람·정정·삭제 요청 및 문의는 hobuin07@gmail.com으로
            연락해 주시면 신속히 답변드리겠습니다.
          </p>
        </section>
      </main>
    </div>
  );
}
