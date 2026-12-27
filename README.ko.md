# Nyaki (냐키)

[日本語](README.md) · **한국어**

> 미니멀 단어장.

외국어 공부를 좋아해서 여러 단어 앱을 써 보다가 제 전용 단어장을 만들기로 했습니다.

단어 등록부터 복습까지 제가 매일 쓰는 것을 전제로 만들고 있는 진행 중인 프로젝트입니다.

---

## 화면

### Web — 책상에서

<img src="docs/screenshots/web-review.png" alt="웹 복습 세션" width="100%" />

<sub>복습 세션. 채점은 "모름 / 외움" 두 선택지뿐이다. 단어장 편집·전체 통계·단어 다운로드도 웹에서 한다.</sub>

---

## Tech Stack & Skills

### Web (Frontend)
- **Stack:** Next.js 16, React 19, TypeScript, Tailwind 4
- **Skills:**
  - 로컬 저장소 의존 없이 서버(Hub) 데이터를 원본으로 직접 통신하는 웹 뷰어/편집기 구현

### Desktop (macOS, 프로토타입)
- **Stack:** Electron, Swift (Apple Vision · Translation)
- **Skills:**
  - 화면에서 고른 영역을 Apple Vision으로 기기 안에서 OCR하고, Apple 번역으로 한국어로 옮기는 흐름(인터넷 · 외부 전송 없음)
  - macOS 15에서는 번역 세션을 SwiftUI 화면에서만 받을 수 있어서, 보이지 않는 창 안에서 번역하는 작은 Swift 도우미를 만들어 Electron에서 호출
  - 항상 위에 떠 있는 투명 창에서 냐키 · 말풍선 위에서만 클릭을 받고, 나머지는 뒤 창으로 통과시키는 처리

### Backend
- **Stack:** FastAPI, Python, PostgreSQL, SQLAlchemy 2, Alembic
- **Skills:**
  - `(id, user_id)` 복합 PK를 활용한 데이터 격리 및 Firebase Auth 연동 토큰 검증

### 인프라 & 배포 (DevOps)
- **Stack:** AWS Lightsail, Docker Compose, Caddy, GitHub Actions
- **Skills:**
  - GitHub Actions를 활용한 rsync 자동 배포 파이프라인 구축
  - 코드 푸시 시 API 컨테이너만 독립적으로 재빌드되도록 최적화

---

## 아키텍처

### 웹 — 배포 · 운영

<img src="docs/diagrams/web-architecture.ko.svg" alt="웹 아키텍처" width="100%" />

<sub>웹 화면은 Cloudflare Workers가 내려주고, 데이터는 브라우저가 Lightsail의 API를 직접 부른다. 카드 사진은 서명 URL로 R2와 직접 주고받는다.
웹 배포는 로컬에서 수동으로 하고, API 배포는 GitHub Actions가 테스트를 통과시킨 뒤 자동으로 한다.</sub>

---

## 주요 기능

- **단어장 관리:** 단어 CRUD, 태그, 북마크, 이미지 첨부, 예문/발음/메모 지원
- **간격 반복 학습 (SM-2):** 알고리즘 기반 복습 일정 최적화
- **게이미피케이션:** KST 자정 기준으로 갱신되는 출석 체크
- **웹 전용 기능:** 단어 팩 다운로드 및 PC 환경에 최적화된 단어장 편집 기능
- **데스크탑 (macOS, 프로토타입):** 화면 글자를 드래그해 읽고(OCR) 한국어 번역을 말풍선으로 보여 주기, 파파고 · DeepL · 구글 번역으로 이어 보기
- **OCR 단어 저장:** 계획 중

---

## 구조

```
nyaki/
├── web/     Next.js 웹
├── desktop/ Electron 데스크탑 (macOS, 프로토타입)
├── api/     서버 (FastAPI + Postgres)
└── docs/    아키텍처 · 할 일 · 기획
```

## 실행

```bash
# 서버 — 자세한 환경 변수는 api/README.md
cd api && docker compose up --build     # http://localhost:8000/docs

# 웹
cd web && npm install && npm run dev    # http://localhost:3000

# 데스크탑 (macOS) — 자세한 내용은 desktop/README.md
cd desktop && npm install && npm start
```

## 테스트

```bash
cd api && pytest      # SRS · 게이미피케이션 · 콘텐츠
```

## 문서

| 문서 | 내용 |
|---|---|
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 배포 · 서버 설정 · 테스트 · 로그 |
| [api/README.md](api/README.md) | 로컬 실행 · 환경 변수 · 배포 절차 |
| [desktop/README.md](desktop/README.md) | 데스크탑 실행 · 권한 · 번역 언어 받기 · 구조 |
