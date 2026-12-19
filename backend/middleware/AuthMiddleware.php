<?php

// Requires a valid bearer token and stores the authenticated user in Flight for the request.
class AuthMiddleware
{
    // Returns the already identified user or authenticates the bearer token and loads the user.
    public static function authenticate(): array
    {
        $current = Flight::get('user');

        if (is_array($current)) {
            return $current;
        }

        $token = bearerToken();

        if ($token === null) {
            ErrorHandlerMiddleware::reject(401, 'Authentication required');

            return [];
        }

        try {
            $claims = (new JwtService())->verify($token);
        } catch (ApiException $exception) {
            ErrorHandlerMiddleware::reject(401, 'Invalid or expired token');

            return [];
        }

        $id = isset($claims['sub']) ? (int) $claims['sub'] : 0;
        $user = $id > 0 ? (new UserDao())->getById($id) : null;

        if ($user === null) {
            ErrorHandlerMiddleware::reject(401, 'Invalid or expired token');

            return [];
        }

        unset($user['password_hash']);
        Flight::set('user', $user);

        return $user;
    }

    // Runs before the protected route and ensures the caller is authenticated.
    public function before(array $params): void
    {
        self::authenticate();
    }
}
