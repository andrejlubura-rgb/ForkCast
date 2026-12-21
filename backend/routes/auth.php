<?php

// POST /auth/register: creates a regular user and returns a token with the public user.
Flight::route('POST /auth/register', function () {
    $service = new AuthService();

    Flight::json($service->register(jsonBody()), 201);
});

// POST /auth/login: returns a token and the public user for valid credentials.
Flight::route('POST /auth/login', function () {
    $service = new AuthService();

    Flight::json($service->login(jsonBody()));
});
