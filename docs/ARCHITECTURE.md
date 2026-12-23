# 아키텍처

> 지금 코드 기준의 구조와 설계 결정, 알려진 결함, 남은 일.
> 엔드포인트는 [API.md](API.md), 배포 · 테스트 · 로그는 [OPERATIONS.md](OPERATIONS.md).
> 스키마나 규칙이 바뀌면 **여기에 반영**한다.

---

## 0. 시스템 구성

<img src="diagrams/web-architecture.ko.svg" alt="웹 아키텍처" width="100%" />

| 구성 | 기술 | 하는 일 |
|---|---|---|
| **웹** | Next.js 16 · React 19, Cloudflare Workers(OpenNext) | `nyaki.kr`. 화면은 브라우저가 그린다(CSR). 데이터는 브라우저가 API를 직접 부른다 |
| **Service Worker** | `web/public/sw.js` | 페이지는 네트워크 먼저, 끊기면 마지막 화면. `/_next/static`은 캐시 먼저. API · Firebase 요청은 건드리지 않는다 |
| **API (Hub)** | FastAPI · SQLAlchemy 2 · Alembic | `api.nyangki.com`. Lightsail 한 대에 Docker Compose로 Caddy · API · Postgres 17 |
| **Caddy** | Caddy 2.10 | 80/443을 받아 HTTPS 자동 처리 · 압축 후 API로 넘긴다. API 포트는 밖에 열지 않는다 |
| **R2** | Cloudflare R2 | 카드 사진. 비공개 버킷, 브라우저가 서명 URL로 직접 올리고 본다 — §6 |
| **인증** | Firebase Auth | Google 로그인과 ID 토큰 발급만. 데이터는 전부 Hub에 둔다 — §1 |
| **앱** | Flutter · Drift(SQLite) | 오프라인 우선, outbox → `sync/push` · `sync/pull`. **2026-11-23부터 개발 중단** (CI에서도 뺐다) |

| 클라이언트 | 저장소 | 서버 통신 |
|---|---|---|
| 웹 | 없음 (메모리 + API) | REST 직접 호출. 서버가 원본 |
| 앱 | Drift, 기기당 한 사용자 (`user_id` 컬럼 없음) | outbox → push, cursor 이후 pull |

---

## 1. 인증

**로그인 방법은 Google 하나다.** 비밀번호를 직접 받으면 그 순간 개인정보처리자가 된다 —
처리방침 고지, 보관 · 파기 의무, 유출 시 신고까지 따라온다. 혼자 만드는 서비스에서 떠안을
이유가 없어서 신원 확인을 Firebase에 통째로 위임했다.

- 웹 · 앱이 Firebase SDK로 로그인하고 ID 토큰을 받아 `Authorization: Bearer`로 보낸다.
- 서버는 `firebase-admin`의 `verify_id_token`으로 검증하고 **토큰에서만** `user_id`를 꺼낸다.
  요청 본문에 남의 `user_id`를 넣을 자리가 없어서 IDOR이 생기지 않는다.
- 관리자는 `ADMIN_UIDS`, 유료 기능은 `PREMIUM_UIDS` (콤마 구분). 비어 있으면 **닫히는 쪽**이다
  (관리자 API는 항상 403, 유료 기능은 모두 꺼짐).
- 토큰 폐기 확인(`check_revoked`)은 하지 않는다. 로그아웃한 토큰도 만료(1시간)까지 유효하다.
  켜면 요청마다 Firebase 조회 비용이 붙는다.

---

## 2. 데이터 모델

### 2.1 한눈에

```
폴더 (1) ─< 단어장 (1) ─< 단어      (1) ─< 카드  recognition(단어→뜻) · recall(뜻→단어)
                     └─< 빈칸 노트 (1) ─< 카드  cloze 한 장
카드 ─< 채점 기록(review_logs)
```

| 영역 | 테이블 |
|---|---|
| 단어장 | `folders` · `word_books` · `words` · `cloze_notes` · `cards` · `review_logs` · `pack_imports` |
| 동기화 | `sync_changes` |
| 게이미피케이션 | `user_progress` · `quest_states` · `attendance_logs` |
| 콘텐츠 | `artists` · `posts` · `fish` · `caught_fish` · `favorite_fish` · `guestbook_entries` |

### 2.2 공통 규칙

1. **PK는 `(id, user_id)`.** ID는 클라이언트가 만든다. 오프라인에서 만든 데이터도 서버와 부딪히지 않는다.
2. **삭제는 soft delete**(`is_deleted`). 다른 기기가 "지워졌다"를 받아 가야 하기 때문이다.
3. **`updated_at`은 충돌 해소 키**다 — §3.1.
4. **DB 외래 키(FK)를 걸지 않는다.** 앱의 pull은 한 트랜잭션에서 병합하고 마지막에 cursor를 저장한다.
   FK 위반으로 롤백되면 cursor도 롤백되고, 같은 배치를 영원히 재시도한다. 얻는 것(이미 앱 코드가
   보장하는 무결성)보다 잃는 것(동기화 영구 정지)이 크다. 대신 조회 쪽에서 걸러낸다 — 지운 단어장의
   단어 · 카드는 목록과 복습에 나오지 않는다(`_book_of_sources`).
5. **순서(`sort_order`)는 실수**다. 3번과 4번 사이로 옮기면 3.5를 준다. 옮긴 행 하나만 쓰면 되고,
   정수처럼 아래 행을 전부 다시 써서 동기화에 한꺼번에 밀려 올라가는 일이 없다.
6. **폴더는 한 단계뿐**이고 단어장은 폴더에 안 속해도 된다. 폴더를 지우면 안의 단어장까지 지운다.

### 2.3 노트와 카드

**출제되는 것은 단어가 아니라 카드다.** 안키의 Note/Card 구분을 따랐다.
같은 단어라도 "単語 → 뜻"과 "뜻 → 単語"는 익는 속도가 달라서, SRS 상태(`srs_*`)를 카드에 둔다.
단어장의 `card_kinds`가 어떤 카드를 만들지 정한다(`recognition` 기본, `recall` 추가 가능).

- **카드 id는 `{출처 id}:{kind}`.** 서버 · 웹 · 앱이 같은 값을 계산할 수 있어 조율 없이 합쳐진다.
- **빈칸 노트는 단어의 파생물이 아니다.** 문장에 `{{cN::답}}`(안키 문법)으로 빈칸을 찍어 정의 · 개념을 외운다.
  가리는 일은 서버가 한다 — 웹 · 앱이 각자 파싱하면 렌더가 갈린다.
- **노트 하나가 카드 한 장이다**(2026-09-27). 처음엔 안키처럼 번호마다 카드를 만들었는데, 한 카드의
  앞면이 다른 카드의 답을 보여 줬다. 이제 빈칸을 전부 가리고 한 번에 묻는다(마이그레이션 `0014`).
- **형제 카드도 한 세션에 같이 낸다.** 안키도 기본값은 묻지 않는다.
- `words.srs_*`가 아직 남아 있다. 앱이 단어 단위로 읽기 때문에, 서버가 recognition 카드의 채점 결과를
  단어 행에 복사해 둔다. 앱이 카드로 넘어오면 지운다 — §9.

### 2.4 Hub ERD (Postgres)

```mermaid
erDiagram
  folders ||--o{ word_books : contains
  word_books ||--o{ words : contains
  word_books ||--o{ cloze_notes : contains
  words ||--o{ cards : "recognition · recall"
  cloze_notes ||--|| cards : "cloze"
  cards ||--o{ review_logs : graded
  user_progress ||--o{ quest_states : "user_id"
  user_progress ||--o{ attendance_logs : "user_id"
  folders {
    string id PK
    string user_id PK
    string title
    float sort_order
    datetime updated_at
    bool is_deleted
  }
  word_books {
    string id PK
    string user_id PK
    string folder_id "nullable"
    string title
    string card_kinds "nullable = recognition"
    float sort_order
    datetime updated_at
    bool is_deleted
  }
  words {
    string id PK
    string user_id PK
    string word_book_id
    string term
    text meaning
    string photo_key "R2 키, 서버만 쓴다"
    json tags
    bool is_bookmarked
    datetime updated_at
    bool is_deleted
  }
  cloze_notes {
    string id PK
    string user_id PK
    string word_book_id
    text text "{{cN::답}}"
    bool is_bookmarked
    datetime updated_at
    bool is_deleted
  }
  cards {
    string id PK "{출처 id}:{kind}"
    string user_id PK
    string source_type "word | cloze"
    string word_id "nullable"
    string note_id "nullable"
    string kind
    float srs_ease_factor
    int srs_interval_days
    int srs_repetitions
    int srs_lapses
    datetime srs_due_at
    int srs_learning_step "nullable"
    datetime updated_at
    bool is_deleted
  }
  review_logs {
    string id PK "클라이언트 생성"
    string user_id PK
    string card_id
    string grade
    datetime reviewed_at "기록용"
    datetime created_at "SM-2 계산 기준"
  }
  pack_imports {
    string id PK "클라이언트 생성"
    string user_id PK
    string pack_id
    string word_book_id
    int word_count
  }
  sync_changes {
    int cursor PK
    string user_id
    string entity_type
    string entity_id
  }
  user_progress {
    string user_id PK
    int churu_balance
    int capelin_balance
    int daily_new_limit "nullable"
    int daily_review_limit "nullable"
    string learning_steps "nullable"
    string relearning_steps "nullable"
    int graduating_interval_days "nullable"
  }
  quest_states {
    string user_id PK
    string quest_id PK
    date last_completed_date
  }
  attendance_logs {
    string user_id PK
    date date PK "KST"
    int reward
  }
```

전체 컬럼은 `api/app/models/`. 앱의 Drift 스키마는 `app/lib/data/local/tables.dart`.

---

## 3. 쓰기 규칙과 동기화

### 3.1 충돌 규칙 — 최신 수정 우선

같은 행을 두 곳에서 고치면 `updated_at`이 더 새로운 쪽이 남는다(LWW, `_is_newer`).
들어온 값이 서버 값보다 새롭지 않으면 아무것도 바꾸지 않고 지금 행을 돌려준다.

`updated_at`은 **클라이언트가 찍어 보낸 시각**이다. 그래서 기기 시계가 틀리면 판단도 틀린다 — 결함 E(§3.6).

### 3.2 보낸 필드만 덮어쓰기

```python
for field, value in payload.model_dump(exclude_unset=True).items():
    setattr(entity, field, value)
```

예전에는 `model_dump()`로 모든 필드를 덮어썼다. 그러면 새 필드를 모르는 구버전 클라이언트가 수정할 때
그 필드가 기본값으로 지워졌고, 웹에서 뜻 한 글자만 고쳐도 그 단어의 복습 기록이 통째로 초기화됐다.
지금은 클라이언트가 실제로 보낸 필드만 바꾼다. 웹은 단어를 저장할 때 `srs_*`를 보내지 않는다.
(`api/tests/vocab/library/test_partial_update.py`)

### 3.3 웹 — 동기화를 타지 않는다

웹은 로컬 저장소 없이 서버를 원본으로 REST를 직접 부른다. 복습 채점만 별도 통로(`POST /v1/review/grades`)로
보낸다 — §4.5. `sync/push`는 *완성된 상태*를, `review/grades`는 *일어난 일*을 받는다.

### 3.4 앱 — outbox와 cursor

```
로컬 변경 → Drift 쓰기 + SyncOutbox INSERT
   ↓ (SyncCoordinator: 로그인 변화 시 + 20초 타이머)
push: outbox 100건 → POST /sync/push → 성공하면 그 100건 삭제
pull: GET /sync/pull?cursor=N → 트랜잭션 안에서 병합 → 마지막에 cursor 저장
```

서버는 변경마다 `sync_changes`에 번호(cursor)를 남긴다. pull은 그 로그를 따라가되 내용은 **지금 행**을 읽어 만든다.
그래서 오래된 중복 로그에는 정보가 없고, 정리해도 안전하다(결함 C 수정의 근거).

폴링이 20초인 이유: 개인 단어장이라 실시간이 필요 없고, WebSocket은 모바일 백그라운드 제약 때문에 이중 구현이 된다.
활성 기기 100대 기준 초당 5건 안팎이다.

### 3.5 누적값은 동기화 밖에 둔다

잔액 같은 **누적값은 LWW로 합칠 수 없다.** 오프라인 두 기기가 각자 5츄르씩 벌면 나중에 올라온 쪽이 덮어써서 5가 사라진다.
그래서 `user_progress` · `quest_states` · `attendance_logs`는 outbox에도 `sync_changes`에도 들어가지 않는다.
잔액 계산과 완료 판정은 서버만 하고, 클라이언트는 결과를 받아 적기만 한다 — §5.

### 3.6 알려진 결함

| # | 결함 | 영향 | 웹에 피해 | 상태 |
|---|---|---|---|---|
| **A** | 앱 push 묶음에 서버가 거절하는 항목이 하나 섞이면 그 기기의 변경이 영구히 못 올라간다. 표시 없음 | 데이터 유실 | 없음 | 미해결 (앱) |
| **B** | 단어장을 지우면 서버는 안의 단어도 지우지만 단어별 변경 기록을 남기지 않아 다른 기기의 앱이 모른다. 빈칸 노트는 고쳤다 | 상태 불일치 | 없음 | 단어는 미해결 |
| **C** | `sync_changes`가 계속 쌓이고 `hasMore`가 없어 새 기기 첫 동기화가 갈수록 느려진다 | 체감 성능 | 없음 | 미해결 |
| **D** | 동기화 경로(`_apply_mutation`)가 부모 단어장 존재를 확인하지 않는다. REST `put_word`는 확인한다 | 고아 단어 | 화면엔 안 나옴 | 미해결 |
| **E** | 충돌 판정이 기기 시계를 그대로 믿는다. 빠른 시계는 늘 이기고 느린 시계는 늘 진다 | 수정 무시 | **있음** (기기 2대 이상) | 미해결 — §9.1 |
| **F** | `sync_pull` N+1 — 로그 500줄이면 `session.get()` 최대 500번 | 서버 부하 | 없음 | 미해결 (C를 고치면 함께 사라짐) |
| **G** | pull 결과가 비면 앱이 cursor를 저장하지 않는다. soft delete뿐이라 지금은 발생 불가 | 동기화 정지 | 없음 | 하드 삭제 도입 시 수정 |
| **동시성** | 잠금이 없다. 같은 카드를 거의 동시에 두 번 채점하면 한쪽 결과가 사라지고, 같은 저장이 겹치면 PK 충돌로 500 | 채점 유실 | 있음 (탭 두 개) | 미해결 — §9.1 |

**A 수정 방향** — 실패를 기록하고, 연속 실패면 화면에 배너를 띄우고, 4xx면 묶음을 반으로 나눠 문제 1건을 격리한다.
재시도로 풀리는 오류(5xx · 네트워크)와 아닌 오류(4xx)를 구분하는 게 핵심이다.

**B 수정 방향** — 서버가 영향받은 단어에도 변경 기록을 남기고, 앱도 소속 단어를 함께 soft delete한다.

**C 수정 방향** — 단기: 응답에 `hasMore`를 실어 소진될 때까지 연속 pull (12분 → 수십 초).
중기: cursor 0 요청에 현재 상태 스냅샷을 주거나, `(user_id, entity_type, entity_id)`당 최신 1줄만 남긴다.

**E 수정 방향** — §9.1(웹), §9.2(앱).

---

## 4. 복습 (SRS)

### 4.1 제품 결정

| 항목 | 결정 |
|---|---|
| 알고리즘 | Anki식 **SM-2** |
| 학습자 입력 | **모름 / 외움**만 → 내부 `again` / `good` (Hard/Easy 없음) |
| 웹 조작 | 카드 뒤집기(스페이스 · 엔터) + **좌우 방향키 · 버튼 두 개**. 채점 없이 넘겨 보는 연습 모드도 있다 |
| 앱 조작 | **좌우 스와이프 = 채점 + 다음** (← 모름 / → 외움). 채점 버튼과 넘기기를 한 제스처로 합쳤다 |
| 출제 대상 | `srs_due_at <= now`인 카드, 단어장별 하루 한도 안에서 |
| 계산 위치 | 웹은 **서버**(Python), 앱은 **로컬**(Dart). 앱은 오프라인이 타협 불가라 로컬에서 계산한다 |

### 4.2 SM-2 계산

학습 단계(§4.3)를 끈 상태의 계산이다. 단계를 켜면 새 카드와 틀린 카드가 분 단위 단계를 먼저 거친다.

**Again (모름)**
```
ease   = max(1.3, round2(ease - 0.20))
reps   = 0
lapses = lapses + 1
interval = 0
due_at   = now            # 다음 테스트에 바로 나온다
```

**Good (외움)**
```
if reps == 0:   interval = 1
elif reps == 1: interval = 3
else:           interval = round_half_up(interval * ease)
reps += 1 ; due_at = now + interval일
```
ease는 Good에서 변하지 않는다(Hard/Easy가 없어 올릴 방법이 없다 — 의도된 동작).

**반올림은 round half up 고정** — Dart · Python 표준 `round()`는 banker's rounding이라 안 쓴다.
드문 예외가 아니라 매번 마주친다 — 한 번도 안 틀린 모든 카드가 3번째에 `3 × 2.5 = 7.5`를 계산한다.
ease는 매번 소수 둘째 자리로 저장한다. `due_at`은 UTC 절대시각 `+N일`이다.

**테스트 벡터** — 새 구현체는 이 표와 정확히 일치해야 한다.

| # | 입력 | ease | reps | interval | due |
|---|---|---|---|---|---|
| 1 | Good | 2.5 | 0→1 | 1 | +1일 |
| 2 | Good | 2.5 | 1→2 | 3 | +3일 |
| 3 | Good | 2.5 | 2→3 | `round_half_up(3×2.5)` = 8 | +8일 |
| 4 | Good | 2.5 | 3→4 | `round_half_up(8×2.5)` = 20 | +20일 |
| 5 | Again | 2.5→2.3 | 4→0 | 0 | 즉시 (lapses=1) |
| 6 | Good | 2.3 | 0→1 | 1 | +1일 |
| 7 | Good | 2.3 | 1→2 | 3 | +3일 |
| 8 | Good | 2.3 | 2→3 | `round_half_up(3×2.3)` = 7 | +7일 |

### 4.3 학습 단계

안키의 Learning steps · Relearning steps · Graduating interval을 넣었다.
**기본값은 안키와 같다 — 학습 `1m 10m`, 재학습 `10m`, 졸업 1일.** 설정은 `user_progress`에 둔다.

- `null`(설정한 적 없음)과 `""`(일부러 비움)을 구분한다. 비우면 단계 없이 §4.2 동작(모름 = 즉시, 외움 = 1일)이다.
- 카드가 몇 번째 단계인지는 `cards.srs_learning_step`(null이면 단계 밖).
- **lapses는 복습 카드가 틀렸을 때만 센다**(안키와 같다). 학습 중 실패는 세지 않는다.
- **세션 안에서는 같은 카드를 다시 내지 않는다.** 1분 · 10분 뒤가 지나면 다음 테스트에서 나온다.
  "N / 20"처럼 진행을 보여 주는 화면이라, 세션 안에서 되돌리면 진행이 제자리라 끝이 안 보인다.

> **앱은 단계를 모른다.** `sm2.dart`에 단계 개념이 없어 일 단위로 계산해 올린다.
> 앱을 함께 쓰는 동안에는 단계를 켜지 않는 것이 안전하다.

### 4.4 하루 한도

새 카드 · 복습 카드 한도를 **단어장별로** 적용한다 — 안키의 덱별 한도와 같다.
전역으로 걸면 먼저 만든 단어장이 몫을 다 가져가고, 방금 단어를 담은 단어장은 0개가 된다.
묶음 담기로 300개를 한 번에 넣어도 전부 due가 되지 않게 막는 장치이기도 하다.
화면의 개수(`/review/due/count`)와 실제 출제(`/review/due`)는 같은 함수를 쓴다.

### 4.5 웹 채점 전송

**채점마다 브라우저(localStorage)에 먼저 적고 바로 보낸다. 서버가 받았다고 답한 것만 지운다.**
`web/src/lib/grade-outbox.ts`.

```
세션 시작        →  GET  /v1/review/due
카드 1장 채점    →  localStorage에 적기 → POST /v1/review/grades  1건 → 받으면 지우기
(보내는 중에 채점) →  적어만 두고, 앞 요청이 끝나면 쌓인 것을 한 번에(최대 100건)
```

- **왜 바꿨나** — 전에는 메모리에 쌓았다가 세션이 끝날 때 한 번에 보냈다. 2026-12-21에 80번쯤 채점했는데
  30번만 서버에 갔다. 테스트 도중 사이트 안 링크로 메인에 가면 메모리가 통째로 사라졌고, 탭이 가려질 때
  보내는 예비 전송만 도착했다. 100장이 넘는 세션은 서버 상한(100건)에 걸려 통째로 거절될 수도 있었다.
- **자주 보내는 것만으로는 유실을 못 막는다** — WaniKani는 문항마다 보내는데도 "새로고침하면 진행이
  날아간다"는 신고가 쌓여 있다. 그래서 보내기 전에 적어 두는 것이 핵심이다. 화면을 떠나도, 탭을 닫아도,
  보내다 실패해도 남아 있다가 테스트 화면을 다시 열 때 · 다음 채점 때 · 다시 온라인이 될 때 · 5초/15초/60초
  뒤에 다시 간다. 계정마다 따로 적는다.
- **요청은 한 번에 하나** — 순서가 섞이면 SM-2 결과가 달라진다. 서버 부담은 한 사람이 20초에 한 번쯤이다.
- **400 · 413 · 422(내용이 잘못됨)만 버린다** — 다시 보내도 받지 않을 내용을 붙들고 있으면 뒤의 채점까지
  막힌다. 네트워크 · 로그인(401) · 서버(5xx) 문제는 남겨 두고 다시 보낸다.
- 채점은 버튼으로만 한다. 방향키(← 모름, → 외움)로 넘기던 것은 2026-12-21에 뺐다.
- **중복이 유실보다 위험하다.** good이 두 번 반영되면 간격이 실제보다 훨씬 길어지고, 사용자는 단어가
  한참 안 나오는 이유를 모른다. 그래서 채점마다 클라이언트가 만든 id를 붙이고 `review_logs`의 PK로 쓴다.
  이미 본 id는 `skipped`로 넘긴다. 안키 `revlog.id`와 같은 방식이다.
- **탭이 가려지거나 닫힐 때** 남은 채점을 `fetch(url, { keepalive: true })`로 기다리지 않고 보낸다. 토큰은
  미리 받아 둔 것을 쓴다 — 닫히는 중에는 새로 받을 틈이 없다. `sendBeacon`은 Authorization 헤더를 못 붙여서
  쓸 수 없다. 받았는지 모르니 지우지 않고, 다음에 또 가도 위 id로 걸러진다.
- **SM-2 계산에는 서버 수신 시각을 쓴다.** `reviewed_at`은 기록용이다. 기기 시계를 미래로 돌려 간격을
  늘리는 걸 막는다. 간격이 일 단위라 세션이 몇 분 걸려도 결과는 같다.
- `review_logs`는 통계의 원본이기도 하다 — 날짜별 복습 수, 암기율 곡선(`/stats/mastery-history`)이 여기서 나온다.

---

## 5. 게이미피케이션

| 퀘스트 | 조건 | 보상 | 어디서 |
|---|---|---|---|
| 냐키 쓰다듬기 | 홈 화면 탭 | 츄르 5 | 앱 |
| 단어 1개 추가 | 단어 저장 | 츄르 5 | 앱 |
| 아침 복습 | 06–14시(KST)에 복습 세션 완료 | 열빙어 1 | 앱 |
| 저녁 복습 | 18–24시(KST)에 복습 세션 완료 | 열빙어 1 | 앱 |
| 출석 | 하루 한 번 | 츄르 5 | 웹 |

- **재화 두 종류** — 츄르는 가벼운 참여의 보상, 열빙어는 실제 복습에만 나온다. 탭 한 번과 실제 학습이
  같은 값이면 재화 가치가 행동 난이도와 안 맞는다. 열빙어는 수집형 · 희소 아이템 전용으로 쓴다.
- **서버 권위, 단 확인할 수 있는 것만** — 복습을 실제로 했는지는 서버가 알 수 없어 앱의 완료 신호를 믿는다.
  대신 "지금이 그 시간대인가"(서버 수신 시각, KST)와 "오늘 이미 받았나"(`quest_states`)는 서버가 확인한다.
  신고를 조작해도 하루 상한 때문에 성실한 사용자보다 빨라지지 않는다.
- **하루 경계는 KST 자정**, 서버가 판정한다.
- **출석은 INSERT로 판정한다.** `attendance_logs`의 PK가 `(user_id, date)`라 같은 날 두 번째는 PK 충돌이다.
  세이브포인트 안에서 넣어 충돌이 나도 트랜잭션은 살아 있고, 잔액은 SQL 안에서 더한다(`churu = churu + 5`).
  재전송 · 동시 요청에도 한 번만 준다.
- **결제를 붙일 때** — 뽑기를 켜면 Apple 3.1.1이 확률 공개를 요구하고, 유상 획득이 가능해지면 국내 확률형
  아이템 표시의무 대상이 될 수 있다. 유상 · 무상 재화 분리가 선결이다(환불 · 회계).

---

## 6. 카드 사진 (무료 100장 · 유료 무제한)

단어마다 사진을 붙여 카드 앞 · 뒷면에 보여 주는 기능(2026-11-23 유료로 도입, 2026-12-24 무료 100장으로 열었다). 파일은 R2에, DB에는 키만 둔다.
서버 `api/app/core/photos.py` · `api/app/vocab/photo_routes.py`, 웹 `web/src/lib/photo.ts` · `web/src/components/word-photo-field.tsx`.

### 6.1 흐름

```
웹 ─① POST /v1/words/{id}/photo/upload-url ─▶ 서버: 한도 · 내 단어 · 형식 확인
웹 ◀── 5분짜리 서명 PUT 주소 + 업로드 키(tmp/…) ──
웹 ─② PUT (사진 파일) ─────────────────────▶ R2  tmp/u/{uid}/w/{단어 해시}/{무작위}.webp
웹 ─③ PUT /v1/words/{id}/photo {key} ──────▶ 서버: 키 모양 검사 → 크기 확인 → u/…로 복사 → tmp 삭제
웹 ◀── 단어(photo_url = 하루짜리 서명 GET 주소) ──
```

- 사진 파일은 서버를 거치지 않는다. 브라우저가 긴 변 1000px webp로 줄여서 올린다(보통 100~200KB, 서버 한도 2MB).
- 단어 추가 화면에서는 단어가 생긴 뒤 올린다. 사진만 실패하면 단어는 저장된 채로 알린다.

### 6.2 한도

- 누구나 쓴다(`has_card_photos` — R2 설정이 다 차 있으면). 유료인지는 `has_paid_photos` 하나로 판단한다 —
  지금은 `PREMIUM_UIDS`, 결제를 붙이면 이 함수만 바꾼다.
- **사진이 붙어 있는 카드 수**로 센다(`photo_limit`). 무료 100장, 유료 10,000장 — 유료는 화면에 "무제한"이라 쓰고
  이 한도는 장난(스크립트로 마구 올리기)만 막는다. 한 장 200KB면 10,000장이 2GB, R2로 한 달 몇십 원이다.
  사진이 있는 카드는 바꿔 붙여도 장수가 그대로고, 떼면 자리가 다시 생긴다.
- 하루(최근 24시간)에 붙이는 장수는 모두 300장(`words.photo_attached_at`으로 센다, 바꿔 붙이기 포함) — 넘으면 429.
- 올리기 주소를 줄 때와 붙일 때 두 번 본다(주소를 여러 장 받아 두고 붙이는 경우).
- 화면은 `GET /v1/me/features`(`card_photos` · `photo_limit` · `photos_used`)로 사진 칸과 남은 장수를 그린다. **막는 건 서버다**.
- 사진 빼기는 막지 않는다. 유료가 끝나 한도를 넘은 사람도 자기 사진은 지울 수 있어야 한다.

### 6.3 보안 조치

| 위협 | 조치 |
|---|---|
| 버킷을 직접 열어 보기 · 목록 | 버킷 비공개(r2.dev 끔, 커스텀 도메인 없음). 보기는 서명 주소로만 |
| 남의 사진 주소를 DB에 적기 | 키는 서버만 쓰는 `words.photo_key`. 응답엔 키 대신 `photo_url`만 |
| 남의 · 다른 단어의 키 붙이기, `../` 경로 조작 | 붙일 때 키 **전체**를 정규식으로 검사: `tmp/u/{내 uid}/w/{이 단어 해시}/{32자 hex}.(jpg\|png\|webp)` |
| 서명 주소 조작 | 서명 불일치로 R2가 403. 업로드 서명에 Content-Type이 들어 있어 형식도 못 바꾼다 |
| HTML · SVG로 스크립트 실행 | jpeg · png · webp만 발급. 사진은 R2 도메인에서 열려 `nyaki.kr`과 출처가 다르다 |
| 큰 파일로 비용 늘리기 | 서명 주소는 크기를 못 막아서 `tmp/`로만 올린다. 붙일 때 2MB를 넘으면 지우고 413 |
| 올리고 안 붙인 파일 | `tmp/`에만 남고 R2 수명 규칙이 하루 뒤 지운다 |
| 사진 속 위치 정보(EXIF) | 브라우저가 canvas로 다시 그려 메타데이터가 빠진다 |
| 지운 뒤에도 파일이 남음 | 바꾸기 · 빼기 · 단어 · 단어장 삭제 때 **커밋 뒤에** R2에서 지운다(롤백되면 안 지움). 탈퇴하면 `u/{uid}/`를 통째로 |
| 비밀값 노출 | R2 키는 서버 `.env`에만. 토큰은 이 버킷의 Object Read & Write만 |

**알고 두는 한계** — 보기 주소는 24시간짜리 bearer 링크라 복사해 넘기면 만료 전까지 열린다(사진을 빼면 즉시 죽는다).
서명 주소마다 쿼리가 달라 브라우저 캐시가 잘 안 먹는다(볼 때마다 R2 읽기 1회, 월 1,000만 회 무료).

**점검 기록 (2026-11-23)** — 실제 R2 버킷을 상대로 임시 DB와 가짜 계정 셋(유료 둘 · 무료 하나)으로 40개 항목을 돌려 모두 통과했다.
인증 없는 접근, 서명 조작, 형식 · 경로 조작, 큰 파일, 남의 키 · 단어, 무료 계정, 삭제 · 탈퇴 시 실제 삭제, 재전송을 확인했다.
점검 스크립트는 저장소에 두지 않았다. 다시 돌릴 때는 위 항목을 따른다. 운영 설정은 [OPERATIONS.md](OPERATIONS.md#r2-카드-사진).

---

## 7. 디자인 토큰

**4색 고정 (2026-08-26). 다른 색상 추가 금지.**

| 이름 | HEX | 역할 |
|---|---|---|
| **Off white** | `#FDFCF8` | 카드 · 떠 있는 요소 표면 |
| **Ivory** | `#F3F0E9` | 기본 배경 |
| **Nude** | `#E3DBCC` | 테두리 · 구분선 · 비활성 |
| **Obsidian** | `#101010` | 텍스트 · 필 버튼 · 강조 |

별도 액센트 컬러 없음(강조는 Obsidian 채움) / 순백 · 순흑 풀블리드 금지 / 주요 액션은 Obsidian 채움 + Off white 텍스트 / elevation은 얕게.
구현: 웹 `web/src/app/globals.css`, 앱 `app/lib/core/theme/nyaki_colors.dart`.

---

## 8. 규모

uvicorn 프로세스 1개 · Lightsail vCPU 1 · SQLAlchemy 기본 pool(5+10) · 라우트가 전부 동기 `def`(스레드풀).
동시 요청 상한 15~25, DAU 수백~1천 명대까지는 무리 없을 것으로 추정한다(실측 아님).
늘릴 때는 ① `--workers` · pool · 플랜 → ② pgbouncer · read replica → ③ 샤딩 · 큐 순서다. 실트래픽 없이 미리 도입하지 않는다.

---

## 9. 남은 일

### 9.1 웹 · 서버

- [ ] **결함 E — 웹 경로는 서버 시각으로 찍기.** 웹은 항상 온라인이라 REST 저장의 `updated_at`을 서버가 받은 시각으로 정한다.
      동기화 경로(앱)는 `now + 5분`보다 미래면 서버 시각으로 자른다. 고칠 곳은 주로 `api/app/vocab/routes.py`
- [ ] **채점 잠금** — `apply_review_grades`가 카드를 읽고 계산해 되쓴다. `SELECT … FOR UPDATE`로 잠그고 읽는다
- [ ] **동시 저장 500** — 같은 새 행을 동시에 INSERT하면 PK 충돌로 500. 출석처럼 세이브포인트 + `IntegrityError` 처리
- [ ] **퀘스트 완료 동시 요청** — 둘째 날부터는 `quest_states`를 UPDATE해서 PK가 막아 주지 않고, 잔액도 파이썬에서 더한다.
      동시 요청이면 중복 지급이나 다른 보상(출석)의 증가분이 덮어써질 수 있다. 출석과 같은 방식으로 바꾼다
- [ ] **웹 채점 전송 실패 시 재시도** — 지금은 실패하면 그 세션 채점이 사라지고 사용자에게 알리지도 않는다
- [ ] **웹 첫 로딩이 모든 단어를 받는다** — 단어장마다 `GET …/words`를 부른다(단어장 50개면 요청 51번, 단어 1만 개면 수 MB).
      첫 화면엔 단어장 목록 + 서버 집계만 받고, 단어는 단어장을 열 때 받는다. 묶음 담기 뒤 `refresh`도 바뀐 단어장만.
      단어 수천 개 사용자가 생기거나 대량 입력 기능이 생기면 급해진다
- [ ] **결제를 붙일 때** — 결제 상태로 `has_paid_photos` 바꾸기. 유료가 끝나 100장을 넘은 사람은 새로 못 붙일 뿐 있는 사진은 남는다
- [ ] **`words.srs_*` 제거** — 앱이 카드로 넘어온 뒤 6컬럼과 복사 코드를 지운다
- [ ] 웹 복습이 아침 · 저녁 퀘스트를 완료하지 않는다 — 웹에서도 보상을 줄지 결정

### 9.2 앱 (개발 재개 시)

- [ ] **결함 E — Anki식 시계 검사.** 동기화를 시작할 때 기기 시각과 서버 시각을 비교해 5분 넘게 차이 나면
      동기화를 거절하고 "기기 시계를 맞춰 주세요"를 띄운다. 빠른 시계와 느린 시계를 모두 막는다.
      그 전까지는 서버의 미래 시각 자르기(§9.1)가 빠른 시계만 막는다
- [ ] 동기화 결함 A(묶음 전체 막힘) · B(단어장 삭제 전파) · C(`hasMore`) · D(부모 확인) · F · G — §3.6
- [ ] **카드 구조로 전환** — 세션 화면이 `Word` 중심이라 recognition 카드만 낸다. recall · 빈칸 노트 출제,
      카드 종류 토글, 빈칸 노트 작성, 하루 한도 적용
- [ ] 학습 단계 지원 (`sm2.dart`, Drift `srs_learning_step`)
- [ ] 백그라운드에서 20초 폴링 멈추기 · 포그라운드 복귀 시 즉시 동기화
- [ ] 스토어 출시 준비 — iOS 평문 통신 예외 제거, 실기기 마이그레이션 테스트, Crashlytics, 쓰지 않는 Drive 백업 화면 정리

### 9.3 아이디어

- **복습 캘린더 · 도장** — 날짜별 복습을 달력으로 보여 주고, 재화로 산 도장을 그날 칸에 찍는다.
  일반 도장은 츄르, 희귀 · 시즌 도장은 열빙어 전용으로 두 재화의 쓰임이 갈린다
- **상점 소비처** — 단어장 커버 색, 냐키 액세서리. 힌트권 · 복습 스킵권은 SRS 채점 정직성을 해쳐서 기각
- **FSRS** — Anki는 2023년부터 FSRS를 쓴다. `review_logs`가 이미 쌓이고 있어 유저당 수백 회 이상 모이면 검토

---

## 문서 이력

- 2026-12-15: 문서 12개를 [API.md](API.md) · ARCHITECTURE.md · [OPERATIONS.md](OPERATIONS.md) 셋으로 합쳤다.
  지운 문서(`archive/` 6개, `CARD-PHOTOS.md`, `PERFORMANCE.md`, `api/pack-imports.md`, `api/DEPLOY.md`,
  `.github/CD-PLAN.md`)는 git 기록에 남아 있다. 구글 드라이브 이전 계획(`DRIVE-PLAN.md`)은 접은 계획이라 옮기지 않았다.
