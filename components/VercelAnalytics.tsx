"use client";

import { Analytics, type BeforeSend } from "@vercel/analytics/next";
import { isAnalyticsExcluded } from "@/lib/analytics";

const beforeSend: BeforeSend = (event) => {
  if (isAnalyticsExcluded()) return null;
  const url = new URL(event.url);
  if (url.pathname === "/auth/callback") return null;
  // Keep campaign attribution, but never send auth tokens or arbitrary query data.
  const allowed = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]);
  for (const key of Array.from(url.searchParams.keys())) {
    if (!allowed.has(key)) url.searchParams.delete(key);
  }
  url.hash = "";
  return { ...event, url: url.toString() };
};

export default function VercelAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
