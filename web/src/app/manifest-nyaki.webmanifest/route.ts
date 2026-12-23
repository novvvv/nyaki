import { appManifest } from "@/lib/skin-icons";

/**
 * 냐키 스킨으로 설치할 때의 앱 정보 — 아이콘만 분홍 냐키다. 냐키 스킨을 고르면
 * SkinIcons가 <link rel="manifest">를 이 주소로 그린다. 바뀌지 않는 내용이라 빌드 때 만든다.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(appManifest("nyaki")), {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
