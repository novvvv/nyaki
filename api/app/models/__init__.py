"""SQLAlchemy 2.0 스타일 ORM Entity 모음 (JPA의 @Entity 클래스들에 대응).

default vs server_default
  default        : 파이썬(ORM)으로 INSERT할 때 채워짐. 엔터티를 만드는 순간 값이 실림.
  server_default : DB DDL 자체에 새겨지는 기본값. raw SQL·마이그레이션처럼 ORM을
                    안 거치는 경로로 row가 생겨도 적용됨.

도메인별로 파일을 나눴다 — 도메인 하나 볼 때 파일 하나만 보면 되게:
  vocab.py    — 폴더·단어장·단어·빈칸 노트·카드·복습 기록·묶음 담기 기록
                (FolderModel, WordBookModel, WordModel, ClozeNoteModel, CardModel,
                 ReviewLogModel, PackImportModel)
  sync.py     — Hub sync 변경 로그 (SyncChangeModel)
  gamification.py — 게이미피케이션 (UserProgressModel, QuestStateModel, AttendanceLogModel)
  content.py  — nyaki-web 블로그 콘텐츠 (ArtistModel, PostModel, FishModel)
  fishing.py  — nyaki-web 터주 사용자 기록 (CaughtFishModel, FavoriteFishModel)
  guestbook.py — nyaki-web 방명록 (GuestbookEntryModel)
  desktop_login.py — 맥 냐키 앱 로그인 일회용 코드 (DesktopLoginCodeModel)
  chat_entry.py — 냐키 채팅 기록, 맥 · 휴대폰 같이 (ChatEntryModel)
  push_subscription.py — 휴대폰 복습 알림 받을 기기 (PushSubscriptionModel)
  ai.py       — 냐키 AI 채팅 티켓 (AiUsageModel)

기존 코드는 `from .models import WordBookModel` 형태로 이 패키지를 그대로 쓴다 —
아래 재수출 덕분에 import 구문을 안 고쳐도 된다.
"""

from .ai import AiUsageModel
from .chat_entry import ChatEntryModel
from .content import ArtistModel, FishModel, PostModel
from .desktop_login import DesktopLoginCodeModel
from .fishing import CaughtFishModel, FavoriteFishModel
from .guestbook import GuestbookEntryModel
from .push_subscription import PushSubscriptionModel
from .gamification import AttendanceLogModel, QuestStateModel, UserProgressModel
from .sync import SyncChangeModel
from .vocab import (
    CardModel,
    ClozeNoteModel,
    FolderModel,
    PackImportModel,
    ReviewLogModel,
    WordBookModel,
    WordModel,
)

__all__ = [
    "FolderModel",
    "WordBookModel",
    "CardModel",
    "ClozeNoteModel",
    "WordModel",
    "ReviewLogModel",
    "PackImportModel",
    "SyncChangeModel",
    "UserProgressModel",
    "QuestStateModel",
    "AttendanceLogModel",
    "ArtistModel",
    "PostModel",
    "FishModel",
    "CaughtFishModel",
    "FavoriteFishModel",
    "GuestbookEntryModel",
    "PushSubscriptionModel",
    "DesktopLoginCodeModel",
    "ChatEntryModel",
    "AiUsageModel",
]
