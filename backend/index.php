<?php

// Entry point of the ForkCast API: loads the framework, the autoloader, the routes and the error handling.

require __DIR__ . '/vendor/autoload.php';
require __DIR__ . '/bootstrap.php';

ini_set('display_errors', '0');

require __DIR__ . '/routes/helpers.php';

// Turns exceptions into JSON errors without leaking details.
ErrorHandlerMiddleware::register();

// Public info route.
Flight::route('GET /', function () {
    Flight::json(['name' => 'ForkCast API', 'version' => '1.0.0']);
})->addMiddleware(new RequestLogMiddleware());

// Public authentication routes.
Flight::group('', function () {
    require __DIR__ . '/routes/auth.php';
    require __DIR__ . '/routes/public.php';
}, [new RequestLogMiddleware()]);

// Protected routes: every other route file in alphabetical order.
Flight::group('', function () {
    $routeFiles = glob(__DIR__ . '/routes/*.php') ?: [];
    sort($routeFiles);

    foreach ($routeFiles as $routeFile) {
        $name = basename($routeFile);

        if ($name === 'helpers.php' || $name === 'auth.php' || $name === 'public.php') {
            continue;
        }

        require $routeFile;
    }
}, [new RequestLogMiddleware(), new AuthMiddleware()]);

// Any unmatched method and path ends as a JSON 404.
Flight::route('*', function () {
    throw ApiException::notFound('Route not found');
})->addMiddleware(new RequestLogMiddleware());

Flight::start();
