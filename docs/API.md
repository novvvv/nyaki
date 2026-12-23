# API

> 전체 엔드포인트 목록. 필드 형식은 서버의 `/docs`(OpenAPI)가 정확하다.
> 구조와 설계 이유는 [ARCHITECTURE.md](ARCHITECTURE.md), 배포 · 운영은 [OPERATIONS.md](OPERATIONS.md).

## 기본

| | |
|---|---|
| Base URL | `https://api.nyangki.com` (로컬 `http://localhost:8000`) |
| 경로 | `/v1/...` |
| 인증 | `Authorization: Bearer <Firebase ID token>` |
| 형식 | JSON · snake_case · ISO 8601 (UTC) |
| OpenAPI | `/docs` · `/openapi.json` |

## 에러

`{ "detail": "메시지" }`

| 코드 | 의미 |
|---|---|
| 400 | URL과 본문 ID 불일치 · 잘못된 요청 |
| 401 | 토큰 없음 · 무효 |
| 403 | 관리자 전용 · 유료 기능 · 남의 글 |
| 404 | 없음 · 삭제됨 |
| 409 | 이미 있음 |
| 422 | 검증 실패 |
| 429 | 너무 자주 보냄 (방명록) |

## 쓰기 규칙

- ID는 클라이언트가 만든다. 생성·수정 모두 `PUT`.
- `updated_at`이 서버 값보다 새로울 때만 반영된다.
- 보낸 필드만 바뀐다.
- 삭제는 `is_deleted = true`로 표시한다.
- 폴더 삭제 → 안의 단어장까지 삭제. 단어장 삭제 → 안의 단어·카드·빈칸 노트까지 삭제.

---

## 엔드포인트

### 상태 · 계정

| Method | Path | 설명 |
|---|---|---|
| GET | `/health` | 서버 확인 (인증 없음) |
| GET | `/v1/me/features` | 이 계정이 쓸 수 있는 기능 — `{card_photos, photo_limit, photos_used}`. `card_photos` false면 사진 저장소가 꺼진 서버. `photo_limit` null이면 무제한으로 보여 준다(유료) |
| DELETE | `/v1/account` | 회원 탈퇴. 내 데이터 전부를 실제로 지우고 Firebase 계정까지 삭제. 되돌릴 수 없음 |

### 맥 냐키 앱 로그인

Google은 앱 안의 창에서 하는 로그인을 막는다. 그래서 웹(nyaki.kr)에서 로그인한 상태를 맥 앱으로 넘긴다.
앱이 verifier(비밀)를 만들고, 그 SHA-256을 base64url(`=` 없이, 43자)로 쓴 값이 challenge다.

| Method | Path | 설명 |
|---|---|---|
| POST | `/v1/desktop-login/codes` | 웹이 부른다(로그인 필요). `{challenge}` → 201 `{code, expires_in}`. 2분 · 한 번만 쓰는 code. 새로 받으면 예전 code는 사라진다 |
| POST | `/v1/desktop-login/exchange` | 앱이 부른다(**인증 없음**). `{code, verifier}` → `{custom_token}`(Firebase custom token). code가 없거나 · 썼거나 · 2분이 지났거나 · verifier가 틀리면 400이고, 그때도 code는 사라진다 |

서버는 code를 저장하지 않고 SHA-256만 둔다(`desktop_login_codes`). 회원 탈퇴 시 함께 지운다.
custom token을 만들려면 서버에 서비스 계정(`GOOGLE_APPLICATION_CREDENTIALS`)이 있어야 한다.

### 맥 냐키 앱 채팅 기록

맥 앱은 읽은 것을 모두 맥에만 두고, 사용자가 채팅에서 "저장"을 눌러 고른 줄만 여기에 올린다 — 읽은 글자 · 번역과(고르면) 화면 사진.
사진 흐름은 카드 사진과 같다(R2 `tmp/`에 올리고 저장할 때 키를 보내면 서버가 크기를 재고 옮긴다). 유료가 아니어도 쓴다.

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/desktop/reads?limit=` | 최근 것부터(기본 100, 최대 200). `{items: [{id, created_at, text, translation, source_lang, photo_url, photo_removed}], photo_limit}`. `photo_limit` 0이면 사진 저장소가 꺼진 서버 |
| POST | `/v1/desktop/reads/upload-url` | `{content_type, size}` → `{upload_url, key, content_type}` (5분). 저장소가 꺼졌으면 503 — 앱은 글자만 올린다 |
| PUT | `/v1/desktop/reads/{id}` | `{text, translation?, source_lang?, photo_key?}`. id는 앱이 정한다(`^[A-Za-z0-9_-]{8,80}$`). 같은 id면 덮어쓴다 — 번역이 늦게 오면 다시 보낸다. 사진은 아직 없는 줄에 한 번만 붙는다. 남의 · 모양이 다른 · 안 올라온 키는 400, 큰 사진은 413 |
| DELETE | `/v1/desktop/reads/{id}` | 한 줄 지우기(사진 파일도) → 204 |
| DELETE | `/v1/desktop/reads` | 전부 지우기 → 204 |

남기는 양 — 사람마다 최근 200줄. 사진은 무료 최근 10장 · 프리미엄(`PREMIUM_UIDS`) 최근 100장이고, 넘친 오래된 사진은
지우고 그 줄에 `photo_removed: true`를 단다(글자는 남는다). 저장할 때마다 정리한다. 회원 탈퇴 시 함께 지운다.

### 폴더

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/folders` | 목록 |
| PUT | `/v1/folders/{folder_id}` | 생성 · 수정 |
| DELETE | `/v1/folders/{folder_id}` | 삭제 |

### 단어장

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/word-books` | 목록 |
| PUT | `/v1/word-books/{word_book_id}` | 생성 · 수정 |
| DELETE | `/v1/word-books/{word_book_id}` | 삭제 |
| GET | `/v1/word-books/summaries` | 단어장별 항목 수 · 카드 수 · 암기율(OK 비율) · 암기 단계별 카드 수(`stages`, 6칸) |

### 단어

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/word-books/{word_book_id}/words` | 목록 |
| PUT | `/v1/word-books/{word_book_id}/words/{word_id}` | 생성 · 수정 |
| DELETE | `/v1/word-books/{word_book_id}/words/{word_id}` | 삭제 |

### 카드 사진 (무료 100장 · 유료 무제한)

사진 파일은 서버를 거치지 않는다. 서버는 R2 서명 URL만 만들어 준다. 구조는 [ARCHITECTURE.md §6](ARCHITECTURE.md#6-카드-사진-유료).

| Method | Path | 설명 |
|---|---|---|
| POST | `/v1/words/{word_id}/photo/upload-url` | 올리기용 서명 URL (5분). 브라우저가 이 주소로 R2 `tmp/`에 직접 올린다 |
| PUT | `/v1/words/{word_id}/photo` | 올린 사진을 단어에 붙인다. 서버가 크기를 확인하고 정식 자리로 복사 |
| DELETE | `/v1/words/{word_id}/photo` | 사진 떼기 |

누구나 쓴다. 사진이 붙어 있는 카드 수로 센다 — 무료 100장, 유료는 화면에 무제한(장난 방지 한도 10,000장).
한도에 닿으면 사진이 없는 카드에 올리기 · 붙이기가 403이고, 이미 사진이 있는 카드는 바꿔 붙일 수 있다.
하루(최근 24시간)에 붙이는 장수는 모두 300장까지 — 넘으면 429. 사진 저장소가 꺼진 서버면 403.

### 단어 묶음 담기

단어 다운로드의 "내 단어장에 담기".

| Method | Path | 설명 |
|---|---|---|
| POST | `/v1/pack-imports` | 묶음을 단어장에 담기 |
| GET | `/v1/pack-imports` | 내가 담은 묶음 목록 (최근 순) |

**POST** — 단어장 생성(새 단어장일 때) · 단어 추가 · 담은 기록을 **한 트랜잭션**으로 처리한다. 전부 되거나 하나도 안 된다.

```json
{
  "id": "import_8f3a…",
  "pack_id": "conan-highway-last-dance",
  "word_book_id": "book_2c1e…",
  "word_book": {
    "id": "book_2c1e…",
    "title": "라스트 댄스 그대와 함께",
    "folder_id": null,
    "created_at": "2026-10-06T09:00:00Z",
    "updated_at": "2026-10-06T09:00:00Z"
  },
  "words": [
    {
      "id": "word_91ab…",
      "word_book_id": "book_2c1e…",
      "term": "揺れる",
      "pronunciation": "ゆれる",
      "meaning": "흔들리다",
      "created_at": "2026-10-06T09:00:00Z",
      "updated_at": "2026-10-06T09:00:00Z"
    }
  ]
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `id` | ✓ | 담기 기록 ID. 클라이언트가 만든다 |
| `pack_id` | ✓ | 묶음 ID (`web/src/lib/packs.ts`) |
| `word_book_id` | ✓ | 담을 단어장 ID |
| `word_book` | | **새 단어장일 때만** 보낸다. `id`는 `word_book_id`와 같아야 한다 |
| `words` | ✓ | 담을 단어 1~500개. 각 `word_book_id`는 위 `word_book_id`와 같아야 한다 |

- 기존 단어장에 담을 때는 `word_book`을 빼고 `word_book_id`만 보낸다.
- 단어 필드는 단어 `PUT`과 같다.
- 이미 같은 단어가 있어도 **그대로 추가한다.** 중복 경고는 화면이 `GET`으로 판단한다.

응답 `201 Created`:

```json
{
  "id": "import_8f3a…",
  "pack_id": "conan-highway-last-dance",
  "word_book_id": "book_2c1e…",
  "word_count": 52,
  "imported_at": "2026-10-06T09:00:01Z"
}
```

**재전송:** 같은 `id`로 다시 보내면 아무것도 추가하지 않고 처음 기록을 `200 OK`로 돌려준다.

| 에러 | 언제 |
|---|---|
| 400 | `word_book.id` ≠ `word_book_id` · 단어의 `word_book_id`가 다름 |
| 404 | `word_book` 없이 보냈는데 그 단어장이 없음 · 삭제됨 · 남의 것 |
| 409 | `word_book`을 보냈는데 같은 ID의 단어장이 이미 있음 |
| 422 | 필수 필드 누락 · 단어 0개 또는 500개 초과 |

**GET** — 위 응답과 같은 모양의 배열. 담은 단어장이 지워졌으면 빠진다. 같은 묶음을 여러 단어장에 담았으면 각각 한 줄.

화면에서는 목록(`/downloads`)의 "담음" 표시, 상세(`/downloads/[id]`)의 "이미 「단어장」에 담았어요",
담기(`/downloads/[id]/save`)의 경고에 쓴다. 담기 자체는 막지 않는다.
담은 단어장 · 단어는 동기화 기록에 남지만, 담기 기록(`pack_imports`)은 동기화하지 않는다.

### 빈칸 노트

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/word-books/{word_book_id}/cloze-notes` | 목록 |
| PUT | `/v1/word-books/{word_book_id}/cloze-notes/{note_id}` | 생성 · 수정 |
| PUT | `/v1/word-books/{word_book_id}/cloze-notes/{note_id}/bookmark` | 저장(즐겨찾기)만 켜고 끄기 |
| DELETE | `/v1/word-books/{word_book_id}/cloze-notes/{note_id}` | 삭제 |

### 통계

`tz_offset`은 분 단위 (KST 540). `days`는 1~366.

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/stats/daily-added?days=&tz_offset=` | 날짜별 추가 개수 |
| GET | `/v1/stats/daily-reviewed?days=30&tz_offset=` | 날짜별 복습한 카드 수(`count`)와 넘긴 횟수(`reviews`). 같은 카드를 하루에 여러 번 채점해도 `count`는 1 |
| GET | `/v1/stats/mastery-history?days=30&tz_offset=` | 단어장별 · 날짜별 암기 카드 수(`ok`) · 전체 카드 수(`cards`) · 장기 기억 카드 수(`long`, 다음 복습까지 30일 이상) · 기준별 장기 기억(`spans`, `{"5":n,"14":n,"30":n}` — 다음 복습까지 N일 이상 남은 암기 카드). 지난날은 지금 카드 상태에서 거꾸로 되짚고(닿지 않는 날은 채점 기록을 다시 돌려 계산), 오늘은 지금 카드 상태 |

### 복습

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/review/due?limit=50` | 오늘 낼 카드 (단어장별 하루 한도 적용) |
| GET | `/v1/review/due/count` | 오늘 낼 카드 개수 (단어장별) |
| POST | `/v1/review/grades` | 채점 결과 일괄 전송 (최대 100건, 재전송 안전) |

### 진행도 · 출석

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/progress` | 잔액 · 오늘 완료한 퀘스트 · 설정 · 출석(`attendance`) |
| PUT | `/v1/progress/settings` | 하루 한도 · 복습 단계 변경 |
| POST | `/v1/progress/quests/{quest_id}/complete` | 퀘스트 완료 (하루 1회, 재전송 안전) |
| POST | `/v1/attendance` | 출석. 하루(KST) 한 번 츄르 5. 본문 없음, 날짜는 서버가 정한다. 두 번째부터 `granted: 0` (재전송 · 동시 요청 안전) |

`attendance` = `{checked_in_today, streak, next_reset_at}`. `streak`은 오늘 출석 전이면 어제까지의 연속, `next_reset_at`은 다음 KST 자정(UTC).

| `quest_id` | 보상 | 시간 (KST) |
|---|---|---|
| `pet_cat` | 츄르 5 | 언제나 |
| `add_word` | 츄르 5 | 언제나 |
| `morning_review` | 열빙어 1 | 6~14시 |
| `evening_review` | 열빙어 1 | 18~24시 |

### 동기화 (앱)

| Method | Path | 설명 |
|---|---|---|
| POST | `/v1/sync/push` | 변경 일괄 업로드 (최대 100건, 한 트랜잭션) |
| GET | `/v1/sync/pull?cursor=` | cursor 이후 변경 (최대 500건) |

`entity_type`: `folder` · `word_book` · `word` · `card` · `cloze_note` / `action`: `upsert` · `delete`

### 콘텐츠

조회는 인증 없음, 쓰기 · 삭제는 관리자만 (물고기 기록 · 방명록 제외).

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/content/artists` | 아티스트 목록 |
| GET · PUT · DELETE | `/v1/content/artists/{artist_slug}` | 아티스트 |
| GET | `/v1/content/posts?artist_slug=&kind=` | 글 목록 |
| GET · PUT · DELETE | `/v1/content/artists/{artist_slug}/posts/{post_slug}` | 아티스트 글 |
| GET · PUT · DELETE | `/v1/content/posts/{slug}` | 공지 · 메모 |
| GET | `/v1/content/fish?zone_id=&weather_id=&q=` | 물고기 도감 |
| GET · PUT · DELETE | `/v1/content/fish/{slug}` | 물고기 |
| GET | `/v1/content/caught-fish` | 내가 잡은 물고기 (로그인) |
| PUT · DELETE | `/v1/content/caught-fish/{slug}` | 잡음 표시 · 취소 (로그인) |
| GET | `/v1/content/favorite-fish` | 즐겨찾는 물고기 (로그인) |
| PUT · DELETE | `/v1/content/favorite-fish/{slug}` | 즐겨찾기 켜기 · 끄기 (로그인) |
| GET | `/v1/content/guestbook?limit=30&before_id=` | 방명록 (최신 순, 최대 100) |
| POST | `/v1/content/guestbook` | 글 남기기 (로그인, 30초에 한 번) |
| DELETE | `/v1/content/guestbook/{entry_id}` | 지우기 (본인 · 관리자) |

---

## 한도

| 항목 | 한도 |
|---|---|
| `sync/push` · `review/grades` | 100건 |
| `pack-imports` 단어 | 500개 |
| `sync/pull` | 500건 |
| `review/due` `limit` | 9999 |
| ID | 80자 (카드 120자) |
| 단어장 · 폴더 이름 | 200자 |
| 단어 `term` · `pronunciation` | 500자 |
| 단어 `meaning` · `example` · `example_meaning` | 2000자 |
| 단어 `description` | 5000자 |
| 태그 | 20개, 각 50자 |
| 빈칸 노트 본문 | 5000자 |
| 사진 | 2MB · JPEG · PNG · WebP |
