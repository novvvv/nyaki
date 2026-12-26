// electron-builder afterPack — 묶은 직후, 서명하기 전에 앱 안 이름을 영어로 바꾼다.
//
// 앱 이름(productName)이 한글 '냐키'면 CFBundleName과 도우미 이름("냐키 Helper (GPU).app" …)도
// 한글이 되는데, Electron은 CFBundleName으로 도우미를 찾다가 켜지자마자 죽는다(SIGTRAP, 종료 코드 133).
// 그래서 CFBundleName과 도우미만 "Nyaki"로 바꾸고, 응용 프로그램 · Launchpad에 보이는
// 앱 폴더 이름(냐키.app) · 실행 파일 · CFBundleDisplayName은 한글 그대로 둔다.

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const NAME = "Nyaki";

function setPlist(file, key, value) {
  execFileSync("/usr/bin/plutil", ["-replace", key, "-string", value, file]);
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;
  const { productFilename, sanitizedProductName } = context.packager.appInfo;
  const contents = path.join(context.appOutDir, `${productFilename}.app`, "Contents");
  setPlist(path.join(contents, "Info.plist"), "CFBundleName", NAME);

  // 맥은 파일 이름의 한글을 풀어 쓴 꼴(NFD)로 둘 수 있다 — 견줄 때는 모아 쓴 꼴(NFC)로.
  const prefix = `${sanitizedProductName} Helper`.normalize("NFC");
  const frameworks = path.join(contents, "Frameworks");
  let renamed = 0;
  for (const entry of fs.readdirSync(frameworks)) {
    const name = entry.normalize("NFC");
    if (!name.startsWith(prefix) || !name.endsWith(".app")) continue;
    const oldBase = entry.slice(0, -".app".length);
    const newBase = NAME + name.slice(prefix.length - " Helper".length, -".app".length);
    const helper = path.join(frameworks, entry, "Contents");
    fs.renameSync(path.join(helper, "MacOS", oldBase), path.join(helper, "MacOS", newBase));
    for (const key of ["CFBundleExecutable", "CFBundleName", "CFBundleDisplayName"]) {
      setPlist(path.join(helper, "Info.plist"), key, newBase);
    }
    fs.renameSync(path.join(frameworks, entry), path.join(frameworks, `${newBase}.app`));
    renamed += 1;
  }
  // 도우미를 못 찾았으면 묶는 방식이 바뀐 것 — 켜지자마자 죽는 앱을 만들지 않게 멈춘다.
  if (renamed === 0) throw new Error(`after-pack: "${prefix}…" 도우미를 찾지 못했어요.`);
};
