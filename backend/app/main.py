import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text

from app.chat.router import router as chat_router
from app.core.config import get_settings
from app.core.database import engine
from app.routers import auth, cases, features, notifications
from app.services import notification_service

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event = asyncio.Event()
    notification_service.set_event_loop(asyncio.get_running_loop())
    worker = asyncio.create_task(notification_service.outbox_worker_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        worker.cancel()
        try:
            await worker
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="ShikkhaSetu API",
    version="1.0.0",
    description="Bridge every out-of-school child to verified support and continuous attendance tracking.",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(cases.router)
app.include_router(features.router)
app.include_router(notifications.router)
app.include_router(chat_router)


@app.get("/health")
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}
