// 냐키 OCR — 이미지 한 장에서 글자를 읽어 JSON으로 내보낸다.
//
//   nyaki-ocr <이미지 경로>
//   → {"text": "줄바꿈으로 이은 전체 글자", "lines": [{"text", "confidence", "x", "y", "width", "height"}]}
//
// Apple Vision(VNRecognizeTextRequest)을 쓴다 — 기기 안에서 돌고, 무료이고, 일본어를 읽는다.
// 좌표는 이미지 기준 0~1, 왼쪽 위가 (0, 0)이다(Vision은 왼쪽 아래가 원점이라 뒤집는다).
// 실패하면 stderr에 이유를 쓰고 0이 아닌 값으로 끝난다.

import AppKit
import Foundation
import Vision

struct Line: Encodable {
    let text: String
    let confidence: Float
    let x: Double
    let y: Double
    let width: Double
    let height: Double

    var centerY: Double { y + height / 2 }
}

struct Output: Encodable {
    let text: String
    let lines: [Line]
}

func fail(_ message: String, code: Int32 = 1) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(code)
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

let arguments = CommandLine.arguments
guard arguments.count >= 2 else { fail("usage: nyaki-ocr <image>", code: 2) }

let url = URL(fileURLWithPath: arguments[1])
guard let image = NSImage(contentsOf: url),
      let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { fail("이미지를 열 수 없어요: \(url.path)") }

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
// 언어는 정하지 않고 Vision이 알아서 고르게 한다. ["ja-JP", "ko-KR"]처럼 정해 주면
// 같은 화면의 한국어를 일본어로 읽어 "단어장"이 "eos"가 됐다. 자동 감지는 일본어 ·
// 한국어 · 영어가 섞인 화면을 모두 맞게 읽었다(2026-12, macOS 15.4).
request.automaticallyDetectsLanguage = true

do {
    try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])
} catch {
    fail("글자를 읽지 못했어요: \(error.localizedDescription)")
}

let lines: [Line] = (request.results ?? []).compactMap { observation in
    guard let best = observation.topCandidates(1).first else { return nil }
    let box = observation.boundingBox
    return Line(
        text: best.string,
        confidence: best.confidence,
        x: box.minX,
        y: 1 - box.maxY,
        width: box.width,
        height: box.height
    )
}

let rows = readingOrder(lines)
let text = rows.map { row in row.map(\.text).joined(separator: " ") }.joined(separator: "\n")

let encoder = JSONEncoder()
encoder.outputFormatting = [.withoutEscapingSlashes]
do {
    let data = try encoder.encode(Output(text: text, lines: rows.flatMap { $0 }))
    FileHandle.standardOutput.write(data)
} catch {
    fail("결과를 쓰지 못했어요: \(error.localizedDescription)")
}
