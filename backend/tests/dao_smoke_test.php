<?php

declare(strict_types=1);

// Command-line smoke test for the DAO layer.
// It creates every row it needs inside one transaction that is rolled back at the end,
// so it does not depend on existing rows and leaves the database unchanged.
// Run from the project root with: php backend/tests/dao_smoke_test.php

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require __DIR__ . '/../bootstrap.php';

$passedChecks = 0;
$failedChecks = 0;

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
    $message = 'FAIL: ' . $label;

    if ($detail !== '') {
        $message .= ' -> ' . $detail;
    }

    echo $message . PHP_EOL;
}

// Passes only when the action throws a PDOException, as the database constraints require.
function checkThrowsPdoException(string $label, callable $action): void
{
    try {
        $action();
    } catch (PDOException $exception) {
        check($label, true);

        return;
    } catch (Throwable $exception) {
        check($label, false, 'threw ' . get_class($exception) . ' instead of PDOException');

        return;
    }

    check($label, false, 'no exception was thrown');
}

// Compares one field of a row with an expected value.
function fieldEquals(?array $row, string $field, $expected): bool
{
    return is_array($row)
        && array_key_exists($field, $row)
        && (string) $row[$field] === (string) $expected;
}

// Finds a row by id in the result of getAll() or a related list method.
function findRowById(array $rows, int $id): ?array
{
    foreach ($rows as $row) {
        if ((int) $row['id'] === $id) {
            return $row;
        }
    }

    return null;
}

// Finds a row by its name column, used for ingredients and shopping list entries.
function findRowByName(array $rows, string $name): ?array
{
    foreach ($rows as $row) {
        if (isset($row['name']) && $row['name'] === $name) {
            return $row;
        }
    }

    return null;
}

$connection = null;

try {
    $connection = Database::connect();
    $connection->beginTransaction();

    // --- Fixtures ------------------------------------------------------------
    // Every fixture carries a random suffix, so the test never collides with existing rows.

    $suffix = bin2hex(random_bytes(4));

    $userDao = new UserDao();
    $categoryDao = new CategoryDao();
    $recipeDao = new RecipeDao();
    $ingredientDao = new RecipeIngredientDao();
    $mealPlanDao = new MealPlanDao();
    $plannedMealDao = new PlannedMealDao();

    $userEmail = 'smoke.test.' . $suffix . '@forkcast.test';
    $userId = $userDao->insert([
        'first_name' => 'Smoke',
        'last_name' => 'Tester',
        'email' => $userEmail,
        'password_hash' => password_hash('SmokeTest123!', PASSWORD_DEFAULT),
        'role' => 'user',
    ]);
    check('UserDao::insert returns the new user id', $userId > 0, 'id: ' . $userId);

    $categoryName = 'Smoke Test Category ' . $suffix;
    $categoryId = $categoryDao->insert([
        'name' => $categoryName,
        'description' => 'Created by the DAO smoke test.',
    ]);
    check('CategoryDao::insert returns the new category id', $categoryId > 0, 'id: ' . $categoryId);

    $recipeTitle = 'Smoke Test Recipe ' . $suffix;
    $recipeId = $recipeDao->insert([
        'user_id' => $userId,
        'category_id' => $categoryId,
        'title' => $recipeTitle,
        'instructions' => 'Mix the ingredients and cook until done.',
        'prep_time_minutes' => 10,
        'servings' => 2,
        'source' => 'own',
    ]);
    check('RecipeDao::insert returns the new recipe id', $recipeId > 0, 'id: ' . $recipeId);

    $flourName = 'Smoke Test Flour ' . $suffix;
    $milkName = 'Smoke Test Milk ' . $suffix;
    $flourId = $ingredientDao->insert([
        'recipe_id' => $recipeId,
        'name' => $flourName,
        'measure' => '200 g',
    ]);
    $milkId = $ingredientDao->insert([
        'recipe_id' => $recipeId,
        'name' => $milkName,
        'measure' => '300 ml',
    ]);
    check(
        'RecipeIngredientDao::insert returns both new ingredient ids',
        $flourId > 0 && $milkId > 0,
        'ids: ' . $flourId . ', ' . $milkId
    );

    // 2030-01-07 is a Monday, and the new user has no other plan in that week.
    $planWeekStart = '2030-01-07';
    $planName = 'Smoke Test Plan ' . $suffix;
    $planId = $mealPlanDao->insert([
        'user_id' => $userId,
        'name' => $planName,
        'week_start_date' => $planWeekStart,
    ]);
    check('MealPlanDao::insert returns the new plan id', $planId > 0, 'id: ' . $planId);

    // Two different slots: Monday dinner and Wednesday lunch.
    $mondayDinnerId = $plannedMealDao->insert([
        'plan_id' => $planId,
        'recipe_id' => $recipeId,
        'day_of_week' => 1,
        'meal_type' => 'dinner',
        'servings' => 2,
    ]);
    $wednesdayLunchId = $plannedMealDao->insert([
        'plan_id' => $planId,
        'recipe_id' => $recipeId,
        'day_of_week' => 3,
        'meal_type' => 'lunch',
        'servings' => 2,
    ]);
    check(
        'PlannedMealDao::insert returns both new planned meal ids',
        $mondayDinnerId > 0 && $wednesdayLunchId > 0,
        'ids: ' . $mondayDinnerId . ', ' . $wednesdayLunchId
    );

    // --- UserDao -------------------------------------------------------------

    $user = $userDao->getById($userId);
    check(
        'UserDao::getById returns the inserted user',
        $user !== null && $user['email'] === $userEmail
    );

    $userDao->update($userId, ['first_name' => 'Updated']);
    check(
        'UserDao::update changes first_name',
        fieldEquals($userDao->getById($userId), 'first_name', 'Updated')
    );

    check(
        'UserDao::getAll contains the inserted user',
        findRowById($userDao->getAll(1000), $userId) !== null
    );

    $userByEmail = $userDao->getByEmail($userEmail);
    check(
        'UserDao::getByEmail returns the inserted user',
        $userByEmail !== null && (int) $userByEmail['id'] === $userId
    );

    // --- CategoryDao ---------------------------------------------------------

    $category = $categoryDao->getById($categoryId);
    check(
        'CategoryDao::getById returns the inserted category',
        $category !== null && $category['name'] === $categoryName
    );

    $categoryDao->update($categoryId, ['description' => 'Updated by the DAO smoke test.']);
    check(
        'CategoryDao::update changes description',
        fieldEquals($categoryDao->getById($categoryId), 'description', 'Updated by the DAO smoke test.')
    );

    check(
        'CategoryDao::getAll contains the inserted category',
        findRowById($categoryDao->getAll(1000), $categoryId) !== null
    );

    $categoryByName = $categoryDao->getByName($categoryName);
    check(
        'CategoryDao::getByName returns the inserted category',
        $categoryByName !== null && (int) $categoryByName['id'] === $categoryId
    );

    // --- RecipeDao -----------------------------------------------------------

    $recipe = $recipeDao->getById($recipeId);
    check(
        'RecipeDao::getById returns the inserted recipe',
        $recipe !== null
            && $recipe['title'] === $recipeTitle
            && (int) $recipe['user_id'] === $userId
            && (int) $recipe['category_id'] === $categoryId
    );

    $updatedRecipeTitle = 'Smoke Test Recipe Updated ' . $suffix;
    $recipeDao->update($recipeId, ['title' => $updatedRecipeTitle]);
    check(
        'RecipeDao::update changes title',
        fieldEquals($recipeDao->getById($recipeId), 'title', $updatedRecipeTitle)
    );

    check(
        'RecipeDao::getAll contains the inserted recipe',
        findRowById($recipeDao->getAll(1000), $recipeId) !== null
    );

    $textResults = $recipeDao->search('Smoke Test Recipe Updated', null, null);
    check(
        'RecipeDao::search with text only finds the recipe',
        findRowById($textResults, $recipeId) !== null
    );

    $categoryResults = $recipeDao->search(null, $categoryId, null);
    check(
        'RecipeDao::search with category only finds the recipe',
        count($categoryResults) === 1 && findRowById($categoryResults, $recipeId) !== null,
        'rows: ' . count($categoryResults)
    );

    $bothResults = $recipeDao->search('Smoke', $categoryId, $userId);
    check(
        'RecipeDao::search with text, category and user finds the recipe',
        count($bothResults) === 1 && findRowById($bothResults, $recipeId) !== null,
        'rows: ' . count($bothResults)
    );

    // --- RecipeIngredientDao -------------------------------------------------

    $ingredient = $ingredientDao->getById($flourId);
    check(
        'RecipeIngredientDao::getById returns the inserted ingredient',
        $ingredient !== null && $ingredient['name'] === $flourName
    );

    $ingredientDao->update($flourId, ['measure' => '250 g']);
    check(
        'RecipeIngredientDao::update changes measure',
        fieldEquals($ingredientDao->getById($flourId), 'measure', '250 g')
    );

    check(
        'RecipeIngredientDao::getAll contains the inserted ingredient',
        findRowById($ingredientDao->getAll(1000), $flourId) !== null
    );

    $recipeIngredients = $ingredientDao->getByRecipeId($recipeId);
    check(
        'RecipeIngredientDao::getByRecipeId returns both ingredients',
        count($recipeIngredients) === 2
            && findRowById($recipeIngredients, $flourId) !== null
            && findRowById($recipeIngredients, $milkId) !== null,
        'rows: ' . count($recipeIngredients)
    );

    $ingredientCount = $ingredientDao->countByRecipeId($recipeId);
    check(
        'RecipeIngredientDao::countByRecipeId counts both ingredients',
        $ingredientCount === 2,
        'count: ' . $ingredientCount
    );

    // --- MealPlanDao ---------------------------------------------------------

    $plan = $mealPlanDao->getById($planId);
    check(
        'MealPlanDao::getById returns the inserted plan',
        $plan !== null
            && $plan['name'] === $planName
            && fieldEquals($plan, 'week_start_date', $planWeekStart)
    );

    $mealPlanDao->update($planId, ['name' => $planName . ' Updated']);
    check(
        'MealPlanDao::update changes name',
        fieldEquals($mealPlanDao->getById($planId), 'name', $planName . ' Updated')
    );

    check(
        'MealPlanDao::getAll contains the inserted plan',
        findRowById($mealPlanDao->getAll(1000), $planId) !== null
    );

    $planByWeek = $mealPlanDao->getByUserAndWeek($userId, $planWeekStart);
    check(
        'MealPlanDao::getByUserAndWeek returns the inserted plan',
        $planByWeek !== null && (int) $planByWeek['id'] === $planId
    );

    // --- PlannedMealDao ------------------------------------------------------

    $plannedMeal = $plannedMealDao->getById($mondayDinnerId);
    check(
        'PlannedMealDao::getById returns the inserted planned meal',
        $plannedMeal !== null
            && (int) $plannedMeal['plan_id'] === $planId
            && (int) $plannedMeal['recipe_id'] === $recipeId
    );

    $plannedMealDao->update($mondayDinnerId, ['servings' => 3]);
    check(
        'PlannedMealDao::update changes servings',
        fieldEquals($plannedMealDao->getById($mondayDinnerId), 'servings', 3)
    );

    check(
        'PlannedMealDao::getAll contains the inserted planned meal',
        findRowById($plannedMealDao->getAll(1000), $mondayDinnerId) !== null
    );

    $plannedMealBySlot = $plannedMealDao->getBySlot($planId, 1, 'dinner');
    check(
        'PlannedMealDao::getBySlot returns the inserted planned meal',
        $plannedMealBySlot !== null && (int) $plannedMealBySlot['id'] === $mondayDinnerId
    );

    check(
        'PlannedMealDao::getBySlot returns null for an empty slot',
        $plannedMealDao->getBySlot($planId, 7, 'snack') === null
    );

    $mealsByPlan = $plannedMealDao->getByPlanId($planId);
    $mondayRow = findRowById($mealsByPlan, $mondayDinnerId);
    check(
        'PlannedMealDao::getByPlanId returns both planned meals',
        count($mealsByPlan) === 2
            && $mondayRow !== null
            && findRowById($mealsByPlan, $wednesdayLunchId) !== null
            && fieldEquals($mondayRow, 'recipe_title', $updatedRecipeTitle),
        'rows: ' . count($mealsByPlan)
    );

    $mealsForRecipe = $plannedMealDao->countByRecipeId($recipeId);
    check(
        'PlannedMealDao::countByRecipeId counts both planned meals',
        $mealsForRecipe === 2,
        'count: ' . $mealsForRecipe
    );

    $shoppingList = $plannedMealDao->getShoppingList($planId);
    $flourLine = findRowByName($shoppingList, $flourName);
    $milkLine = findRowByName($shoppingList, $milkName);
    check(
        'PlannedMealDao::getShoppingList groups the fixture ingredients',
        count($shoppingList) === 2
            && $flourLine !== null
            && $milkLine !== null
            && array_key_exists('measures', $flourLine)
            && fieldEquals($flourLine, 'times_used', 2),
        'rows: ' . count($shoppingList)
    );

    // --- Database constraint checks ------------------------------------------

    checkThrowsPdoException(
        'UserDao::insert fails with an email that already exists',
        function () use ($userDao, $userEmail): void {
            $userDao->insert([
                'first_name' => 'Duplicate',
                'last_name' => 'Email',
                'email' => $userEmail,
                'password_hash' => password_hash('SmokeTest123!', PASSWORD_DEFAULT),
                'role' => 'user',
            ]);
        }
    );

    checkThrowsPdoException(
        'CategoryDao::delete fails while the fixture recipe uses the category',
        function () use ($categoryDao, $categoryId): void {
            $categoryDao->delete($categoryId);
        }
    );

    checkThrowsPdoException(
        'PlannedMealDao::insert fails on an occupied slot',
        function () use ($plannedMealDao, $planId, $recipeId): void {
            $plannedMealDao->insert([
                'plan_id' => $planId,
                'recipe_id' => $recipeId,
                'day_of_week' => 1,
                'meal_type' => 'dinner',
                'servings' => 2,
            ]);
        }
    );

    // --- Delete checks -------------------------------------------------------
    // Reverse dependency order, so the foreign keys never block a delete.

    check(
        'RecipeIngredientDao::delete removes the first ingredient',
        $ingredientDao->delete($flourId)
    );
    check(
        'RecipeIngredientDao::delete removes the second ingredient',
        $ingredientDao->delete($milkId)
    );
    check(
        'RecipeIngredientDao::getById returns null after delete',
        $ingredientDao->getById($flourId) === null
    );

    check(
        'PlannedMealDao::delete removes the Monday dinner',
        $plannedMealDao->delete($mondayDinnerId)
    );
    check(
        'PlannedMealDao::delete removes the Wednesday lunch',
        $plannedMealDao->delete($wednesdayLunchId)
    );
    check(
        'PlannedMealDao::getById returns null after delete',
        $plannedMealDao->getById($mondayDinnerId) === null
    );

    check('RecipeDao::delete removes the inserted recipe', $recipeDao->delete($recipeId));
    check('RecipeDao::getById returns null after delete', $recipeDao->getById($recipeId) === null);

    check('MealPlanDao::delete removes the inserted plan', $mealPlanDao->delete($planId));
    check('MealPlanDao::getById returns null after delete', $mealPlanDao->getById($planId) === null);

    check('CategoryDao::delete removes the inserted category', $categoryDao->delete($categoryId));
    check('CategoryDao::getById returns null after delete', $categoryDao->getById($categoryId) === null);

    check('UserDao::delete removes the inserted user', $userDao->delete($userId));
    check('UserDao::getById returns null after delete', $userDao->getById($userId) === null);
} catch (Throwable $exception) {
    check(
        'Smoke test ran without an unexpected error',
        false,
        get_class($exception) . ': ' . $exception->getMessage()
    );
} finally {
    if ($connection instanceof PDO && $connection->inTransaction()) {
        $connection->rollBack();
    }
}

$totalChecks = $passedChecks + $failedChecks;

echo PHP_EOL;
echo 'SUMMARY: ' . $passedChecks . ' passed, ' . $failedChecks . ' failed, '
    . $totalChecks . ' checks.' . PHP_EOL;
echo 'RESULT: ' . ($failedChecks > 0 ? 'FAILED' : 'OK')
    . ' (all database changes rolled back)' . PHP_EOL;

exit($failedChecks > 0 ? 1 : 0);
