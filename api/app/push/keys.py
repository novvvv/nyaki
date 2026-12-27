"""웹 푸시용 VAPID 키 한 쌍을 만든다.

서버에서 `python -m app.push.keys >> .env`로 돌린다 — 비밀 키가 화면에 찍히지 않고 .env에만 남는다.
공개 키는 브라우저가 알림을 구독할 때 쓰고(GET /v1/push/key), 비밀 키는 서버가 알림에 서명할 때 쓴다.
키를 바꾸면 이미 켠 기기의 알림은 끊긴다(기기에서 다시 켜야 한다).
"""

import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def new_keys() -> tuple[str, str]:
    """(공개 키, 비밀 키) — 둘 다 base64url. 공개 키는 P-256 점(65바이트), 비밀 키는 32바이트 수."""
    key = ec.generate_private_key(ec.SECP256R1())
    private = key.private_numbers().private_value.to_bytes(32, "big")
    public = key.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return _b64(public), _b64(private)


if __name__ == "__main__":
    public_key, private_key = new_keys()
    print(f"VAPID_PUBLIC_KEY={public_key}")
    print(f"VAPID_PRIVATE_KEY={private_key}")
