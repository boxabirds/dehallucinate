<?php

declare(strict_types=1);

namespace Recovery404\Adapters;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Http\RedirectResponse;
use Symfony\Component\HttpFoundation\Response;
use Recovery404\Core\{Config, Handler, SitemapEntry};

/**
 * Laravel middleware for 404 recovery.
 *
 * Register in bootstrap/app.php or Kernel:
 *
 *   $middleware->append(Recovery404Middleware::class);
 *
 * Bind config in a service provider:
 *
 *   $this->app->singleton(Recovery404Middleware::class, function () {
 *       $sitemap = json_decode(file_get_contents(base_path('sitemap.json')), true);
 *       $entries = array_map(fn($e) => SitemapEntry::fromArray($e), $sitemap);
 *       $config = new Config(llm: new LLMConfig(apiKey: config('services.gemini.key')));
 *       return new Recovery404Middleware($entries, $config);
 *   });
 */
class Recovery404Middleware
{
    /** @param SitemapEntry[] $sitemap */
    public function __construct(
        private readonly array $sitemap,
        private readonly Config $config,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        if ($response->getStatusCode() !== 404) {
            return $response;
        }

        $action = Handler::recover(
            $request->getPathInfo(),
            $this->sitemap,
            $this->config,
        );

        if ($action->type === 'redirect') {
            return new RedirectResponse($action->url, $action->status);
        }

        $response->headers->set('X-Recovery-Reason', $action->reasoning);
        return $response;
    }
}
