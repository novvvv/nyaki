/**
 * 요금제 — 임시. 결제는 아직 없고, 가격 · 구성은 정식으로 열기 전에 바뀐다.
 * 요금제 페이지(/pricing)와 두 소개 화면이 같이 쓴다.
 *
 * 무료로 넉넉하게 열어 두는 것: 단어장 · 복습 · 맥 냐키 앱(맥 안에서 읽고 옮겨서 비용이
 * 없다) · 카드 사진 100장. Pro부터는 AI(해설 · 단어 채우기) — 쓸수록 비용이 드는 것.
 * 사진 장수는 서버가 센다(api/app/core/photos.py).
 */

export interface PlanFeature {
  label: string;
  /** 한 줄 덧붙임 — 횟수 · 내용 */
  note?: string;
  /** 아직 없는 기능 — "준비 중"으로 표시한다 */
  soon?: boolean;
}

export interface Plan {
  id: "free" | "pro" | "pro-plus";
  name: string;
  price: string;
  per?: string;
  summary: string;
  features: PlanFeature[];
  highlight?: boolean;
}

export const FREE_PHOTOS = 100;

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "무료",
    price: "₩0",
    summary: "단어장부터 맥 냐키까지, 기본은 모두 무료예요.",
    features: [
      { label: "단어장 · 빈칸 노트", note: "만드는 개수 제한 없이" },
      { label: "간격 반복 복습과 통계" },
      { label: `카드에 사진 넣기 ${FREE_PHOTOS}장` },
      { label: "맥 냐키 앱", note: "화면 글자 읽기 · 번역 · 단어장에 추가" },
      { label: "AI 해설 맛보기", note: "출석하면 하루 1회", soon: true },
      { label: "상점에서 냐키 옷 바꾸기" },
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "₩3,900",
    per: "/ 월",
    summary: "모르는 문장은 냐키가 풀어 주고, 카드 칸도 채워 줘요.",
    features: [
      { label: "무료의 모든 기능" },
      { label: "AI 해설 월 300회", note: "읽는 법 · 뜻 · 문법", soon: true },
      {
        label: "AI 단어 채우기",
        note: "단어만 넣으면 읽기 · 뜻 · 예문까지",
        soon: true,
      },
      { label: "카드에 사진 넣기 무제한" },
      { label: "맥 냐키와 채팅", soon: true },
    ],
    highlight: true,
  },
  {
    id: "pro-plus",
    name: "Pro+",
    price: "₩6,900",
    per: "/ 월",
    summary: "AI를 넉넉하게 쓰고 싶은 사람에게.",
    features: [
      { label: "Pro의 모든 기능" },
      { label: "AI 해설 월 1,000회", soon: true },
      { label: "새 기능 먼저 써 보기" },
    ],
  },
];
