<?php

// Reads the authenticated user that AuthMiddleware stored in Flight for the current request.
final class CurrentUser
{
    // Returns the authenticated user without password_hash, or null when no user is set.
    public static function get(): ?array
    {
        $user = Flight::get('user');

        return is_array($user) ? $user : null;
    }

    // Returns the authenticated user or throws 401 when no user is set.
    public static function getOrFail(): array
    {
        $user = self::get();

        if ($user === null) {
            throw ApiException::unauthorized();
        }

        return $user;
    }
}
