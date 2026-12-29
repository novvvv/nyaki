# Nyaki API

냐키 서버(FastAPI + Postgres)입니다. 웹, 휴대폰 앱, 맥 앱이 모두 이 API를 씁니다.

| 폴더 (`app/`) | 내용 |
|---|---|
| `vocab` | 단어장, 단어, 빈칸 노트, SM-2 복습 일정 |
| `ai` | AI 질문, AI로 채우기, 사진으로 단어 넣기, 티켓 |
| `chat` | 맥과 휴대폰이 같이 보는 채팅 기록 |
| `push` | 휴대폰 복습 알림(웹 푸시) |
| `gamification` | 출석, 오늘 할 일 |
| `account` | 계정, 맥 앱 로그인 |
| `content` | 글, 아티스트 콘텐츠(관리자용) |
| `core`, `models` | 설정, 인증, 사진 저장(R2), DB 모델 |

## 로컬 실행

```bash
cd api
# .env를 만들고 아래 환경 변수 채우기
docker compose up --build
```

API health check: `http://localhost:8000/health`  
OpenAPI: `http://localhost:8000/docs`

## 환경 변수 (`.env`)

| 이름 | 내용 |
|---|---|
| `DATABASE_URL`, `POSTGRES_PASSWORD` | Postgres 접속 |
| `FIREBASE_PROJECT_ID` | Firebase ID token 검증 |
| `CORS_ORIGINS` | 웹 주소, 여러 개면 콤마로 구분 |
| `ADMIN_UIDS`, `PREMIUM_UIDS`, `MAX_UIDS` | 관리자, Pro, Max 계정 uid (콤마로 구분) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | 카드 사진 저장소. 하나라도 비어 있으면 사진 기능 꺼짐 |
| `ANTHROPIC_API_KEY` | AI 기능. 비어 있으면 꺼짐 |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | 웹 푸시 알림. 키는 `python -m app.push.keys >> .env`로 생성 |

Anthropic 키, VAPID 비밀 키, R2 비밀 키는 서버 `.env`에만 두고 저장소에 올리지 않습니다.

## 테스트

```bash
cd api
DATABASE_URL=sqlite:// pytest    # CI에서는 Postgres로 실행
```

테스트에서는 AI 모델과 푸시 서비스를 실제로 호출하지 않습니다.

## 인증

모든 `/v1/*` 요청은 Firebase ID token을 요구합니다.

```http
Authorization: Bearer <Firebase ID token>
```

FastAPI 컨테이너에는 Firebase Admin 서비스 계정 JSON을 환경 변수
`GOOGLE_APPLICATION_CREDENTIALS` 경로로 제공해야 합니다.

## Lightsail 배포

1. `api/`를 Lightsail에 배포한다.
2. Firebase Admin 서비스 계정 JSON을 서버 전용 경로에 저장한다.
3. 서버의 `.env`에 다음을 설정한다.

```dotenv
POSTGRES_PASSWORD=...
DATABASE_URL=postgresql+psycopg://nyaki:...@db:5432/nyaki
FIREBASE_PROJECT_ID=...
CORS_ORIGINS=https://<웹-도메인>
FIREBASE_SERVICE_ACCOUNT_PATH=/opt/nyaki/secrets/firebase-admin.json
CADDY_SITE_ADDRESS=api.<도메인>
```

4. DNS에서 `api.<도메인>` A 레코드를 Lightsail 공인 IP로 연결한다.
5. 실행한다.

```bash
docker compose -f docker-compose.yml -f docker-compose.production.yml up -d --build
curl https://api.<도메인>/health
```

Firebase Console에서는 웹 도메인을 Authorized domains에 추가하고, `web/.env.local`의
`NEXT_PUBLIC_API_BASE_URL=https://api.<도메인>` 및 Firebase Web 환경 변수를 설정한다.
