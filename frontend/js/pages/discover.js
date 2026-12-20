/*
 * Discover page controller: searches TheMealDB by name, category, area or ingredient, shows a
 * random meal, opens the meal details in a modal and imports meals into the user's recipes.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var PLACEHOLDER_IMAGE = 'assets/images/recipe-placeholder.svg';
    var MEAL_MODAL = '#discover-meal-modal';
    var UNAVAILABLE_FALLBACK = 'TheMealDB could not be reached right now. Please try again in a moment.';
    var SEARCH_TYPES = ['q', 'category', 'area', 'ingredient'];

    // Results on one page of the grid; the whole list from the API stays in memory.
    var PAGE_SIZE = 12;

    // Highest number of page buttons next to the first and the last page.
    var PAGE_WINDOW = 5;

    var $section = null;
    var $search = null;
    var $searchBy = null;
    var $submit = null;
    var $random = null;
    var $count = null;
    var $pagination = null;
    var $paginationList = null;
    var $grid = null;
    var $loading = null;
    var $empty = null;
    var $error = null;
    var $imported = null;
    var $importedText = null;
    var $importedLink = null;
    var $mealModal = null;
    var $mealTitle = null;
    var $mealLoading = null;
    var $mealError = null;
    var $mealContent = null;
    var $mealImage = null;
    var $mealBadges = null;
    var $mealIngredients = null;
    var $mealInstructions = null;
    var $mealImport = null;

    // Number of the latest search or random request, so slow responses of older requests are ignored.
    var requestNumber = 0;

    // Number of the latest meal detail request, so a closed or reopened modal ignores old responses.
    var mealRequestNumber = 0;

    // Full list from the last search or random pick and the page of it that is shown.
    var results = [];
    var resultsFallback = null;
    var currentPage = 1;

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    // Returns the API image URL when it is an http(s) address, otherwise the local placeholder.
    function imageUrl(value) {
        var url = typeof value === 'string' ? value.trim() : '';

        return /^https?:\/\//i.test(url) ? url : PLACEHOLDER_IMAGE;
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

    // Hides the result and import alerts before a new request or after clearing the page.
    function clearAlerts() {
        $empty.addClass('d-none');
        $error.addClass('d-none');
        $imported.addClass('d-none');
    }

    // Hides the count line and the pagination: no results, one page or a failed request.
    function hidePaging() {
        $count.text('').addClass('d-none');
        $pagination.addClass('d-none');
        $paginationList.empty();
    }

    // Shows the loading spinner in place of the grid while a request is in progress.
    function setLoading(busy) {
        $loading.toggleClass('d-none', !busy);
        $grid.toggleClass('d-none', busy);

        if (busy) {
            hidePaging();
        }
    }

    // Shows the TheMealDB unavailable alert together with the message from the API.
    function showUnavailable(rejection) {
        $error.text(rejection && rejection.error ? rejection.error : UNAVAILABLE_FALLBACK).removeClass('d-none');
    }

    // Builds one result card; every API value goes through App.ui.esc.
    function buildCard(meal, fallback) {
        var id = text(meal && meal.id).trim();
        var name = text(meal && meal.name) || 'Untitled meal';
        var category = text(meal && meal.category) || text(fallback && fallback.category);
        var area = text(meal && meal.area) || text(fallback && fallback.area);
        var badges = '';
        var disabled = id === '' ? ' disabled' : '';
        var escapedName = App.ui.esc(name);

        if (category !== '') {
            badges += '<span class="badge recipe-card-badge">' + App.ui.esc(category) + '</span>';
        }

        if (area !== '') {
            badges += '<span class="badge recipe-card-badge">' + App.ui.esc(area) + '</span>';
        }

        badges += '<span class="badge recipe-card-badge recipe-card-badge-alt">TheMealDB</span>';

        return '<div class="col">'
            + '<article class="card h-100 recipe-card">'
            + '<div class="recipe-card-media">'
            + '<img class="recipe-card-img" src="' + App.ui.esc(imageUrl(meal && meal.thumbnail)) + '" alt=""'
            + ' width="700" height="700" loading="lazy" decoding="async">'
            + '</div>'
            + '<div class="card-body d-flex flex-column p-4">'
            + '<h2 class="h5 recipe-card-title mb-2">' + escapedName + '</h2>'
            + '<div class="d-flex flex-wrap gap-2 mb-3">' + badges + '</div>'
            + '<div class="d-flex gap-2 mt-auto">'
            + '<button type="button" class="btn btn-outline-primary flex-fill discover-view"' + disabled
            + ' data-bs-toggle="modal" data-bs-target="' + MEAL_MODAL + '"'
            + ' data-meal-id="' + App.ui.esc(id) + '" data-meal-name="' + escapedName + '"'
            + ' aria-label="View details of ' + escapedName + '">View</button>'
            + '<button type="button" class="btn btn-primary flex-fill discover-import"' + disabled
            + ' data-meal-id="' + App.ui.esc(id) + '" data-meal-name="' + escapedName + '"'
            + ' aria-label="Import ' + escapedName + '">Import</button>'
            + '</div>'
            + '</div>'
            + '</article>'
            + '</div>';
    }

    // Calls App.ui.bindImageFallback for the grid when that helper exists.
    function bindImageFallback() {
        if (App.ui && typeof App.ui.bindImageFallback === 'function') {
            App.ui.bindImageFallback($grid);
        }
    }

    // Number of pages of the stored list; a single page is the minimum.
    function pageCount() {
        return Math.max(1, Math.ceil(results.length / PAGE_SIZE));
    }

    // Builds one numbered page button; the current page carries the active class.
    function pageButton(page) {
        var active = page === currentPage;

        return '<li class="page-item' + (active ? ' active' : '') + '">'
            + '<button type="button" class="page-link" data-page="' + page + '"'
            + (active ? ' aria-current="page"' : '')
            + ' aria-label="Page ' + page + '">' + page + '</button>'
            + '</li>';
    }

    // Builds the disabled item that stands for skipped page numbers.
    function pageGap() {
        return '<li class="page-item disabled">'
            + '<span class="page-link" aria-hidden="true">...</span>'
            + '</li>';
    }

    // Builds Previous, the page numbers and Next: a window of page numbers around the
    // current page, plus the first and the last page with a gap where numbers are skipped.
    function buildPagination(pages) {
        var start = Math.max(1, currentPage - 2);
        var end = Math.min(pages, start + PAGE_WINDOW - 1);
        var html = '';
        var page;

        start = Math.max(1, end - PAGE_WINDOW + 1);

        html += '<li class="page-item' + (currentPage <= 1 ? ' disabled' : '') + '">'
            + '<button type="button" class="page-link" data-page="' + (currentPage - 1) + '"'
            + (currentPage <= 1 ? ' disabled' : '')
            + ' aria-label="Previous page">Previous</button>'
            + '</li>';

        if (start > 1) {
            html += pageButton(1);

            if (start > 2) {
                html += pageGap();
            }
        }

        for (page = start; page <= end; page += 1) {
            html += pageButton(page);
        }

        if (end < pages) {
            if (end < pages - 1) {
                html += pageGap();
            }

            html += pageButton(pages);
        }

        html += '<li class="page-item' + (currentPage >= pages ? ' disabled' : '') + '">'
            + '<button type="button" class="page-link" data-page="' + (currentPage + 1) + '"'
            + (currentPage >= pages ? ' disabled' : '')
            + ' aria-label="Next page">Next</button>'
            + '</li>';

        return html;
    }

    // Shows the count line and the pagination, or hides both when everything fits on one page.
    function renderPaging() {
        var pages = pageCount();
        var first = (currentPage - 1) * PAGE_SIZE + 1;
        var last = Math.min(currentPage * PAGE_SIZE, results.length);

        if (pages <= 1) {
            hidePaging();
            return;
        }

        $count
            .text('Showing ' + first + '-' + last + ' of ' + results.length + ' meals')
            .removeClass('d-none');
        $paginationList.html(buildPagination(pages));
        $pagination.removeClass('d-none');
    }

    // Renders one page of the stored results into the grid; no new request is made.
    function renderPage(page) {
        var html = '';

        currentPage = Math.min(Math.max(page, 1), pageCount());

        results.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).forEach(function (meal) {
            html += buildCard(meal, resultsFallback);
        });

        $grid.html(html);
        $empty.toggleClass('d-none', results.length > 0);
        renderPaging();
        bindImageFallback();
    }

    // Stores a new result list and shows it from page 1.
    function setResults(meals, fallback) {
        results = [];
        resultsFallback = fallback || null;

        (Array.isArray(meals) ? meals : []).forEach(function (meal) {
            if (meal && typeof meal === 'object') {
                results.push(meal);
            }
        });

        renderPage(1);
    }

    // Shows the failure of a search or random request: the alert for 503, a toast for other errors.
    function handleListFailure(rejection) {
        results = [];
        resultsFallback = null;
        currentPage = 1;
        $grid.empty();
        hidePaging();

        if (rejection && rejection.status === 503) {
            showUnavailable(rejection);
            return;
        }

        notifyFailure(rejection, 'The recipes could not be loaded.');
    }

    // Runs the search with the selected type as the query parameter (q, category, area or ingredient).
    function runSearch() {
        var value = String($search.val() || '').trim();
        var type = text($searchBy.val());
        var params = {};
        var fallback = {};
        var current;

        if ($submit.data('fc-busy')) {
            return;
        }

        if (SEARCH_TYPES.indexOf(type) === -1) {
            type = 'q';
        }

        if (value === '') {
            App.ui.notify('Enter something to search for.', 'warning');
            $search.trigger('focus');
            return;
        }

        params[type] = value;

        // Filter results only carry id, name and thumbnail, so the searched category or area fills the card.
        if (type === 'category') {
            fallback.category = value;
        } else if (type === 'area') {
            fallback.area = value;
        }

        current = requestNumber + 1;
        requestNumber = current;
        clearAlerts();
        setLoading(true);
        App.ui.setBusy($submit, true);

        App.services.external.search(params)
            .done(function (list) {
                if (current !== requestNumber) {
                    return;
                }

                setLoading(false);
                setResults(Array.isArray(list) ? list : [], fallback);
            })
            .fail(function (rejection) {
                if (current !== requestNumber) {
                    return;
                }

                setLoading(false);
                handleListFailure(rejection);
            })
            .always(function () {
                App.ui.setBusy($submit, false);
            });
    }

    // Loads one random meal and shows it as a single card.
    function runRandom() {
        var current;

        if ($random.data('fc-busy')) {
            return;
        }

        current = requestNumber + 1;
        requestNumber = current;
        clearAlerts();
        setLoading(true);
        App.ui.setBusy($random, true);

        App.services.external.random()
            .done(function (meal) {
                if (current !== requestNumber) {
                    return;
                }

                setLoading(false);

                if (!meal || typeof meal !== 'object') {
                    setResults([], null);
                    return;
                }

                setResults([meal], null);
            })
            .fail(function (rejection) {
                if (current !== requestNumber) {
                    return;
                }

                setLoading(false);
                handleListFailure(rejection);
            })
            .always(function () {
                App.ui.setBusy($random, false);
            });
    }

    // Handles the search form submit.
    function onSubmit(event) {
        event.preventDefault();
        runSearch();
    }

    // Resets the search form, the results and the alerts.
    function onClear() {
        requestNumber += 1;
        results = [];
        resultsFallback = null;
        currentPage = 1;
        $search.val('');
        $searchBy.val('q');
        $grid.empty().removeClass('d-none');
        $loading.addClass('d-none');
        $empty.addClass('d-none');
        hidePaging();
        clearAlerts();
        $search.trigger('focus');
    }

    // Scrolls the top of the result grid into view below the sticky site header.
    function scrollToResults() {
        var header = document.querySelector('.site-header');
        var offset = header ? header.getBoundingClientRect().height : 0;
        var top = $grid.offset().top - offset - 12;

        if (typeof window.scrollTo !== 'function') {
            return;
        }

        window.scrollTo({ top: top > 0 ? top : 0, behavior: 'smooth' });
    }

    // Shows the clicked page of the stored results: only the grid and the paging are updated.
    function onPageClick(event) {
        var $button = $(this);
        var page = parseInt(text($button.attr('data-page')), 10);

        event.preventDefault();

        if (!page || page === currentPage || page < 1 || page > pageCount()) {
            return;
        }

        renderPage(page);
        scrollToResults();
    }

    // Imports the meal of the clicked button, then shows the success alert with a link to the new recipe.
    function onImport() {
        var $button = $(this);
        var id = text($button.attr('data-meal-id')).trim();
        var name = text($button.attr('data-meal-name'));
        var fromModal = $button.is($mealImport);

        if (id === '' || $button.data('fc-busy')) {
            return;
        }

        App.ui.setBusy($button, true);

        App.services.recipes.import(id)
            .done(function (recipe) {
                var recipeId = text(recipe && recipe.id).trim();
                var title = name || text(recipe && recipe.title) || 'Recipe';

                if (fromModal) {
                    hideModal($mealModal);
                }

                $importedText.text(title + ' imported.');
                $importedLink
                    .attr('href', recipeId !== '' ? '#recipe?id=' + encodeURIComponent(recipeId) : '#recipes')
                    .toggleClass('d-none', recipeId === '');
                $imported.removeClass('d-none');

                if ($imported[0].scrollIntoView) {
                    $imported[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            })
            .fail(function (rejection) {
                if (rejection && rejection.status === 503) {
                    if (fromModal) {
                        hideModal($mealModal);
                    }

                    showUnavailable(rejection);
                    return;
                }

                notifyFailure(rejection, 'The recipe could not be imported.');
            })
            .always(function () {
                App.ui.setBusy($button, false);
            });
    }

    // Shows an error inside the meal details modal and hides the content and the Import button.
    function showMealError(message) {
        $mealError.text(message).removeClass('d-none');
        $mealContent.addClass('d-none');
        $mealImport.prop('disabled', true);
    }

    // Builds the ingredient rows of the meal details modal; every value goes through App.ui.esc.
    function buildIngredients(list) {
        var items = Array.isArray(list) ? list : [];
        var html = '';

        items.forEach(function (ingredient) {
            var name = text(ingredient && ingredient.name);
            var measure = text(ingredient && ingredient.measure);

            if (name === '') {
                return;
            }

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

    // Fills the meal details modal; every API value is set with .text(), .attr() or App.ui.esc.
    function renderMealDetails(meal) {
        var name = text(meal.name);
        var category = text(meal.category);
        var area = text(meal.area);
        var badges = '';

        $mealTitle.text(name || 'Meal details');
        $mealImage.attr('src', imageUrl(meal.thumbnail)).attr('alt', name);
        $mealImport.attr('data-meal-name', name);

        if (category !== '') {
            badges += '<span class="badge text-bg-secondary">' + App.ui.esc(category) + '</span>';
        }

        if (area !== '') {
            badges += '<span class="badge text-bg-secondary">' + App.ui.esc(area) + '</span>';
        }

        badges += '<span class="badge text-bg-warning">TheMealDB</span>';

        $mealBadges.html(badges);
        $mealIngredients.html(buildIngredients(meal.ingredients));
        $mealInstructions.html(buildInstructions(meal.instructions));
    }

    // Loads the meal details into the modal each time it opens.
    function onMealModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var id = text($trigger.attr('data-meal-id')).trim();
        var name = text($trigger.attr('data-meal-name'));
        var current;

        mealRequestNumber += 1;
        current = mealRequestNumber;

        $mealTitle.text(name || 'Meal details');
        $mealImage.attr('src', PLACEHOLDER_IMAGE).attr('alt', '');
        $mealBadges.empty();
        $mealIngredients.empty();
        $mealInstructions.empty();
        $mealError.addClass('d-none').text('');
        $mealContent.addClass('d-none');
        $mealLoading.removeClass('d-none');
        $mealImport
            .prop('disabled', true)
            .attr('data-meal-id', id)
            .attr('data-meal-name', name);

        if (id === '') {
            $mealLoading.addClass('d-none');
            showMealError('The meal could not be loaded.');
            return;
        }

        App.services.external.get(id)
            .done(function (meal) {
                if (current !== mealRequestNumber) {
                    return;
                }

                $mealLoading.addClass('d-none');

                if (!meal || typeof meal !== 'object') {
                    showMealError('Meal not found.');
                    return;
                }

                renderMealDetails(meal);
                $mealContent.removeClass('d-none');
                $mealImport.prop('disabled', false);
            })
            .fail(function (rejection) {
                var status = rejection ? rejection.status : 0;

                if (current !== mealRequestNumber) {
                    return;
                }

                $mealLoading.addClass('d-none');

                if (status === 503 || status === 404) {
                    showMealError(rejection.error || (status === 404 ? 'Meal not found.' : UNAVAILABLE_FALLBACK));
                    return;
                }

                notifyFailure(rejection, 'The meal could not be loaded.');
                showMealError('The meal could not be loaded.');
            });
    }

    // Resets the modal when it closes and ignores a detail request that is still running.
    function onMealModalHidden() {
        mealRequestNumber += 1;
        $mealTitle.text('Meal details');
        $mealError.addClass('d-none').text('');
        $mealContent.addClass('d-none');
        $mealLoading.addClass('d-none');
        $mealImage.attr('src', PLACEHOLDER_IMAGE).attr('alt', '');
        $mealBadges.empty();
        $mealIngredients.empty();
        $mealInstructions.empty();
        $mealImport.prop('disabled', true);
    }

    function init($view) {
        $section = $view;
        $search = $view.find('#discover-search');
        $searchBy = $view.find('#discover-search-by');
        $submit = $view.find('#discover-search-submit');
        $random = $view.find('#discover-random');
        $count = $view.find('#discover-count');
        $pagination = $view.find('#discover-pagination');
        $paginationList = $view.find('#discover-pagination .pagination');
        $grid = $view.find('#discover-grid');
        $loading = $view.find('#discover-loading');
        $empty = $view.find('#discover-empty');
        $error = $view.find('#discover-error');
        $imported = $view.find('#discover-imported');
        $importedText = $view.find('#discover-imported-text');
        $importedLink = $view.find('#discover-imported-link');
        $mealModal = $view.find('#discover-meal-modal');
        $mealTitle = $view.find('#discover-meal-modal-title');
        $mealLoading = $view.find('#discover-meal-loading');
        $mealError = $view.find('#discover-meal-error');
        $mealContent = $view.find('#discover-meal-content');
        $mealImage = $view.find('#discover-meal-image');
        $mealBadges = $view.find('#discover-meal-badges');
        $mealIngredients = $view.find('#discover-meal-ingredients');
        $mealInstructions = $view.find('#discover-meal-instructions');
        $mealImport = $view.find('#discover-meal-import');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('submit', '#discover-filters', onSubmit);
        $section.on('click', '#discover-clear', onClear);
        $section.on('click', '#discover-random', runRandom);
        $section.on('click', '#discover-pagination .page-link', onPageClick);
        $section.on('click', '.discover-import', onImport);
        $section.on('click', '#discover-meal-import', onImport);
        $section.on('show.bs.modal', MEAL_MODAL, onMealModalShow);
        $section.on('hidden.bs.modal', MEAL_MODAL, onMealModalHidden);
    }

    function show() {
        // Coming back to the page closes a modal that was left open and clears the last import message.
        hideModal($mealModal);
        $imported.addClass('d-none');
    }

    App.pages.discover = { init: init, show: show };
})(window, jQuery);
