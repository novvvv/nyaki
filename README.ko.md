# Nyaki (냐키)

[日本語](README.md) · **한국어**

> 미니멀 단어장.

외국어 공부를 좋아해서 여러 단어 앱을 써 보다가 제 전용 단어장을 만들기로 했습니다.

단어 등록부터 복습까지 제가 매일 쓰는 것을 전제로 만들고 있는 진행 중인 프로젝트입니다.

---

## 화면

<p>
  <img src="docs/screenshots/mac-chat.png" alt="맥 채팅 화면" width="64%" />
  <img src="docs/screenshots/mac-review.png" alt="맥 복습 화면" width="32%" />
</p>

<sub>macOS 앱. 왼쪽은 캡처한 글을 읽고 냐키에게 물어본 화면, 오른쪽은 복습 화면.</sub>

---

## 주요 기능

- **단어장 관리:** 폴더별 단어장, 단어 CRUD, 태그, 즐겨찾기, 카드 사진, 예문/발음/메모
- **간격 반복 학습 (SM-2):** 알고리즘 기반 복습 일정, 정해 둔 시간에 복습 알림
- **냐키 AI 채팅:** Claude Haiku로 단어와 문장 질문, 맥과 휴대폰에서 대화 기록 공유
- **화면 글자 읽기 (macOS):** 캡처한 영역을 기기 안에서 OCR, 번역한 뒤 냐키가 설명. 답에서 바로 단어 저장
- **휴대폰 앱:** nyaki.kr/app을 홈 화면에 추가해서 사용, 단어장 사진으로 단어 추가(실험 중)
- **게이미피케이션:** 출석 체크와 오늘 할 일, 보상으로 AI 티켓 지급
- **웹 전용 기능:** 단어 팩 다운로드 및 PC 환경에 최적화된 단어장 편집 기능

---

## Tech Stack & Skills

### Web (Frontend)
- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Firebase Auth, PWA, Web Push
- **Skills:**
  - 로컬 저장소 의존 없이 서버(API) 데이터를 원본으로 직접 통신하는 웹 뷰어/편집기 구현
  - PC 웹과 휴대폰 홈 화면 앱(PWA)을 하나의 Next.js 프로젝트로 제공, 웹 푸시로 복습 알림 수신

### Desktop (macOS)
- **Stack:** Electron, Swift (Apple Vision, Translation)
- **Skills:**
  - 화면에서 고른 영역을 Apple Vision으로 기기 안에서 OCR하고, Apple 번역으로 한국어로 옮기는 흐름(인터넷 · 외부 전송 없음)
  - macOS 15에서는 번역 세션을 SwiftUI 화면에서만 받을 수 있어서, 보이지 않는 창 안에서 번역하는 작은 Swift 도우미를 만들어 Electron에서 호출
  - 항상 위에 떠 있는 투명 창에서 냐키 · 말풍선 위에서만 클릭을 받고, 나머지는 뒤 창으로 통과시키는 처리

### Backend
- **Stack:** FastAPI, Python, PostgreSQL, SQLAlchemy 2, Alembic, Anthropic API, pywebpush
- **Skills:**
  - `(id, user_id)` 복합 PK를 활용한 데이터 격리 및 Firebase Auth 연동 토큰 검증
  - AI 호출마다 티켓을 차감해 사용량과 API 비용 상한 관리

### 인프라 & 배포 (DevOps)
- **Stack:** AWS Lightsail, Docker Compose, Caddy, Cloudflare Workers, Cloudflare R2, GitHub Actions
- **Skills:**
  - GitHub Actions를 활용한 rsync 자동 배포 파이프라인 구축
  - 코드 푸시 시 API 컨테이너만 독립적으로 재빌드되도록 최적화

---

## 아키텍처

<img src="docs/diagrams/web-architecture.ko.svg" alt="웹 아키텍처" width="100%" />

<sub>웹 화면은 Cloudflare Workers가 내려주고, 데이터는 브라우저가 Lightsail의 API를 직접 부른다. 카드 사진은 서명 URL로 R2와 직접 주고받는다.
맥 앱도 같은 API를 쓰고, AI 질문과 복습 알림도 이 서버에서 처리한다.
웹 배포는 로컬에서 수동으로 하고, API 배포는 GitHub Actions가 테스트를 통과시킨 뒤 자동으로 한다.</sub>

---

## 구조

```
nyaki/
├── web/     Next.js 웹 (휴대폰 앱은 src/app/app)
├── desktop/ Electron 맥 앱 (OCR, 번역은 native/의 Swift)
├── api/     서버 (FastAPI + Postgres)
└── docs/    운영 문서, 아키텍처, 기획
```

## 실행

```bash
# 서버 (환경 변수는 api/README.md 참고)
cd api && docker compose up --build     # http://localhost:8000/docs

# 웹
cd web && npm install && npm run dev    # http://localhost:3000

# 데스크탑 (macOS, 자세한 내용은 desktop/README.md)
cd desktop && npm install && npm start
```

## 테스트

```bash
cd api && DATABASE_URL=sqlite:// pytest
cd web && npm test
```

## 문서

| 문서 | 내용 |
|---|---|
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 배포 · 서버 설정 · 테스트 · 로그 |
| [api/README.md](api/README.md) | 로컬 실행 · 환경 변수 · 배포 절차 |
| [web/README.md](web/README.md) | 웹 실행 · 환경 변수 · 배포 |
| [desktop/README.md](desktop/README.md) | 데스크탑 실행 · 권한 · 번역 언어 받기 · 구조 |
