<?php

// Writes one info log line for every request after the response is produced.
class RequestLogMiddleware
{
    // Records the start time and logs method, path, status, user, role and duration at shutdown.
    public function before(array $params): void
    {
        $start = microtime(true);
        $method = isset($_SERVER['REQUEST_METHOD']) && is_string($_SERVER['REQUEST_METHOD'])
            ? $_SERVER['REQUEST_METHOD']
            : 'GET';
        $uri = isset($_SERVER['REQUEST_URI']) && is_string($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
        $path = parse_url($uri, PHP_URL_PATH);
        $path = is_string($path) && $path !== '' ? $path : '/';

        register_shutdown_function(function () use ($start, $method, $path) {
            $status = http_response_code();
            $status = is_int($status) && $status > 0 ? $status : 200;
            $user = Flight::get('user');
            $userId = is_array($user) && isset($user['id']) ? (string) $user['id'] : '-';
            $role = is_array($user) && isset($user['role']) ? (string) $user['role'] : '-';
            $elapsedMs = (int) round((microtime(true) - $start) * 1000);

            Logger::info(
                $method . ' ' . $path . ' ' . $status
                . ' user=' . $userId . ' role=' . $role . ' ' . $elapsedMs . 'ms'
            );
        });
    }
}
