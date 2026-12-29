# Nyaki Web

nyaki.kr 웹입니다. 같은 Next.js 프로젝트 안에 휴대폰 앱(nyaki.kr/app)도 들어 있습니다.

- PC 웹: 단어장 편집, 테스트, 통계, 단어 팩 다운로드, 마이페이지
- 휴대폰 앱: 홈 화면에 추가해서 쓰는 채팅 화면. 단어장, 복습, 기록, 설정을 시트로 열고 복습 알림은 웹 푸시로 받습니다.

데이터는 브라우저에서 API 서버(`api/`)를 직접 호출합니다. 로그인은 Firebase Auth(Google)입니다.

## 실행

```bash
cd web
cp .env.local.example .env.local   # 아래 값 채우기
npm install
npm run dev                        # http://localhost:3000, 휴대폰 앱은 /app
```

`.env.local`

| 이름 | 내용 |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | API 서버 주소 (로컬은 `http://localhost:8000`) |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` | Firebase 웹 앱 설정 |

`NEXT_PUBLIC_*` 값은 빌드할 때 들어가므로, 바꾸면 다시 빌드해야 합니다.

## 테스트

```bash
npm test
npm run lint
```

## 배포

```bash
npm run deploy   # OpenNext 빌드 후 Cloudflare Workers(nyaki-web)에 배포
```

배포는 로컬에서 직접 합니다. main에 푸시하면 GitHub Actions에서는 타입 검사, lint, 테스트, 빌드만 돌아갑니다.

## 구조

```
web/
├── src/app/          페이지 (App Router)
│   └── app/          휴대폰 앱 (nyaki.kr/app)
├── src/components/   컴포넌트 (nyaki-app-* 는 휴대폰 앱)
├── src/lib/          API 클라이언트, 로그인, 단어장 상태, 복습 설정
└── public/sw.js      서비스 워커 (웹 푸시)
```
