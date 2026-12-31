import threading
import time
from fastapi import HTTPException, Request, status

from app.core.config import get_settings

_lock = threading.Lock()
_memory_store: dict[str, tuple[int, float]] = {}
_redis_client = None
_redis_init_done = False


def _get_redis():
    global _redis_client, _redis_init_done
    if _redis_init_done:
        return _redis_client
    _redis_init_done = True
    url = get_settings().REDIS_URL.strip()
    if not url:
        return None
    try:
        import redis

        client = redis.Redis.from_url(url, decode_responses=True, socket_connect_timeout=1.5)
        client.ping()
        _redis_client = client
    except Exception:
        _redis_client = None
    return _redis_client


def reset_in_memory_limits() -> None:
    """Helper for tests."""
    with _lock:
        _memory_store.clear()


def get_client_ip(request: Request) -> str:
    """Read client IP ONLY from the hosting proxy's trusted header if configured."""
    header_name = get_settings().TRUSTED_PROXY_HEADER.strip()
    if header_name:
        val = request.headers.get(header_name, "").strip()
        if val:
            return val.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _increment_and_ttl(key: str, window_seconds: int) -> tuple[int, int]:
    r = _get_redis()
    if r is not None:
        try:
            count = int(r.incr(key))
            if count == 1:
                r.expire(key, window_seconds)
            ttl = int(r.ttl(key))
            return count, max(1, ttl if ttl > 0 else window_seconds)
        except Exception:
            pass

    now = time.monotonic()
    with _lock:
        entry = _memory_store.get(key)
        if not entry or now >= entry[1]:
            expires_at = now + window_seconds
            _memory_store[key] = (1, expires_at)
            return 1, window_seconds
        count = entry[0] + 1
        _memory_store[key] = (count, entry[1])
        return count, max(1, int(entry[1] - now))


def _get_count_and_ttl(key: str, window_seconds: int) -> tuple[int, int]:
    r = _get_redis()
    if r is not None:
        try:
            raw = r.get(key)
            if raw is None:
                return 0, window_seconds
            ttl = int(r.ttl(key))
            return int(raw), max(1, ttl if ttl > 0 else window_seconds)
        except Exception:
            pass

    now = time.monotonic()
    with _lock:
        entry = _memory_store.get(key)
        if not entry or now >= entry[1]:
            return 0, window_seconds
        return entry[0], max(1, int(entry[1] - now))


def _clear_key(key: str) -> None:
    r = _get_redis()
    if r is not None:
        try:
            r.delete(key)
        except Exception:
            pass
    with _lock:
        _memory_store.pop(key, None)


def enforce_rate_limit(key: str, limit: int, window_seconds: int, message_bn: str) -> None:
    count, retry_after = _increment_and_ttl(key, window_seconds)
    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=message_bn,
            headers={"Retry-After": str(retry_after)},
        )


def check_not_blocked(key: str, limit: int, window_seconds: int, message_bn: str) -> None:
    count, retry_after = _get_count_and_ttl(key, window_seconds)
    if count >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=message_bn,
            headers={"Retry-After": str(retry_after)},
        )


def record_failure(key: str, window_seconds: int) -> None:
    _increment_and_ttl(key, window_seconds)


def clear_failures(key: str) -> None:
    _clear_key(key)
