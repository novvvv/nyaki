from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    firebase_project_id: str
    cors_origins: str = "http://localhost:3000"
    admin_uids: str = ""
    # Pro · Max 계정 uid 목록(콤마). 결제를 붙이기 전까지는 손으로 넣는다(app/core/plans.py).
    # 두 목록에 다 있으면 Max다.
    premium_uids: str = ""
    max_uids: str = ""
    # 카드 사진 저장소(Cloudflare R2). 넷 중 하나라도 비면 사진 기능이 꺼진다.
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = ""
    # 냐키 AI 채팅(Claude Haiku). 키가 비면 AI 기능이 꺼진다. 키는 운영 서버 .env에만 둔다.
    anthropic_api_key: str = ""
    # 휴대폰 복습 알림(웹 푸시, app/push). 둘 중 하나라도 비면 알림이 꺼진다.
    # 만들기: 서버 컨테이너에서 `python -m app.push.keys >> .env`(화면에 키를 찍지 않게). 비밀 키는 .env에만.
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    # 푸시 서비스(애플 · 구글 · 모질라)가 보낸 곳을 알아보는 연락처 — mailto: 또는 https 주소.
    vapid_subject: str = "https://nyaki.kr"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def admin_uid_list(self) -> list[str]:
        return [uid.strip() for uid in self.admin_uids.split(",") if uid.strip()]

    @property
    def premium_uid_list(self) -> list[str]:
        return [uid.strip() for uid in self.premium_uids.split(",") if uid.strip()]

    @property
    def max_uid_list(self) -> list[str]:
        return [uid.strip() for uid in self.max_uids.split(",") if uid.strip()]

    @property
    def ai_configured(self) -> bool:
        return bool(self.anthropic_api_key.strip())

    @property
    def push_configured(self) -> bool:
        return bool(self.vapid_public_key.strip() and self.vapid_private_key.strip())

    @property
    def r2_configured(self) -> bool:
        return all(
            (self.r2_account_id, self.r2_access_key_id, self.r2_secret_access_key, self.r2_bucket)
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
