from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .account.routes import desktop_login_router
from .account.routes import router as account_router
from .ai.routes import router as ai_router
from .content.routes import router as content_router
from .core.auth import initialize_firebase
from .core.config import get_settings
from .desktop.routes import router as desktop_reads_router
from .gamification.routes import attendance_router
from .gamification.routes import router as gamification_router
from .vocab.photo_routes import router as photo_router
from .vocab.routes import router


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_firebase()
    yield


settings = get_settings()
app = FastAPI(
    title="Nyaki Sync Hub",
    version="0.1.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(router)
app.include_router(photo_router)
app.include_router(content_router)
app.include_router(gamification_router)
app.include_router(attendance_router)
app.include_router(account_router)
app.include_router(desktop_login_router)
app.include_router(desktop_reads_router)
app.include_router(ai_router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}
