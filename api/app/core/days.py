"""냐키의 하루 — 오전 5시에 바뀐다.

밤 12시를 넘겨 공부해도 "오늘"로 쳐지게 하루 경계를 자정이 아니라 오전 5시로 둔다
(안키도 새벽 4시를 쓴다). 2026-12-27에 자정에서 바꿨다.

- 서버가 판정하는 것(출석 · 오늘 할 일 · 하루 새 단어 한도 · 오늘 복습 수)은
  **한국 시간(KST) 오전 5시** 기준이다. 일본도 같은 시간대라 따로 나누지 않는다.
- 통계 그래프는 화면이 보낸 시차(tz_offset)에 같은 5시간을 빼서 **그 기기의
  오전 5시** 기준으로 묶는다. 한국 · 일본에서는 둘이 같다.

KST는 일광 절약 시간이 없어서 tzdata 없이 고정 오프셋으로 충분하다
(python:3.13-slim 이미지에는 tzdata가 없다).
"""

from datetime import date, datetime, time, timedelta, timezone

KST = timezone(timedelta(hours=9))
DAY_START_HOUR = 5
_SHIFT = timedelta(hours=DAY_START_HOUR)


def study_date(now: datetime) -> date:
    """now(시간대가 붙은 시각)가 속한 냐키 날짜. KST 새벽 4시 59분은 아직 어제다."""
    return (now.astimezone(KST) - _SHIFT).date()


def day_start_utc(day: date) -> datetime:
    """냐키 날짜 day가 시작하는 때(KST 오전 5시)를 UTC로."""
    return datetime.combine(day, time(DAY_START_HOUR), tzinfo=KST).astimezone(timezone.utc)


def today_start_utc(now: datetime | None = None) -> datetime:
    """오늘(냐키 날짜)이 시작한 때. 하루 한도 · 오늘 쓴 몫을 세는 기준이다."""
    return day_start_utc(study_date(now or datetime.now(timezone.utc)))


def next_day_start_utc(now: datetime) -> datetime:
    """다음 냐키 날짜가 시작하는 때 — 출석 · 오늘 할 일이 다시 열리는 시각."""
    return day_start_utc(study_date(now) + timedelta(days=1))


def study_offset(tz_offset_minutes: int) -> timedelta:
    """통계용 — 화면이 보낸 시차에서 5시간을 뺀 값.

    UTC 시각에 이 값을 더해 날짜만 자르면 그 기기의 오전 5시 기준 날짜가 된다.
    """
    return timedelta(minutes=tz_offset_minutes) - _SHIFT
