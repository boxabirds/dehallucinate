"""
404 Recovery — FastAPI Adapter

Usage:
    from dehallucinate.adapters.fastapi import create_recovery_handler

    handler = create_recovery_handler(sitemap, config)
    app.add_exception_handler(404, handler)

    # Or as middleware:
    app.add_middleware(Recovery404Middleware, sitemap=sitemap, config=config)
"""

from collections.abc import Callable

from fastapi import Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ..core.handler import handle_recovery
from ..core.matcher import CallLLMFn
from ..core.types import Config, RecoveryAction, SitemapEntry

OnRecovery = Callable[[str, RecoveryAction], None] | None


def create_recovery_handler(
    sitemap: list[SitemapEntry],
    config: Config,
    on_recovery: OnRecovery = None,
    call_llm_fn: CallLLMFn | None = None,
):
    """Create a FastAPI exception handler for 404 recovery."""

    async def handler(request: Request, exc: Exception = None):
        slug = request.url.path

        try:
            action = await handle_recovery(
                slug, sitemap, config, on_recovery, call_llm_fn
            )

            if action.type == "redirect":
                return RedirectResponse(url=action.url, status_code=action.status)

            return HTMLResponse(
                content="<html><body><h1>Page not found</h1></body></html>",
                status_code=404,
                headers={"X-Recovery-Reason": action.reasoning or ""},
            )
        except Exception:
            return HTMLResponse(
                content="<html><body><h1>Page not found</h1></body></html>",
                status_code=404,
            )

    return handler


def create_recovery_middleware(
    sitemap: list[SitemapEntry],
    config: Config,
    on_recovery: OnRecovery = None,
    call_llm_fn: CallLLMFn | None = None,
):
    """
    Create ASGI middleware that intercepts 404s.
    Works with FastAPI, Starlette, or any ASGI app.

    Usage:
        app.add_middleware(Recovery404Middleware, sitemap=sitemap, config=config)
    """
    from starlette.middleware.base import BaseHTTPMiddleware
    from starlette.responses import Response

    class Recovery404Middleware(BaseHTTPMiddleware):
        async def dispatch(self, request: Request, call_next):
            response: Response = await call_next(request)

            if response.status_code != 404:
                return response

            action = await handle_recovery(
                request.url.path, sitemap, config, on_recovery, call_llm_fn
            )

            if action.type == "redirect":
                return RedirectResponse(url=action.url, status_code=action.status)

            return response

    return Recovery404Middleware
