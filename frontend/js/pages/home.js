/*
 * Home page controller: meal of the day, the recently added row and the planner preview.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var PLACEHOLDER_IMAGE = 'assets/images/recipe-placeholder.svg';
    var RECENT_LIMIT = 8;
    var PLANS_LIMIT = 100;

    // Fixed week layout of the planner preview: seven days, four meal slots each.
    var WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    var MEAL_SLOTS = [
        { type: 'breakfast', label: 'Breakfast' },
        { type: 'lunch', label: 'Lunch' },
        { type: 'dinner', label: 'Dinner' },
        { type: 'snack', label: 'Snack' }
    ];
    var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var MONTHS_LONG = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    var TOTAL_SLOTS = WEEKDAYS.length * MEAL_SLOTS.length;

    var $mealSection = null;
    var $recentSection = null;
    var $plannerSection = null;
    var $plannerPreview = null;
    var $plannerEmpty = null;
    // Original text and link of the meal button, restored when the login state changes.
    var mealButtonOriginal = null;

    // Collapses whitespace and cuts long text at a word boundary.
    function excerpt(text, maxLength) {
        var clean = String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();

        if (clean.length <= maxLength) {
            return clean;
        }

        clean = clean.slice(0, maxLength);

        if (clean.lastIndexOf(' ') > 0) {
            clean = clean.slice(0, clean.lastIndexOf(' '));
        }

        return clean + '\u2026';
    }

    // Returns the API image URL when it is an http(s) address, otherwise the local placeholder.
    function imageUrl(value) {
        var url = typeof value === 'string' ? value.trim() : '';

        return /^https?:\/\//i.test(url) ? url : PLACEHOLDER_IMAGE;
    }

    // Shows one TheMealDB meal in the Meal of the day card.
    function renderMealOfDay(meal) {
        var name = meal.name || '';
        var instructions = excerpt(meal.instructions, 220);
        var ingredients = Array.isArray(meal.ingredients) ? meal.ingredients.length : 0;

        $mealSection.find('#home-meal-of-the-day-img')
            .attr('src', imageUrl(meal.thumbnail))
            .attr('alt', name);
        $mealSection.find('#home-meal-of-the-day-name').text(name);
        $mealSection.find('#home-meal-of-the-day-text')
            .toggleClass('d-none', instructions === '')
            .text(instructions);
        $mealSection.find('#home-meal-of-the-day-category').text(meal.category || '\u2014');
        $mealSection.find('#home-meal-of-the-day-area').text(meal.area || '\u2014');
        $mealSection.find('#home-meal-of-the-day-ingredients').text(String(ingredients));
    }

    // Builds one card of the recently added row; every API value goes through App.ui.esc.
    function buildRecipeCard(recipe) {
        var badge = recipe.category_name
            ? '<span class="badge recipe-card-badge">' + App.ui.esc(recipe.category_name) + '</span>'
            : '';
        var description = excerpt(recipe.instructions, 110);
        var meta = App.ui.esc(recipe.prep_time_minutes) + ' min &middot; '
            + App.ui.esc(recipe.servings) + ' servings';
        var href = '#recipe?id=' + encodeURIComponent(recipe.id);

        return '<article class="card recipe-card home-marquee-card">'
            + '<div class="recipe-card-media">'
            + '<img class="recipe-card-img" src="' + App.ui.esc(imageUrl(recipe.image_url)) + '" alt=""'
            + ' width="700" height="700" loading="lazy" decoding="async">'
            + badge
            + '</div>'
            + '<div class="card-body d-flex flex-column p-4">'
            + '<h3 class="h5 recipe-card-title mb-2">' + App.ui.esc(recipe.title) + '</h3>'
            + (description
                ? '<p class="text-body-secondary small mb-3">' + App.ui.esc(description) + '</p>'
                : '')
            + '<p class="recipe-card-meta small mb-4 mt-auto">' + meta + '</p>'
            + '<a class="btn btn-primary w-100" href="' + App.ui.esc(href) + '">View recipe</a>'
            + '</div>'
            + '</article>';
    }

    // Fills the Recently added row and rebuilds the scrolling loop from the new cards.
    function renderRecentlyAdded(recipes) {
        var $track = $recentSection.find('#home-recently-track');
        var $group = $track.children('.home-marquee-group').first();
        var html = '';

        recipes.forEach(function (recipe) {
            html += buildRecipeCard(recipe);
        });

        $track.children('.home-marquee-group-copy').remove();
        $group.html(html);
        $recentSection.removeClass('d-none');

        // The loop is measured once the new cards are in the visible layout.
        window.requestAnimationFrame(function () {
            if (App.homeMarquee && typeof App.homeMarquee.refresh === 'function') {
                App.homeMarquee.refresh();
            }
        });
    }

    // Loads the random meal for logged-in users; on failure the section stays hidden.
    function loadMealOfDay() {
        App.services.external.random()
            .done(function (meal) {
                if (!meal || typeof meal !== 'object') {
                    $mealSection.addClass('d-none');
                    return;
                }

                renderMealOfDay(meal);
                $mealSection.removeClass('d-none');
            })
            .fail(function () {
                $mealSection.addClass('d-none');
            });
    }

    // Loads the newest recipes for logged-in users; on failure the section stays hidden.
    function loadRecentlyAdded() {
        App.services.recipes.list({ limit: RECENT_LIMIT })
            .done(function (recipes) {
                if (!Array.isArray(recipes) || recipes.length === 0) {
                    $recentSection.addClass('d-none');
                    return;
                }

                renderRecentlyAdded(recipes);
            })
            .fail(function () {
                $recentSection.addClass('d-none');
            });
    }

    // Shows the public meal of the day for a guest; the button leads to the login page.
    function renderGuestMealOfDay(meal) {
        var name = meal.name || '';
        var summary = excerpt(meal.summary, 220);

        $mealSection.find('#home-meal-of-the-day-img')
            .attr('src', imageUrl(meal.thumbnail))
            .attr('alt', name);
        $mealSection.find('#home-meal-of-the-day-name').text(name);
        $mealSection.find('#home-meal-of-the-day-text')
            .toggleClass('d-none', summary === '')
            .text(summary);
        $mealSection.find('#home-meal-of-the-day-category').text(meal.category || '\u2014');
        $mealSection.find('#home-meal-of-the-day-area').text(meal.area || '\u2014');
        // The public showcase meal does not include the ingredient list.
        $mealSection.find('#home-meal-of-the-day-ingredients').text('\u2014');
        $mealSection.find('#home-meal-of-the-day-view')
            .attr('href', '#login')
            .text('Log in to view');
    }

    // Builds one card of the recently added row for a guest; every API value goes through App.ui.esc.
    function buildGuestRecipeCard(recipe) {
        var title = recipe.title || '';
        var badge = recipe.category_name
            ? '<span class="badge recipe-card-badge">' + App.ui.esc(recipe.category_name) + '</span>'
            : '';
        var description = excerpt(recipe.summary, 110);
        var meta = App.ui.esc(recipe.prep_time_minutes) + ' min &middot; '
            + App.ui.esc(recipe.servings) + ' servings';

        return '<article class="card recipe-card home-marquee-card">'
            + '<div class="recipe-card-media">'
            + '<img class="recipe-card-img" src="' + App.ui.esc(imageUrl(recipe.image_url)) + '" alt="'
            + App.ui.esc(title) + '" width="700" height="700" loading="lazy" decoding="async">'
            + badge
            + '</div>'
            + '<div class="card-body d-flex flex-column p-4">'
            + '<h3 class="h5 recipe-card-title mb-2">' + App.ui.esc(title) + '</h3>'
            + (description
                ? '<p class="text-body-secondary small mb-3">' + App.ui.esc(description) + '</p>'
                : '')
            + '<p class="recipe-card-meta small mb-4 mt-auto">' + meta + '</p>'
            + '<a class="btn btn-primary w-100" href="#login">Log in to view</a>'
            + '</div>'
            + '</article>';
    }

    // Fills the Recently added row for a guest and rebuilds the scrolling loop from the new cards.
    function renderGuestRecentlyAdded(recipes) {
        var $track = $recentSection.find('#home-recently-track');
        var $group = $track.children('.home-marquee-group').first();
        var html = '';

        recipes.forEach(function (recipe) {
            html += buildGuestRecipeCard(recipe);
        });

        $track.children('.home-marquee-group-copy').remove();
        $group.html(html);
        $recentSection.removeClass('d-none');

        // The loop is measured once the new cards are in the visible layout.
        window.requestAnimationFrame(function () {
            if (App.homeMarquee && typeof App.homeMarquee.refresh === 'function') {
                App.homeMarquee.refresh();
            }
        });
    }

    // Loads the public meal of the day for guests; on failure the section stays hidden.
    function loadGuestMealOfDay() {
        App.services.showcase.mealOfTheDay()
            .done(function (meal) {
                if (!meal || typeof meal !== 'object') {
                    $mealSection.addClass('d-none');
                    return;
                }

                renderGuestMealOfDay(meal);
                $mealSection.removeClass('d-none');
            })
            .fail(function () {
                $mealSection.addClass('d-none');
            });
    }

    // Loads the public recent recipes for guests; on failure the section stays hidden.
    function loadGuestRecentlyAdded() {
        App.services.showcase.recent(RECENT_LIMIT)
            .done(function (recipes) {
                if (!Array.isArray(recipes) || recipes.length === 0) {
                    $recentSection.addClass('d-none');
                    return;
                }

                renderGuestRecentlyAdded(recipes);
            })
            .fail(function () {
                $recentSection.addClass('d-none');
            });
    }

    // Pads a number with a leading zero to two digits.
    function pad2(value) {
        return (value < 10 ? '0' : '') + value;
    }

    // Parses a YYYY-MM-DD date at local midnight, so the day never shifts with the time zone.
    function parseIsoDate(value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === 'string' ? value : '');
        var year;
        var month;
        var day;
        var date;

        if (!match) {
            return null;
        }

        year = Number(match[1]);
        month = Number(match[2]);
        day = Number(match[3]);
        date = new Date(year, month - 1, day);

        // Rejects days that do not exist, such as 2026-02-31, which the Date constructor rolls over.
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
            return null;
        }

        return date;
    }

    // Returns a new date moved by a number of days.
    function addDays(date, days) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
    }

    // Formats a date as YYYY-MM-DD for the datetime attribute.
    function toIsoDate(date) {
        return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }

    // Formats a day like "19 Oct".
    function formatShortDate(date) {
        return date.getDate() + ' ' + MONTHS_SHORT[date.getMonth()];
    }

    // Formats a week range like "19 - 25 October 2026", naming the month or year only when it changes.
    function formatWeekRange(start, end) {
        var startText = start.getDate() + ' ' + MONTHS_LONG[start.getMonth()];
        var endText = end.getDate() + ' ' + MONTHS_LONG[end.getMonth()];

        if (start.getFullYear() !== end.getFullYear()) {
            return startText + ' ' + start.getFullYear() + ' \u2013 ' + endText + ' ' + end.getFullYear();
        }

        if (start.getMonth() === end.getMonth()) {
            return start.getDate() + ' \u2013 ' + endText + ' ' + end.getFullYear();
        }

        return startText + ' \u2013 ' + endText + ' ' + end.getFullYear();
    }

    // Returns today's local date at midnight, used to find the plan of the current week.
    function startOfToday() {
        var now = new Date();

        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    // Picks the plan whose week contains today, otherwise the most recent plan; null when none has a valid week.
    function choosePlan(plans) {
        var today = startOfToday().getTime();
        var current = null;
        var currentStart = null;
        var latest = null;
        var latestStart = null;

        plans.forEach(function (plan) {
            var start = parseIsoDate(plan && plan.week_start_date);
            var time;

            if (!start) {
                return;
            }

            time = start.getTime();

            if (today >= time && today <= addDays(start, 6).getTime()) {
                if (currentStart === null || time > currentStart) {
                    current = plan;
                    currentStart = time;
                }
            }

            if (latestStart === null || time > latestStart) {
                latest = plan;
                latestStart = time;
            }
        });

        return current || latest;
    }

    // Builds one day card of the planner preview; every value placed in HTML goes through App.ui.esc.
    function buildPlannerDay(dayName, date, plannedSlots) {
        var slotsHtml = '';

        MEAL_SLOTS.forEach(function (slot) {
            var planned = plannedSlots[slot.type] === true;

            slotsHtml += '<li class="home-planner-slot '
                + (planned ? 'home-planner-slot-planned' : 'home-planner-slot-free') + '">'
                + App.ui.esc(slot.label) + '</li>';
        });

        return '<div class="col">'
            + '<article class="home-planner-day">'
            + '<div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2">'
            + '<h3 class="home-planner-day-name h6 mb-0">' + App.ui.esc(dayName) + '</h3>'
            + '<span class="home-planner-day-date small">'
            + '<time datetime="' + App.ui.esc(toIsoDate(date)) + '">' + App.ui.esc(formatShortDate(date)) + '</time>'
            + '</span>'
            + '</div>'
            + '<ul class="home-planner-slots list-unstyled d-flex flex-wrap gap-1 mt-2 mb-0">' + slotsHtml + '</ul>'
            + '</article>'
            + '</div>';
    }

    // Fills the planner preview with one plan (with its planned meals) and shows the section.
    function renderPlanner(plan) {
        var start = parseIsoDate(plan.week_start_date);
        var meals = Array.isArray(plan.meals) ? plan.meals : [];
        var plannedSlots = {};
        var daysHtml = '';
        var plannedCount = 0;
        var percent;
        var $progress;

        // Index the planned meals by day_of_week (1-7) and meal type, so each slot is checked once.
        meals.forEach(function (meal) {
            var dayKey;

            if (!meal) {
                return;
            }

            dayKey = String(Number(meal.day_of_week));
            plannedSlots[dayKey] = plannedSlots[dayKey] || {};
            plannedSlots[dayKey][String(meal.meal_type)] = true;
        });

        WEEKDAYS.forEach(function (dayName, index) {
            var dayPlanned = plannedSlots[String(index + 1)] || {};

            MEAL_SLOTS.forEach(function (slot) {
                if (dayPlanned[slot.type] === true) {
                    plannedCount += 1;
                }
            });

            daysHtml += buildPlannerDay(dayName, addDays(start, index), dayPlanned);
        });

        percent = Math.round((plannedCount / TOTAL_SLOTS) * 100);
        $progress = $plannerSection.find('#home-planner-progress');

        $plannerSection.find('#home-planner-week').text(formatWeekRange(start, addDays(start, 6)));
        $plannerSection.find('#home-planner-count').text(plannedCount + ' of ' + TOTAL_SLOTS);
        $plannerSection.find('#home-planner-days').html(daysHtml);
        $progress.attr({
            'aria-valuemin': '0',
            'aria-valuemax': String(TOTAL_SLOTS),
            'aria-valuenow': String(plannedCount)
        });
        // Bootstrap has no width utility for arbitrary percentages, so the bar width is set here.
        $progress.find('.progress-bar').css('width', percent + '%');

        $plannerEmpty.addClass('d-none');
        $plannerPreview.removeClass('d-none');
        $plannerSection.removeClass('d-none');
    }

    // Shows the planner section with the empty state when the user has no plan yet.
    function showPlannerEmpty() {
        $plannerPreview.addClass('d-none');
        $plannerEmpty.removeClass('d-none');
        $plannerSection.removeClass('d-none');
    }

    // Loads the user's plans, picks the current or most recent one and fills the preview.
    // On failure the section stays hidden.
    function loadPlanner() {
        App.services.plans.list({ limit: PLANS_LIMIT })
            .done(function (plans) {
                var plan = Array.isArray(plans) ? choosePlan(plans) : null;

                if (!plan || plan.id === null || plan.id === undefined) {
                    showPlannerEmpty();
                    return;
                }

                App.services.plans.get(plan.id)
                    .done(function (detail) {
                        if (!detail || typeof detail !== 'object' || !parseIsoDate(detail.week_start_date)) {
                            $plannerSection.addClass('d-none');
                            return;
                        }

                        renderPlanner(detail);
                    })
                    .fail(function () {
                        $plannerSection.addClass('d-none');
                    });
            })
            .fail(function () {
                $plannerSection.addClass('d-none');
            });
    }

    // Remembers the meal button of the logged-in card before a guest changes it.
    function rememberMealButton() {
        var $button = $mealSection.find('#home-meal-of-the-day-view');

        if ($button.length && mealButtonOriginal === null) {
            mealButtonOriginal = {
                href: $button.attr('href'),
                text: $button.text()
            };
        }
    }

    // Restores the meal button of the logged-in card; the view is shared by guests and logged-in users.
    function restoreMealButton() {
        if (mealButtonOriginal === null) {
            return;
        }

        $mealSection.find('#home-meal-of-the-day-view')
            .attr('href', mealButtonOriginal.href)
            .text(mealButtonOriginal.text);
    }

    function init($view) {
        $mealSection = $view.find('#home-meal-of-the-day');
        $recentSection = $view.find('#home-recently-added');
        $plannerSection = $view.find('#home-planner');
        $plannerPreview = $view.find('#home-planner-preview');
        $plannerEmpty = $view.find('#home-planner-empty');
        rememberMealButton();
        // The view is loaded once, so the listener is bound once.
        $(document).on('auth:changed', restoreMealButton);
    }

    function show() {
        var loggedIn = !!(App.auth && App.auth.isLoggedIn());

        if (!loggedIn) {
            // Guests see the public showcase meal and recently added sections; the planner preview stays hidden.
            $mealSection.addClass('d-none');
            $recentSection.addClass('d-none');
            $plannerSection.addClass('d-none');
            loadGuestMealOfDay();
            loadGuestRecentlyAdded();
            return;
        }

        loadMealOfDay();
        loadRecentlyAdded();
        loadPlanner();
    }

    App.pages.home = { init: init, show: show };
})(window, jQuery);
