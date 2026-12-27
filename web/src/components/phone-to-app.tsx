"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { usePhoneScreen } from "@/lib/app-mode";

/**
 * 휴대폰에서는 냐키 채팅(/app)이 첫 화면이다 — 대시보드 · 오늘 화면으로 들어오면 /app으로 보낸다.
 * 같은 내용은 /app의 기록 시트에 있다. 넓은 화면 웹은 그대로 둔다.
 */
export function PhoneToApp() {
  const phone = usePhoneScreen();
  const router = useRouter();
  useEffect(() => {
    if (phone) router.replace("/app");
  }, [phone, router]);
  return null;
}
