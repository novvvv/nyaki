# 냐키 데스크탑 (프로토타입)

화면 오른쪽 아래에 냐키를 띄워 두고, 냐키를 누르거나 단축키를 누르면 고른 영역의 글자를 읽어 말풍선에 보여 주는 맥 앱이에요. 읽은 글자 아래에 한국어 번역(Apple 번역, 맥 안에서만)을 붙여 줘요.

## 실행

```bash
cd desktop
npm install
npm start      # Swift 도우미(OCR · 번역)를 필요할 때만 컴파일하고 Electron을 켠다
```

필요한 것: macOS 13 이상(번역은 macOS 15 이상), Xcode 또는 Command Line Tools(`swiftc`).

로그인을 쓰려면 `config.example.json`을 `config.local.json`으로 복사하고 `firebaseApiKey`에 웹과 같은 Firebase 웹 API 키(`web/.env.local`의 `NEXT_PUBLIC_FIREBASE_API_KEY`)를 넣어요. `config.local.json`은 git에 올리지 않아요. 키가 없으면 로그인만 꺼지고 나머지는 그대로 돼요.

## 쓰는 법

- **냐키 누르기** → 말풍선 메뉴: 화면 글자 읽기 · 마지막 글자 다시 보기 · 냐키 숨기기(한 번 더 누르면 닫힘)
- **화면 글자 읽기** 또는 **⌘⇧2** → 화면이 어두워지면 읽을 곳을 드래그 → 말풍선에 글자, 이어서 그 아래에 번역 (Esc · 오른쪽 클릭 · "그만두기"로 그만두기)
- **냐키 끌기** → 자리 옮기기
- 말풍선: 원문 복사 · 번역 복사 · 다시 고르기 · 닫기(Esc)
- 번역 아래 오른쪽 **다른 번역기**(파파고 · DeepL · 구글 번역) → 브라우저에서 그 사이트가 원문이 들어간 채로 열림
- 메뉴 막대의 **고양이 아이콘** → 숨기기/보이기, 캐릭터, 오른쪽 아래로 돌려놓기, 웹 냐키 계정으로 로그인 · 로그아웃, 끝내기

## 캐릭터

메뉴 막대 고양이 아이콘 → **캐릭터** → **냐키** 또는 **하얀 고양이**. 고른 캐릭터는 `~/Library/Application Support/nyaki-desktop/settings.json`에 남아서 다음에 켜도 그대로예요.

하얀 고양이는 그림 파일 없이 `renderer/index.html` 안의 SVG와 CSS 애니메이션으로 그려요. 평소에는 숨 쉬기 · 눈 깜빡임 · 꼬리 살랑, 읽는 중에는 꼬리를 빠르게 흔들고, 다 읽으면 ^ω^ 하고 깡충, 못 읽으면 귀를 눕히고 고개와 꼬리를 떨궈요. 맥의 "동작 줄이기"를 켜면 움직이지 않아요.

말풍선 없이 가만히 두면 15초 뒤 다리를 접고 웅크리고, 45초 뒤에는 눈을 감고 잠들어요(z가 피어올라요). 마우스를 올리거나 누르거나, 말풍선이 뜨면 일어서요. 자세가 바뀔 때는 몸 모양이 이어서 변해요(CSS `d` 전환).

## 웹 냐키 계정으로 로그인

메뉴 막대 고양이 아이콘 → **웹 냐키 계정으로 로그인…** → 기본 브라우저에 nyaki.kr이 열려요. 웹에 로그인돼 있으면 **냐키 앱에서 계속하기**만 누르면 돼요(아니면 웹 로그인부터). 브라우저 탭에 "로그인했어요"가 뜨고, 메뉴에 `이메일 로그인됨`이 보여요. 한 번 로그인하면 다시 켜도 그대로예요.

Google은 앱 안의 창(Electron)에서 하는 로그인을 막아서, 로그인은 평소 쓰는 브라우저에서 하고 결과만 앱이 받아요.

1. 앱이 비밀 난수(verifier)와 그 SHA-256(challenge), 임의의 state를 만들고, 이 맥 안에서만 받는 주소(`127.0.0.1:임의 포트/callback`)를 잠깐 열어요.
2. 브라우저로 `nyaki.kr/desktop-login?port&state&challenge`를 열어요.
3. 웹에서 "냐키 앱에서 계속하기"를 누르면 서버가 2분짜리 일회용 code를 주고, 브라우저가 `127.0.0.1/callback?code&state`로 돌아와요.
4. 앱이 state를 확인하고 서버에 code + verifier를 내면(`POST /v1/desktop-login/exchange`) Firebase custom token이 나와요.
5. 그 키로 Firebase에 로그인(REST)하고, 서버가 받아 주는지 한 번 확인한 뒤 refresh token을 저장해요.

- 로그인은 `~/Library/Application Support/nyaki-desktop/session.bin`에 맥 키체인의 키로 암호화해 둬요(refresh token · 이메일 · 이름만). 로그아웃하면 지워요.
- code는 한 번만 쓰고 verifier가 맞아야 해서, 주소창의 code만 가로채서는 로그인할 수 없어요.
- 브라우저 쪽에서 5분 안에 안 끝내면 그만둬요. 기다리는 동안 메뉴의 **로그인 취소**로 그만둘 수도 있어요.

## 화면 녹화 권한

처음에는 시스템 설정 → 개인정보 보호 및 보안 → **화면 및 시스템 오디오 녹화**에서 허용해야 해요. 개발 중에는 `npm start`를 실행한 앱(터미널, Cursor 등)을 허용해요. 허용한 다음에는 앱을 다시 켜야 해요. 권한이 없으면 배경 화면만 찍혀서 냐키가 "화면을 볼 수 없어요"라고 알려 줘요.

## 번역 언어 받기

번역은 Apple 번역(Translation 프레임워크)이 맥 안에서 해요. 처음에는 언어 데이터를 받아야 해요: 시스템 설정 → 일반 → 언어 및 지역 → 맨 아래 **번역 언어…** 에서 **일본어**와 **한국어**를 받아요. 없으면 냐키가 말풍선에서 알려 주고 "번역 언어 받기"로 이 설정을 열어 줘요. 이미 한국어인 글은 번역하지 않아요.

## 구조

| 파일 | 하는 일 |
|---|---|
| `main.js` | 투명 · 항상 위 창, 끌기, 단축키, 메뉴 막대, 읽을 곳 고르기 → 캡처(`screencapture -R`) → OCR → 번역 흐름, 로그인 저장(키체인 암호화) |
| `auth.js` | 웹 냐키 계정으로 로그인 — 브라우저로 넘기고 127.0.0.1로 받기, code 교환, Firebase 로그인 · 토큰 갱신 |
| `config.js` | 설정 — 기본값 위에 `config.local.json`, 그 위에 환경 변수(`NYAKI_WEB_BASE` · `NYAKI_API_BASE` · `NYAKI_FIREBASE_API_KEY`) |
| `preload.js` | 냐키 화면과 main 사이 통로(화면에 열어 주는 함수만) |
| `select-preload.js` | 읽을 곳 고르기 화면과 main 사이 통로 |
| `renderer/index.html` 등 | 냐키 그림 · 하얀 고양이(SVG) · 말풍선 메뉴 · 클릭 통과(투명한 자리는 뒤 창이 클릭을 받는다) |
| `renderer/select.*` | 읽을 곳 고르기 — 모니터마다 어두운 막, 드래그한 곳만 밝게 |
| `native/ocr.swift` | Apple Vision OCR → JSON. `native/bin/nyaki-ocr`로 컴파일된다 |
| `native/translate.swift` | Apple 번역 → JSON. 원문 언어를 알아내 한국어로. `native/bin/nyaki-translate`로 컴파일된다 |
| `assets/nyaki/` | 웹(`web/public/nyaki/default`)의 냐키 표정 네 장 복사본 |
| `assets/tray/` | 메뉴 막대 고양이 아이콘 — `catTemplate@2x.png`(레티나), `catTemplate.png`(1배, 입을 빼고 단순하게), `cat.svg`(원본) |
| `assets/translators/` | 파파고 · DeepL · 구글 번역 아이콘(각 사이트의 공식 아이콘) |

캡처한 이미지는 임시 폴더에 잠깐 두었다가 글자를 읽자마자 지워요. 글자를 읽고 번역하는 과정은 모두 기기 안에서 일어나고, 아무 데도 보내지 않아요. 다른 번역기 아이콘을 누를 때만 그 사이트로 원문이 넘어가요.

## 아직 안 한 것

- 읽는 법 · 단어 뜻까지 알려 주는 AI 번역(Claude API 등 — 냐키 서버를 거치게)
- 단어를 골라 냐키 단어장에 담기(로그인은 됨 — 기존 API에 붙이기)
- 앱 패키징 · 서명 · 공증
- 세로쓰기 · 장식 글꼴 OCR 보완
