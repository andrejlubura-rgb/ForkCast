<?php

// GET /auth/me: returns the authenticated user.
Flight::route('GET /auth/me', function () {
    Flight::json(CurrentUser::getOrFail());
});
