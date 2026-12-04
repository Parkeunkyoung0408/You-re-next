"use client";
import { useEffect } from "react";

export default function AttributionCapture() {
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const utm: Record<string, string> = {};
      for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
        const value = params.get(key);
        if (value && /^[a-zA-Z0-9_.-]{1,120}$/.test(value)) utm[key] = value;
      }
      if (Object.keys(utm).length) sessionStorage.setItem("ny-waitlist-utm-v1", JSON.stringify(utm));
    } catch { /* Attribution is optional. */ }
  }, []);
  return null;
}
