# 운영

> 배포 · 서버 설정 · 테스트 · 로그 · 문제 해결.

---

## 1. 한눈에

| | 웹 | API |
|---|---|---|
| 주소 | `nyaki.kr` | `api.nyangki.com` |
| 어디 | Cloudflare Workers (`nyaki-web`) | AWS Lightsail (Ubuntu, Static IP) · Docker Compose |
| 배포 | 로컬에서 `npm run deploy` (수동) | `main`에 `api/**` 푸시 → GitHub Actions (자동) |
| HTTPS | Cloudflare가 처리 | Caddy가 Let's Encrypt 인증서를 자동 발급 · 갱신 |
| 설정 | `web/.env.local` (`NEXT_PUBLIC_*`, 빌드 때 박힘) | 서버 `/opt/nyaki/api/.env` |

---

## 2. 웹 배포

```bash
cd web
npm run deploy     # opennextjs-cloudflare build && opennextjs-cloudflare deploy
```

- 설정은 `web/wrangler.jsonc`. `nyaki.kr`을 custom domain으로 쓰고, Cloudflare가 DNS 레코드와 인증서를 만든다.
  `www.nyaki.kr`은 Cloudflare 리다이렉트 규칙으로 넘긴다.
- **`NEXT_PUBLIC_*`는 빌드할 때 코드에 박힌다.** 로컬에서 배포하면 `.env.local` 값이 그대로 들어가니,
  배포 전에 운영 값인지 확인한다.

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://api.nyangki.com
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

- 미리보기: `npm run preview` (Workers 런타임으로 로컬 실행).
- Firebase Console → Authentication → Authorized domains에 웹 도메인이 있어야 로그인이 된다.

---

## 3. API 배포

### 3.1 자동 배포 (GitHub Actions)

`.github/workflows/deploy-api.yml`. `main`에 `api/**`(또는 이 워크플로 파일)가 푸시되면 돈다. 수동 실행도 된다(Actions → Deploy API → Run workflow).

```
git push (main, api/**)
   ↓
① 테스트 — api-tests.yml을 불러 Postgres에서 마이그레이션 왕복 + pytest. 실패하면 멈춘다
② rsync api/ → Lightsail:/opt/nyaki/api/   (.env · secrets/ 제외 — 서버 값 유지)
③ SSH → docker compose … up -d --build api   (api 컨테이너만)
④ 컨테이너 안에서 localhost:8000/health를 5초 간격 12번 확인. 안 뜨면 기동 로그 80줄을 찍고 실패
⑤ (선택) API_HEALTH_URL로 외부에서 한 번 더 확인
```

- **api만 다시 띄운다.** db는 데이터 위험 때문에, caddy는 설정이 바뀔 때만 손으로 다시 띄운다.
- 컨테이너는 시작할 때 `alembic upgrade head`가 성공해야만 uvicorn을 띄운다. 스키마가 안 맞는 채로 뜨지 않는다.
- 동시 배포는 `concurrency: deploy-api-production`으로 막는다.
- 재빌드 동안 짧게 끊긴다(무중단 아님).

**GitHub Secrets** (Settings → Secrets and variables → Actions)

| Name | 필수 | 값 |
|---|---|---|
| `AWS_HOST` | ✓ | Static IP 또는 도메인 |
| `AWS_USER` | ✓ | `ubuntu` |
| `AWS_SSH_KEY` | ✓ | 배포용 SSH **private** 키 전체 |
| `API_HEALTH_URL` | | `https://api.nyangki.com/health` |

AWS 콘솔 비밀번호나 Access Key는 쓰지 않는다. CD는 SSH 키 하나로만 서버에 들어간다.

### 3.2 서버 처음 세우기

1. **Lightsail 인스턴스** — Ubuntu 22.04, Static IP 연결, 방화벽 22 · 80 · 443.
2. **DNS** — `api.<도메인>` A 레코드 → Static IP. Caddy가 인증서를 받으려면 먼저 연결돼 있어야 한다.
3. **Docker**
   ```bash
   sudo apt update && sudo apt install -y docker.io docker-compose-v2
   sudo usermod -aG docker $USER   # 다시 로그인
   ```
4. **코드 · 비밀값 올리기**
   ```bash
   ssh ubuntu@<IP> "sudo mkdir -p /opt/nyaki/secrets && sudo chown -R ubuntu:ubuntu /opt/nyaki"
   scp -r api ubuntu@<IP>:/opt/nyaki/
   scp api/secrets/firebase-admin.json ubuntu@<IP>:/opt/nyaki/secrets/
   ```
5. **`.env` 작성** — §4. 권한 600.
6. **실행**
   ```bash
   cd /opt/nyaki/api
   docker compose -f docker-compose.yml -f docker-compose.production.yml up -d --build
   curl https://api.<도메인>/health
   ```
7. **배포용 SSH 키** — 로컬에서 `ssh-keygen -t ed25519 -f ~/.ssh/nyaki_deploy -C nyaki-github-actions`,
   공개키를 서버 `~/.ssh/authorized_keys`에 추가하고, 개인키를 `AWS_SSH_KEY` 시크릿에 넣는다.

**`docker compose down -v` 금지** — 볼륨(Postgres 데이터, Caddy 인증서)까지 지운다.

### 3.3 로컬 실행

```bash
cd api && docker compose up --build     # http://localhost:8000/docs
```

로컬 compose는 API 포트 8000을 열고 `./secrets/firebase-admin.json`을 마운트한다.
운영 compose(`docker-compose.production.yml`)는 8000을 닫고 Caddy를 붙인다.

---

## 4. 서버 설정 (`/opt/nyaki/api/.env`)

```dotenv
POSTGRES_PASSWORD=                 # @ 넣지 말 것
DATABASE_URL=postgresql+psycopg://nyaki:<비밀번호>@db:5432/nyaki
FIREBASE_PROJECT_ID=
FIREBASE_SERVICE_ACCOUNT_PATH=/opt/nyaki/secrets/firebase-admin.json
CORS_ORIGINS=https://nyaki.kr,http://localhost:3000
CADDY_SITE_ADDRESS=api.nyangki.com
ADMIN_UIDS=                        # 콤마. 비면 관리자 API는 항상 403
PREMIUM_UIDS=                      # 콤마. Pro 계정(카드 사진 무제한 · AI 티켓 매달 100장)
MAX_UIDS=                          # 콤마. Max 계정(매달 200장). 비워도 된다
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=nyaki-photos             # 넷 중 하나라도 비면 사진 기능이 모두에게 꺼진다
VAPID_PUBLIC_KEY=                  # 휴대폰 복습 알림. 둘 중 하나라도 비면 알림이 꺼진다(아래)
VAPID_PRIVATE_KEY=
```

- `.env`는 rsync에서 빠지므로 서버에 처음 한 번 손으로 만든다.
- 고친 뒤에는 컨테이너를 다시 띄워야 반영된다(다음 배포 또는 `docker compose … up -d`).
- `CORS_ORIGINS` 기본값은 `http://localhost:3000`이다. 운영에서 빠뜨리면 웹이 조용히 막힌다.

### 휴대폰 복습 알림 (웹 푸시)

휴대폰 냐키(`nyaki.kr/app`) 설정의 '복습 알림'이 쓴다. 서버가 1분마다 차례가 된 기기를 찾아,
복습할 카드가 있으면 알린다(`app/push/reminders.py`).

- 키는 서버에서 한 번 만든다. 비밀 키가 화면에 찍히지 않게 .env로 바로 보낸다.
  ```sh
  cd /opt/nyaki/api
  docker compose -f docker-compose.yml -f docker-compose.production.yml exec -T api python -m app.push.keys >> .env
  ```
  그다음 컨테이너를 다시 띄운다.
- 키를 바꾸면 이미 켠 기기의 알림은 끊긴다. 휴대폰에서 다시 켜야 한다.
- 아이폰은 홈 화면에 설치한 냐키에서만 알림을 받는다(iOS 16.4 이상).

### R2 (카드 사진)

버킷 `nyaki-photos`:

- **Public access** — r2.dev 끔, 커스텀 도메인 없음
- **CORS** — `https://nyaki.kr`, `http://localhost:3000` / `PUT`, `GET` / 헤더 `Content-Type`
- **수명 규칙 `tmp-cleanup`** — 접두사 `tmp/`, 1일 뒤 삭제. **접두사를 비우면 모든 사진이 지워진다**
- **API 토큰** — Object Read & Write, 이 버킷만. IP 제한은 걸 수 없다(브라우저가 서명 주소로 직접 올리고 본다)

---

## 5. 테스트 · CI

### 5.1 돌리는 법

```bash
# 서버 — CI처럼 Postgres로 돌리는 게 정확하다. conftest가 없어 환경변수가 필요하다
cd api && DATABASE_URL=postgresql+psycopg://… FIREBASE_PROJECT_ID=test PYTHONPATH=. pytest
cd api && pytest -m security      # 보안 회귀 테스트만

# 웹
cd web && npm test                # vitest. 타입 검사는 npx tsc --noEmit
```

### 5.2 CI (`.github/workflows/ci.yml`)

푸시 · PR마다 돈다.

| 잡 | 하는 일 |
|---|---|
| api | `api-tests.yml` — Postgres 16 서비스에서 `alembic upgrade head` → `downgrade -1` → `upgrade head` → `pytest` |
| web | `npm ci` → `tsc --noEmit` → eslint → vitest → `next build` |

**마이그레이션을 실제로 돌리는 이유** — 테스트는 `create_all`로 스키마를 만들어 마이그레이션 파일을 한 줄도 타지 않는다.
2026-09-24에 백필 SQL의 콜론이 바인드 파라미터로 해석돼 컨테이너가 못 뜨고 운영이 8분간 내려갔는데, 그때 테스트 69개는
전부 통과했다. 배포도 초록불이었다 — 외부 헬스체크가 시크릿이 없으면 건너뛰도록 돼 있었다. 그래서 지금은 CI에서 마이그레이션을
돌리고, 배포에서는 컨테이너 안에서 직접 `/health`를 확인한다.

### 5.3 무엇을 어디서 보나

| 검증 대상 | 서버 | 웹 |
|---|---|---|
| SM-2 계산 · 학습 단계 | `tests/vocab/srs/` | `lib/review.test.ts` (순서만) |
| 채점 API · 멱등성 · 하루 한도 | `tests/vocab/review/` | `lib/api-client.test.ts` |
| 부분 수정이 복습 기록을 지우지 않음 | `tests/vocab/library/test_partial_update.py` | — |
| 단어장 · 폴더 · 묶음 담기 · 길이 한도 | `tests/vocab/library/` | `app/word-books/**/page.test.tsx` |
| 카드 · 빈칸 노트 | `tests/vocab/cards/` | `lib/cloze*.test.ts`, `components/cloze-rich-editor.test.tsx` |
| 카드 사진 | `tests/vocab/photos/` | `components/word-photo-field.test.tsx` |
| 게이미피케이션 · 출석 | `tests/gamification/` | — |
| 통계 · 암기율 곡선 | `tests/stats/` | `lib/stats.test.ts`, `components/charts/*.test.tsx` |
| 열린 리디렉션 차단 | — | `lib/safe-next.test.ts` |

**원칙**

- **계산을 먼저 덮는다.** 암기율 · 복습 간격처럼 틀려도 화면에 그럴듯한 숫자가 뜨는 것들이다.
- **경계를 검증한다.** 서버는 snake_case, 웹은 camelCase다. 필드 하나를 매핑에서 빠뜨리면 조용히 0이나 null이 흐른다 —
  실제로 `srs_interval_days`가 빠져 암기율이 전부 0으로 나온 적이 있다.
- **순수 로직은 화면에서 떼어낸다.** `web/src/lib/review.ts` · `safe-next.ts`가 그래서 분리돼 있다.

---

## 6. 로그

| 어디 | 무엇이 남나 | 보는 법 |
|---|---|---|
| API | uvicorn 접근 로그(stdout). 앱이 직접 남기는 로그는 사진 삭제 실패뿐 | `docker compose logs -f api` |
| Caddy | 접근 로그 없음(`log` 지시어를 안 씀). 인증서 발급 등 Caddy 자체 로그만 | `docker compose logs caddy` |
| 배포 | 기동에 실패하면 api 로그 80줄을 Actions 로그에 찍는다 | GitHub Actions |
| 웹 (Workers) | `wrangler.jsonc`에 로그 설정 없음 | `npx wrangler tail` (실시간만) |

에러 추적 서비스와 로그 보관은 없다 — §8.

---

## 7. 문제 해결

| 증상 | 확인 |
|---|---|
| HTTPS 안 됨 | DNS A 레코드, 443 방화벽, `CADDY_SITE_ADDRESS` |
| 401 | Firebase 서비스 계정 JSON 경로, `FIREBASE_PROJECT_ID` |
| 웹에서 CORS 오류 | `CORS_ORIGINS`에 웹 origin이 정확히 있는지 |
| DB 연결 실패 | `POSTGRES_PASSWORD`와 `DATABASE_URL`의 비밀번호가 같은지 |
| 배포 후 컨테이너가 안 뜸 | Actions 로그의 기동 로그 80줄 — 보통 마이그레이션 실패 |
| Actions SSH 실패 | 시크릿에 키 전체를 넣었는지, 서버 `authorized_keys`, 방화벽 22 |
| 사진 기능이 안 보임 | `PREMIUM_UIDS` · `MAX_UIDS`에 uid가 있는지, `R2_*` 넷이 다 찼는지 |
| 복습 알림을 켤 수 없음 | `VAPID_*` 둘이 다 찼는지(`GET /v1/push/key`가 `enabled: true`인지) |
| 웹에 옛 API 주소가 박힘 | 배포한 기기의 `web/.env.local` — `NEXT_PUBLIC_*`는 빌드 때 들어간다 |

---

## 8. 운영 할 일

- [ ] **DB 정기 백업** — 지금은 일회성 내보내기 스크립트(`api/scripts/export_backup.py`)뿐이다
- [ ] **요청 횟수 제한(rate limiting)** — API 전체에 없다. 기본 Caddy에는 없어서 FastAPI 쪽(slowapi 등)이 간단하다.
      카드 사진 올리기 주소부터
- [ ] **에러 추적 · 로그 보관** — 서버 오류를 파일로 남기고 오래된 것은 지우기. 로그에 개인정보가 남지 않는지 확인
- [ ] **웹 배포 자동화** — 지금은 로컬 수동 배포라 `.env.local` 값이 그대로 들어간다
- [ ] **CI의 Postgres 버전** — CI는 16, 운영은 17이다. 맞춘다
- [ ] (나중) 이미지 기반 배포(GHCR) · 무중단 배포
