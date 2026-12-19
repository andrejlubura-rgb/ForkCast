<?php

// GET /public/recipes/recent: the newest recipes for the public home page; no authentication.
Flight::route('GET /public/recipes/recent', function () {
    $limit = isset($_GET['limit']) ? (int) $_GET['limit'] : 8;

    Flight::json((new ShowcaseService())->recentRecipes($limit));
});

// GET /public/meal-of-the-day: one cached meal of the day from TheMealDB; no authentication.
Flight::route('GET /public/meal-of-the-day', function () {
    Flight::json((new ShowcaseService())->mealOfTheDay());
});
