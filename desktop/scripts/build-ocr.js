// native의 Swift 도우미를 native/bin에 컴파일한다.
//   ocr.swift       → nyaki-ocr        (Live Text · Apple Vision으로 글자 읽기 — 없으면 앱이 못 돈다)
//   translate.swift → nyaki-translate  (Apple 번역 — 없으면 번역만 빠진다)
// 바이너리가 소스보다 새것이면 건너뛴다(npm start마다 몇 초씩 기다리지 않게).
// Xcode(또는 Command Line Tools)의 swiftc가 있어야 한다.

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

/** [소스, 바이너리 이름, 꼭 있어야 하는지] */
const HELPERS = [
  ["ocr.swift", "nyaki-ocr", true],
  ["translate.swift", "nyaki-translate", false],
];

function mtime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

let failed = false;

for (const [sourceName, binaryName, required] of HELPERS) {
  const source = path.join(root, "native", sourceName);
  const binary = path.join(root, "native", "bin", binaryName);

  if (mtime(binary) > mtime(source)) {
    console.log(`${binaryName}: 최신이라 건너뜀`);
    continue;
  }

  fs.mkdirSync(path.dirname(binary), { recursive: true });
  console.log(`${binaryName}: 컴파일 중…`);
  try {
    execFileSync("swiftc", ["-O", source, "-o", binary], { stdio: "inherit" });
    console.log(`${binaryName}: 완료`);
  } catch {
    if (required) {
      console.error(
        `${binaryName}: 컴파일 실패 — Xcode 또는 \`xcode-select --install\`로 Command Line Tools를 설치해 주세요.`,
      );
      failed = true;
    } else {
      // 번역(Translation)은 macOS 15 SDK가 있어야 한다. 없으면 글자 읽기만 한다.
      console.warn(`${binaryName}: 컴파일 실패 — 번역 없이 글자 읽기만 해요.`);
    }
  }
}

if (failed) process.exit(1);
