from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from ..core.database import Base

# ==================== 📃 Note ======================= #
# 맥 냐키 앱 로그인 — 웹에서 로그인한 사람이 "냐키 앱에서 계속하기"를 누르면 생기는
# 일회용 코드. 앱이 코드를 받아 Firebase 로그인 키(custom token)로 바꾸면 행을 지운다.
#
# - 코드 자체는 저장하지 않고 SHA-256만 둔다. DB가 새도 코드를 쓸 수 없다.
# - challenge는 앱이 만든 비밀값(verifier)의 SHA-256(base64url). 바꿀 때 verifier를
#   같이 내야 해서, 코드만 가로챈 쪽은 쓸 수 없다(PKCE와 같은 방식).
# - 2분 안에 한 번만 쓴다. 사람마다 살아 있는 코드는 하나뿐이다.
# 회원 탈퇴 시 지워지도록 account/services.py USER_TABLES에 들어 있다.
# ==================================================== #


class DesktopLoginCodeModel(Base):
    __tablename__ = "desktop_login_codes"

    code_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(128), index=True)
    challenge: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
