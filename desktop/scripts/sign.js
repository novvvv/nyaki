// electron-builder mac.sign — 앱 서명. 이 맥 키체인에 "Nyaki Local" 서명 인증서가 있으면 그걸로,
// 없으면 지금처럼 이 맥에서만 쓰는 서명(ad-hoc, "-")으로 한다.
//
// ad-hoc 서명은 앱을 다시 만들 때마다 지문이 바뀌어서, 맥이 새 냐키를 다른 앱으로 보고 화면 녹화
// 허락이 풀린다(목록에는 켜져 있어도 옛 냐키 몫이다). 같은 인증서로 서명하면 맥이 인증서로 냐키를
// 알아봐서 다시 만들어도 허락이 남는다. electron-builder는 애플이 발급한 인증서만 찾으므로
// 이 스크립트가 직접 osx-sign을 부른다. 인증서는 이 맥에서 만든 자체 서명이라 다른 맥에는 없다.

const { execFileSync } = require("node:child_process");

const LOCAL_IDENTITY = "Nyaki Local";

function hasLocalIdentity() {
  try {
    // -v 없이 — 자체 서명 인증서는 "신뢰하지 않음"이라 -v(유효한 것만) 목록에는 나오지 않는다.
    const out = execFileSync("/usr/bin/security", ["find-identity", "-p", "codesigning"], { encoding: "utf8" });
    return out.includes(`"${LOCAL_IDENTITY}"`);
  } catch {
    return false;
  }
}

exports.default = async function sign(opts) {
  const { signAsync } = require("@electron/osx-sign");
  const local = hasLocalIdentity();
  console.log(`  • 냐키 서명: ${local ? LOCAL_IDENTITY : "ad-hoc (이 맥 전용)"}`);
  await signAsync({
    ...opts,
    identity: local ? LOCAL_IDENTITY : "-",
    // 키체인 확인을 건너뛰고 이름 그대로 codesign에 넘긴다(신뢰하지 않음 인증서도 서명은 된다).
    identityValidation: false,
    // 애플 시간 도장 서버는 애플 인증서 서명만 받는다.
    timestamp: "none",
  });
};
