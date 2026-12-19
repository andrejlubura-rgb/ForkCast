<?php

// Read-only data for the public showcase on the home page: recent recipes and the meal of the day.
class ShowcaseService
{
    // Maximum length of the summary taken from the instructions.
    private const SUMMARY_LENGTH = 140;

    // Smallest and largest number of recent recipes that may be requested.
    private const MIN_RECIPES = 1;
    private const MAX_RECIPES = 12;

    // Prefix of the daily cache files for the meal of the day.
    private const CACHE_PREFIX = 'forkcast_meal_of_the_day_';

    // DAO used for the recent recipes.
    private RecipeDao $dao;

    // Creates the DAO used by this service.
    public function __construct()
    {
        $this->dao = new RecipeDao();
    }

    // Returns the newest recipes as small public cards: no user ids, author names or instructions.
    public function recentRecipes(int $limit = 8): array
    {
        if ($limit < self::MIN_RECIPES) {
            $limit = self::MIN_RECIPES;
        }

        if ($limit > self::MAX_RECIPES) {
            $limit = self::MAX_RECIPES;
        }

        $rows = $this->dao->search(null, null, null, $limit, 0);
        $recipes = [];

        foreach ($rows as $row) {
            $recipes[] = [
                'id' => (int) $row['id'],
                'title' => (string) $row['title'],
                'category_name' => (string) $row['category_name'],
                'prep_time_minutes' => (int) $row['prep_time_minutes'],
                'servings' => (int) $row['servings'],
                'image_url' => $row['image_url'] === null ? null : (string) $row['image_url'],
                'summary' => $this->summary($row['instructions'] ?? null),
            ];
        }

        return $recipes;
    }

    // Returns the meal of the day, cached in a daily file so TheMealDB is called at most once a day.
    public function mealOfTheDay(): array
    {
        $file = $this->cacheFile();
        $cached = $this->readCache($file);

        if ($cached !== null) {
            return $cached;
        }

        // A TheMealDB failure stays an ApiException 503 and is never cached.
        $meal = (new MealDbService())->random();

        $reduced = [
            'id' => $meal['id'] ?? null,
            'name' => $meal['name'] ?? null,
            'category' => $meal['category'] ?? null,
            'area' => $meal['area'] ?? null,
            'thumbnail' => $meal['thumbnail'] ?? null,
            'summary' => $this->summary($meal['instructions'] ?? null),
        ];

        $this->writeCache($file, $reduced);

        return $reduced;
    }

    // Returns the cached meal of the day when the file exists and holds valid JSON, otherwise null.
    private function readCache(string $file): ?array
    {
        if (!is_file($file)) {
            return null;
        }

        $raw = @file_get_contents($file);

        if ($raw === false) {
            return null;
        }

        $decoded = json_decode($raw, true);

        return is_array($decoded) ? $decoded : null;
    }

    // Writes the meal of the day and removes the cache files of earlier days; cache failures never throw.
    private function writeCache(string $file, array $meal): void
    {
        try {
            $json = json_encode($meal, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

            if ($json === false) {
                return;
            }

            if (@file_put_contents($file, $json, LOCK_EX) !== false) {
                $this->removeOlderCacheFiles($file);
            }
        } catch (Throwable $exception) {
            // The cache must never break the response.
        }
    }

    // Deletes the meal of the day cache files of earlier days from the temp folder.
    private function removeOlderCacheFiles(string $currentFile): void
    {
        $files = glob($this->cacheFolder() . self::CACHE_PREFIX . '*.json') ?: [];

        foreach ($files as $oldFile) {
            if ($oldFile !== $currentFile) {
                @unlink($oldFile);
            }
        }
    }

    // Returns the path of today's cache file, named forkcast_meal_of_the_day_YYYYMMDD.json.
    private function cacheFile(): string
    {
        return $this->cacheFolder() . self::CACHE_PREFIX . date('Ymd') . '.json';
    }

    // Returns the system temp folder with a trailing separator.
    private function cacheFolder(): string
    {
        return rtrim(sys_get_temp_dir(), '/\\') . DIRECTORY_SEPARATOR;
    }

    // Returns the first 140 characters of the instructions, plus "..." when the text was cut.
    private function summary($instructions): string
    {
        if (!is_string($instructions) || $instructions === '') {
            return '';
        }

        if (mb_strlen($instructions) <= self::SUMMARY_LENGTH) {
            return $instructions;
        }

        return mb_substr($instructions, 0, self::SUMMARY_LENGTH) . '...';
    }
}
