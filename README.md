# ForkCast

**Plan your week, one plate at a time.**

ForkCast is a single-page web application for planning meals. Users save recipes (their own or imported from TheMealDB), arrange them in a weekly meal plan, and get a shopping list built from the ingredients of the planned meals.

> **Status:** Milestone 4 completed (JWT authentication, role-based authorization, middleware, info and error logs, and the frontend connected to the REST API). Milestone 5 (frontend validations, frontend MVC cleanup and deployment) is still to come. Sections marked `TODO` are filled in as the milestones are completed.

## Features

- Register, log in and log out (JWT); the interface changes with the user's role
- Browse, search and filter recipes by category, with paging
- Create, edit and delete your own recipes with a dynamic ingredient list
- Discover recipes from TheMealDB (search, filter, random) and import them into your collection
- Build a weekly plan (day x breakfast / lunch / dinner / snack) and see it on the home page
- Generate a shopping list from the planned meals
- Admin area: manage categories and users
- Role-based access: users manage their own content, admins manage everything
- Guests see a public showcase on the home page (recent recipes and a meal of the day) without logging in

## Technology stack

| Part | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, jQuery 3.7.1, Bootstrap 5.3.3, single-page application with a hash router |
| Backend | PHP, FlightPHP (REST API, installed with Composer), PDO |
| Database | MySQL (MariaDB in XAMPP) |
| Authentication | JWT (HS256, `firebase/php-jwt`), passwords hashed with `password_hash()` |
| API documentation | OpenAPI (swagger-php attributes) and Swagger UI |
| External API | TheMealDB |
| Local server | XAMPP (Apache + MySQL) |

## Entities and relationships

| Entity | Description |
|---|---|
| `users` | Registered people, with a role (`admin` or `user`) |
| `categories` | Recipe categories (Beef, Dessert, Vegan, ...) |
| `recipes` | Recipes written by users or imported from TheMealDB |
| `recipe_ingredients` | The ingredients (name and measure) of a recipe |
| `meal_plans` | A user's plan for one week |
| `planned_meals` | One recipe placed in one slot (day and meal type) of a plan |

**Relationships**

- A user writes many recipes (1:N).
- A category contains many recipes (1:N).
- A recipe has many ingredients (1:N).
- A user owns many meal plans (1:N).
- A meal plan contains many planned meals (1:N).
- A recipe can be planned many times (1:N). Through `planned_meals`, plans and recipes form a many-to-many relationship.

The full Entity-Relationship Diagram of this project, with constraints and deletion rules in [docs/ERD.md](docs/ERD.md):

![ForkCast ERD](docs/ERD.png)

## Database

The schema and the sample data are in [backend/database/forkcast.sql](backend/database/forkcast.sql). It creates the `forkcast` database with these 6 tables (InnoDB, utf8mb4).

**Constraints**

- Unique: `users.email`, `categories.name`, (`recipes.user_id`, `recipes.external_id`), (`meal_plans.user_id`, `meal_plans.week_start_date`) and (`planned_meals.plan_id`, `planned_meals.day_of_week`, `planned_meals.meal_type`).
- Checks: `recipes.prep_time_minutes` between 1 and 600, `recipes.servings` between 1 and 20, `planned_meals.day_of_week` between 1 and 7.
- Deleting a user, a recipe or a plan also deletes what belongs to it (`ON DELETE CASCADE`). A category that has recipes, and a recipe used in a plan, cannot be deleted (`ON DELETE RESTRICT`).

**Sample data:** 3 users, 14 categories (the TheMealDB category names), 8 recipes with ingredients, 2 meal plans and 8 planned meals.

## Backend architecture

Every request follows the same path:

```
request -> .htaccess -> index.php -> middleware (log, auth, role) -> route -> service -> DAO -> database
                                                                        |
                                                          response (JSON) <- route
```

| Layer | Folder | Responsibility |
|---|---|---|
| Entry point | `backend/index.php` | Starts FlightPHP, registers the middleware and the routes in groups (public and protected) |
| Middleware | `backend/middleware/` | Authentication (401), role check (403), request logging, error handling, `CurrentUser` and `Logger` |
| Routes | `backend/routes/` | Read the JSON body, call one service method, return JSON with the right status code. No SQL. |
| Services | `backend/services/` | Validation, ownership rules and business rules. The only layer that calls DAOs. |
| DAO | `backend/dao/` | SQL with PDO prepared statements only, no business logic |
| Support | `backend/exceptions/` | `ApiException`: an error with an HTTP status |

**Services:** `UserService`, `CategoryService`, `RecipeService`, `RecipeIngredientService`, `MealPlanService`, `PlannedMealService`, `MealDbService` (the external API), `AuthService` and `JwtService` (login, registration, tokens) and `ShowcaseService` (public data for guests). `Validator` and `Access` are shared helpers for input validation and ownership/role checks.

**Business rules**

- Only the owner of a recipe or an admin can edit or delete it.
- A recipe used in a plan cannot be deleted; a category with recipes cannot be deleted.
- Creating or changing a recipe and its ingredients happens in one database transaction.
- The last ingredient of a recipe cannot be deleted.
- A plan starts on a Monday; one plan per user per week.
- One meal per plan slot (day and meal type).
- Importing the same TheMealDB meal twice returns the existing recipe.

## Authentication and authorization

**Registration and login**

- `POST /auth/register` creates a user with the role `user`. The password is stored only as a hash (`password_hash()`) and the response contains a token and the user, never the hash.
- `POST /auth/login` checks the password with `password_verify()`. An unknown email and a wrong password give the same `401 Invalid email or password`, so the response does not reveal which emails exist.
- The token is a JWT (HS256) with the claims `sub` (user id), `role`, `iat` and `exp` (valid for 24 hours). The secret and the lifetime come from `backend/config/config.php`.

**Protected routes**

- Every route except `GET /`, `POST /auth/register`, `POST /auth/login` and the two public showcase routes needs the header `Authorization: Bearer <token>`.
- A missing, invalid or expired token gives **401**. The authentication middleware also loads the user from the database on every request, so the current role is always read from the database (a deleted or demoted user loses access immediately).

**Authorization**

- **Role middleware:** `RoleMiddleware(['admin'])` is attached to the admin-only routes: `GET /users`, `POST /users`, `DELETE /users/{id}`, and `POST`, `PUT` and `DELETE` on `/categories`. Another role gets **403**.
- **Ownership rules** (own recipes, own plans, own profile) are checked in the services and also give **403**.

**Middleware**

| Middleware | What it does |
|---|---|
| `AuthMiddleware` | Verifies the JWT, loads the user, answers 401 |
| `RoleMiddleware` | Reusable role check, answers 403 |
| `RequestLogMiddleware` | Writes every request to the info log (also for public routes and unknown URLs) |
| `ErrorHandlerMiddleware` | Catches unhandled exceptions, writes them to the error log and answers with a JSON error without stack traces, SQL or file paths |

## Logging

Logs are written by `Logger` to `backend/logs/info.log` and `backend/logs/error.log` (the folder is not committed).

| Log | Contents |
|---|---|
| `info.log` | Every request (method, route, status, user, role, duration), successful logins and registrations, successful TheMealDB calls |
| `error.log` | Unhandled exceptions and database errors (class, message, file and line), failed logins (email and IP, never the password), rejected requests (401 and 403, with the reason), TheMealDB failures |

Example lines:

```
[2026-12-20 14:05:12] INFO GET /recipes 200 user=2 role=user 35ms
[2026-12-20 14:05:13] INFO POST /auth/login 200 user=- role=- 61ms
[2026-12-20 14:05:20] ERROR GET /users 403 user=2 role=user You are not allowed to do this
[2026-12-20 14:05:31] ERROR Failed login for email=nobody@example.com ip=127.0.0.1
```

Passwords, tokens and the JWT secret are never logged.

## REST API

The full specification is in [docs/API.md](docs/API.md), and the interactive documentation is the Swagger page (see below). All requests and responses are JSON. Lists accept `limit` (default 20, maximum 100) and `offset`, except `GET /categories`, which returns every category.

**Status codes**

| Code | Meaning |
|---|---|
| 200 | OK (GET, PUT, DELETE) |
| 201 | Created (POST) |
| 400 | Invalid input or a business rule is violated |
| 401 | Missing, invalid or expired token, or wrong login |
| 403 | The user is not allowed to do this |
| 404 | Not found |
| 500 | Unexpected error (generic message, details only in the error log) |
| 503 | TheMealDB is unavailable |

Errors look like `{"error": "message"}`, and validation errors add `"errors": {"field": "message"}`. Responses never contain stack traces, SQL or file paths.

### Endpoints (38)

**Authentication**

| Method | Path | Access |
|---|---|---|
| POST | `/auth/register` | public |
| POST | `/auth/login` | public |
| GET | `/auth/me` | user |

**Users**

| Method | Path | Access |
|---|---|---|
| GET | `/users` | admin |
| GET | `/users/{id}` | self or admin |
| POST | `/users` (with an optional role) | admin |
| PUT | `/users/{id}` | self or admin (only an admin can change a role) |
| DELETE | `/users/{id}` | admin |

**Categories**

| Method | Path | Access |
|---|---|---|
| GET | `/categories` | user |
| GET | `/categories/{id}` | user |
| POST | `/categories` | admin |
| PUT | `/categories/{id}` | admin |
| DELETE | `/categories/{id}` | admin |

**Recipes and ingredients**

| Method | Path | Access |
|---|---|---|
| GET | `/recipes` (query: `search`, `category_id`, `mine`, `limit`, `offset`) | user |
| GET | `/recipes/{id}` | user |
| POST | `/recipes` | user |
| PUT | `/recipes/{id}` | owner or admin |
| DELETE | `/recipes/{id}` | owner or admin |
| POST | `/recipes/import/{externalId}` | user |
| GET | `/recipes/{id}/ingredients` | user |
| POST | `/recipes/{id}/ingredients` | owner or admin |
| PUT | `/ingredients/{id}` | owner or admin |
| DELETE | `/ingredients/{id}` | owner or admin |

**Meal plans and planned meals**

| Method | Path | Access |
|---|---|---|
| GET | `/plans` | user (own plans; admin sees all) |
| GET | `/plans/{id}` | owner or admin |
| POST | `/plans` | user |
| PUT | `/plans/{id}` | owner or admin |
| DELETE | `/plans/{id}` | owner or admin |
| GET | `/plans/{id}/shopping-list` | owner or admin |
| GET | `/plans/{id}/meals` | owner or admin |
| POST | `/plans/{id}/meals` | owner or admin |
| PUT | `/planned-meals/{id}` | owner or admin |
| DELETE | `/planned-meals/{id}` | owner or admin |

**External API (TheMealDB)**

| Method | Path | Access |
|---|---|---|
| GET | `/external/meals/search` (exactly one of `q`, `category`, `area`, `ingredient`) | user |
| GET | `/external/meals/random` | user |
| GET | `/external/meals/{id}` | user |

**Public showcase (for guests)**

| Method | Path | Access |
|---|---|---|
| GET | `/public/recipes/recent` (query: `limit`, 1 to 12) | public |
| GET | `/public/meal-of-the-day` | public |

The showcase returns only a short list of fields (title, category, times, picture, a short summary) and no user data. The meal of the day is the same for everybody for a whole day.

`GET /` returns the API name and version.

## API documentation (Swagger)

Every endpoint is documented with OpenAPI. Start Apache and open:

**http://localhost/forkcast/ForkCast/backend/swagger/**

To try protected endpoints: run `POST /auth/login` with one of the test accounts below, copy the `token` from the response, click **Authorize**, paste the token and use **Try it out** on any endpoint.

The documentation is written as PHP attributes in `backend/openapi/` and the specification file is generated into `backend/swagger/openapi.json`. To regenerate it after a change (needs PHP 8.1 or newer):

```powershell
cd backend
composer dump-autoload
composer docs
```

## Frontend

The frontend is a single-page application written in plain HTML, CSS and JavaScript (jQuery and Bootstrap). It contains no PHP and talks to the backend only with AJAX.

| Part | Folder | Responsibility |
|---|---|---|
| Shell | `frontend/index.html` | Navbar, the `#app` container, the footer and the scripts |
| Router | `frontend/js/router.js` | Hash routes (`#recipes`, `#recipe?id=3`), loads each view once, guards (login required, admin only) and the page lifecycle |
| Services | `frontend/js/services/` | The only code that calls the API: `ApiClient` (adds the token, handles 401 and 403), `AuthService`, and one service per entity |
| Pages | `frontend/js/pages/` | One controller per view: loads data, renders it and handles the events |
| Helpers | `frontend/js/ui.js` | Escaping of API values, notifications, recipe pictures |
| Views | `frontend/views/` | One HTML fragment per page |

**How login works in the browser**

- The token and the user are stored in `localStorage`. The token is sent with every request in the `Authorization` header.
- On a **401** the user is sent to the login page; on a **403** a message "You are not allowed to do this" is shown.
- The navbar and the pages follow the role: guests see Login and Register, users see the app, and only admins see the Admin menu and the admin pages. Edit and delete buttons appear only for the owner of a recipe or an admin. Hiding things in the interface is only for convenience; the real checks are in the backend.
- Every value that comes from the API is escaped before it is placed into the page.

**Views**

| View | What it does |
|---|---|
| `home` | Hero, meal of the day, recently added recipes and a preview of this week's plan (guests see the public showcase) |
| `login`, `register` | Authentication forms |
| `recipes` | Search, category filter, All and My recipes tabs, Previous/Next paging |
| `recipe` | Recipe details, ingredients and instructions as steps, add to plan, edit and delete |
| `recipe-form` | Create or edit a recipe with a dynamic ingredient list |
| `discover` | Search TheMealDB (by name, category, area or ingredient), random meal, details and import, numbered paging |
| `planner` | Plans, the week grid, adding and removing meals, the shopping list |
| `profile` | Edit your own details |
| `admin-categories`, `admin-users` | Manage categories and users (admin only) |

Recipes without their own picture show the TheMealDB picture of their category, and a neutral placeholder if that is not available.

## Roles and test accounts

| Role | Permissions |
|---|---|
| **user** | Browse all recipes; create, edit and delete own recipes; import from TheMealDB; manage own meal plans and shopping lists; edit own profile |
| **admin** | Everything a user can do, plus manage categories and users, and edit or delete any recipe |

Log in with these accounts on the login page or with `POST /auth/login`:

| Role | Email | Password |
|---|---|---|
| admin | admin@forkcast.test | Admin123! |
| user | user1@forkcast.test | User123! |
| user | user2@forkcast.test | User123! |

These are demo passwords for local testing only. New users can register on the register page and always get the role `user`.

## External API: TheMealDB

[TheMealDB](https://www.themealdb.com/api.php) is a free recipe database. The frontend never calls it directly. The ForkCast backend calls it and passes the result on.

**Endpoints used:** `search.php?s=` (search by name), `filter.php?c=`, `filter.php?a=` and `filter.php?i=` (filter by category, area or main ingredient), `lookup.php?i=` (full details of one meal) and `random.php` (random meal).

**Features it supports**

- **Discover:** search meals by name, category, area or main ingredient, or get a random meal ("Surprise me"), with paging.
- **Import:** `POST /recipes/import/{externalId}` saves a TheMealDB meal as a ForkCast recipe with all its ingredients. The category is matched by name (and created if missing). TheMealDB has no preparation time or servings, so imported recipes get 30 minutes and 4 servings.
- **Meal of the day:** a random meal on the home page, for logged-in users from `/external/meals/random` and for guests from the public showcase.

**Error handling:** requests have a 5 second timeout (3 seconds to connect). TheMealDB returns `{"meals": null}` when nothing is found, which becomes an empty list for searches and a 404 for a lookup. If the service is unavailable, returns an error or invalid data, the failure is written to the error log, the API answers 503 with a friendly message, and the rest of the application keeps working. In the interface the Discover page shows a warning and the home page hides the meal of the day.

**Configuration:** the base URL, the API key and the timeout are in `backend/config/config.php` and are not committed to the repository.

## Running the project locally

**Requirements:** XAMPP (Apache, MySQL, PHP with the `pdo_mysql`, `curl` and `openssl` extensions, all enabled by default), [Composer](https://getcomposer.org/) and Git.

1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. Clone the repository into a folder named `forkcast` inside `htdocs`. This gives the URLs used in this README:

   ```powershell
   mkdir C:\xampp\htdocs\forkcast
   cd C:\xampp\htdocs\forkcast
   git clone https://github.com/andrejlubura-rgb/ForkCast.git
   ```

   If you use another folder, change the `RewriteBase` line in `backend/.htaccess` and the URLs below to match.
3. **Install the backend packages** (the `vendor/` folder is not committed):

   ```powershell
   cd ForkCast\backend
   composer install
   ```

4. **Import the database:**
   1. Open phpMyAdmin at `http://localhost/phpmyadmin`.
   2. Go to **Import**, choose `backend/database/forkcast.sql` and click **Go**.
   3. The file creates the `forkcast` database and fills it with sample data. Importing it again resets the data in those tables.
5. **Create the configuration file:**

   ```powershell
   Copy-Item config\config.example.php config\config.php
   ```

   Open `backend/config/config.php` and check the database settings. The XAMPP defaults (host `localhost`, user `root`, empty password, database `forkcast`) work without changes. The TheMealDB key `1` is TheMealDB's public test key.
6. **Set the JWT secret** in `backend/config/config.php` (section `jwt`, key `secret`). It must be a random string of at least 32 characters. Generate one with:

   ```powershell
   C:\xampp\php\php.exe -r "echo bin2hex(random_bytes(32));"
   ```

   `config.php` is excluded from Git and must never be committed.
7. **Run the checks** (from the `ForkCast` folder). Every line should print `PASS`:

   ```powershell
   C:\xampp\php\php.exe backend\tests\dao_smoke_test.php
   C:\xampp\php\php.exe backend\tests\api_smoke_test.php
   ```

   `dao_smoke_test.php` tests the database layer inside a transaction that is rolled back. `api_smoke_test.php` calls the running API (so Apache must be running), logs in with the test accounts, checks the status codes (including 401 for missing, invalid and expired tokens, and 403 for the wrong role) and removes the data it created. If TheMealDB is unreachable, its external checks print `SKIP`.
8. Open the application:
   - Application: `http://localhost/forkcast/ForkCast/frontend/` (log in with a test account above)
   - API: `http://localhost/forkcast/ForkCast/backend/`
   - API documentation: `http://localhost/forkcast/ForkCast/backend/swagger/`

**Trying the API from the command line:**

```powershell
$base = "http://localhost/forkcast/ForkCast/backend"
$r = curl.exe -s -X POST -H "Content-Type: application/json" -d '{\"email\":\"user1@forkcast.test\",\"password\":\"User123!\"}' "$base/auth/login"
$token = ($r | ConvertFrom-Json).token
curl.exe -i -H "Authorization: Bearer $token" "$base/categories"     # 200
curl.exe -i "$base/categories"                                       # 401, no token
curl.exe -i -H "Authorization: Bearer $token" "$base/users"          # 403, admin only
Get-Content backend\logs\info.log -Tail 5                            # the requests above
```

## Deployed application

TODO (Milestone 5): link to the live application.

## Project structure

```
ForkCast/
├── .agents/
│   └── skills/
│       └── update-ai-log/
│           └── SKILL.md              # AI skill that writes entries to the AI log
├── .github/
│   └── agents/                       # AI agent definitions (Copilot format)
│       ├── backend.agent.md
│       ├── frontend.agent.md
│       └── reviewer.agent.md
├── .opencode/
│   ├── agents/                       # AI agent definitions (OpenCode format)
│   │   ├── backend.md
│   │   ├── frontend.md
│   │   └── reviewer.md
│   └── skills/
│       └── update-ai-log/
│           └── SKILL.md              # same skill, in OpenCode's own folder
├── backend/                          # PHP REST API
│   ├── config/
│   │   └── config.example.php        # configuration template; config.php is not committed
│   ├── dao/                          # database access with PDO
│   │   ├── Database.php              # one shared PDO connection
│   │   ├── BaseDao.php               # reusable CRUD methods and transactions
│   │   ├── UserDao.php
│   │   ├── CategoryDao.php
│   │   ├── RecipeDao.php
│   │   ├── RecipeIngredientDao.php
│   │   ├── MealPlanDao.php
│   │   └── PlannedMealDao.php
│   ├── database/
│   │   └── forkcast.sql              # schema and sample data (import into MySQL)
│   ├── exceptions/
│   │   └── ApiException.php          # errors with an HTTP status
│   ├── logs/                         # info.log and error.log (not committed)
│   ├── middleware/
│   │   ├── AuthMiddleware.php        # verifies the JWT (401)
│   │   ├── RoleMiddleware.php        # role check (403)
│   │   ├── RequestLogMiddleware.php  # info log of every request
│   │   ├── ErrorHandlerMiddleware.php# JSON errors and the error log
│   │   ├── CurrentUser.php           # the logged-in user of the current request
│   │   └── Logger.php                # info and error log writer
│   ├── openapi/                      # OpenAPI attribute classes (API documentation source)
│   │   ├── OpenApiSpec.php
│   │   ├── AuthApi.php
│   │   ├── UserApi.php
│   │   ├── CategoryApi.php
│   │   ├── RecipeApi.php
│   │   ├── IngredientApi.php
│   │   ├── MealPlanApi.php
│   │   ├── PlannedMealApi.php
│   │   ├── ExternalApi.php
│   │   └── PublicApi.php
│   ├── routes/                       # FlightPHP route files
│   │   ├── helpers.php               # jsonBody(), bearerToken() and shared helpers
│   │   ├── auth.php                  # register and login (public)
│   │   ├── me.php
│   │   ├── public.php                # showcase for guests (public)
│   │   ├── users.php
│   │   ├── categories.php
│   │   ├── recipes.php
│   │   ├── ingredients.php
│   │   ├── plans.php
│   │   ├── planned_meals.php
│   │   └── external.php
│   ├── services/                     # business logic
│   │   ├── Validator.php
│   │   ├── Access.php
│   │   ├── JwtService.php
│   │   ├── AuthService.php
│   │   ├── UserService.php
│   │   ├── CategoryService.php
│   │   ├── RecipeService.php
│   │   ├── RecipeIngredientService.php
│   │   ├── MealPlanService.php
│   │   ├── PlannedMealService.php
│   │   ├── ShowcaseService.php
│   │   └── MealDbService.php         # TheMealDB client
│   ├── swagger/
│   │   ├── index.html                # Swagger UI page
│   │   └── openapi.json              # generated OpenAPI specification
│   ├── tests/
│   │   ├── dao_smoke_test.php        # command-line test of all DAO classes
│   │   └── api_smoke_test.php        # command-line test of the REST API
│   ├── .htaccess                     # sends requests to index.php and passes the Authorization header
│   ├── bootstrap.php                 # class autoloader
│   ├── composer.json
│   ├── composer.lock
│   └── index.php                     # API entry point
├── docs/
│   ├── AI_LOG.md                     # AI usage log, one section per milestone
│   ├── API.md                        # specification of every endpoint
│   ├── FRONTEND.md                   # frontend architecture
│   ├── ERD.md                        # ER diagram with constraints
│   └── ERD.png                       # ER diagram image
├── frontend/                         # HTML, CSS and JavaScript (single-page app)
│   ├── assets/
│   │   └── images/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   ├── services/                 # the only code that calls the API
│   │   │   ├── ApiClient.js          # AJAX client: token, 401 and 403 handling
│   │   │   ├── AuthService.js        # login state (token and user)
│   │   │   ├── CategoriesApi.js
│   │   │   ├── UsersApi.js
│   │   │   ├── RecipesApi.js
│   │   │   ├── PlansApi.js
│   │   │   ├── ExternalApi.js
│   │   │   └── ShowcaseApi.js
│   │   ├── pages/                    # one controller per view
│   │   │   ├── home.js
│   │   │   ├── login.js
│   │   │   ├── register.js
│   │   │   ├── recipes.js
│   │   │   ├── recipe.js
│   │   │   ├── recipe-form.js
│   │   │   ├── discover.js
│   │   │   ├── planner.js
│   │   │   ├── profile.js
│   │   │   ├── admin-categories.js
│   │   │   └── admin-users.js
│   │   ├── config.js                 # API base URL
│   │   ├── back-to-top.js            # button that scrolls the window back to the top smoothly
│   │   ├── ui.js                     # escaping, notifications, recipe pictures
│   │   ├── router.js                 # hash router: guards, loads each view once
│   │   ├── navbarAuth.js             # navbar follows the login state and role
│   │   ├── navbar.js                 # sticky navbar behavior
│   │   ├── home.js                   # scrolling row of recently added recipes
│   │   └── app.js                    # application entry point
│   ├── views/                        # one HTML fragment per page
│   │   ├── 404.html
│   │   ├── admin-categories.html
│   │   ├── admin-users.html
│   │   ├── discover.html
│   │   ├── home.html
│   │   ├── login.html
│   │   ├── planner.html
│   │   ├── profile.html
│   │   ├── recipe-form.html
│   │   ├── recipe.html
│   │   ├── recipes.html
│   │   └── register.html
│   └── index.html                    # application shell: navbar, #app, footer
├── .gitignore
├── AGENTS.md                         # rules and context for AI coding assistants
├── opencode.json                     # OpenCode permission settings
└── README.md
```

## AI usage

AI tools were used during development under the rules in [AGENTS.md](AGENTS.md). Each milestone's usage, prompts and cases where the AI was wrong are documented in [docs/AI_LOG.md](docs/AI_LOG.md).