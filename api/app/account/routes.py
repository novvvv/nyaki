from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.auth import get_current_user_id
from ..core.database import get_session
from ..core.photos import TMP_PREFIX, get_photo_store
from .desktop_login import CODE_TTL, InvalidCode, custom_token_for, issue_code, redeem_code
from .services import delete_account_data, delete_firebase_user

router = APIRouter(prefix="/v1/account", tags=["account"])
desktop_login_router = APIRouter(prefix="/v1/desktop-login", tags=["account"])


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> Response:
    """회원 탈퇴. 내 데이터를 전부 지우고 Firebase 계정을 지운다.

    데이터를 커밋한 **다음에** 계정을 지운다(services.py 참고). 계정 삭제에서
    실패하면 500이 나가고, 다시 부르면 데이터는 이미 없으니 계정만 지운다.
    """
    delete_account_data(session, user_id)
    session.commit()
    # 카드 사진 — 이 사람 앞으로 된 R2 파일을 통째로 지운다. 실패하면 500이 나가고,
    # 다시 부르면 여기부터 다시 한다(데이터는 이미 없다).
    store = get_photo_store()
    if store is not None:
        store.delete_prefix(f"u/{user_id}/")
        store.delete_prefix(f"{TMP_PREFIX}u/{user_id}/")
    delete_firebase_user(user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# =============== 맥 냐키 앱 로그인 (desktop_login.py) =============== #


class DesktopLoginCodePayload(BaseModel):
    # 앱이 만든 verifier의 SHA-256을 base64url(= 없이)로 — 늘 43자.
    challenge: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")


class DesktopLoginCodeResponse(BaseModel):
    code: str
    expires_in: int


class DesktopLoginExchangePayload(BaseModel):
    code: str = Field(min_length=20, max_length=100)
    # PKCE와 같은 범위 — 앱은 32바이트 난수를 base64url로 써서 43자다.
    verifier: str = Field(pattern=r"^[A-Za-z0-9._~-]{43,128}$")


class DesktopLoginExchangeResponse(BaseModel):
    custom_token: str


@desktop_login_router.post(
    "/codes",
    response_model=DesktopLoginCodeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_desktop_login_code(
    payload: DesktopLoginCodePayload,
    session: Session = Depends(get_session),
    user_id: str = Depends(get_current_user_id),
) -> DesktopLoginCodeResponse:
    """웹(로그인됨)이 "냐키 앱에서 계속하기"를 누르면 부른다. 2분짜리 일회용 code."""
    code = issue_code(session, user_id, payload.challenge)
    session.commit()
    return DesktopLoginCodeResponse(code=code, expires_in=int(CODE_TTL.total_seconds()))


@desktop_login_router.post("/exchange", response_model=DesktopLoginExchangeResponse)
def exchange_desktop_login_code(
    payload: DesktopLoginExchangePayload,
    session: Session = Depends(get_session),
) -> DesktopLoginExchangeResponse:
    """앱이 code와 verifier를 내고 Firebase custom token을 받는다. 로그인 없이 부른다."""
    try:
        user_id = redeem_code(session, payload.code, payload.verifier)
    except InvalidCode:
        # 틀렸어도 code는 지운 채로 남긴다 — 같은 code로 다시 해 볼 수 없다.
        session.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="로그인 코드가 맞지 않거나 시간이 지났어요. 앱에서 다시 로그인해 주세요.",
        ) from None
    session.commit()
    return DesktopLoginExchangeResponse(custom_token=custom_token_for(user_id))
