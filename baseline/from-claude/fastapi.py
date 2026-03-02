"""
404 Recovery — FastAPI Adapter

Usage:
    from recovery404.adapters.fastapi import create_recovery_handler

    handler = create_recovery_handler(sitemap, config)
    app.add_exception_handler(404, handler)

    # Or as a catch-all route (mount last):
    app.add_api_route("/{path:path}", handler, methods=["GET"])
"""

from typing import Callable, Optional

from fastapi import Request
from fastapi.responses import RedirectResponse, HTMLResponse

from ..core.types import Config, SitemapEntry, RecoveryAction
from ..core.handler import handle_recovery, OnRecovery


def create_recovery_handler(
    sitemap: list[SitemapEntry],
    config: Config,
    on_recovery: Optional[OnRecovery] = None,
):
    """Create a FastAPI exception handler for 404 recovery."""

    async def handler(request: Request, exc: Exception = None):
        slug = request.url.path

        try:
            action = await handle_recovery(slug, sitemap, config, on_recovery)

            if action.type == "redirect":
                return RedirectResponse(url=action.url, status_code=action.status)

            return HTMLResponse(
                content="<html><body><h1>Page not found</h1></body></html>",
                status_code=404,
                headers={"X-Recovery-Reason": action.reasoning},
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
    on_recovery: Optional[OnRecovery] = None,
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
                request.url.path, sitemap, config, on_recovery
            )

            if action.type == "redirect":
                return RedirectResponse(url=action.url, status_code=action.status)

            return response

    return Recovery404Middleware
