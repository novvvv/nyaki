"use client";

import { PhoneToApp } from "@/components/phone-to-app";
import { TodayView } from "@/components/today-view";
import { useToday } from "@/lib/use-today";

/** 오늘 화면에 보여 줄 단어장 수 — 2열 두 줄. */
const BOOK_LIMIT = 4;

/**
 * 오늘 화면. 2026-12-28까지 앱의 첫 화면이었다 — 지금은 휴대폰 냐키(/app)가 첫 화면이고
 * 여기는 넓은 화면 웹에서 주소로만 들어온다(휴대폰은 /app으로 보낸다).
 * 데이터는 브라우저 메인과 같이 쓴다(lib/use-today.ts).
 */
export default function TodayPage() {
  return (
    <>
      <PhoneToApp />
      <TodayView {...useToday(BOOK_LIMIT)} />
    </>
  );
}
