"""맥 냐키 앱 로그인 — 웹 로그인을 앱으로 넘긴다.

Google은 앱 안의 창(Electron)에서 하는 로그인을 막는다. 그래서 로그인은 평소 쓰는
브라우저(nyaki.kr)에서 하고, 그 결과만 앱이 받는다.

  1. 앱이 verifier(비밀)를 만들고 그 SHA-256(challenge)을 붙여 nyaki.kr/desktop-login을 연다.
  2. 웹(로그인됨)이 POST /v1/desktop-login/codes {challenge} → 일회용 code.
  3. 웹이 브라우저를 앱의 127.0.0.1 주소로 보낸다(code를 실어서).
  4. 앱이 POST /v1/desktop-login/exchange {code, verifier} → Firebase custom token.
  5. 앱이 custom token으로 Firebase에 로그인한다. 그 뒤로는 Firebase가 로그인을 이어 준다.

code는 2분 · 한 번만 쓴다. verifier가 틀려도 code는 사라진다 — 가로챈 쪽이 이것저것
넣어 볼 수 없다. 앱은 그때 처음부터 다시 로그인하면 된다.
"""

import hashlib
import secrets
from base64 import urlsafe_b64encode
from datetime import datetime, timedelta, timezone

from firebase_admin import auth
from sqlalchemy import delete, or_
from sqlalchemy.orm import Session

from ..models import DesktopLoginCodeModel

CODE_TTL = timedelta(minutes=2)


class InvalidCode(Exception):
    """없거나, 이미 썼거나, 시간이 지났거나, verifier가 틀렸다 — 앱에는 모두 같은 답을 준다."""


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def _challenge_of(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _as_utc(value: datetime) -> datetime:
    # SQLite(테스트)는 시간대를 빼고 돌려준다. 저장은 늘 UTC다.
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def issue_code(session: Session, user_id: str, challenge: str) -> str:
    """일회용 code를 만든다. 이 사람의 예전 code와 시간이 지난 code는 같이 지운다.

    커밋은 부르는 쪽이 한다.
    """
    now = datetime.now(timezone.utc)
    session.execute(
        delete(DesktopLoginCodeModel).where(
            or_(
                DesktopLoginCodeModel.user_id == user_id,
                DesktopLoginCodeModel.expires_at < now,
            )
        )
    )
    code = secrets.token_urlsafe(32)
    session.add(
        DesktopLoginCodeModel(
            code_hash=_hash(code),
            user_id=user_id,
            challenge=challenge,
            created_at=now,
            expires_at=now + CODE_TTL,
        )
    )
    return code


def redeem_code(session: Session, code: str, verifier: str) -> str:
    """code를 쓰고(행을 지우고) 그 사람의 uid를 돌려준다. 커밋은 부르는 쪽이 한다.

    지우면서 읽어서(DELETE … RETURNING) 같은 code를 동시에 두 번 내도 한 번만 통한다.
    """
    row = session.execute(
        delete(DesktopLoginCodeModel)
        .where(DesktopLoginCodeModel.code_hash == _hash(code))
        .returning(
            DesktopLoginCodeModel.user_id,
            DesktopLoginCodeModel.challenge,
            DesktopLoginCodeModel.expires_at,
        )
    ).first()
    if row is None:
        raise InvalidCode
    user_id, challenge, expires_at = row
    if _as_utc(expires_at) <= datetime.now(timezone.utc):
        raise InvalidCode
    if not secrets.compare_digest(_challenge_of(verifier), challenge):
        raise InvalidCode
    return user_id


def custom_token_for(user_id: str) -> str:
    """앱이 Firebase에 로그인할 키. 서버의 서비스 계정으로 서명한다(1시간 동안 쓸 수 있다)."""
    token = auth.create_custom_token(user_id)
    return token.decode("ascii") if isinstance(token, bytes) else str(token)
