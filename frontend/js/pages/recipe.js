/*
 * Recipe detail page controller: loads one recipe, shows Edit and Delete only for the owner or
 * an admin, adds the recipe to a plan and deletes the recipe after confirmation.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var PLACEHOLDER_IMAGE = 'assets/images/recipe-placeholder.svg';
    var PLANS_PAGE_SIZE = 100;
    var PLAN_MODAL = '#recipe-plan-modal';
    var DELETE_MODAL = '#recipe-delete-modal';

    var $section = null;
    var $imageFrame = null;
    var $image = null;
    var $title = null;
    var $badges = null;
    var $prepTime = null;
    var $servings = null;
    var $addToPlan = null;
    var $edit = null;
    var $delete = null;
    var $ingredients = null;
    var $instructions = null;
    var $planModal = null;
    var $planSelect = null;
    var $planDay = null;
    var $planMeal = null;
    var $planServings = null;
    var $planSave = null;
    var $deleteModal = null;
    var $deleteConfirm = null;

    // Id of the recipe shown on the page; null while loading or when the recipe cannot be shown.
    var currentId = null;

    // Number of the latest load request, so slow responses of older requests are ignored.
    var requestNumber = 0;

    // Number of the latest plans request for the Add to plan modal.
    var plansRequestNumber = 0;

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    // Returns a positive integer id from a route parameter, or null when it is not a valid id.
    function parseId(value) {
        var raw = text(value).trim();

        return /^[1-9]\d*$/.test(raw) ? raw : null;
    }

    // Returns the API image URL when it is an http(s) address, otherwise the local placeholder.
    function imageUrl(value) {
        var url = typeof value === 'string' ? value.trim() : '';

        return /^https?:\/\//i.test(url) ? url : PLACEHOLDER_IMAGE;
    }

    // Sets the image and its box: the placeholder uses a shorter 16x9 frame, a real photo 4x3.
    function setImage(value, alt) {
        var src = imageUrl(value);
        var isPlaceholder = src === PLACEHOLDER_IMAGE;

        $image.attr('src', src).attr('alt', alt);
        $imageFrame
            .toggleClass('ratio-16x9', isPlaceholder)
            .toggleClass('ratio-4x3', !isPlaceholder);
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

    // Builds the category and source badges of the recipe; every value goes through App.ui.esc.
    function buildBadges(recipe) {
        var html = '';
        var category = text(recipe.category_name);
        var isImported = text(recipe.source) === 'mealdb';

        if (category !== '') {
            html += '<span class="badge text-bg-secondary">' + App.ui.esc(category) + '</span>';
        }

        html += '<span class="badge ' + (isImported ? 'text-bg-warning' : 'text-bg-success') + '">'
            + (isImported ? 'TheMealDB' : 'My recipe') + '</span>';

        return html;
    }

    // Builds the ingredient rows; every value goes through App.ui.esc.
    function buildIngredients(list) {
        var html = '';

        list.forEach(function (ingredient) {
            var name = text(ingredient && ingredient.name);
            var measure = text(ingredient && ingredient.measure);

            html += '<li class="list-group-item d-flex justify-content-between align-items-center gap-3">'
                + '<span>' + App.ui.esc(name) + '</span>'
                + '<span class="text-body-secondary text-nowrap">' + App.ui.esc(measure) + '</span>'
                + '</li>';
        });

        return html !== ''
            ? html
            : '<li class="list-group-item text-body-secondary">No ingredients listed.</li>';
    }

    // Builds one list item per instruction step from App.ui.steps; every step goes through App.ui.esc.
    function buildInstructions(value) {
        var steps = App.ui.steps(value);

        if (steps.length === 0) {
            return '<li class="text-body-secondary">No instructions listed.</li>';
        }

        return steps.map(function (step, index) {
            return '<li' + (index === steps.length - 1 ? '' : ' class="mb-2"') + '>'
                + App.ui.esc(step) + '</li>';
        }).join('');
    }

    // Fills the page with one recipe; every API value is set with .text(), .val() or App.ui.esc.
    function renderRecipe(recipe) {
        var canEdit = !!(App.auth && typeof App.auth.isOwnerOrAdmin === 'function'
            && App.auth.isOwnerOrAdmin(recipe.user_id));
        var ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
        var recipeServings = Number(recipe.servings);

        setImage(recipe.image_url, text(recipe.title));
        $title.text(text(recipe.title));
        $badges.html(buildBadges(recipe));
        $prepTime.text('Prep: ' + text(recipe.prep_time_minutes) + ' min');
        $servings.text('Servings: ' + text(recipe.servings));
        $ingredients.html(buildIngredients(ingredients));
        $instructions.html(buildInstructions(recipe.instructions));

        $planServings.val(recipeServings >= 1 && recipeServings <= 20 ? recipeServings : 2);
        $edit
            .attr('href', '#recipe-form?id=' + encodeURIComponent(recipe.id))
            .toggleClass('d-none', !canEdit);
        $delete.toggleClass('d-none', !canEdit);
        $addToPlan.removeClass('d-none');
    }

    // Empties the page, so a failed or loading recipe never shows the previous one.
    function clearRecipe(message) {
        setImage('', '');
        $title.text(message || '');
        $badges.empty();
        $prepTime.text('');
        $servings.text('');
        $ingredients.empty();
        $instructions.empty();
        $addToPlan.addClass('d-none');
        $edit.addClass('d-none');
        $delete.addClass('d-none');
    }

    // Shows the load error in a toast and leaves an empty page instead of a stale recipe.
    function showLoadFailure(rejection) {
        var status = rejection ? rejection.status : 0;

        currentId = null;
        clearRecipe(status === 404 ? 'Recipe not found' : 'Recipe could not be loaded.');
        notifyFailure(rejection, 'The recipe could not be loaded.');
    }

    // Loads one recipe by id and fills the page.
    function loadRecipe(id) {
        var current = requestNumber + 1;

        requestNumber = current;
        currentId = id;

        App.services.recipes.get(id)
            .done(function (recipe) {
                if (current !== requestNumber) {
                    return;
                }

                if (!recipe || typeof recipe !== 'object') {
                    showLoadFailure({ status: 404, error: 'Recipe not found' });
                    return;
                }

                currentId = text(recipe.id) !== '' ? text(recipe.id) : id;
                renderRecipe(recipe);
            })
            .fail(function (rejection) {
                if (current !== requestNumber) {
                    return;
                }

                showLoadFailure(rejection);
            });
    }

    // Fills the plan select of the Add to plan modal with the user's plans.
    function loadPlans() {
        var current = plansRequestNumber + 1;

        plansRequestNumber = current;
        $planSelect.prop('disabled', true).empty()
            .append($('<option>', { value: '', text: 'Loading plans...' }));
        $planSave.prop('disabled', true);

        App.services.plans.list({ limit: PLANS_PAGE_SIZE })
            .done(function (list) {
                var plans = Array.isArray(list) ? list : [];

                if (current !== plansRequestNumber) {
                    return;
                }

                $planSelect.empty();

                if (plans.length === 0) {
                    $planSelect.append($('<option>', {
                        value: '',
                        text: 'No plans yet. Create one in the Planner first.'
                    }));
                    return;
                }

                plans.forEach(function (plan) {
                    $planSelect.append($('<option>', {
                        value: text(plan.id),
                        text: text(plan.name) || ('Week of ' + text(plan.week_start_date))
                    }));
                });

                $planSelect.prop('disabled', false);
                $planSave.prop('disabled', false);
            })
            .fail(function (rejection) {
                if (current !== plansRequestNumber) {
                    return;
                }

                $planSelect.empty().append($('<option>', { value: '', text: 'Plans could not be loaded.' }));
                notifyFailure(rejection, 'The plans could not be loaded.');
            });
    }

    // Loads the plans whenever the Add to plan modal opens.
    function onPlanModalShow() {
        if (currentId === null) {
            return;
        }

        loadPlans();
    }

    // Adds the shown recipe to the selected plan slot and shows API errors in a toast.
    function onPlanSave() {
        var planId = text($planSelect.val());
        var day = text($planDay.val());
        var meal = text($planMeal.val());
        var servings = Number($planServings.val());

        if (currentId === null || planId === '' || $planSave.data('fc-busy')) {
            return;
        }

        if (!$planServings[0].checkValidity()) {
            $planServings[0].reportValidity();
            return;
        }

        App.ui.setBusy($planSave, true);

        App.services.plans.createMeal(planId, {
            recipe_id: Number(currentId),
            day_of_week: Number(day),
            meal_type: meal,
            servings: servings
        })
            .done(function () {
                hideModal($planModal);
                App.ui.notify('Meal added to the plan.', 'success');
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'The meal could not be added to the plan.');
            })
            .always(function () {
                App.ui.setBusy($planSave, false);
            });
    }

    // Deletes the shown recipe after confirmation and goes back to the recipes list.
    function onDeleteConfirm() {
        if (currentId === null || $deleteConfirm.data('fc-busy')) {
            return;
        }

        App.ui.setBusy($deleteConfirm, true);

        App.services.recipes.remove(currentId)
            .done(function () {
                hideModal($deleteModal);
                App.ui.notify('Recipe deleted.', 'success');
                window.location.hash = '#recipes';
            })
            .fail(function (rejection) {
                hideModal($deleteModal);
                notifyFailure(rejection, 'The recipe could not be deleted.');
            })
            .always(function () {
                App.ui.setBusy($deleteConfirm, false);
            });
    }

    function init($view) {
        $section = $view;
        $imageFrame = $view.find('#recipe-image-frame');
        $image = $view.find('#recipe-image');
        $title = $view.find('#recipe-title');
        $badges = $view.find('#recipe-badges');
        $prepTime = $view.find('#recipe-prep-time');
        $servings = $view.find('#recipe-servings');
        $addToPlan = $view.find('#recipe-add-to-plan');
        $edit = $view.find('#recipe-edit');
        $delete = $view.find('#recipe-delete');
        $ingredients = $view.find('#recipe-ingredients');
        $instructions = $view.find('#recipe-instructions');
        $planModal = $view.find('#recipe-plan-modal');
        $planSelect = $view.find('#recipe-plan-select');
        $planDay = $view.find('#recipe-plan-day');
        $planMeal = $view.find('#recipe-plan-meal');
        $planServings = $view.find('#recipe-plan-servings');
        $planSave = $view.find('#recipe-plan-save');
        $deleteModal = $view.find('#recipe-delete-modal');
        $deleteConfirm = $view.find('#recipe-delete-confirm');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('show.bs.modal', PLAN_MODAL, onPlanModalShow);
        $section.on('click', '#recipe-plan-save', onPlanSave);
        $section.on('click', '#recipe-delete-confirm', onDeleteConfirm);
    }

    function show(params) {
        var id = parseId(params ? params.id : null);

        requestNumber += 1;
        currentId = null;

        if (id === null) {
            clearRecipe('Recipe not found');
            App.ui.notify('Recipe not found.', 'danger');
            return;
        }

        clearRecipe('');
        loadRecipe(id);
    }

    App.pages.recipe = { init: init, show: show };
})(window, jQuery);
