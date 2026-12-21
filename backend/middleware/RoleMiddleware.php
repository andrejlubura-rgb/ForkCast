<?php

// Allows the request only when the authenticated user has one of the configured roles.
class RoleMiddleware
{
    // Roles that may continue to the route.
    private array $roles;

    // Stores the roles that are allowed to access the route.
    public function __construct(array $roles)
    {
        $this->roles = $roles;
    }

    // Authenticates the user and rejects with 403 when their role is not allowed.
    public function before(array $params): void
    {
        $user = AuthMiddleware::authenticate();
        $role = isset($user['role']) ? (string) $user['role'] : '';

        if (!in_array($role, $this->roles, true)) {
            ErrorHandlerMiddleware::reject(403, 'You are not allowed to do this');
        }
    }
}
