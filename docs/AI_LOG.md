# AI Log

## Milestone 1

### Tools and tasks

- **OpenCode with DeepSeek V4.1 Flash Free** (Plan agent, then Frontend agent): the static frontend, meaning the SPA shell, the hash router, the 12 view pages, the styling and the home page scripts.
- **Claude (chat assistant, claude.ai):** the documentation of this project, advices for overall workflow of the project.

**1. SPA shell, router and views (Session 1)**
- Tool and agent: OpenCode, Plan agent for the plan, then the Frontend agent to carry it out. 
- Main prompt (shortened): "js/router.js: hash router using jQuery. On load and on hashchange, read location.hash (default #home) and map it to views/<name>.html. Fetch each view with $.get only the first time, [...] remember it in a cache object. Afterwards only toggle d-none."
- Generated: `index.html`, `css/style.css`, `js/router.js`, `js/app.js` and the 12 view pages in `frontend/views/`.
- Kept: the rest of the plan.
- Changed: I corrected the plan before it started (see "Where the AI was wrong", cases 1 to 3).
- Rejected: the "13 fragments", the extra concurrency guard and the browser verification step in the plan.

**2. "Recently added" scrolling cards on the home page**
- Tool and agent: OpenCode, Frontend agent.
- Main prompt: "Change the 'Recently added' section to be cards that are infinitely scrolling. Make it span full length of the screen."
- Generated: `js/home.js` and the matching animation rules in `css/style.css`.
- Kept: the continuously scrolling card row.

**3. Sticky navbar that protracts and retracts**
- Tool and agent: OpenCode, Frontend agent.
- Main prompt: "For the navigation bar, make the bar stick to the top as the user scrolls, and while scrolling the navbar
should slightly retract to make more space for the rest of the content and when the user is at the top of the page, then 
the navbar should take it's full size.
- Generated: `js/navbar.js`, which keeps the navbar fixed while scrolling and makes it shrink slightly. 
- Kept: navbar being sticky.
- Rejected: the logic of protraction and retraction of the navbar.

### Where the AI was wrong

1. **The plan counted 13 view pages instead of 12.** The plan said "13 view fragments" twice, but the list it gave had 12 names, and my prompt asked for 12.
   - *How I noticed:* I counted the names in the plan against my prompt.
   - *How I fixed it:* I replied "12 view fragments, not 13" and listed them before telling it to go ahead.

2. **The plan added a feature I did not ask for.** The plan included a "latest request wins" guard in `router.js` that was not in my prompt.
   - *How I noticed:* I compared each plan bullet with my prompt.
   - *How I fixed it:* I told it to leave the guard out and keep the router simple, so I can explain every function of it.

3. **The plan still included a browser check after I told it not to.** I had told it not to open or verify anything in the browser, but the corrected plan still ended with a step to verify the pages via the local app URL.
   - *How I noticed:* I read bullet 8 of the corrected plan.
   - *How I fixed it:* I repeated that it must not run commands or verify anything itself, and I tested the pages in the browser myself.

4. **The "Recently added" row sometimes had a missing card on the right.** The first version of the scrolling row left empty space on the right for a couple of seconds, especially on wide screens.
   - *How I noticed:* after scrolling down the home page I saw an empty gap on the right side of the section.
   - *How I fixed it:* I told the agent that a card was sometimes missing on the right. It replaced the "copy the cards once and start" logic in `js/home.js` with a function, `updateRecentLoop()`, that measures the width of one group of cards and of the visible row, adds copies until the row is always full, and sets the loop distance (`--home-marquee-shift`) to exactly one group width. The animation in `css/style.css` now ends at that measured value instead of a hard-coded -50%. It also removed a leftover duplicate `@keyframes` block that still used -50% and would have overridden the new rule. The copies are skipped on phones and when the user prefers reduced motion, and the row rebuilds when the window is resized.

5. **The navbar shook when scrolling back to the top.** The sticky navbar shrinks when you scroll down and should protract again at the top of the page, but near the top it kept flickering between the two states.
   - *How I noticed:* I scrolled down the page and then back up, and the navbar started shaking as it protracted.
   - *How I fixed it:* I told the agent that the navbar had problems protracting and shook. The cause was in `js/navbar.js`: it switched the compact state at a single scroll position (8px), and the compact header is about 11px shorter, which moves the page content and changes the scroll position again, so the state flipped back and forth. The agent replaced the single threshold with two: the compact state is turned on only below 32px of scrolling is passed, and turned off only below 4px. Between the two values the current state is kept, so one small shift can no longer flip it.

## Milestone 2

### Tools and tasks

- **OpenCode with DeepSeek V4.1 Flash Free** (Backend agent): the SQL schema and sample data, the database connection, the autoloader and `BaseDao`, the six DAO classes and the DAO smoke test.
- **Claude (chat assistant, claude.ai):** the plan for this milestone.

**1. Sample data**
- Tool and agent: OpenCode, Backend agent.
- Main prompt (shortened): "Create backend/database/seed.sql with INSERT statements only... use the exact text REPLACE_WITH_HASH for every password_hash."
- Generated: 3 users, 14 categories, 8 recipes with ingredients, 2 meal plans and 8 planned meals.
- Changed: I generated the password hashes myself with PHP's `password_hash()` and replaced the placeholders, because a language model cannot produce hashes that `password_verify()` will accept. 
- Kept / rejected: Kept the resulting sample data that was checked.

**2. Connection, autoloader and BaseDao**
- Tool and agent: OpenCode, Backend agent. I asked for a plan first.
- Main prompt (shortened): "Create backend/bootstrap.php (autoloader), backend/dao/Database.php (one PDO connection from config.php) and backend/dao/BaseDao.php with getAll, getById, insert, update, delete, using bound parameters and a whitelist of writable columns."
- Generated: `bootstrap.php`, `Database.php` and `BaseDao.php`.
- Decision: the agent asked whether `update()` may return `false` only when there is nothing valid to write, and `true` otherwise, even if no row changed. I confirmed this, because checking whether a row exists is the job of the service in the next milestone.
- Kept / changed / rejected: As the code was checked, there were no mistakes noticed so the entire code was kept.

**3. UserDao and CategoryDao**
- Tool and agent: OpenCode, Backend agent.
- Generated: `UserDao` and `CategoryDao` with their extra methods.
- Kept / changed / rejected: Kept the created DAOs.

**4. DAO smoke test**
- Tool and agent: OpenCode, Backend agent.
- Generated: `backend/tests/dao_smoke_test.php`, a command-line script that tests the DAOs inside a transaction and rolls it back.
- Kept / changed / rejected: Kept the whole test.

### Where the AI was wrong

- I reviewed the generated DAO code against AGENTS.md and my prompts. I checked for values concatenated into SQL, LIMIT and OFFSET binding, repeated placeholders, password_hash in list queries, business logic in the DAOs, PHP 8-only syntax, and extra files. I found no mistakes in the DeepSeek-generated code.

## Milestone 3

### Tools and tasks

- **OpenCode with DeepSeek V4.1 Flash Free** (Backend agent): the support classes, the API entry point, all seven services, all routes, the TheMealDB integration, the OpenAPI documentation classes and the API smoke test.
- **Claude (chat assistant, claude.ai):** the plan and the session prompts for this milestone.

**1. Support classes**
- Tool and agent: OpenCode, Backend agent. I asked for a plan first.
- Main prompt (shortened): "Create ApiException, Validator, Access and Logger, add beginTransaction/commit/rollBack to BaseDao, and let the autoloader search backend/exceptions."
- Generated: `exceptions/ApiException.php`, `services/Validator.php`, `services/Access.php`, `middleware/Logger.php`, plus the three transaction methods in `BaseDao` and one extra folder in `bootstrap.php`.
- Changed: the agent asked whether the password should be trimmed by `clean()`. I decided it must stay exactly as typed and only be length-checked, and I asked for `mb_strlen` for all string lengths so names with characters like "Š" or "Đ" are counted correctly.
- Kept: the rest of the plan.

**2. API entry point and categories**
- Tool and agent: OpenCode, Backend agent. I asked for a plan first.
- Main prompt (shortened): "Create CurrentUser (temporary identification with the X-User-Id header), jsonBody(), index.php with the error handler and the catch-all route, CategoryService and the five category routes."
- Generated: `middleware/CurrentUser.php`, `routes/helpers.php`, `index.php`, `services/CategoryService.php` and `routes/categories.php`.
- Changed: I told the agent that `GET /categories` must use `getAll(100, 0)` so it returns all categories without paging, and I updated `docs/API.md` to say so.
- Kept: the route order (root route, route files, catch-all, `Flight::start()`) and the error handling.

**3. Users service and routes**
- Tool and agent: OpenCode, Backend agent.
- Generated: `services/UserService.php` and `routes/users.php`: registration with `password_hash()`, unique email, self-or-admin access, and admin-only role changes and deletion.

**4. API smoke test**
- Tool and agent: OpenCode, Backend agent.
- Generated: `backend/tests/api_smoke_test.php`, which checks the status codes of the API and removes the data it creates.

### Where the AI was wrong

1. **The plan for Session S2 claimed that `backend/vendor/autoload.php` did not exist.** The plan said the file was absent and that the API would only work after `composer install`. The file existed, because I had already installed the packages with Composer. The agent probably did not see it because its file search ignores folders listed in `.gitignore`, and `vendor/` is one of them.
   - *How I noticed:* I compared the plan with the output of `dir backend\vendor\autoload.php` that I had run before starting the session.
   - *How I fixed it:* I told the agent that the file exists, that it must not create or change it, and that it must not run Composer. It then carried out the plan without touching `vendor/`.

## Milestone 4

### Tools and tasks

- **OpenCode with DeepSeek V4.1 Flash Free** (Backend agent): the JWT and authentication services, the middleware, the route changes, the updated API smoke test and the OpenAPI documentation. (Frontend agent): the API client and services layer, the router guards, the navbar and all page controllers.
- **Claude (chat assistant, claude.ai):** the plan and the session prompts for this milestone.

**1. JWT, authentication service and middleware classes**
- Tool and agent: OpenCode, Backend agent. I asked for a plan first.
- Main prompt (shortened): "Create JwtService, AuthService, AuthMiddleware, RoleMiddleware, RequestLogMiddleware and ErrorHandlerMiddleware, add bearerToken() to routes/helpers.php, and change CurrentUser to return the user stored by AuthMiddleware. Remove the X-User-Id logic completely."
- Generated: `services/JwtService.php`, `services/AuthService.php`, the four middleware classes in `middleware/`, `bearerToken()` and the changed `CurrentUser`.
- Kept: the classes after testing the 401, 403 and 200 cases with `curl.exe` and reading `info.log` and `error.log`.

**2. Wiring: groups, auth routes, role middleware**
- Tool and agent: OpenCode, Backend agent. I asked for a plan first.
- Generated: `routes/auth.php` (register and login), `routes/me.php`, a new `index.php` with a public and a protected route group, `RoleMiddleware` on the admin-only routes, and `POST /users` changed to admin-only.

**3. Router guards, page lifecycle and navbar**
- Tool and agent: OpenCode, Frontend agent. I asked for a plan first.
- Generated: the changed `js/router.js` (parameters in the hash, guards for guests, users and admins, `init` and `show` for the page controllers) and `js/navbarAuth.js` (the navbar follows the login state and the role).
- Changed: after testing I had to fix the home page carousel, which this change broke (see "Where the AI was wrong", case 1).

**4. Login, registration and home page**
- Tool and agent: OpenCode, Frontend agent.
- Generated: `pages/login.js`, `pages/register.js`, `pages/home.js` (meal of the day, recently added recipes and a preview of the week's plan built from the API).
- Changed: I removed the extra hero buttons and made the planner preview data-driven (case 2).

### Where the AI was wrong

1. **The home page carousel stopped scrolling after the router change.** The router change that added the page lifecycle (`init` and `show`) in Session 3 broke the "Recently added" row, which had worked before.
   - *How I noticed:* I opened the home page as a guest and the row did not move.
   - *How I fixed it:* I ran `window.dispatchEvent(new Event('resize'))` in the console and the row started scrolling. That showed that the marquee setup measured the row while the home section was still hidden (`d-none`), so its width was 0. I asked the agent to call `show()` only after the section is visible, to trigger a `view:shown` event, and to run the marquee setup in `home.js` on that event inside `requestAnimationFrame`.

2. **The home page showed extra buttons and hard-coded planner data.** After the home page session, guests saw Register and Login buttons in the hero, next to the navbar buttons, so four buttons crowded the row and wrapped badly. The "Your week" planner preview with fixed dates and "14 of 28" was still static for guests too. The extra buttons came from my prompt (written by Claude); the leftover static data was not covered by the prompt and the agent did not remove it.
   - *How I noticed:* I looked at the home page as a guest.
   - *How I fixed it:* I asked the agent to remove the two buttons and to make the preview data-driven: it now loads the plan of the current week from the API, counts the planned slots out of 28, shows an empty state when there is no plan, and is hidden for guests.

3. **The page jumped when I changed the page on Recipes.** When I switched pages in the pagination, the window sometimes scrolled up to the middle of the page.
   - *How I noticed:* I clicked Next and Previous while scrolled down and the position jumped on some pages only.
   - *How I fixed it:* The likely cause was that the grid was emptied while the next page loaded, which made the page shorter and made the browser reduce the scroll position. I asked the agent to keep the old cards visible (dimmed) while loading, to replace them in one step, and to scroll smoothly to the top of the results after each page change with a navbar offset, but not when a filter changes. Reduced motion uses an instant scroll.

4. **The DAO smoke test depended on fixed sample data.** After I deleted the sample meal plan and created new plans in the application, `dao_smoke_test.php` failed on `getShoppingList` for plan 1 and on inserting a planned meal into plan 1, which no longer existed (foreign key error 1452). The prompt that Claude wrote for this test said to use existing ids like plan 1 and recipe 1.
   - *How I noticed:* the test printed two `FAIL` lines.
   - *How I fixed it:* I found the cause in the error message (`fk_planned_meals_plan_id`) and the missing plan in `meal_plans`. I asked the agent to rewrite the test so it creates its own fixtures inside the transaction (user, category, recipe, plan and meals) and rolls them back, so it works with any data.