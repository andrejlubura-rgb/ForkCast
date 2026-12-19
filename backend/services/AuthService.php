<?php

// Handles registration and login by creating users, verifying passwords and issuing tokens.
class AuthService
{
    // DAO used to read a user by email during login.
    private UserDao $userDao;

    // Service that validates and creates new users during registration.
    private UserService $userService;

    // Service that issues the JWT returned by register and login.
    private JwtService $jwtService;

    // Creates the collaborators needed for authentication.
    public function __construct()
    {
        $this->userDao = new UserDao();
        $this->userService = new UserService();
        $this->jwtService = new JwtService();
    }

    // Registers a new "user" account, logs it and returns a token with the public user.
    public function register(array $data): array
    {
        $data['role'] = 'user';
        $user = $this->userService->create($data);
        unset($user['password_hash']);

        $token = $this->jwtService->issue($user);

        Logger::info('Registered user id=' . ($user['id'] ?? ''));

        return ['token' => $token, 'user' => $user];
    }

    // Logs in with email and password, returning a token with the public user or 401 on any failure.
    public function login(array $data): array
    {
        $email = isset($data['email']) && is_string($data['email']) ? trim($data['email']) : '';
        $password = isset($data['password']) && is_string($data['password']) ? $data['password'] : '';

        if ($email === '' || trim($password) === '') {
            $this->failLogin($email);
        }

        $user = $this->userDao->getByEmail($email);
        $hash = is_array($user) && isset($user['password_hash']) && is_string($user['password_hash'])
            ? $user['password_hash']
            : '';

        if ($user === null || $hash === '' || !password_verify($password, $hash)) {
            $this->failLogin($email);
        }

        $token = $this->jwtService->issue($user);

        Logger::info('Login user=' . $user['id'] . ' role=' . $user['role']);

        unset($user['password_hash']);

        return ['token' => $token, 'user' => $user];
    }

    // Logs a failed login with email and IP, never the password, and stops with the same 401 message.
    private function failLogin(string $email): void
    {
        $ip = isset($_SERVER['REMOTE_ADDR']) && is_string($_SERVER['REMOTE_ADDR'])
            ? $_SERVER['REMOTE_ADDR']
            : '-';

        Logger::error('Failed login for email=' . $email . ' ip=' . $ip);

        throw ApiException::unauthorized('Invalid email or password');
    }
}
