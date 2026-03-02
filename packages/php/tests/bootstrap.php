<?php

/**
 * PHPUnit bootstrap: load Composer autoloader and .env from the repository root
 * so that GEMINI_API_KEY is available to e2e tests.
 */

require_once __DIR__ . '/../vendor/autoload.php';

$repoRootEnv = dirname(__DIR__, 3);
if (file_exists($repoRootEnv . '/.env')) {
    $dotenv = Dotenv\Dotenv::createImmutable($repoRootEnv);
    $dotenv->safeLoad();
}
