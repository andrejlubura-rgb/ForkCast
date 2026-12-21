# ForkCast frontend architecture (Milestone 4)

## Files and load order (index.html)
jQuery, Bootstrap bundle, then: js/config.js, js/ui.js, js/services/ApiClient.js, js/services/AuthService.js, js/services/CategoriesApi.js, js/services/UsersApi.js, js/services/RecipesApi.js, js/services/PlansApi.js, js/services/ExternalApi.js, js/services/ShowcaseApi.js, js/router.js, js/navbarAuth.js, js/navbar.js, js/home.js, js/app.js. Page controllers js/pages/<view>.js are loaded by the router (with $.getScript) the first time a view is opened.

## Global object
Plain scripts, one global object App: App.config, App.ui, App.api, App.auth, App.services.{categories, users, recipes, plans, external, showcase}, App.pages.<viewName>.

## Rules
- Only js/services/*.js talk to the backend. Views, pages and the router never use $.ajax, $.get, $.post or fetch for API data (the router may load view HTML files).
- App.config.apiBase = '../backend' (relative, no leading slash).
- App.api (ApiClient): get(path, params), post(path, body), put(path, body), del(path). Each returns a jQuery promise that resolves with the parsed JSON, sends the header "Authorization: Bearer <token>" when a token exists, and sends JSON bodies (contentType application/json). On failure it rejects with {status, error, errors}. Global handling: 401 (except for /auth/login and /auth/register) clears the login, sets location.hash = '#login' and shows "Please log in again."; 403 shows the message "You are not allowed to do this."; 500, 503 and network errors show the error text from the API or "The server is not reachable." The page can still read the rejection to show field errors.
- App.auth: keeps the token in localStorage key "fc_token" and the user object in "fc_user". Methods: login(email, password), register(data), logout(), me() (GET /auth/me), getUser(), isLoggedIn(), isAdmin(), isOwnerOrAdmin(ownerId). It triggers the jQuery event "auth:changed" on document after login, register, logout and profile updates.
- App.services.* are thin wrappers, one method per endpoint in docs/API.md (for example App.services.recipes.list(params), .get(id), .create(data), .update(id, data), .remove(id), .import(externalId)).
- App.ui: esc(text) (HTML-escapes), notify(message, type) (Bootstrap toast in the container #app-toasts; types success, danger, warning, info), showErrors($form, rejection) (shows the error and the per-field messages in the form), setBusy($button, busy).
- XSS rule: every value that comes from the API and is placed into HTML must go through App.ui.esc(), or be set with .text(). Never put API text into an HTML string unescaped.
- Router: "#name" or "#name?key=value" (for example #recipe?id=12). Only whitelisted names. Guards: login and register are for guests (a logged-in user is sent to #recipes); every view except home, login, register and 404 needs a login (otherwise #login); admin-* views need the admin role (otherwise show "You are not allowed to do this." and go to #home). After a view is loaded the router calls App.pages[name].init($section) once, and App.pages[name].show(params) every time the view is shown.
- A page controller binds its events once in init() with delegated handlers scoped to its own section ($section.on(...)), loads data in show(), and never uses inline onclick.
- Remove the <!-- STATIC-SAMPLE --> blocks from each view and render the data into the existing containers (keep the ids). Fixed lists (weekdays, meal types) may stay static. Lists that come from the database (categories, recipes, plans) must be loaded from the API.
- All views keep working at 375px width.

## Views
| View | API calls | Behavior |
|---|---|---|
| login | POST /auth/login | Save token and user, go to #recipes. Show errors in the form. |
| register | POST /auth/register | Save token and user, go to #recipes. Show field errors. |
| home | Logged in: GET /external/meals/random, GET /recipes?limit=8, GET /plans (planner preview). Guest: GET /public/meal-of-the-day, GET /public/recipes/recent. | Logged in: full cards, planner preview. Guest: the same cards built from the public data (a short summary instead of full details), card buttons say "Log in to view" and go to #login, the planner preview stays hidden, no calls to protected endpoints. |
| recipes | GET /categories, GET /recipes?search&category_id&mine&limit=12&offset | Cards from the API, filters, All and My recipes tabs, Previous and Next paging (Next is disabled when fewer than limit results come back), "New recipe" button. |
| recipe | GET /recipes/{id} (id from #recipe?id=) | Fill the page. Edit and Delete buttons only for the owner or an admin. Delete confirms, calls DELETE /recipes/{id}, goes to #recipes, shows API errors. "Add to plan" modal: GET /plans for the select, POST /plans/{planId}/meals. |
| recipe-form | GET /categories, POST /recipes, GET /recipes/{id}, PUT /recipes/{id} | Create, or edit when #recipe-form?id= is present. Add and remove ingredient rows. Validate like docs/API.md. On success go to #recipe?id=. |
| discover | GET /external/meals/search?q= or category= or area= or ingredient=, GET /external/meals/random, GET /external/meals/{id}, POST /recipes/import/{externalId} | Search by the selected type, Surprise me, View details in a modal, Import. Show the alerts: nothing found (empty list), unavailable (503), imported (with a link to the recipe). |
| planner | GET /plans, POST /plans, GET /plans/{id}, DELETE /plans/{id}, GET /recipes?limit=100, POST /plans/{id}/meals, DELETE /planned-meals/{id}, GET /plans/{id}/shopping-list | Plan selector, create and delete plans, week grid filled from the plan's meals (day x meal type), add and remove meals, Shopping list tab. |
| profile | GET /auth/me, PUT /users/{id} | Edit own details, password only if filled. Update the stored user and the navbar. Remove the static stats card. |
| admin-categories | GET, POST, PUT, DELETE /categories | Table with add, edit and delete modals. Show API errors (for example "has recipes"). |
| admin-users | GET /users, POST /users, PUT /users/{id}, DELETE /users/{id} | Table with add, edit (including role) and delete. Never show password hashes. |
| 404 | none | Static. |