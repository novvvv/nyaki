import { appManifest } from "@/lib/skin-icons";

/**
 * 홈 화면에 설치하는 앱 정보 — 기본(미니멀) 스킨의 아이콘. 냐키 스킨은
 * /manifest-nyaki.webmanifest. 내용은 lib/skin-icons.ts에 한 곳으로 모았다.
 *
 * manifest.ts 규칙을 쓰지 않는다 — 그러면 Next가 <link rel="manifest">를 따로 달아서,
 * 스킨에 따라 링크를 그리는 SkinIcons와 두 개가 된다. 바뀌지 않는 내용이라 빌드 때 만든다.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(appManifest("minimal")), {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
