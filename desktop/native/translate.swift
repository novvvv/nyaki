// 냐키 번역 — 표준 입력으로 받은 글자를 Apple 번역(Translation 프레임워크)으로 옮긴다.
// 맥 안에서만 돈다(인터넷 · 비용 없음). 언어 데이터는 시스템 설정 → 일반 → 언어 및 지역 →
// 번역 언어에서 미리 받아 둬야 한다 — 없으면 받으라고만 알리고 끝낸다(받기 창은 띄우지 않는다).
//
// 쓰는 법:  echo "今日は" | nyaki-translate ko
// 출력(JSON): {"status": "...", "source": "ja", "text": "번역", "message": "..."}
//   status — ok · same-language(이미 그 언어) · unknown-language · needs-download ·
//            unsupported · empty · error · timeout
//
// macOS 15에서는 번역 세션을 SwiftUI 화면(.translationTask)에서만 받을 수 있다.
// 그래서 보이지 않는 1×1 창을 하나 띄워 그 안에서 번역한다. (macOS 26부터는 화면 없이도 된다.)

import AppKit
import NaturalLanguage
import SwiftUI
import Translation

struct Output: Encodable {
  let status: String
  var source: String? = nil
  var text: String? = nil
  var message: String? = nil
}

func emit(_ output: Output) -> Never {
  let data = (try? JSONEncoder().encode(output)) ?? Data(#"{"status":"error"}"#.utf8)
  FileHandle.standardOutput.write(data)
  exit(0)
}

/** 이만큼 지나도 끝나지 않으면 그만둔다(받기 창이 숨은 창에 떠서 멈추는 일 등). */
let timeoutSeconds = 20.0

let target = Locale.Language(identifier: CommandLine.arguments.dropFirst().first ?? "ko")
let input = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
  .trimmingCharacters(in: .whitespacesAndNewlines)
if input.isEmpty { emit(Output(status: "empty")) }

/// 원문 언어 — 히라가나 · 가타카나가 있으면 일본어. 아니면 NaturalLanguage가 고르되,
/// 한자만 있는 짧은 글(天気予報)이 중국어로 잡히지 않게 일본어 쪽에 조금 더 기댄다.
func detectSource(_ text: String) -> String? {
  let hasKana = text.unicodeScalars.contains { (0x3040...0x30FF).contains($0.value) }
  if hasKana { return "ja" }
  let recognizer = NLLanguageRecognizer()
  recognizer.languageHints = [.japanese: 0.4, .english: 0.25, .korean: 0.2, .simplifiedChinese: 0.15]
  recognizer.processString(text)
  return recognizer.dominantLanguage?.rawValue
}

guard let sourceCode = detectSource(input) else { emit(Output(status: "unknown-language")) }
let source = Locale.Language(identifier: sourceCode)
if source.languageCode == target.languageCode {
  emit(Output(status: "same-language", source: sourceCode))
}

/// 번역 세션을 받는 보이지 않는 화면.
struct TranslateHost: View {
  let configuration: TranslationSession.Configuration
  let text: String
  let sourceCode: String
  var body: some View {
    Color.clear
      .frame(width: 1, height: 1)
      .translationTask(configuration) { session in
        do {
          let response = try await session.translate(text)
          emit(Output(status: "ok", source: sourceCode, text: response.targetText))
        } catch {
          emit(Output(status: "error", source: sourceCode, message: String(describing: error)))
        }
      }
  }
}

let app = NSApplication.shared
// Dock · 메뉴 막대에 나타나지 않게.
app.setActivationPolicy(.prohibited)
var hostWindow: NSWindow?

Task { @MainActor in
  switch await LanguageAvailability().status(from: source, to: target) {
  case .installed:
    break
  case .supported:
    emit(Output(status: "needs-download", source: sourceCode))
  case .unsupported:
    emit(Output(status: "unsupported", source: sourceCode))
  @unknown default:
    emit(Output(status: "unsupported", source: sourceCode))
  }
  let window = NSWindow(
    contentRect: NSRect(x: -20000, y: -20000, width: 1, height: 1),
    styleMask: [.borderless], backing: .buffered, defer: false)
  window.alphaValue = 0
  window.ignoresMouseEvents = true
  window.contentView = NSHostingView(
    rootView: TranslateHost(
      configuration: .init(source: source, target: target), text: input, sourceCode: sourceCode))
  window.orderFrontRegardless()
  hostWindow = window
}

DispatchQueue.main.asyncAfter(deadline: .now() + timeoutSeconds) {
  emit(Output(status: "timeout", source: sourceCode))
}
app.run()
