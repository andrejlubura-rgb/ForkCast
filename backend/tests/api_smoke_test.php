<?php

declare(strict_types=1);

use Firebase\JWT\JWT;

// Command-line smoke test for the HTTP API.
// Run from the project root with: php backend/tests/api_smoke_test.php [baseUrl]
// Default base URL: http://localhost/forkcast/ForkCast/backend
// The script logs in as the three sample users (1 = admin, 2 = user, 3 = other user),
// sends the JWT bearer token with every protected request and deletes every row it creates.

if (PHP_SAPI !== 'cli') {
    exit(1);
}

if (!function_exists('curl_init')) {
    fwrite(STDERR, 'cURL is required to run this smoke test.' . PHP_EOL);
    exit(1);
}

$autoloadPath = __DIR__ . '/../vendor/autoload.php';

if (!is_file($autoloadPath)) {
    fwrite(STDERR, 'Run composer install in backend/ first: vendor/autoload.php is missing.' . PHP_EOL);
    exit(1);
}

require $autoloadPath;

$baseUrl = rtrim($argv[1] ?? 'http://localhost/forkcast/ForkCast/backend', '/');

// The JWT secret is only read to build an expired token that the API must reject.
$configPath = __DIR__ . '/../config/config.php';
$config = is_file($configPath) ? require $configPath : [];
$jwtSecret = is_array($config) && isset($config['jwt']['secret']) && is_string($config['jwt']['secret'])
    ? $config['jwt']['secret']
    : '';

$passedChecks = 0;
$failedChecks = 0;
$skippedChecks = 0;

// Prints one line per check and keeps the counters for the final summary.
function check(string $label, bool $condition, string $detail = ''): void
{
    global $passedChecks, $failedChecks;

    if ($condition) {
        $passedChecks++;
        echo 'PASS: ' . $label . PHP_EOL;

        return;
    }

    $failedChecks++;
    $line = 'FAIL: ' . $label;

    if ($detail !== '') {
        $line .= ' -> ' . $detail;
    }

    echo $line . PHP_EOL;
}

// Compares the HTTP status of one response with the expected status.
function checkStatus(string $label, array $response, int $expected): void
{
    $detail = 'expected ' . $expected . ', got ' . $response['status'];

    if ($response['error'] !== '') {
        $detail .= ' (' . $response['error'] . ')';
    }

    check($label, $response['status'] === $expected, $detail);
}

// Reports a check that could not run because an external service is unavailable.
function skip(string $label, string $reason): void
{
    global $skippedChecks;

    $skippedChecks++;
    echo 'SKIP: ' . $label . ' -> ' . $reason . PHP_EOL;
}

// Sends one API request with an optional bearer token and returns its status, decoded JSON data and any cURL error.
function api(string $baseUrl, string $method, string $path, ?string $token = null, ?array $body = null): array
{
    $handle = curl_init();
    $headers = ['Accept: application/json'];

    if ($token !== null) {
        $headers[] = 'Authorization: Bearer ' . $token;
    }

    if ($body !== null) {
        $json = json_encode($body);
        $headers[] = 'Content-Type: application/json';
        $headers[] = 'Content-Length: ' . strlen($json);
        curl_setopt($handle, CURLOPT_POSTFIELDS, $json);
    }

    curl_setopt($handle, CURLOPT_URL, $baseUrl . '/' . ltrim($path, '/'));
    curl_setopt($handle, CURLOPT_CUSTOMREQUEST, $method);
    curl_setopt($handle, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($handle, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($handle, CURLOPT_TIMEOUT, 20);

    $raw = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $error = curl_error($handle);
    curl_close($handle);

    $data = null;

    if (is_string($raw) && $raw !== '') {
        $decoded = json_decode($raw, true);
        $data = is_array($decoded) ? $decoded : null;
    }

    return ['status' => $status, 'data' => $data, 'error' => $error];
}

// Returns the id of a created object, or null when the response has no usable id.
function createdId(array $response): ?int
{
    if (isset($response['data']['id']) && is_numeric($response['data']['id'])) {
        return (int) $response['data']['id'];
    }

    // Registration returns {"token": "...", "user": {...}} instead of the user directly.
    if (isset($response['data']['user']['id']) && is_numeric($response['data']['user']['id'])) {
        return (int) $response['data']['user']['id'];
    }

    return null;
}

// Logs in and returns the token; prints FAIL and stops the script when the login does not succeed.
function login(string $baseUrl, string $email, string $password, string $label): string
{
    $response = api($baseUrl, 'POST', '/auth/login', null, ['email' => $email, 'password' => $password]);
    $token = isset($response['data']['token']) && is_string($response['data']['token'])
        ? $response['data']['token']
        : '';
    $detail = 'expected 200 with a token, got ' . $response['status'];

    if ($response['error'] !== '') {
        $detail .= ' (' . $response['error'] . ')';
    }

    check($label, $response['status'] === 200 && $token !== '', $detail);

    if ($response['status'] !== 200 || $token === '') {
        exit(1);
    }

    return $token;
}

// Ids of the rows this script creates; cleared as soon as a row is deleted by a check.
$categoryId = null;
$userId = null;
$adminUserId = null;
$registeredUserId = null;
$recipeId = null;
$planId = null;

// Bearer tokens of the three sample users; assigned by the logins below.
$adminToken = null;
$userToken = null;
$otherUserToken = null;

if ($jwtSecret === '') {
    echo 'FAIL: The JWT secret could not be read from backend/config/config.php' . PHP_EOL;
    exit(1);
}

// --- Logins -------------------------------------------------------------

$adminToken = login($baseUrl, 'admin@forkcast.test', 'Admin123!', 'POST /auth/login as admin@forkcast.test returns 200 with a token');
$userToken = login($baseUrl, 'user1@forkcast.test', 'User123!', 'POST /auth/login as user1@forkcast.test returns 200 with a token');
$otherUserToken = login($baseUrl, 'user2@forkcast.test', 'User123!', 'POST /auth/login as user2@forkcast.test returns 200 with a token');

try {
    // --- Authentication -----------------------------------------------------

    checkStatus(
        'POST /auth/login with a wrong password returns 401',
        api($baseUrl, 'POST', '/auth/login', null, [
            'email' => 'admin@forkcast.test',
            'password' => 'WrongPassword123!',
        ]),
        401
    );

    $unknownEmail = 'api.smoke.unknown.' . substr(md5(uniqid('', true)), 0, 12) . '@forkcast.test';
    checkStatus(
        'POST /auth/login with an unknown email returns 401',
        api($baseUrl, 'POST', '/auth/login', null, [
            'email' => $unknownEmail,
            'password' => 'SmokeTest123!',
        ]),
        401
    );

    $registerEmail = 'api.smoke.register.' . substr(md5(uniqid('', true)), 0, 12) . '@forkcast.test';
    $registerBody = [
        'first_name' => 'Api',
        'last_name' => 'Register',
        'email' => $registerEmail,
        'password' => 'SmokeTest123!',
    ];
    $registerResponse = api($baseUrl, 'POST', '/auth/register', null, $registerBody);
    checkStatus('POST /auth/register with a random email returns 201', $registerResponse, 201);
    $registeredUserId = createdId($registerResponse);

    $registeredToken = isset($registerResponse['data']['token']) && is_string($registerResponse['data']['token'])
        ? $registerResponse['data']['token']
        : null;

    checkStatus(
        'GET /auth/me with the registration token returns 200',
        api($baseUrl, 'GET', '/auth/me', $registeredToken),
        200
    );

    checkStatus(
        'POST /auth/register with the same email returns 400',
        api($baseUrl, 'POST', '/auth/register', null, $registerBody),
        400
    );

    // --- Tokens -------------------------------------------------------------

    checkStatus('GET /auth/me without a token returns 401', api($baseUrl, 'GET', '/auth/me'), 401);

    checkStatus(
        'GET /auth/me with a garbage token returns 401',
        api($baseUrl, 'GET', '/auth/me', 'not-a-real-token'),
        401
    );

    // A correctly signed token whose exp lies in the past must still be rejected.
    $now = time();
    $expiredToken = JWT::encode([
        'iss' => 'forkcast',
        'sub' => 2,
        'role' => 'user',
        'iat' => $now - 7200,
        'exp' => $now - 3600,
    ], $jwtSecret, 'HS256');

    checkStatus(
        'GET /auth/me with an expired token returns 401',
        api($baseUrl, 'GET', '/auth/me', $expiredToken),
        401
    );

    // --- Public info and identification -------------------------------------

    checkStatus('GET / returns 200', api($baseUrl, 'GET', '/'), 200);
    checkStatus('GET /categories without a token returns 401', api($baseUrl, 'GET', '/categories'), 401);
    checkStatus('GET /categories as user 2 returns 200', api($baseUrl, 'GET', '/categories', $userToken), 200);

    // --- Public showcase ----------------------------------------------------

    $recentResponse = api($baseUrl, 'GET', '/public/recipes/recent');
    $recentIsList = is_array($recentResponse['data'])
        && $recentResponse['data'] === array_values($recentResponse['data']);
    check(
        'GET /public/recipes/recent without a token returns 200 and a list',
        $recentResponse['status'] === 200 && $recentIsList,
        'expected 200 with a JSON list, got ' . $recentResponse['status']
    );

    $limitedResponse = api($baseUrl, 'GET', '/public/recipes/recent?limit=99');
    $limitedIsList = is_array($limitedResponse['data'])
        && $limitedResponse['data'] === array_values($limitedResponse['data']);
    $limitedCount = $limitedIsList ? count($limitedResponse['data']) : 0;
    check(
        'GET /public/recipes/recent?limit=99 returns at most 12 items',
        $limitedResponse['status'] === 200 && $limitedIsList && $limitedCount <= 12,
        'expected 200 with at most 12 items, got ' . $limitedResponse['status']
            . ' with ' . $limitedCount . ' items'
    );

    $recentItems = array_merge(
        $recentIsList ? $recentResponse['data'] : [],
        $limitedIsList ? $limitedResponse['data'] : []
    );
    $forbiddenKeys = ['user_id', 'author_first_name', 'author_last_name', 'password_hash', 'email'];
    $leakedKeys = [];

    foreach ($recentItems as $recentItem) {
        if (!is_array($recentItem)) {
            continue;
        }

        foreach ($forbiddenKeys as $forbiddenKey) {
            if (array_key_exists($forbiddenKey, $recentItem)) {
                $leakedKeys[] = $forbiddenKey;
            }
        }
    }

    $leakedKeys = array_values(array_unique($leakedKeys));
    check(
        'GET /public/recipes/recent items contain no private keys',
        $recentIsList && $limitedIsList && $leakedKeys === [],
        $leakedKeys !== []
            ? 'found keys: ' . implode(', ', $leakedKeys)
            : 'one of the responses is not a list'
    );

    $mealResponse = api($baseUrl, 'GET', '/public/meal-of-the-day');

    if ($mealResponse['status'] === 503) {
        skip(
            'GET /public/meal-of-the-day without a token returns 200 with id, name and thumbnail',
            'TheMealDB is unavailable'
        );
        skip(
            'GET /public/meal-of-the-day returns the same id on two consecutive calls',
            'TheMealDB is unavailable'
        );
    } else {
        $mealData = is_array($mealResponse['data']) ? $mealResponse['data'] : [];
        $mealHasKeys = array_key_exists('id', $mealData)
            && array_key_exists('name', $mealData)
            && array_key_exists('thumbnail', $mealData);
        check(
            'GET /public/meal-of-the-day without a token returns 200 with id, name and thumbnail',
            $mealResponse['status'] === 200 && $mealHasKeys,
            'expected 200 with the keys id, name and thumbnail, got ' . $mealResponse['status']
        );

        $secondMealResponse = api($baseUrl, 'GET', '/public/meal-of-the-day');
        $secondMealData = is_array($secondMealResponse['data']) ? $secondMealResponse['data'] : [];
        $firstMealId = $mealData['id'] ?? null;
        $secondMealId = $secondMealData['id'] ?? null;
        check(
            'GET /public/meal-of-the-day returns the same id on two consecutive calls',
            $secondMealResponse['status'] === 200
                && $firstMealId !== null
                && $secondMealId === $firstMealId,
            'first id ' . var_export($firstMealId, true)
                . ', second id ' . var_export($secondMealId, true)
        );
    }

    checkStatus('GET /recipes without a token returns 401', api($baseUrl, 'GET', '/recipes'), 401);

    // --- Categories ---------------------------------------------------------

    checkStatus(
        'POST /categories as user 2 returns 403',
        api($baseUrl, 'POST', '/categories', $userToken, ['name' => 'Not Allowed']),
        403
    );

    checkStatus(
        'POST /categories as admin with a too-short name returns 400',
        api($baseUrl, 'POST', '/categories', $adminToken, ['name' => 'A']),
        400
    );

    $categoryName = 'API Smoke ' . substr(md5(uniqid('', true)), 0, 10);
    $categoryResponse = api($baseUrl, 'POST', '/categories', $adminToken, [
        'name' => $categoryName,
        'description' => 'Temporary category created by the API smoke test.',
    ]);
    checkStatus('POST /categories as admin with a valid unique name returns 201', $categoryResponse, 201);
    $categoryId = createdId($categoryResponse);

    checkStatus(
        'POST /categories with the same name returns 400',
        api($baseUrl, 'POST', '/categories', $adminToken, ['name' => $categoryName]),
        400
    );

    checkStatus(
        'PUT /categories/{id} as admin returns 200',
        api($baseUrl, 'PUT', '/categories/' . $categoryId, $adminToken, [
            'name' => $categoryName . ' Updated',
            'description' => 'Updated by the API smoke test.',
        ]),
        200
    );

    checkStatus(
        'GET /categories/999999999 returns 404',
        api($baseUrl, 'GET', '/categories/999999999', $adminToken),
        404
    );

    checkStatus(
        'DELETE /categories/{id} as admin returns 200',
        api($baseUrl, 'DELETE', '/categories/' . $categoryId, $adminToken),
        200
    );
    $categoryId = null;

    // --- Users --------------------------------------------------------------

    $email = 'api.smoke.' . substr(md5(uniqid('', true)), 0, 12) . '@forkcast.test';
    $userBody = [
        'first_name' => 'Api',
        'last_name' => 'Smoke',
        'email' => $email,
        'password' => 'SmokeTest123!',
    ];

    $userResponse = api($baseUrl, 'POST', '/users', $adminToken, $userBody);
    checkStatus('POST /users as admin with a random email returns 201', $userResponse, 201);
    $userId = createdId($userResponse);

    checkStatus(
        'POST /users with the same email returns 400',
        api($baseUrl, 'POST', '/users', $adminToken, $userBody),
        400
    );

    checkStatus('GET /users as user 2 returns 403', api($baseUrl, 'GET', '/users', $userToken), 403);

    checkStatus(
        'POST /users as user 2 returns 403',
        api($baseUrl, 'POST', '/users', $userToken, [
            'first_name' => 'Api',
            'last_name' => 'Denied',
            'email' => 'api.smoke.denied.' . substr(md5(uniqid('', true)), 0, 12) . '@forkcast.test',
            'password' => 'SmokeTest123!',
        ]),
        403
    );

    checkStatus('GET /users as admin returns 200', api($baseUrl, 'GET', '/users', $adminToken), 200);

    $adminEmail = 'api.smoke.admin.' . substr(md5(uniqid('', true)), 0, 12) . '@forkcast.test';
    $adminUserResponse = api($baseUrl, 'POST', '/users', $adminToken, [
        'first_name' => 'Api',
        'last_name' => 'Admin',
        'email' => $adminEmail,
        'password' => 'SmokeTest123!',
        'role' => 'admin',
    ]);
    checkStatus('POST /users as admin with role admin returns 201', $adminUserResponse, 201);
    $adminUserId = createdId($adminUserResponse);

    checkStatus(
        'DELETE /users/{id} as admin returns 200',
        api($baseUrl, 'DELETE', '/users/' . $adminUserId, $adminToken),
        200
    );
    $adminUserId = null;

    // --- Recipes ------------------------------------------------------------

    $recipeBody = [
        'category_id' => 1,
        'title' => 'API Smoke Recipe ' . substr(md5(uniqid('', true)), 0, 8),
        'instructions' => 'Mix all the ingredients together and cook until done.',
        'prep_time_minutes' => 10,
        'servings' => 2,
        'ingredients' => [
            ['name' => 'Smoke test ingredient', 'measure' => '1 cup'],
        ],
    ];

    $recipeResponse = api($baseUrl, 'POST', '/recipes', $userToken, $recipeBody);
    checkStatus('POST /recipes with valid data returns 201', $recipeResponse, 201);
    $recipeId = createdId($recipeResponse);

    $emptyIngredientsBody = $recipeBody;
    $emptyIngredientsBody['ingredients'] = [];
    checkStatus(
        'POST /recipes with an empty ingredients array returns 400',
        api($baseUrl, 'POST', '/recipes', $userToken, $emptyIngredientsBody),
        400
    );

    checkStatus(
        'PUT /recipes/{id} as user 3 returns 403',
        api($baseUrl, 'PUT', '/recipes/' . $recipeId, $otherUserToken, ['title' => 'Not the owner']),
        403
    );

    checkStatus(
        'DELETE /recipes/{id} as the owner returns 200',
        api($baseUrl, 'DELETE', '/recipes/' . $recipeId, $userToken),
        200
    );
    $recipeId = null;

    // --- Plans and planned meals --------------------------------------------

    // A Monday a few years in the future is guaranteed to be free in the sample data.
    $monday = date('Y-m-d', strtotime('next monday', strtotime('+' . random_int(2, 10) . ' years')));
    $notMonday = date('Y-m-d', strtotime($monday . ' +1 day'));

    checkStatus(
        'POST /plans with a non-Monday date returns 400',
        api($baseUrl, 'POST', '/plans', $userToken, [
            'name' => 'API Smoke Plan',
            'week_start_date' => $notMonday,
        ]),
        400
    );

    $planResponse = api($baseUrl, 'POST', '/plans', $userToken, [
        'name' => 'API Smoke Plan',
        'week_start_date' => $monday,
    ]);
    checkStatus('POST /plans with a free Monday returns 201', $planResponse, 201);
    $planId = createdId($planResponse);

    // Recipe 1 comes from the sample data, so it is independent of the recipe deleted above.
    $mealBody = [
        'recipe_id' => 1,
        'day_of_week' => 1,
        'meal_type' => 'dinner',
        'servings' => 2,
    ];

    checkStatus(
        'POST /plans/{id}/meals into a free slot returns 201',
        api($baseUrl, 'POST', '/plans/' . $planId . '/meals', $userToken, $mealBody),
        201
    );

    checkStatus(
        'POST /plans/{id}/meals into the same slot returns 400',
        api($baseUrl, 'POST', '/plans/' . $planId . '/meals', $userToken, $mealBody),
        400
    );

    checkStatus(
        'GET /plans/{id} as user 3 returns 403',
        api($baseUrl, 'GET', '/plans/' . $planId, $otherUserToken),
        403
    );

    // --- External API --------------------------------------------------------

    $searchResponse = api($baseUrl, 'GET', '/external/meals/search?q=chicken', $userToken);

    if ($searchResponse['status'] === 503) {
        skip('GET /external/meals/search?q=chicken returns 200', 'TheMealDB is unavailable');
    } else {
        checkStatus('GET /external/meals/search?q=chicken returns 200', $searchResponse, 200);
    }

    checkStatus(
        'GET /external/meals/search without parameters returns 400',
        api($baseUrl, 'GET', '/external/meals/search', $userToken),
        400
    );

    // --- Unknown route -------------------------------------------------------

    checkStatus('GET /nothing returns 404', api($baseUrl, 'GET', '/nothing'), 404);
} catch (Throwable $exception) {
    check(
        'Smoke test ran without an unexpected error',
        false,
        get_class($exception) . ': ' . $exception->getMessage()
    );
} finally {
    // Delete the plan first because removing it also removes its planned meals.
    if ($planId !== null) {
        api($baseUrl, 'DELETE', '/plans/' . $planId, $userToken);
    }

    if ($recipeId !== null) {
        api($baseUrl, 'DELETE', '/recipes/' . $recipeId, $userToken);
    }

    if ($categoryId !== null) {
        api($baseUrl, 'DELETE', '/categories/' . $categoryId, $adminToken);
    }

    if ($adminUserId !== null) {
        api($baseUrl, 'DELETE', '/users/' . $adminUserId, $adminToken);
    }

    if ($userId !== null) {
        api($baseUrl, 'DELETE', '/users/' . $userId, $adminToken);
    }

    if ($registeredUserId !== null) {
        api($baseUrl, 'DELETE', '/users/' . $registeredUserId, $adminToken);
    }
}

$totalChecks = $passedChecks + $failedChecks + $skippedChecks;

echo PHP_EOL;
echo 'SUMMARY: ' . $passedChecks . ' passed, ' . $failedChecks . ' failed, '
    . $skippedChecks . ' skipped, ' . $totalChecks . ' checks.' . PHP_EOL;
echo 'RESULT: ' . ($failedChecks > 0 ? 'FAILED' : 'OK') . PHP_EOL;

// The tail of the error log is shown for information only and never changes the result.
$errorLogPath = __DIR__ . '/../logs/error.log';
echo PHP_EOL;
echo 'INFO: last lines of backend/logs/error.log:' . PHP_EOL;

if (is_readable($errorLogPath)) {
    $logLines = file($errorLogPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $logLines = is_array($logLines) ? array_slice($logLines, -10) : [];

    if ($logLines === []) {
        echo 'INFO: (the log file is empty)' . PHP_EOL;
    }

    foreach ($logLines as $logLine) {
        echo 'INFO: ' . $logLine . PHP_EOL;
    }
} else {
    echo 'INFO: (backend/logs/error.log was not found)' . PHP_EOL;
}

exit($failedChecks > 0 ? 1 : 0);
