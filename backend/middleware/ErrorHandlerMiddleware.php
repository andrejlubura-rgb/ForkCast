<?php

// Converts exceptions into JSON error responses and logs rejected requests without leaking details.
class ErrorHandlerMiddleware
{
    // Maps Flight's error handler so exceptions become JSON errors and unexpected failures are logged.
    public static function register(): void
    {
        Flight::map('error', function (Throwable $exception) {
            if ($exception instanceof ApiException) {
                $payload = ['error' => $exception->getMessage()];
                $errors = $exception->getErrors();

                if (!empty($errors)) {
                    $payload['errors'] = $errors;
                }

                Flight::json($payload, $exception->getCode());
                Flight::response()->send();

                return;
            }

            Logger::error(
                self::requestMethod() . ' ' . self::requestPath() . ' '
                . get_class($exception) . ': ' . $exception->getMessage()
                . ' in ' . $exception->getFile() . ':' . $exception->getLine()
            );

            Flight::json(['error' => 'Internal server error'], 500);
            Flight::response()->send();
        });
    }

    // Logs a rejected request with the current user and role, then stops with a JSON error.
    public static function reject(int $status, string $message): void
    {
        $user = Flight::get('user');
        $userId = is_array($user) && isset($user['id']) ? (string) $user['id'] : '-';
        $role = is_array($user) && isset($user['role']) ? (string) $user['role'] : '-';

        Logger::error(
            self::requestMethod() . ' ' . self::requestPath() . ' ' . $status
            . ' user=' . $userId . ' role=' . $role . ' ' . $message
        );

        Flight::jsonHalt(['error' => $message], $status);
    }

    // Returns the HTTP method of the current request.
    private static function requestMethod(): string
    {
        return isset($_SERVER['REQUEST_METHOD']) && is_string($_SERVER['REQUEST_METHOD'])
            ? $_SERVER['REQUEST_METHOD']
            : 'GET';
    }

    // Returns the path of the current request without its query string.
    private static function requestPath(): string
    {
        $uri = isset($_SERVER['REQUEST_URI']) && is_string($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
        $path = parse_url($uri, PHP_URL_PATH);

        return is_string($path) && $path !== '' ? $path : '/';
    }
}
