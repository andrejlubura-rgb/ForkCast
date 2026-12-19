<?php

// OpenAPI documentation for the public showcase endpoints; no authentication is required.
// The methods are documentation only: swagger-php reads the attributes and never calls them.
use OpenApi\Attributes as OA;

class PublicApi
{
    // GET /public/recipes/recent: the newest recipes as public showcase cards for the home page.
    #[OA\Get(
        path: '/public/recipes/recent',
        tags: ['Public'],
        summary: 'List recent recipes',
        description: 'Returns the newest recipes as public showcase cards with a short summary. No authentication needed.',
        security: [],
        parameters: [
            new OA\Parameter(
                name: 'limit',
                in: 'query',
                required: false,
                description: 'Number of recipes to return, 1 to 12. Default 8; values outside this range are clamped.',
                schema: new OA\Schema(type: 'integer', default: 8, minimum: 1, maximum: 12)
            ),
        ],
        responses: [
            new OA\Response(
                response: 200,
                description: 'The newest recipes as showcase cards.',
                content: new OA\JsonContent(
                    type: 'array',
                    items: new OA\Items(ref: '#/components/schemas/ShowcaseRecipe')
                )
            ),
        ]
    )]
    public function recentRecipes(): void
    {
    }

    // GET /public/meal-of-the-day: one cached TheMealDB meal for the public home page.
    #[OA\Get(
        path: '/public/meal-of-the-day',
        tags: ['Public'],
        summary: 'Get the meal of the day',
        description: 'Returns one simplified TheMealDB meal, cached for the day, for the public showcase. No authentication needed.',
        security: [],
        responses: [
            new OA\Response(
                response: 200,
                description: 'The meal of the day.',
                content: new OA\JsonContent(ref: '#/components/schemas/ShowcaseMeal')
            ),
            new OA\Response(
                response: 503,
                description: 'TheMealDB is unavailable. Returns the friendly message from docs/API.md.',
                content: new OA\JsonContent(ref: '#/components/schemas/Error')
            ),
        ]
    )]
    public function mealOfTheDay(): void
    {
    }
}
