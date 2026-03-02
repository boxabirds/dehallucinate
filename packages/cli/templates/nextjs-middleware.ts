/**
 * dehallucinate — Next.js Middleware
 *
 * Intercepts 404 responses and attempts to recover hallucinated URLs
 * by matching them against your sitemap.
 *
 * Place this file at the root of your Next.js project as `middleware.ts`.
 */

import { NextResponse, type NextRequest } from "next/server";
import { handleRecovery } from "@dehallucinate/typescript";
import type { SitemapEntry } from "@dehallucinate/typescript";

const BASE_URL = "{{BASE_URL}}";

/**
 * Load your sitemap entries here.
 * Replace this with your actual sitemap source (static, fetched, etc.).
 */
const sitemap: SitemapEntry[] = [];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Let Next.js handle the request first — only intervene on 404s
  const response = NextResponse.next();

  // Skip static assets
  if (pathname.startsWith("/_next") || pathname.startsWith("/api")) {
    return response;
  }

  // Attempt recovery for the incoming path
  const result = await handleRecovery(pathname, sitemap, {
    base_url: BASE_URL,
    llm: {
      api_key: process.env.GEMINI_API_KEY ?? "",
    },
  });

  if (result?.redirect_to) {
    return NextResponse.redirect(new URL(result.redirect_to, request.url), 301);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimisation)
     * - favicon.ico
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
