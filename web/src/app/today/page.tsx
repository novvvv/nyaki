"use client";

import { TodayView } from "@/components/today-view";
import { useToday } from "@/lib/use-today";

/** 오늘 화면에 보여 줄 단어장 수 — 2열 두 줄. */
const BOOK_LIMIT = 4;

/**
 * 앱의 첫 화면(manifest start_url). 웹에서 주소로 들어와도 똑같이 보인다.
 * 데이터는 브라우저 메인과 같이 쓴다(lib/use-today.ts).
 */
export default function TodayPage() {
  return <TodayView {...useToday(BOOK_LIMIT)} />;
}
