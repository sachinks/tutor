import hmac
import ipaddress

from django.conf import settings
from django.http import StreamingHttpResponse


class AsyncStreamingHttpResponse(StreamingHttpResponse):
    def __init__(self, stream, *args, **kwargs):
        self._stream = stream
        super().__init__(aiter(stream) if hasattr(stream, "__aiter__") else stream, *args, **kwargs)

    @property
    def streaming_content(self):
        stream = self._stream

        class HybridContent:
            def __iter__(self_inner):
                if hasattr(stream, "__iter__"):
                    return map(self.make_bytes, stream)
                return iter([])

            def __aiter__(self_inner):
                if hasattr(stream, "__aiter__"):

                    async def _aiter():
                        async for item in stream:
                            yield self.make_bytes(item)

                    return _aiter()
                return aiter([])

        return HybridContent()

    @streaming_content.setter
    def streaming_content(self, value):
        StreamingHttpResponse.streaming_content.fset(self, value)


def _from_web_proxy(request):
    """The visitor's IP as our web app's proxy reported it, if the request carries the shared secret (D55)."""
    token = settings.TUTOR_WEB_PROXY_TOKEN
    sent = request.META.get("HTTP_X_TUTOR_PROXY_TOKEN", "")
    if not token or not sent or not hmac.compare_digest(sent.encode(), token.encode()):
        return None
    try:
        return str(ipaddress.ip_address(request.META.get("HTTP_X_TUTOR_CLIENT_IP", "").strip()))
    except ValueError:
        return None


def client_ip(request):
    """The client's IP address, for rate limits and as evidence in consent and audit records.

    Through the web app: the address its proxy reports, trusted only with the shared secret. Otherwise
    X-Forwarded-For, trusted only as far as our own proxies: each proxy appends the address it received the
    request from, so with N trusted proxies the real client is the Nth entry from the right. Anything further
    left was written by the client and can be forged, so it is never used.
    """
    from_web = _from_web_proxy(request)
    if from_web:
        return from_web
    remote_addr = request.META.get("REMOTE_ADDR")
    proxies = settings.TUTOR_TRUSTED_PROXIES
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if proxies <= 0 or not forwarded:
        return remote_addr
    addresses = [a.strip() for a in forwarded.split(",") if a.strip()]
    if not addresses:
        return remote_addr
    return addresses[-min(proxies, len(addresses))]
