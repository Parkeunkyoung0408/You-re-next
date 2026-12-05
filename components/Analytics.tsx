"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { GA_MEASUREMENT_ID, initializeAnalytics } from "@/lib/analytics";

export default function Analytics() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { setEnabled(initializeAnalytics()); }, []);
  return enabled ? <Script id="next-you-ga" src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} /> : null;
}
