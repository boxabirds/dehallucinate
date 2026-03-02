<?php

/**
 * dehallucinate — Laravel Middleware
 *
 * Intercepts 404 responses and attempts to recover hallucinated URLs
 * by matching them against your sitemap.
 *
 * Register in app/Http/Kernel.php:
 *   protected $middleware = [
 *       \App\Http\Middleware\DehallucinateMiddleware::class,
 *   ];
 */

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Dehallucinate\Core\Handler;
use Dehallucinate\Core\Types\Config;

class DehallucinateMiddleware
{
    private const BASE_URL = '{{BASE_URL}}';

    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        if ($response->getStatusCode() !== 404) {
            return $response;
        }

        // Load your sitemap entries here.
        // Replace this with your actual sitemap source.
        $sitemap = [];

        $config = new Config(
            baseUrl: self::BASE_URL,
            apiKey: env('GEMINI_API_KEY', ''),
        );

        $result = Handler::handleRecovery(
            path: $request->getPathInfo(),
            sitemap: $sitemap,
            config: $config,
        );

        if ($result !== null && $result->redirectTo !== null) {
            return redirect($result->redirectTo, 301);
        }

        return $response;
    }
}
