/*
 * Recipe form page controller: creates a new recipe or edits the recipe in #recipe-form?id=,
 * fills the categories, adds and removes ingredient rows and sends field errors to the form.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var MAX_INGREDIENT_NAME = 100;
    var MAX_INGREDIENT_MEASURE = 50;

    var $section = null;
    var $form = null;
    var $title = null;
    var $name = null;
    var $category = null;
    var $prepTime = null;
    var $servings = null;
    var $imageUrl = null;
    var $instructions = null;
    var $ingredients = null;
    var $addIngredient = null;
    var $save = null;

    // Recipe id while editing; null when the form creates a new recipe.
    var editingId = null;

    // Number of the latest show(), so slow responses after leaving the view are ignored.
    var requestNumber = 0;

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    // Returns a positive integer id from a route parameter, or null when it is not a valid id.
    function parseId(value) {
        var raw = text(value).trim();

        return /^[1-9]\d*$/.test(raw) ? raw : null;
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

    // Compares two categories by name, ignoring case.
    function byName(a, b) {
        return text(a.name).toLowerCase().localeCompare(text(b.name).toLowerCase());
    }

    // Returns the ingredient rows currently in the form.
    function ingredientRows() {
        return $ingredients.children('.recipe-form-ingredient-row');
    }

    // Builds one ingredient row; the row is numbered when it is added to the form.
    function buildIngredientRow(name, measure) {
        return '<div class="row g-2 mb-2 recipe-form-ingredient-row">'
            + '<div class="col-7">'
            + '<input class="form-control recipe-form-ingredient-name" type="text"'
            + ' value="' + App.ui.esc(text(name)) + '"'
            + ' placeholder="e.g. Spaghetti" aria-label="Ingredient name"'
            + ' required maxlength="' + MAX_INGREDIENT_NAME + '">'
            + '</div>'
            + '<div class="col-4">'
            + '<input class="form-control recipe-form-ingredient-measure" type="text"'
            + ' value="' + App.ui.esc(text(measure)) + '"'
            + ' placeholder="e.g. 200 g" aria-label="Measure"'
            + ' maxlength="' + MAX_INGREDIENT_MEASURE + '">'
            + '</div>'
            + '<div class="col-1">'
            + '<button type="button" class="btn btn-outline-danger w-100 h-100 px-0 recipe-form-remove-ingredient"'
            + ' aria-label="Remove ingredient">&#10005;</button>'
            + '</div>'
            + '</div>';
    }

    // Numbers the ingredient rows so their ids and field names match the array position sent to the API.
    function renumberIngredients() {
        ingredientRows().each(function (index) {
            var $row = $(this);

            $row.find('.recipe-form-ingredient-name')
                .attr('id', 'recipe-form-ingredient-name-' + (index + 1))
                .attr('name', 'ingredients.' + index + '.name');
            $row.find('.recipe-form-ingredient-measure')
                .attr('id', 'recipe-form-ingredient-measure-' + (index + 1))
                .attr('name', 'ingredients.' + index + '.measure');
        });
    }

    // Disables the remove buttons when only one ingredient row is left, so at least one row stays.
    function updateRemoveButtons() {
        var multiple = ingredientRows().length > 1;

        $ingredients.find('.recipe-form-remove-ingredient').prop('disabled', !multiple);
    }

    // Fills the ingredient rows from a list of {name, measure}; an empty list leaves one blank row.
    function renderIngredients(list) {
        var items = Array.isArray(list) && list.length > 0 ? list : [{ name: '', measure: '' }];
        var html = '';

        items.forEach(function (item) {
            html += buildIngredientRow(item && item.name, item && item.measure);
        });

        $ingredients.html(html);
        renumberIngredients();
        updateRemoveButtons();
    }

    // Adds a blank ingredient row below the existing rows.
    function onAddIngredient() {
        App.ui.showErrors($form, null);
        $ingredients.append(buildIngredientRow('', ''));
        renumberIngredients();
        updateRemoveButtons();
        ingredientRows().last().find('.recipe-form-ingredient-name').trigger('focus');
    }

    // Removes the clicked ingredient row; the last remaining row cannot be removed.
    function onRemoveIngredient() {
        var $row = $(this).closest('.recipe-form-ingredient-row');

        if (!$row.length || ingredientRows().length <= 1) {
            return;
        }

        App.ui.showErrors($form, null);
        $row.remove();
        renumberIngredients();
        updateRemoveButtons();
        $addIngredient.trigger('focus');
    }

    // Fills the category select from the API, keeping the placeholder first; every name is set with .text().
    function fillCategories(list, selected) {
        var categories = (Array.isArray(list) ? list : []).slice();
        var selectedText = selected === null || selected === undefined ? '' : text(selected);

        categories.sort(byName);
        $category.empty().append($('<option>', { value: '', text: 'Select a category' }));

        categories.forEach(function (category) {
            var id = text(category.id);

            if (id !== '') {
                $category.append($('<option>', { value: id, text: text(category.name) }));
            }
        });

        $category.val(selectedText);

        if ($category.val() === null) {
            $category.val('');
        }
    }

    // Loads the categories into the select; onDone runs after the options are in place.
    function loadCategories(selected, onDone) {
        App.services.categories.list()
            .done(function (list) {
                fillCategories(list, selected);

                if (typeof onDone === 'function') {
                    onDone();
                }
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'The categories could not be loaded.');
            });
    }

    // Clears every field and leaves one empty ingredient row.
    function resetForm() {
        $name.val('');
        $category.empty().append($('<option>', { value: '', text: 'Select a category' }));
        $prepTime.val('');
        $servings.val('');
        $imageUrl.val('');
        $instructions.val('');
        renderIngredients([]);
    }

    // Fills the form fields from one recipe; values are set with .val().
    function fillForm(recipe) {
        $name.val(text(recipe.title));
        $prepTime.val(text(recipe.prep_time_minutes));
        $servings.val(text(recipe.servings));
        $imageUrl.val(text(recipe.image_url));
        $instructions.val(text(recipe.instructions));
        renderIngredients(recipe.ingredients);
    }

    // Shows the load error and goes back to the recipes list (a 401 is already handled by ApiClient).
    function showLoadFailure(rejection) {
        var status = rejection ? rejection.status : 0;

        if (status === 401) {
            return;
        }

        notifyFailure(rejection, 'The recipe could not be loaded.');
        window.location.hash = '#recipes';
    }

    // Loads the recipe and the categories for edit mode, then fills the form.
    function loadForEdit(id, current) {
        App.services.recipes.get(id)
            .done(function (recipe) {
                if (current !== requestNumber) {
                    return;
                }

                if (!recipe || typeof recipe !== 'object') {
                    showLoadFailure({ status: 404, error: 'Recipe not found' });
                    return;
                }

                App.services.categories.list()
                    .done(function (list) {
                        if (current !== requestNumber) {
                            return;
                        }

                        fillCategories(list, recipe.category_id);
                        fillForm(recipe);
                    })
                    .fail(function (rejection) {
                        if (current !== requestNumber) {
                            return;
                        }

                        showLoadFailure(rejection);
                    });
            })
            .fail(function (rejection) {
                if (current !== requestNumber) {
                    return;
                }

                showLoadFailure(rejection);
            });
    }

    // Reads the ingredient rows into the array the API expects.
    function collectIngredients() {
        var ingredients = [];

        ingredientRows().each(function () {
            var $row = $(this);
            var name = String($row.find('.recipe-form-ingredient-name').val() || '').trim();
            var measure = String($row.find('.recipe-form-ingredient-measure').val() || '').trim();
            var line = { name: name };

            if (measure !== '') {
                line.measure = measure;
            }

            ingredients.push(line);
        });

        return ingredients;
    }

    // Reads the form into the body of POST /recipes or PUT /recipes/{id}.
    function readForm() {
        return {
            category_id: Number($category.val()),
            title: String($name.val() || '').trim(),
            instructions: String($instructions.val() || '').trim(),
            prep_time_minutes: Number($prepTime.val()),
            servings: Number($servings.val()),
            image_url: String($imageUrl.val() || '').trim(),
            ingredients: collectIngredients()
        };
    }

    // Checks the form, creates or updates the recipe, shows API errors and opens the saved recipe.
    function onSubmit(event) {
        var form = this;
        var editing = editingId;
        var savedId = editingId;
        var data;
        var request;

        event.preventDefault();

        if ($save.data('fc-busy')) {
            return;
        }

        App.ui.showErrors($form, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        data = readForm();
        App.ui.setBusy($save, true);

        if (editing !== null) {
            request = App.services.recipes.update(editing, data);
        } else {
            request = App.services.recipes.create(data);
        }

        request
            .done(function (recipe) {
                App.ui.notify(editing !== null ? 'Recipe saved.' : 'Recipe created.', 'success');

                if (recipe && recipe.id !== null && recipe.id !== undefined && recipe.id !== '') {
                    savedId = recipe.id;
                }

                if (savedId !== null && savedId !== undefined && savedId !== '') {
                    window.location.hash = '#recipe?id=' + encodeURIComponent(savedId);
                } else {
                    window.location.hash = '#recipes';
                }
            })
            .fail(function (rejection) {
                App.ui.showErrors($form, rejection);
            })
            .always(function () {
                App.ui.setBusy($save, false);
            });
    }

    function init($view) {
        $section = $view;
        $form = $view.find('#recipe-form-form');
        $title = $view.find('#recipe-form-title');
        $name = $view.find('#recipe-form-name');
        $category = $view.find('#recipe-form-category');
        $prepTime = $view.find('#recipe-form-prep-time');
        $servings = $view.find('#recipe-form-servings');
        $imageUrl = $view.find('#recipe-form-image-url');
        $instructions = $view.find('#recipe-form-instructions');
        $ingredients = $view.find('#recipe-form-ingredients');
        $addIngredient = $view.find('#recipe-form-add-ingredient');
        $save = $view.find('#recipe-form-save');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('submit', '#recipe-form-form', onSubmit);
        $section.on('click', '#recipe-form-add-ingredient', onAddIngredient);
        $section.on('click', '.recipe-form-remove-ingredient', onRemoveIngredient);
    }

    function show(params) {
        var rawId = params ? params.id : null;
        var hasId = rawId !== undefined && rawId !== null && rawId !== '';
        var id = parseId(rawId);
        var current;

        requestNumber += 1;
        current = requestNumber;
        editingId = null;

        App.ui.showErrors($form, null);

        if (hasId && id === null) {
            App.ui.notify('Recipe not found.', 'danger');
            window.location.hash = '#recipes';
            return;
        }

        if (hasId) {
            editingId = id;
            $title.text('Edit recipe');
            resetForm();
            loadForEdit(id, current);
            return;
        }

        $title.text('New recipe');
        resetForm();
        loadCategories('', null);
    }

    App.pages['recipe-form'] = { init: init, show: show };
})(window, jQuery);
