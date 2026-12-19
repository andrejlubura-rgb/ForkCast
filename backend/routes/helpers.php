<?php

// Reads the raw JSON object body and returns it as an array; an empty body returns an empty array.
function jsonBody(): array
{
    $raw = file_get_contents('php://input');

    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw);

    if (json_last_error() !== JSON_ERROR_NONE || !is_object($decoded)) {
        throw ApiException::badRequest('Invalid JSON body');
    }

    return json_decode($raw, true);
}

// Returns the bearer token from the Authorization header, checking server and header fallbacks.
function bearerToken(): ?string
{
    $header = null;

    if (isset($_SERVER['HTTP_AUTHORIZATION']) && is_string($_SERVER['HTTP_AUTHORIZATION'])) {
        $header = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION']) && is_string($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $header = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();

        if (is_array($headers)) {
            foreach ($headers as $name => $value) {
                if (is_string($name) && strcasecmp($name, 'Authorization') === 0 && is_string($value)) {
                    $header = $value;
                    break;
                }
            }
        }
    }

    if ($header === null) {
        return null;
    }

    $header = trim($header);

    if (stripos($header, 'Bearer ') !== 0) {
        return null;
    }

    $token = trim(substr($header, 7));

    return $token === '' ? null : $token;
}
