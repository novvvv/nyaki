"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { fetchFeatures, type Features } from "@/lib/api-client";

const LOCKED: Features = {
  cardPhotos: false,
  photoLimit: 0,
  photosUsed: 0,
  plan: "free",
  aiChat: false,
  aiTickets: { limit: 0, left: 0, monthly: 0, resetsAt: null },
};
/** 계정마다 마지막으로 받은 값 — 다시 열면 이걸 먼저 보여 주고 새로 받는다. */
const last = new Map<string, Features>();

/**
 * 이 계정이 쓸 수 있는 기능. 모르는 동안은 null, 못 받았을 때는 잠긴 것으로 본다.
 * 사진 장수가 바뀌므로 화면이 열릴 때마다 새로 받는다(그사이엔 지난 값).
 * 화면을 여닫는 용도일 뿐이다 — 실제로 막는 건 서버다.
 */
export function useFeatures(): Features | null {
  const { user, getToken } = useAuth();
  const uid = user?.uid;
  const [fetched, setFetched] = useState<{
    uid: string;
    value: Features;
  } | null>(null);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    void getToken()
      .then((token) => (token ? fetchFeatures(token) : LOCKED))
      .catch(() => last.get(uid) ?? LOCKED)
      .then((value) => {
        last.set(uid, value);
        if (!cancelled) setFetched({ uid, value });
      });
    return () => {
      cancelled = true;
    };
  }, [uid, getToken]);

  if (!uid) return LOCKED;
  if (fetched?.uid === uid) return fetched.value;
  return last.get(uid) ?? null;
}
