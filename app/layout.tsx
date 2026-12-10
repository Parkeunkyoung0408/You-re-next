import type { Metadata } from "next";
import Analytics from "@/components/Analytics";
import VercelAnalytics from "@/components/VercelAnalytics";
import "./globals.css";

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();

export const metadata: Metadata = {
  title: "다음은 너 (Next Is You) — 블라인드 인터랙티브 소개팅",
  description:
    "얼굴을 가린 채 오직 대화만으로 설렘을 확인하고, 매칭에 성공해야 비로소 상대의 얼굴이 열리는 블라인드 인터랙티브 소개팅 챗봇.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body className="min-h-screen bg-[#09090B] text-zinc-100 antialiased selection:bg-fuchsia-500/25 selection:text-fuchsia-100">
        {children}
        {process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview" && <VercelAnalytics />}
      </body>
      {GA_MEASUREMENT_ID && process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview" && <Analytics />}
    </html>
  );
}
