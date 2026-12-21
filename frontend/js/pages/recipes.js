/*
 * Recipes page controller: loads the categories and paged recipes, applies the search box, the
 * category filter and the All/My recipes tabs, and pages through the results with Previous/Next.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var PAGE_SIZE = 12;
    var PLACEHOLDER_IMAGE = 'assets/images/recipe-placeholder.svg';

    var $section = null;
    var $search = null;
    var $category = null;
    var $tabAll = null;
    var $tabMine = null;
    var $grid = null;
    var $empty = null;
    var $prev = null;
    var $next = null;
    var $page = null;
    var $target = null;

    // Offset of the page being shown and whether the My recipes tab is active.
    var offset = 0;
    var mine = false;

    // Number of the latest list request, so slow responses of older requests are ignored.
    var requestNumber = 0;

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    // Returns the API image URL when it is an http(s) address, otherwise the local placeholder.
    function imageUrl(value) {
        var url = typeof value === 'string' ? value.trim() : '';

        return /^https?:\/\//i.test(url) ? url : PLACEHOLDER_IMAGE;
    }

    // Collapses whitespace and cuts long text at a word boundary.
    function excerpt(value, maxLength) {
        var clean = String(text(value)).replace(/\s+/g, ' ').trim();

        if (clean.length <= maxLength) {
            return clean;
        }

        clean = clean.slice(0, maxLength);

        if (clean.lastIndexOf(' ') > 0) {
            clean = clean.slice(0, clean.lastIndexOf(' '));
        }

        return clean + '\u2026';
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

    // Fills the category filter from the API, keeping "All categories" first and the current selection when it still exists.
    function fillCategories(list) {
        var selected = text($category.val());
        var categories = (Array.isArray(list) ? list : []).slice();
        var keepSelection = selected === '';

        categories.sort(byName);
        $category.empty().append($('<option>', { value: '', text: 'All categories' }));

        categories.forEach(function (category) {
            var id = text(category.id);

            if (id !== '') {
                $category.append($('<option>', { value: id, text: text(category.name) }));
            }

            if (id !== '' && id === selected) {
                keepSelection = true;
            }
        });

        $category.val(keepSelection ? selected : '');
    }

    // Loads the category filter options from the API.
    function loadCategories() {
        App.services.categories.list()
            .done(function (list) {
                fillCategories(list);
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'The categories could not be loaded.');
            });
    }

    // Builds one recipe card; every API value goes through App.ui.esc.
    function buildCard(recipe) {
        var title = text(recipe.title);
        var category = text(recipe.category_name);
        var description = excerpt(recipe.instructions, 110);
        var isImported = text(recipe.source) === 'mealdb';
        var href = '#recipe?id=' + encodeURIComponent(recipe.id);
        var meta = App.ui.esc(recipe.prep_time_minutes) + ' min &middot; '
            + App.ui.esc(recipe.servings) + ' servings';

        return '<div class="col">'
            + '<article class="card h-100 recipe-card">'
            + '<div class="recipe-card-media">'
            + '<img class="recipe-card-img" src="' + App.ui.esc(imageUrl(recipe.image_url)) + '" alt=""'
            + ' width="700" height="700" loading="lazy" decoding="async">'
            + '</div>'
            + '<div class="card-body d-flex flex-column p-4">'
            + '<h2 class="h5 recipe-card-title mb-2">' + App.ui.esc(title) + '</h2>'
            + '<div class="d-flex flex-wrap gap-2 mb-2">'
            + (category !== ''
                ? '<span class="badge recipe-card-badge">' + App.ui.esc(category) + '</span>'
                : '')
            + '<span class="badge recipe-card-badge' + (isImported ? ' recipe-card-badge-alt' : '') + '">'
            + (isImported ? 'TheMealDB' : 'My recipe')
            + '</span>'
            + '</div>'
            + (description !== ''
                ? '<p class="text-body-secondary small mb-3">' + App.ui.esc(description) + '</p>'
                : '')
            + '<p class="recipe-card-meta small mb-4 mt-auto">' + meta + '</p>'
            + '<a class="btn btn-primary w-100" href="' + App.ui.esc(href) + '">View recipe</a>'
            + '</div>'
            + '</article>'
            + '</div>';
    }

    // Shows the number of the page currently being viewed between Previous and Next.
    function updatePage() {
        $page.text('Page ' + (Math.floor(offset / PAGE_SIZE) + 1));
    }

    // Enables Previous when a previous page exists and Next when the last page was full.
    function updatePaging(hasMore) {
        var hasPrev = offset > 0;

        updatePage();
        $prev.prop('disabled', !hasPrev).closest('.page-item').toggleClass('disabled', !hasPrev);
        $next.prop('disabled', !hasMore).closest('.page-item').toggleClass('disabled', !hasMore);
    }

    // Switches the active tab button between All recipes and My recipes.
    function updateTabs() {
        $tabAll
            .toggleClass('btn-primary', !mine)
            .toggleClass('btn-outline-primary', mine)
            .attr('aria-current', mine ? null : 'page');
        $tabMine
            .toggleClass('btn-primary', mine)
            .toggleClass('btn-outline-primary', !mine)
            .attr('aria-current', mine ? 'page' : null);
    }

    // Renders the recipe cards and decides whether Next is available.
    function render(recipes) {
        var html = '';

        recipes.forEach(function (recipe) {
            html += buildCard(recipe);
        });

        $grid.html(html);
        $grid.removeClass('is-loading');
        $empty.toggleClass('d-none', recipes.length > 0);
        // Fewer results than the page size means this is the last page.
        updatePaging(recipes.length >= PAGE_SIZE);
    }

    // Loads the current page of recipes with the active search, category and tab filters.
    // scrollAfterRender is true only when the user moved to another page with Previous or Next.
    function loadRecipes(scrollAfterRender) {
        var params = { limit: PAGE_SIZE, offset: offset };
        var search = String($search.val() || '').trim();
        var categoryId = text($category.val());
        var current = requestNumber + 1;
        var shouldScroll = scrollAfterRender === true;

        requestNumber = current;

        if (search !== '') {
            params.search = search;
        }

        if (categoryId !== '') {
            params.category_id = categoryId;
        }

        if (mine) {
            params.mine = 'true';
        }

        $grid.addClass('is-loading');

        App.services.recipes.list(params)
            .done(function (list) {
                if (current !== requestNumber) {
                    return;
                }

                render(Array.isArray(list) ? list : []);

                if (shouldScroll) {
                    window.requestAnimationFrame(function () {
                        App.ui.scrollToTop($target);
                    });
                }
            })
            .fail(function (rejection) {
                if (current !== requestNumber) {
                    return;
                }

                $grid.removeClass('is-loading').empty();
                $empty.addClass('d-none');
                updatePaging(false);
                notifyFailure(rejection, 'The recipes could not be loaded.');
            });
    }

    // Reloads the list from the first page after a filter changed.
    function reloadFromStart() {
        offset = 0;
        updatePage();
        loadRecipes();
    }

    // Applies the All recipes tab.
    function showAll() {
        mine = false;
        updateTabs();
        reloadFromStart();
    }

    // Applies the My recipes tab.
    function showMine() {
        mine = true;
        updateTabs();
        reloadFromStart();
    }

    // Moves one page back.
    function onPrev(event) {
        event.preventDefault();

        if (offset <= 0) {
            return;
        }

        offset -= PAGE_SIZE;
        loadRecipes(true);
    }

    // Moves one page forward.
    function onNext(event) {
        event.preventDefault();

        if ($next.prop('disabled')) {
            return;
        }

        offset += PAGE_SIZE;
        loadRecipes(true);
    }

    function init($view) {
        $section = $view;
        $search = $view.find('#recipes-search');
        $category = $view.find('#recipes-category');
        $tabAll = $view.find('#recipes-tab-all');
        $tabMine = $view.find('#recipes-tab-mine');
        $grid = $view.find('#recipes-grid');
        $empty = $view.find('#recipes-empty');
        $prev = $view.find('#recipes-prev');
        $next = $view.find('#recipes-next');
        $page = $view.find('#recipes-page');
        $target = $view.find('.scroll-target');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('input', '#recipes-search', reloadFromStart);
        $section.on('change', '#recipes-category', reloadFromStart);
        $section.on('click', '#recipes-tab-all', showAll);
        $section.on('click', '#recipes-tab-mine', showMine);
        $section.on('click', '#recipes-prev', onPrev);
        $section.on('click', '#recipes-next', onNext);
    }

    function show() {
        mine = false;
        updateTabs();
        offset = 0;
        updatePage();
        loadCategories();
        loadRecipes();
    }

    App.pages.recipes = { init: init, show: show };
})(window, jQuery);
