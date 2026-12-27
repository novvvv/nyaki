/**
 * 요금제 — 임시. 결제는 아직 없고, 가격 · 구성은 정식으로 열기 전에 바뀐다.
 * 요금제 페이지(/pricing)와 두 소개 화면이 같이 쓴다.
 *
 * 무료로 넉넉하게 열어 두는 것: 단어장 · 복습 · 맥 냐키 앱(맥 안에서 읽고 옮겨서 비용이
 * 없다) · 카드 사진 100장. AI(해설 · 단어 채우기 · 채팅)는 쓸수록 비용이 들어서 AI 티켓으로
 * 센다 — 한 번에 한 장. 누구나 출석 · 오늘 할 일로 받고(무료 1 · Pro 5 · Max 10장),
 * 유료는 결제한 날 기준으로 매달 채운다. 받는 건 보유 상한(30 · 300 · 600장)까지만 쌓인다.
 * 규칙은 서버 api/app/ai/tickets.py. 사진 장수는 서버가 센다(api/app/core/photos.py).
 *
 * 가격은 "월 4,900원"으로 읽히게 per(월)를 price 앞에 붙여 보여 준다.
 */

export interface PlanFeature {
  label: string;
  /** 아직 없는 기능 — "준비 중"으로 표시한다 */
  soon?: boolean;
  /** 자세히 볼 곳 — 요금제 페이지에서 이 줄을 링크로 */
  href?: string;
}

export interface Plan {
  id: "free" | "pro" | "max";
  name: string;
  price: string;
  per?: string;
  /** 가격 아래 작은 한 줄 */
  note: string;
  summary: string;
  /** AI 티켓 — 받는 때와 장수 */
  tickets: string;
  features: PlanFeature[];
  highlight?: boolean;
}

export const FREE_PHOTOS = 100;

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "무료",
    price: "0원",
    note: "평생 무료",
    summary: "처음 시작할 때",
    tickets: "처음 10장, 출석 · 할 일마다 1장",
    features: [
      { label: "단어장, 빈칸 노트" },
      { label: "복습, 통계" },
      { label: `카드 사진 ${FREE_PHOTOS}장` },
      { label: "맥 앱", href: "/mac" },
      { label: "AI 티켓 처음 10장, 출석 · 할 일마다 1장" },
      { label: "캐릭터 바꾸기" },
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "4,900원",
    per: "월",
    note: "연 49,000원 · AI 티켓 월 100장",
    summary: "AI가 필요할 때",
    tickets: "매달 100장, 출석 · 할 일마다 5장",
    features: [
      { label: "무료 기능 전부" },
      { label: "AI 티켓 월 100장" },
      { label: "출석 · 오늘 할 일마다 5장" },
      { label: "티켓 300장까지 모아 두기" },
      { label: "카드 사진 무제한" },
    ],
    highlight: true,
  },
  {
    id: "max",
    name: "Max",
    price: "8,900원",
    per: "월",
    note: "연 89,000원 · AI 티켓 월 200장",
    summary: "AI를 많이 쓸 때",
    tickets: "매달 200장, 출석 · 할 일마다 10장",
    features: [
      { label: "Pro 기능 전부" },
      { label: "AI 티켓 월 200장" },
      { label: "출석 · 오늘 할 일마다 10장" },
      { label: "티켓 600장까지 모아 두기" },
      { label: "새 기능 먼저 쓰기" },
    ],
  },
];
