// 냐키 OCR — 이미지 한 장에서 글자를 읽어 JSON으로 내보낸다.
//
//   nyaki-ocr <이미지 경로>
//   → {"text": "줄바꿈으로 이은 전체 글자", "engine": "livetext" | "vision"}
//
// 먼저 Live Text(VisionKit의 ImageAnalyzer — 사진 · 미리보기에서 글자를 고를 때 쓰는 것)로 읽는다.
// 가로쓰기와 세로쓰기를 모두 읽고, 세로쓰기는 오른쪽 줄 · 오른쪽 말풍선부터 읽는다.
// Apple Vision(VNRecognizeTextRequest)만 쓰던 때는 세로쓰기를 한 글자도 못 읽었다 — 일본어로
// 정하거나 그림을 돌려도 마찬가지였다(2026-12, macOS 15.4).
// Live Text를 쓸 수 없거나, 아무것도 못 읽거나, 10초 안에 답하지 않으면 Vision으로 한 번 더 읽는다.
// 둘 다 기기 안에서 돌고 무료다. 실패하면 stderr에 이유를 쓰고 0이 아닌 값으로 끝난다.

import AppKit
import Foundation
import Vision
import VisionKit

struct Output: Encodable {
    let text: String
    let engine: String
}

func fail(_ message: String, code: Int32 = 1) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(code)
}

func emit(_ text: String, engine: String) -> Never {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.withoutEscapingSlashes]
    do {
        FileHandle.standardOutput.write(try encoder.encode(Output(text: text, engine: engine)))
    } catch {
        fail("결과를 쓰지 못했어요: \(error.localizedDescription)")
    }
    exit(0)
}

// ── Live Text ────────────────────────────────────────────────

/// Live Text로 읽는다. 쓸 수 없거나 실패하면 nil.
@MainActor
func readWithLiveText(_ image: CGImage) async -> String? {
    guard ImageAnalyzer.isSupported else { return nil }
    var configuration = ImageAnalyzer.Configuration([.text])
    // 언어 힌트는 영어 하나만 준다. 비워 두면 맥의 첫 언어(한국어)를 먼저 봐서 짧은 일본어 말풍선
    // 「遅刻だ！」를 「뿌치!」로 읽었고, 일본어로 정하면 한국어가 깨졌다("단어장" → "Pog").
    // 영어로 두면 일본어 · 한국어 · 영어를 모두 맞게 읽었다(2026-12, macOS 15.4).
    configuration.locales = ["en-US"]
    do {
        let analysis = try await ImageAnalyzer().analyze(image, orientation: .up, configuration: configuration)
        return analysis.transcript
    } catch {
        return nil
    }
}

// ── Vision (Live Text를 못 쓸 때) ────────────────────────────

struct Line {
    let text: String
    let x: Double
    let y: Double
    let height: Double

    var centerY: Double { y + height / 2 }
}

/// 위에서 아래로 줄을 묶고, 한 줄 안에서는 왼쪽에서 오른쪽으로.
/// 세로 가운데가 앞 줄의 높이 절반 안에 들면 같은 줄로 본다.
func readingOrder(_ lines: [Line]) -> [[Line]] {
    var rows: [[Line]] = []
    for line in lines.sorted(by: { $0.centerY < $1.centerY }) {
        if let first = rows.last?.first,
           abs(line.centerY - first.centerY) < min(line.height, first.height) / 2
        {
            rows[rows.count - 1].append(line)
        } else {
            rows.append([line])
        }
    }
    return rows.map { $0.sorted(by: { $0.x < $1.x }) }
}

func readWithVision(_ image: CGImage) -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    // 언어는 정하지 않고 Vision이 알아서 고르게 한다. ["ja-JP", "ko-KR"]처럼 정해 주면
    // 같은 화면의 한국어를 일본어로 읽어 "단어장"이 "eos"가 됐다. 자동 감지는 일본어 ·
    // 한국어 · 영어가 섞인 화면을 모두 맞게 읽었다(2026-12, macOS 15.4).
    request.automaticallyDetectsLanguage = true

    do {
        try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    } catch {
        fail("글자를 읽지 못했어요: \(error.localizedDescription)")
    }

    // 좌표는 이미지 기준 0~1. Vision은 왼쪽 아래가 원점이라 왼쪽 위 기준으로 뒤집는다.
    let lines: [Line] = (request.results ?? []).compactMap { observation in
        guard let best = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return Line(text: best.string, x: box.minX, y: 1 - box.maxY, height: box.height)
    }
    return readingOrder(lines).map { row in row.map(\.text).joined(separator: " ") }.joined(separator: "\n")
}

// ── 실행 ─────────────────────────────────────────────────────

let arguments = CommandLine.arguments
guard arguments.count >= 2 else { fail("usage: nyaki-ocr <image>", code: 2) }

let url = URL(fileURLWithPath: arguments[1])
guard let image = NSImage(contentsOf: url),
      let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { fail("이미지를 열 수 없어요: \(url.path)") }

// Live Text가 멈추면 앱이 계속 "읽는 중"이 된다 — 10초가 지나면 Vision으로 읽고 끝낸다.
DispatchQueue.main.asyncAfter(deadline: .now() + 10) {
    emit(readWithVision(cgImage), engine: "vision")
}

Task { @MainActor in
    let text = await readWithLiveText(cgImage)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if !text.isEmpty { emit(text, engine: "livetext") }
    emit(readWithVision(cgImage), engine: "vision")
}

dispatchMain()
