<?php

// OpenAPI documentation for the authentication endpoints in docs/API.md.
// The methods are documentation only: swagger-php reads the attributes and never calls them.
use OpenApi\Attributes as OA;

class AuthApi
{
    // POST /auth/register: creates a regular user and returns a token with the public user.
    #[OA\Post(
        path: '/auth/register',
        tags: ['Authentication'],
        summary: 'Register',
        description: 'Creates a regular user with the role "user" and returns a JWT with the public user. Public: no bearer token is required.',
        requestBody: new OA\RequestBody(
            required: true,
            description: 'The new user.',
            content: new OA\JsonContent(ref: '#/components/schemas/RegisterInput')
        ),
        responses: [
            new OA\Response(
                response: 201,
                description: 'The token and the created user.',
                content: new OA\JsonContent(ref: '#/components/schemas/AuthResponse')
            ),
            new OA\Response(response: 400, ref: '#/components/responses/BadRequest'),
        ]
    )]
    public function register(): void
    {
    }

    // POST /auth/login: returns a token and the public user for valid credentials.
    #[OA\Post(
        path: '/auth/login',
        tags: ['Authentication'],
        summary: 'Log in',
        description: 'Checks the email and password and returns a JWT with the public user. Public: no bearer token is required. An unknown email and a wrong password both return 401 "Invalid email or password".',
        requestBody: new OA\RequestBody(
            required: true,
            description: 'The login credentials.',
            content: new OA\JsonContent(ref: '#/components/schemas/LoginInput')
        ),
        responses: [
            new OA\Response(
                response: 200,
                description: 'The token and the user.',
                content: new OA\JsonContent(ref: '#/components/schemas/AuthResponse')
            ),
            new OA\Response(response: 400, ref: '#/components/responses/BadRequest'),
            new OA\Response(response: 401, ref: '#/components/responses/Unauthorized'),
        ]
    )]
    public function login(): void
    {
    }

    // GET /auth/me: returns the authenticated user.
    #[OA\Get(
        path: '/auth/me',
        tags: ['Authentication'],
        summary: 'Get the current user',
        description: 'Returns the user identified by the bearer token.',
        security: [['bearerAuth' => []]],
        responses: [
            new OA\Response(
                response: 200,
                description: 'The authenticated user.',
                content: new OA\JsonContent(ref: '#/components/schemas/User')
            ),
            new OA\Response(response: 401, ref: '#/components/responses/Unauthorized'),
        ]
    )]
    public function me(): void
    {
    }
}
