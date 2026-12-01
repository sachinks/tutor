"""Check the backend's Redis code paths against a real local Redis (the test suite only uses an in-memory cache).

Usage (WSL, platform venv, from tutor/backend):
    REDIS_URL=redis://localhost:6379/15 DJANGO_SETTINGS_MODULE=config.settings.dev python qa/redis_check.py
Database 15 is used and flushed, so nothing else in a local Redis is touched.
"""

import os
import sys

import django

sys.path.insert(0, os.getcwd())
django.setup()

import redis  # noqa: E402
from django.conf import settings  # noqa: E402
from django.core.cache import cache  # noqa: E402
from django.test import RequestFactory, override_settings  # noqa: E402

from apps.accounts import lockout  # noqa: E402
from apps.core import throttling  # noqa: E402

failures = 0


def check(name, ok, detail=""):
    global failures
    failures += 0 if ok else 1
    print(("ok:   " if ok else "FAIL: ") + name + (f" ({detail})" if detail else ""))


print("redis-py", redis.__version__, "| cache backend:", settings.CACHES["default"]["BACKEND"])
check("Django uses the Redis cache", settings.CACHES["default"]["BACKEND"].endswith("RedisCache"))
client = throttling._get_redis_client(cache)
check("raw Redis client available to the throttle", client is not None)
client.flushdb()

cache.set("redis-check", {"a": 1}, 30)
check("cache set/get round trip", cache.get("redis-check") == {"a": 1})

identifier = "redis-check@test.tutor"
lockout.clear(identifier)
counts = [lockout.register_failure(identifier) for _ in range(3)]
check("login lockout counts failures", counts == [1, 2, 3], str(counts))
lockout.clear(identifier)

throttle = throttling.ScopedRateThrottle("redischeck")
request = RequestFactory().get("/api/v1/health", REMOTE_ADDR="203.0.113.7")
with override_settings(TUTOR_THROTTLE_RATES={"redischeck": "3/m"}):
    results = [throttle.allow_request(request) for _ in range(4)]
    wait = throttle.wait()
check("sliding window allows 3 then refuses the 4th", results == [True, True, True, False], str(results))
check("refusal says how long to wait", isinstance(wait, int) and 1 <= wait <= 60, str(wait))
key = throttle.get_cache_key(request)
check("throttle used the Redis Lua path (sorted set)", client.type(key) in (b"zset", "zset"), str(client.type(key)))

client.flushdb()
print("\nREDIS CHECK:", "PASS" if failures == 0 else f"FAIL ({failures})")
sys.exit(1 if failures else 0)
