"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { GhostButton, PageHeader, PrimaryButton } from "@/components/ui";
import { createDesktopLoginCode } from "@/lib/api-client";
import {
  desktopCallbackUrl,
  parseDesktopLoginRequest,
  type DesktopLoginRequest,
} from "@/lib/desktop-login";

const MAIN = "mx-auto w-full max-w-6xl px-8 py-14 lg:px-12";
const TITLE = "맥 냐키 앱 로그인";

/**
 * 맥 냐키 앱 로그인 — 앱의 메뉴 막대에서 "로그인"을 누르면 이 화면이 브라우저로 열린다.
 *
 * Google은 앱 안의 창에서 하는 로그인을 막는다. 그래서 여기(평소 쓰는 브라우저)에서
 * 로그인한 계정을 앱으로 넘긴다. 로그인 전이면 AuthGate가 로그인부터 시키고 이 주소로
 * 돌아온다. "냐키 앱에서 계속하기"를 눌러야만 넘긴다 — 주소만 열어서는 아무 일도 없다.
 *
 * 누르면 서버에서 일회용 code를 받아 브라우저를 앱(127.0.0.1)으로 보낸다. 앱은 자기만
 * 아는 verifier와 code를 서버에 내고 로그인한다. lib/desktop-login.ts · api account/desktop_login.py
 */
function DesktopLoginScreen() {
  const searchParams = useSearchParams();
  const request = parseDesktopLoginRequest(searchParams);

  if (!request) {
    return (
      <main className={MAIN}>
        <PageHeader
          title={TITLE}
          description="로그인 요청이 올바르지 않아요. 맥 냐키 앱의 메뉴에서 다시 로그인을 눌러 주세요."
        />
      </main>
    );
  }
  return <Confirm request={request} />;
}

function Confirm({ request }: { request: DesktopLoginRequest }) {
  const { user, getToken } = useAuth();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  async function handleContinue() {
    if (sending) return;
    setSending(true);
    setError(undefined);
    try {
      const token = await getToken();
      if (!token) throw new Error("로그인이 필요합니다.");
      const code = await createDesktopLoginCode(token, request.challenge);
      // 브라우저가 앱의 주소로 넘어가고, 앱이 결과 화면을 보여 준다.
      window.location.assign(desktopCallbackUrl(request, { code }));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "앱으로 넘기지 못했어요.",
      );
      setSending(false);
    }
  }

  function handleCancel() {
    // 앱이 기다리지 않게 취소했다고 알린다.
    window.location.assign(desktopCallbackUrl(request, { error: "cancelled" }));
  }

  return (
    <main className={MAIN}>
      <PageHeader
        title={TITLE}
        description="이 계정으로 맥 냐키 앱에 로그인할까요?"
      />

      <div className="max-w-xl space-y-6">
        <p className="text-sm text-ink">
          {user?.displayName ? `${user.displayName} · ` : ""}
          {user?.email ?? "—"}
        </p>

        <div className="space-y-3 border-t border-taupe/25 pt-6">
          {error ? <p className="text-xs text-red-700">{error}</p> : null}
          <div className="flex flex-wrap items-center gap-1.5">
            <PrimaryButton onClick={() => void handleContinue()} disabled={sending}>
              {sending ? "앱으로 보내는 중…" : "냐키 앱에서 계속하기"}
            </PrimaryButton>
            <GhostButton onClick={handleCancel} disabled={sending}>
              취소
            </GhostButton>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function DesktopLoginPage() {
  // useSearchParams는 정적 프리렌더 중에 값을 알 수 없어 Suspense가 필요하다.
  return (
    <Suspense fallback={<main className={MAIN} />}>
      <DesktopLoginScreen />
    </Suspense>
  );
}
