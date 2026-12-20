/*
 * Planner page controller: fills the plan selector, creates and deletes plans, renders the week
 * grid (rows: breakfast, lunch, dinner, snack; columns: Monday to Sunday) from the selected plan,
 * adds and removes meals and loads the shopping list tab.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var PLACEHOLDER_IMAGE = 'assets/images/recipe-placeholder.svg';
    var PLANS_LIMIT = 100;
    var RECIPES_LIMIT = 100;
    var SELECTED_PLAN_KEY = 'fc_planner_plan';
    var PLAN_MODAL = '#planner-plan-modal';
    var DELETE_MODAL = '#planner-delete-modal';
    var ADD_MODAL = '#planner-add-modal';

    // Fixed week layout: seven days (day_of_week 1-7) and four meal types.
    var WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    var MEAL_SLOTS = [
        { type: 'breakfast', label: 'Breakfast' },
        { type: 'lunch', label: 'Lunch' },
        { type: 'dinner', label: 'Dinner' },
        { type: 'snack', label: 'Snack' }
    ];
    var MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
    var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var MONTHS_LONG = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    var TOTAL_SLOTS = WEEKDAYS.length * MEAL_SLOTS.length;

    var $section = null;
    var $empty = null;
    var $body = null;
    var $addButton = null;
    var $planSelect = null;
    var $weekValue = null;
    var $weekCount = null;
    var $weekProgress = null;
    var $weekProgressBar = null;
    var $tabWeekBtn = null;
    var $tabShoppingBtn = null;
    var $tabShopping = null;
    var $gridHead = null;
    var $gridBody = null;
    var $shoppingList = null;
    var $shoppingEmpty = null;
    var $planModal = null;
    var $planForm = null;
    var $planName = null;
    var $planWeek = null;
    var $planSave = null;
    var $deleteModal = null;
    var $deleteName = null;
    var $deleteConfirm = null;
    var $addModal = null;
    var $addForm = null;
    var $addRecipe = null;
    var $addDay = null;
    var $addMeal = null;
    var $addServings = null;
    var $addSave = null;

    // Plans from the last load and the id of the plan currently shown in the grid; null when none is shown.
    var plans = [];
    var currentPlanId = null;

    // Recipes for the add-meal select; null until loaded for the current visit.
    var recipes = null;

    // Id of a plan that answered 404, so a stale plan list cannot reload it in a loop.
    var failedPlanId = null;

    // Numbers of the latest requests, so slow responses of older requests are ignored.
    var plansRequestNumber = 0;
    var planRequestNumber = 0;
    var recipesRequestNumber = 0;
    var shoppingRequestNumber = 0;

    // Returns the API image URL when it is an http(s) address, otherwise the local placeholder.
    function imageUrl(value) {
        var url = typeof value === 'string' ? value.trim() : '';

        return /^https?:\/\//i.test(url) ? url : PLACEHOLDER_IMAGE;
    }

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    // Hides a Bootstrap modal when an instance exists.
    function hideModal($modal) {
        var instance;

        if (!window.bootstrap || !window.bootstrap.Modal || !$modal.length) {
            return;
        }

        instance = window.bootstrap.Modal.getInstance($modal[0]);

        if (instance) {
            instance.hide();
        }
    }

    // Shows an error toast for failures that ApiClient does not show by itself (it handles 0, 401, 403, 500 and 503).
    function notifyFailure(rejection, fallback) {
        var status = rejection ? rejection.status : 0;
        var message = rejection && rejection.error ? rejection.error : fallback;

        if (status === 0 || status === 401 || status === 403 || status === 500 || status === 503) {
            return;
        }

        App.ui.notify(message, 'danger');
    }

    // Reads the last used plan id from this browser, or an empty string.
    function readSelectedPlanId() {
        try {
            return window.localStorage.getItem(SELECTED_PLAN_KEY) || '';
        } catch (e) {
            return '';
        }
    }

    // Remembers the last used plan id in this browser; an empty id forgets it.
    function rememberSelectedPlanId(id) {
        try {
            if (text(id) === '') {
                window.localStorage.removeItem(SELECTED_PLAN_KEY);
                return;
            }

            window.localStorage.setItem(SELECTED_PLAN_KEY, text(id));
        } catch (e) {
            // Storage can be unavailable: the selection is simply not remembered.
        }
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

    // Formats a date as YYYY-MM-DD for the datetime attribute and the date input.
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

    // Returns the Monday of the current local week as YYYY-MM-DD, the default for a new plan.
    function mondayOfThisWeek() {
        var today = new Date();
        var back = (today.getDay() + 6) % 7;

        return toIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
    }

    // Finds a loaded plan by id, or null.
    function findPlan(id) {
        var key = text(id);
        var matches = plans.filter(function (plan) {
            return text(plan.id) === key;
        });

        return matches.length ? matches[0] : null;
    }

    // Picks the remembered plan when it is still in the list, otherwise the first plan.
    function choosePlanId(list) {
        var remembered = readSelectedPlanId();
        var known = list.some(function (plan) {
            return text(plan.id) === remembered;
        });

        if (remembered !== '' && known) {
            return remembered;
        }

        return list.length ? text(list[0].id) : null;
    }

    // Fills the plan selector with the loaded plans and selects the chosen one.
    function fillPlanSelect(selectedId) {
        $planSelect.empty();

        plans.forEach(function (plan) {
            var name = text(plan.name) || 'Meal plan';
            var week = parseIsoDate(plan.week_start_date);
            var label = week
                ? name + ' (week of ' + formatShortDate(week) + ' ' + week.getFullYear() + ')'
                : name;

            $planSelect.append($('<option>', { value: text(plan.id), text: label }));
        });

        $planSelect.val(selectedId === null ? '' : String(selectedId));
    }

    // Shows the empty state with the "New plan" button and hides the planner.
    function showNoPlans() {
        currentPlanId = null;
        plans = [];
        $planSelect.empty();
        clearGrid('');
        updateProgress(0);
        $weekValue.text('');
        $shoppingList.empty();
        $shoppingEmpty.addClass('d-none');
        $addButton.prop('disabled', true);
        $body.addClass('d-none');
        $empty.removeClass('d-none');
    }

    // Shows the plan toolbar, the tabs and the grid.
    function showPlanner() {
        $empty.addClass('d-none');
        $body.removeClass('d-none');
        $addButton.prop('disabled', false);
    }

    // Loads the user's plans, fills the selector and opens the chosen plan, or shows the empty state.
    function loadPlans() {
        var current = plansRequestNumber + 1;

        plansRequestNumber = current;

        App.services.plans.list({ limit: PLANS_LIMIT })
            .done(function (list) {
                var chosen;

                if (current !== plansRequestNumber) {
                    return;
                }

                plans = (Array.isArray(list) ? list : []).filter(function (plan) {
                    return plan && text(plan.id) !== '';
                });

                if (plans.length === 0) {
                    showNoPlans();
                    return;
                }

                chosen = choosePlanId(plans);
                fillPlanSelect(chosen);
                showPlanner();
                selectPlan(chosen);
            })
            .fail(function (rejection) {
                if (current !== plansRequestNumber) {
                    return;
                }

                showNoPlans();
                notifyFailure(rejection, 'The plans could not be loaded.');
            });
    }

    // Shows one plan in the grid: remembers the choice and loads the plan.
    function selectPlan(id) {
        var nextId = text(id).trim();

        if (nextId === '') {
            showNoPlans();
            return;
        }

        currentPlanId = nextId;
        rememberSelectedPlanId(nextId);
        loadPlan(nextId);
    }

    // Empties the grid and shows one full-width message row when a message is given.
    function clearGrid(message) {
        $gridHead.empty();
        $gridBody.html(message
            ? '<tr><td colspan="' + (WEEKDAYS.length + 1) + '" class="text-center text-body-secondary py-4">'
                + App.ui.esc(message) + '</td></tr>'
            : '');
    }

    // Replaces the grid rows with a loading message while the plan is fetched.
    function setGridLoading() {
        $gridHead.empty();
        $gridBody.html('<tr><td colspan="' + (WEEKDAYS.length + 1)
            + '" class="text-center text-body-secondary py-4">Loading the week...</td></tr>');
    }

    // Loads one plan with its planned meals and fills the week grid.
    function loadPlan(id) {
        var current = planRequestNumber + 1;

        planRequestNumber = current;
        // A shopping list request still running for the previous plan is no longer wanted.
        shoppingRequestNumber += 1;
        setGridLoading();
        $shoppingList.empty();
        $shoppingEmpty.addClass('d-none');

        App.services.plans.get(id)
            .done(function (plan) {
                if (current !== planRequestNumber) {
                    return;
                }

                if (!plan || typeof plan !== 'object') {
                    onPlanLoadFailed({ status: 404, error: 'Plan not found' }, id);
                    return;
                }

                renderPlan(plan);
            })
            .fail(function (rejection) {
                if (current !== planRequestNumber) {
                    return;
                }

                onPlanLoadFailed(rejection, id);
            });
    }

    // Clears the grid after a failed load and refreshes the plan list when the plan no longer exists.
    function onPlanLoadFailed(rejection, id) {
        var status = rejection ? rejection.status : 0;

        clearGrid(status === 404 ? 'This plan no longer exists.' : 'The plan could not be loaded.');
        $weekValue.text('');
        updateProgress(0);
        $shoppingList.empty();
        $shoppingEmpty.addClass('d-none');
        notifyFailure(rejection, 'The plan could not be loaded.');

        // A missing plan is removed from the list once, so a stale list cannot reload it forever.
        if (status !== 404 || failedPlanId === text(id)) {
            return;
        }

        failedPlanId = text(id);
        currentPlanId = null;
        rememberSelectedPlanId('');
        loadPlans();
    }

    // Indexes the planned meals by "day|meal type", so every grid cell is filled at most once.
    function indexMeals(meals) {
        var index = {};

        meals.forEach(function (meal) {
            var day = meal ? Number(meal.day_of_week) : 0;
            var type = text(meal && meal.meal_type);

            if (!meal || !(day >= 1 && day <= 7) || !Object.prototype.hasOwnProperty.call(MEAL_LABELS, type)) {
                return;
            }

            index[day + '|' + type] = meal;
        });

        return index;
    }

    // Builds one filled cell: the meal picture, the recipe title linking to the recipe and a remove button.
    function buildFilledCell(meal, dayName, mealLabel) {
        var id = text(meal.id);
        var title = text(meal.recipe_title) || 'Recipe';
        var servings = Number(meal.servings);
        var servingsText = servings > 0 ? servings + (servings === 1 ? ' serving' : ' servings') : '';
        var href = '#recipe?id=' + encodeURIComponent(text(meal.recipe_id));

        return '<article class="planner-slot planner-slot-filled">'
            + '<div class="planner-slot-head">'
            + '<img class="planner-slot-img" src="' + App.ui.esc(imageUrl(meal.recipe_image_url)) + '" alt=""'
            + ' width="56" height="56" loading="lazy" decoding="async">'
            + '<button type="button" class="btn-close planner-slot-remove"'
            + ' data-planner-meal-id="' + App.ui.esc(id) + '"'
            + ' aria-label="Remove ' + App.ui.esc(title) + ' from ' + App.ui.esc(dayName + ' ' + mealLabel) + '">'
            + '</button>'
            + '</div>'
            + '<h3 class="planner-slot-meal mt-1 mb-0">'
            + '<a href="' + App.ui.esc(href) + '">' + App.ui.esc(title) + '</a>'
            + '</h3>'
            + (servingsText !== ''
                ? '<p class="planner-slot-meta mb-0 mt-1">' + App.ui.esc(servingsText) + '</p>'
                : '')
            + '</article>';
    }

    // Builds one empty cell: a button that opens the add-meal modal for this slot.
    function buildEmptyCell(day, type, dayName, mealLabel) {
        return '<button type="button" class="planner-slot planner-slot-empty"'
            + ' data-bs-toggle="modal" data-bs-target="' + ADD_MODAL + '"'
            + ' data-planner-day="' + App.ui.esc(String(day)) + '"'
            + ' data-planner-meal="' + App.ui.esc(type) + '"'
            + ' aria-label="Add a meal for ' + App.ui.esc(dayName + ' ' + mealLabel) + '">'
            + '<span class="planner-slot-empty-action">'
            + '<span class="planner-slot-plus" aria-hidden="true">+</span>'
            + '<span class="d-none d-md-inline">Add</span>'
            + '</span>'
            + '</button>';
    }

    // Fills the header (Meal and Monday to Sunday with their dates) and the four meal rows of the grid.
    function renderGrid(start, index) {
        var headHtml = '<th scope="col" class="planner-grid-corner">Meal</th>';
        var bodyHtml = '';

        WEEKDAYS.forEach(function (dayName, position) {
            var date = start ? addDays(start, position) : null;

            headHtml += '<th scope="col" class="planner-grid-day">'
                + '<span class="d-lg-none">' + App.ui.esc(dayName.slice(0, 3)) + '</span>'
                + '<span class="d-none d-lg-inline">' + App.ui.esc(dayName) + '</span>'
                + (date
                    ? '<time class="d-block small text-body-secondary fw-normal" datetime="'
                        + App.ui.esc(toIsoDate(date)) + '">' + App.ui.esc(formatShortDate(date)) + '</time>'
                    : '')
                + '</th>';
        });

        MEAL_SLOTS.forEach(function (slot) {
            bodyHtml += '<tr><th scope="row" class="planner-grid-meal">' + App.ui.esc(slot.label) + '</th>';

            WEEKDAYS.forEach(function (dayName, position) {
                var day = position + 1;
                var meal = index[day + '|' + slot.type];

                bodyHtml += '<td>'
                    + (meal
                        ? buildFilledCell(meal, dayName, slot.label)
                        : buildEmptyCell(day, slot.type, dayName, slot.label))
                    + '</td>';
            });

            bodyHtml += '</tr>';
        });

        $gridHead.html(headHtml);
        $gridBody.html(bodyHtml);
    }

    // Updates the meals planned count, the aria value and the bar width together.
    function updateProgress(count) {
        var safeCount = count > TOTAL_SLOTS ? TOTAL_SLOTS : count;
        var percent = Math.round((safeCount / TOTAL_SLOTS) * 100);

        $weekCount.text(safeCount + ' / ' + TOTAL_SLOTS);
        $weekProgress.attr('aria-valuenow', String(safeCount));
        $weekProgressBar.css('width', percent + '%');
    }

    // Fills the week label, the progress and the grid from one plan with its planned meals.
    function renderPlan(plan) {
        var start = parseIsoDate(plan.week_start_date);
        var meals = Array.isArray(plan.meals) ? plan.meals : [];
        var index = indexMeals(meals);

        failedPlanId = null;
        $weekValue.text(start ? formatWeekRange(start, addDays(start, 6)) : '');
        renderGrid(start, index);
        updateProgress(Object.keys(index).length);

        // The shopping list follows the plan, so reload it when that tab is the one on screen.
        if ($tabShopping.hasClass('active')) {
            loadShoppingList();
        }
    }

    // Reloads the selected plan after a meal was added or removed.
    function refreshPlan() {
        if (currentPlanId === null) {
            return;
        }

        loadPlan(currentPlanId);
    }

    // Removes one planned meal and refreshes the week grid.
    function onRemoveMeal(event) {
        var $button = $(this);
        var mealId = text($button.attr('data-planner-meal-id'));

        event.preventDefault();

        if (mealId === '' || $button.prop('disabled')) {
            return;
        }

        $button.prop('disabled', true);

        App.services.plans.removeMeal(mealId)
            .done(function () {
                App.ui.notify('Meal removed from the plan.', 'success');
                refreshPlan();
            })
            .fail(function (rejection) {
                $button.prop('disabled', false);
                notifyFailure(rejection, 'The meal could not be removed.');
            });
    }

    // Fills the recipe select of the add-meal modal; the first option stays a placeholder so the field is required.
    function fillRecipeSelect() {
        $addRecipe.empty()
            .append($('<option>', {
                value: '',
                text: recipes.length ? 'Select a recipe' : 'No saved recipes yet'
            }));

        recipes.forEach(function (recipe) {
            $addRecipe.append($('<option>', {
                value: text(recipe.id),
                text: text(recipe.title) || ('Recipe ' + text(recipe.id))
            }));
        });

        $addRecipe.prop('disabled', false);
        $addRecipe.val('');
    }

    // Loads the saved recipes into the add-meal select; a failed load is retried the next time the modal opens.
    function loadRecipes() {
        var current = recipesRequestNumber + 1;

        recipesRequestNumber = current;
        $addRecipe.prop('disabled', true).html('<option value="">Loading recipes...</option>');

        App.services.recipes.list({ limit: RECIPES_LIMIT })
            .done(function (list) {
                if (current !== recipesRequestNumber) {
                    return;
                }

                recipes = (Array.isArray(list) ? list : []).filter(function (recipe) {
                    return recipe && text(recipe.id) !== '';
                });
                fillRecipeSelect();
            })
            .fail(function (rejection) {
                if (current !== recipesRequestNumber) {
                    return;
                }

                recipes = null;
                $addRecipe.html('<option value="">Recipes could not be loaded.</option>');
                notifyFailure(rejection, 'The recipes could not be loaded.');
            });
    }

    // Prefills the add-meal modal from the clicked cell (or Monday breakfast for the header button) and loads the recipes.
    function onAddModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var day = text($trigger.attr('data-planner-day'));
        var meal = text($trigger.attr('data-planner-meal'));
        var hasMeal = Object.prototype.hasOwnProperty.call(MEAL_LABELS, meal);

        App.ui.showErrors($addForm, null);
        $addDay.val(/^[1-7]$/.test(day) ? day : '1');
        $addMeal.val(hasMeal ? meal : 'breakfast');
        $addServings.val(1);

        if (recipes === null) {
            loadRecipes();
        } else {
            fillRecipeSelect();
        }
    }

    // Adds the chosen recipe to the slot of the selected plan and reloads the week.
    function onAddSubmit(event) {
        var form = this;
        var planId = currentPlanId;
        var data;

        event.preventDefault();

        if (planId === null || $addSave.data('fc-busy')) {
            return;
        }

        App.ui.showErrors($addForm, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        data = {
            recipe_id: Number($addRecipe.val()),
            day_of_week: Number($addDay.val()),
            meal_type: text($addMeal.val()),
            servings: Number($addServings.val())
        };

        App.ui.setBusy($addSave, true);

        App.services.plans.createMeal(planId, data)
            .done(function () {
                hideModal($addModal);
                App.ui.notify('Meal added to the plan.', 'success');
                refreshPlan();
            })
            .fail(function (rejection) {
                App.ui.showErrors($addForm, rejection);
            })
            .always(function () {
                App.ui.setBusy($addSave, false);
            });
    }

    // Resets the new-plan form each time the modal opens, with the date set to this week's Monday.
    function onPlanModalShow() {
        App.ui.showErrors($planForm, null);
        $planName.val('');
        $planWeek.val(mondayOfThisWeek());
    }

    // Creates a plan with the name and week start date; API errors stay in the form.
    function onPlanSubmit(event) {
        var form = this;
        var data;

        event.preventDefault();

        if ($planSave.data('fc-busy')) {
            return;
        }

        App.ui.showErrors($planForm, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        data = {
            name: String($planName.val() || '').trim(),
            week_start_date: text($planWeek.val())
        };

        App.ui.setBusy($planSave, true);

        App.services.plans.create(data)
            .done(function (plan) {
                var createdId = plan && plan.id !== null && plan.id !== undefined ? String(plan.id) : '';

                hideModal($planModal);
                App.ui.notify('Plan created.', 'success');

                // The new plan opens straight away, even when other plans exist.
                if (createdId !== '') {
                    rememberSelectedPlanId(createdId);
                }

                loadPlans();
            })
            .fail(function (rejection) {
                App.ui.showErrors($planForm, rejection);
            })
            .always(function () {
                App.ui.setBusy($planSave, false);
            });
    }

    // Names the selected plan in the delete confirmation modal.
    function onDeleteModalShow() {
        var plan = findPlan(currentPlanId);

        $deleteName.text(plan ? text(plan.name) : 'this plan');
    }

    // Deletes the selected plan after confirmation and reloads the plan list.
    function onDeleteConfirm() {
        var planId = currentPlanId;

        if (planId === null || $deleteConfirm.data('fc-busy')) {
            return;
        }

        App.ui.setBusy($deleteConfirm, true);

        App.services.plans.remove(planId)
            .done(function () {
                hideModal($deleteModal);
                App.ui.notify('Plan deleted.', 'success');

                if (readSelectedPlanId() === text(planId)) {
                    rememberSelectedPlanId('');
                }

                loadPlans();
            })
            .fail(function (rejection) {
                hideModal($deleteModal);
                notifyFailure(rejection, 'The plan could not be deleted.');
                // Reloads so the selector shows the plans that still exist.
                loadPlans();
            })
            .always(function () {
                App.ui.setBusy($deleteConfirm, false);
            });
    }

    // Fills the shopping list: ingredient name, measures and how many times it is used.
    function renderShoppingList(items) {
        var html = '';

        items.forEach(function (item, position) {
            var name = text(item && item.name);
            var measures = text(item && item.measures);
            var used = Number(item && item.times_used);
            var meta = [];
            var inputId = 'planner-shopping-item-' + position;

            if (name === '') {
                return;
            }

            if (measures !== '') {
                meta.push(measures);
            }

            if (used > 0) {
                meta.push('used ' + used + (used === 1 ? ' time' : ' times'));
            }

            html += '<li class="list-group-item planner-shopping-item px-0">'
                + '<div class="form-check mb-0">'
                + '<input class="form-check-input" type="checkbox" id="' + App.ui.esc(inputId) + '">'
                + '<label class="form-check-label d-flex flex-column" for="' + App.ui.esc(inputId) + '">'
                + '<span class="fw-semibold">' + App.ui.esc(name) + '</span>'
                + (meta.length
                    ? '<span class="small text-body-secondary">' + App.ui.esc(meta.join(' \u00b7 ')) + '</span>'
                    : '')
                + '</label>'
                + '</div>'
                + '</li>';
        });

        $shoppingList.html(html);
        $shoppingEmpty.toggleClass('d-none', html !== '');
    }

    // Loads the shopping list of the selected plan into the Shopping list tab.
    function loadShoppingList() {
        var planId = currentPlanId;
        var current = shoppingRequestNumber + 1;

        if (planId === null) {
            return;
        }

        shoppingRequestNumber = current;
        $shoppingEmpty.addClass('d-none');
        $shoppingList.html('<li class="list-group-item planner-shopping-item px-0 text-body-secondary">'
            + 'Loading the shopping list...</li>');

        App.services.plans.shoppingList(planId)
            .done(function (list) {
                if (current !== shoppingRequestNumber) {
                    return;
                }

                renderShoppingList(Array.isArray(list) ? list : []);
            })
            .fail(function (rejection) {
                if (current !== shoppingRequestNumber) {
                    return;
                }

                $shoppingList.empty();
                $shoppingEmpty.addClass('d-none');
                notifyFailure(rejection, 'The shopping list could not be loaded.');
            });
    }

    // Applies the plan picked in the selector.
    function onPlanChange() {
        selectPlan($planSelect.val());
    }

    function init($view) {
        $section = $view;
        $empty = $view.find('#planner-empty');
        $body = $view.find('#planner-body');
        $addButton = $view.find('#planner-add');
        $planSelect = $view.find('#planner-plan-select');
        $weekValue = $view.find('#planner-week-value');
        $weekCount = $view.find('#planner-week-count');
        $weekProgress = $view.find('#planner-week-progress');
        $weekProgressBar = $weekProgress.find('.progress-bar');
        $tabWeekBtn = $view.find('#planner-tab-week-btn');
        $tabShoppingBtn = $view.find('#planner-tab-shopping-btn');
        $tabShopping = $view.find('#planner-tab-shopping');
        $gridHead = $view.find('#planner-grid-head');
        $gridBody = $view.find('#planner-grid-body');
        $shoppingList = $view.find('#planner-shopping-list');
        $shoppingEmpty = $view.find('#planner-shopping-empty');
        $planModal = $view.find('#planner-plan-modal');
        $planForm = $view.find('#planner-plan-form');
        $planName = $view.find('#planner-plan-name');
        $planWeek = $view.find('#planner-plan-week');
        $planSave = $view.find('#planner-plan-save');
        $deleteModal = $view.find('#planner-delete-modal');
        $deleteName = $view.find('#planner-delete-name');
        $deleteConfirm = $view.find('#planner-delete-confirm');
        $addModal = $view.find('#planner-add-modal');
        $addForm = $view.find('#planner-add-form');
        $addRecipe = $view.find('#planner-add-recipe');
        $addDay = $view.find('#planner-add-day');
        $addMeal = $view.find('#planner-add-meal');
        $addServings = $view.find('#planner-add-servings');
        $addSave = $view.find('#planner-add-save');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('change', '#planner-plan-select', onPlanChange);
        $section.on('show.bs.modal', PLAN_MODAL, onPlanModalShow);
        $section.on('submit', '#planner-plan-form', onPlanSubmit);
        $section.on('show.bs.modal', DELETE_MODAL, onDeleteModalShow);
        $section.on('click', '#planner-delete-confirm', onDeleteConfirm);
        $section.on('show.bs.modal', ADD_MODAL, onAddModalShow);
        $section.on('submit', '#planner-add-form', onAddSubmit);
        $section.on('click', '.planner-slot-remove', onRemoveMeal);
        // The shopping list is fetched when its tab is opened, not before.
        $tabShoppingBtn.on('shown.bs.tab', loadShoppingList);
    }

    function show() {
        plans = [];
        currentPlanId = null;
        recipes = null;
        failedPlanId = null;

        $planSelect.empty();
        $empty.addClass('d-none');
        $body.addClass('d-none');
        $addButton.prop('disabled', true);
        clearGrid('');
        $weekValue.text('');
        updateProgress(0);
        $shoppingList.empty();
        $shoppingEmpty.addClass('d-none');

        // The planner opens on the Week tab again; the shopping list loads when that tab is shown.
        if (window.bootstrap && window.bootstrap.Tab) {
            window.bootstrap.Tab.getOrCreateInstance($tabWeekBtn[0]).show();
        }

        loadPlans();
    }

    App.pages.planner = { init: init, show: show };
})(window, jQuery);
