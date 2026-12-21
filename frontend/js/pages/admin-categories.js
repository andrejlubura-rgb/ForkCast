/*
 * Admin categories page controller: loads the categories and their recipe counts, filters the
 * table by the search box and drives the shared add/edit modal and the delete confirmation.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    // GET /recipes returns at most 100 rows per request, so the recipe counts are read in pages of 100.
    var RECIPES_PAGE_SIZE = 100;
    var FORM_MODAL = '#admin-categories-form-modal';
    var DELETE_MODAL = '#admin-categories-delete-modal';

    var $section = null;
    var $tbody = null;
    var $search = null;
    var $count = null;
    var $empty = null;
    var $form = null;
    var $name = null;
    var $save = null;
    var $formModal = null;
    var $formTitle = null;
    var $deleteModal = null;
    var $deleteName = null;
    var $deleteConfirm = null;

    // Categories from the last load and a category id => recipe count map (null when the counts are unavailable).
    var categories = [];
    var recipeCounts = null;

    // Category id while editing; null when the form modal adds a new category.
    var editingId = null;

    // Category id waiting in the delete confirmation modal.
    var deletingId = null;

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

    // Finds a loaded category by id.
    function findCategory(id) {
        var matches = categories.filter(function (category) {
            return String(category.id) === String(id);
        });

        return matches.length ? matches[0] : null;
    }

    // Counts the recipes of every category. GET /categories has no recipe counts, so GET /recipes is read in pages of 100.
    function loadRecipeCounts() {
        var deferred = $.Deferred();
        var counts = {};

        // Reads one page and asks for the next one while a full page comes back.
        function fetchPage(offset) {
            App.services.recipes.list({ limit: RECIPES_PAGE_SIZE, offset: offset })
                .done(function (page) {
                    var items = Array.isArray(page) ? page : [];

                    items.forEach(function (recipe) {
                        var key = String(recipe && recipe.category_id);

                        counts[key] = (counts[key] || 0) + 1;
                    });

                    if (items.length === RECIPES_PAGE_SIZE) {
                        fetchPage(offset + RECIPES_PAGE_SIZE);
                        return;
                    }

                    deferred.resolve(counts);
                })
                .fail(function (rejection) {
                    deferred.reject(rejection);
                });
        }

        fetchPage(0);

        return deferred.promise();
    }

    // Loads the categories and waits for the recipe counts before the table is rendered.
    function load() {
        var countsRequest = loadRecipeCounts();

        App.services.categories.list()
            .done(function (list) {
                categories = Array.isArray(list) ? list : [];

                countsRequest
                    .done(function (counts) {
                        recipeCounts = counts;
                    })
                    .fail(function () {
                        // Without counts the Recipes column shows a dash and deleting stays disabled.
                        recipeCounts = null;
                    })
                    .always(function () {
                        renderTable();
                    });
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'The categories could not be loaded.');
            });
    }

    // Compares two categories by name, ignoring case.
    function byName(a, b) {
        return text(a.name).toLowerCase().localeCompare(text(b.name).toLowerCase());
    }

    // Builds one table row of a category; every API value goes through App.ui.esc.
    function buildRow(category) {
        var id = text(category.id);
        var name = App.ui.esc(text(category.name) || '\u2014');
        var count = recipeCounts === null ? null : (recipeCounts[String(category.id)] || 0);
        var countCell;
        var deleteButton;

        if (count === null) {
            countCell = '<td class="text-end text-body-secondary">&mdash;</td>';
            deleteButton = '<button type="button" class="btn btn-sm btn-outline-danger" disabled'
                + ' title="Recipe counts are not available right now"'
                + ' aria-label="Delete ' + name + ' (recipe count unavailable)">Delete</button>';
        } else if (count > 0) {
            countCell = '<td class="text-end">' + App.ui.esc(count) + '</td>';
            deleteButton = '<button type="button" class="btn btn-sm btn-outline-danger" disabled'
                + ' title="Delete the recipes in this category first"'
                + ' aria-label="Delete ' + name + ' (category still has recipes)">Delete</button>';
        } else {
            countCell = '<td class="text-end text-body-secondary">0</td>';
            deleteButton = '<button type="button" class="btn btn-sm btn-outline-danger"'
                + ' data-bs-toggle="modal" data-bs-target="' + DELETE_MODAL + '"'
                + ' data-category-id="' + App.ui.esc(id) + '"'
                + ' aria-label="Delete ' + name + '">Delete</button>';
        }

        return '<tr>'
            + '<th scope="row">' + name + '</th>'
            + countCell
            + '<td>'
            + '<div class="d-flex justify-content-end gap-2">'
            + '<button type="button" class="btn btn-sm btn-outline-primary"'
            + ' data-bs-toggle="modal" data-bs-target="' + FORM_MODAL + '"'
            + ' data-category-id="' + App.ui.esc(id) + '"'
            + ' aria-label="Edit ' + name + '">Edit</button>'
            + deleteButton
            + '</div>'
            + '</td>'
            + '</tr>';
    }

    // Filters the loaded categories by the search box and fills the table, the count line and the empty state.
    function renderTable() {
        var term = String($search.val() || '').trim().toLowerCase();
        var visible = categories.filter(function (category) {
            return term === '' || text(category.name).toLowerCase().indexOf(term) !== -1;
        });
        var html = '';
        var recipes = 0;
        var countText;

        visible.sort(byName);
        visible.forEach(function (category) {
            recipes += recipeCounts === null ? 0 : (recipeCounts[String(category.id)] || 0);
            html += buildRow(category);
        });

        $tbody.html(html);
        $empty.toggleClass('d-none', visible.length > 0);

        countText = visible.length + (visible.length === 1 ? ' category' : ' categories');

        if (recipeCounts !== null) {
            countText += ' \u00b7 ' + recipes + (recipes === 1 ? ' recipe' : ' recipes');
        }

        $count.text(countText);
    }

    // Fills the shared form modal: empty for a new category, or with the row's category for editing.
    function onFormModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var id = $trigger.attr('data-category-id');
        var category = id !== undefined ? findCategory(id) : null;

        App.ui.showErrors($form, null);
        editingId = category ? category.id : null;
        $name.val(category ? text(category.name) : '');
        $formTitle.text(editingId === null ? 'New category' : 'Edit category');
        $save.text(editingId === null ? 'Add category' : 'Save category');
    }

    // Creates or updates the category, shows API errors in the modal and reloads the table on success.
    function onSave(event) {
        var form = this;
        var editing = editingId !== null;
        var data = { name: String($name.val() || '').trim() };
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

        App.ui.setBusy($save, true);

        if (editing) {
            request = App.services.categories.update(editingId, data);
        } else {
            request = App.services.categories.create(data);
        }

        request
            .done(function () {
                hideModal($formModal);
                App.ui.notify(editing ? 'Category saved.' : 'Category added.', 'success');
                load();
            })
            .fail(function (rejection) {
                App.ui.showErrors($form, rejection);
            })
            .always(function () {
                App.ui.setBusy($save, false);
            });
    }

    // Remembers the category named in the delete confirmation modal.
    function onDeleteModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var category = findCategory($trigger.attr('data-category-id'));

        deletingId = category ? category.id : null;
        $deleteName.text(category ? text(category.name) : '');
    }

    // Deletes the category after confirmation, shows API errors as a toast and reloads the table.
    function onDeleteConfirm() {
        if (deletingId === null || $deleteConfirm.data('fc-busy')) {
            return;
        }

        App.ui.setBusy($deleteConfirm, true);

        App.services.categories.remove(deletingId)
            .done(function () {
                hideModal($deleteModal);
                App.ui.notify('Category deleted.', 'success');
                load();
            })
            .fail(function (rejection) {
                hideModal($deleteModal);
                notifyFailure(rejection, 'The category could not be deleted.');
                // Reloads so the table shows the current categories and recipe counts.
                load();
            })
            .always(function () {
                App.ui.setBusy($deleteConfirm, false);
            });
    }

    function init($view) {
        $section = $view;
        $tbody = $view.find('#admin-categories-table-body');
        $search = $view.find('#admin-categories-search');
        $count = $view.find('#admin-categories-count');
        $empty = $view.find('#admin-categories-empty');
        $form = $view.find('#admin-categories-form');
        $name = $view.find('#admin-categories-form-name');
        $save = $view.find('#admin-categories-form-save');
        $formModal = $view.find('#admin-categories-form-modal');
        $formTitle = $view.find('#admin-categories-form-modal-title');
        $deleteModal = $view.find('#admin-categories-delete-modal');
        $deleteName = $view.find('#admin-categories-delete-name');
        $deleteConfirm = $view.find('#admin-categories-delete-confirm');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('input', '#admin-categories-search', renderTable);
        $section.on('submit', '#admin-categories-form', onSave);
        $section.on('show.bs.modal', FORM_MODAL, onFormModalShow);
        $section.on('show.bs.modal', DELETE_MODAL, onDeleteModalShow);
        $section.on('click', '#admin-categories-delete-confirm', onDeleteConfirm);
    }

    function show() {
        editingId = null;
        deletingId = null;
        load();
    }

    App.pages['admin-categories'] = { init: init, show: show };
})(window, jQuery);
