<?php

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

// Issues and verifies the HS256 JSON Web Tokens used for API authentication.
class JwtService
{
    // Signing secret read only from backend/config/config.php.
    private string $secret;

    // Token lifetime in seconds read only from backend/config/config.php.
    private int $expiresIn;

    // Loads the JWT settings and refuses to work without a sufficiently long secret.
    public function __construct()
    {
        $config = require __DIR__ . '/../config/config.php';
        $jwt = is_array($config) && isset($config['jwt']) && is_array($config['jwt']) ? $config['jwt'] : [];
        $secret = $jwt['secret'] ?? '';

        if (!is_string($secret) || strlen($secret) < 32) {
            throw new RuntimeException('JWT secret is missing or shorter than 32 characters.');
        }

        $expiresIn = $jwt['expires_in'] ?? null;

        if (!is_numeric($expiresIn) || (int) $expiresIn <= 0) {
            throw new RuntimeException('JWT expiry is missing or invalid.');
        }

        $this->secret = $secret;
        $this->expiresIn = (int) $expiresIn;
    }

    // Creates a signed token for the user with issuer, subject, role, issued-at and expiry claims.
    public function issue(array $user): string
    {
        $issuedAt = time();
        $payload = [
            'iss' => 'forkcast',
            'sub' => (int) ($user['id'] ?? 0),
            'role' => (string) ($user['role'] ?? ''),
            'iat' => $issuedAt,
            'exp' => $issuedAt + $this->expiresIn,
        ];

        return JWT::encode($payload, $this->secret, 'HS256');
    }

    // Verifies a token and returns its claims; any failure becomes a 401 exception.
    public function verify(string $token): array
    {
        try {
            $decoded = JWT::decode($token, new Key($this->secret, 'HS256'));
        } catch (Throwable $exception) {
            throw ApiException::unauthorized('Invalid or expired token');
        }

        $claims = (array) $decoded;

        // Reject tokens that are missing a claim or have the wrong issuer or claim types.
        if (($claims['iss'] ?? null) !== 'forkcast'
            || !isset($claims['sub']) || !is_numeric($claims['sub'])
            || !isset($claims['role']) || !is_string($claims['role'])
            || !isset($claims['iat']) || !is_numeric($claims['iat'])
            || !isset($claims['exp']) || !is_numeric($claims['exp'])) {
            throw ApiException::unauthorized('Invalid or expired token');
        }

        return $claims;
    }
}
