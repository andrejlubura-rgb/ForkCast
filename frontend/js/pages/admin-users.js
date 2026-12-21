/*
 * Admin users page controller: loads the accounts and their recipe counts, filters and searches
 * the table and drives the shared add/edit modal and the delete confirmation.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    // GET /recipes returns at most 100 rows per request, so the recipe counts are read in pages of 100.
    var RECIPES_PAGE_SIZE = 100;
    // GET /users returns at most 100 rows per request too, so all accounts are read in pages of 100.
    var USERS_PAGE_SIZE = 100;
    var FORM_MODAL = '#admin-users-form-modal';
    var DELETE_MODAL = '#admin-users-delete-modal';
    var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    var $section = null;
    var $tbody = null;
    var $search = null;
    var $roleFilter = null;
    var $count = null;
    var $empty = null;
    var $form = null;
    var $firstName = null;
    var $lastName = null;
    var $email = null;
    var $role = null;
    var $password = null;
    var $passwordHelp = null;
    var $note = null;
    var $save = null;
    var $formModal = null;
    var $formTitle = null;
    var $deleteModal = null;
    var $deleteName = null;
    var $deleteConfirm = null;

    // Users from the last load and a user id => recipe count map (null when the counts are unavailable).
    var users = [];
    var recipeCounts = null;

    // User id while editing; null when the form modal adds a new user.
    var editingId = null;

    // User id waiting in the delete confirmation modal.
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

    // Finds a loaded user by id.
    function findUser(id) {
        var matches = users.filter(function (user) {
            return String(user.id) === String(id);
        });

        return matches.length ? matches[0] : null;
    }

    // Builds the display name: first and last name, or the email when both are missing.
    function fullName(user) {
        var name = (text(user.first_name) + ' ' + text(user.last_name)).trim();

        return name || text(user.email);
    }

    // Returns the stored user id, or null when there is no stored user.
    function currentUserId() {
        var user = App.auth ? App.auth.getUser() : null;

        return user && user.id !== null && user.id !== undefined ? user.id : null;
    }

    // Tells whether the id belongs to the stored user.
    function isCurrentUser(id) {
        var ownId = currentUserId();

        return ownId !== null && id !== null && id !== undefined && String(ownId) === String(id);
    }

    // Reads the YYYY-MM-DD part of a timestamp and checks that it is a real date.
    function parseDate(value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof value === 'string' ? value : '');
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

        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
            return null;
        }

        return { iso: year + '-' + match[2] + '-' + match[3], day: day, month: month, year: year };
    }

    // Formats a timestamp as a <time> cell like "12 Jan 2026", or a dash when the date is missing.
    function buildJoinedCell(value) {
        var parsed = parseDate(value);

        if (!parsed) {
            return '<td class="text-body-secondary">&mdash;</td>';
        }

        return '<td><time datetime="' + App.ui.esc(parsed.iso) + '">'
            + App.ui.esc(parsed.day + ' ' + MONTHS_SHORT[parsed.month - 1] + ' ' + parsed.year)
            + '</time></td>';
    }

    // Counts the recipes of every user. GET /users has no recipe counts, so GET /recipes is read in pages of 100.
    function loadRecipeCounts() {
        var deferred = $.Deferred();
        var counts = {};

        // Reads one page and asks for the next one while a full page comes back.
        function fetchPage(offset) {
            App.services.recipes.list({ limit: RECIPES_PAGE_SIZE, offset: offset })
                .done(function (page) {
                    var items = Array.isArray(page) ? page : [];

                    items.forEach(function (recipe) {
                        var key = String(recipe && recipe.user_id);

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

    // Reads every account. GET /users returns at most 100 rows per request, so the next page is read while a full page comes back.
    function loadUsers() {
        var deferred = $.Deferred();
        var all = [];

        // Reads one page and asks for the next one while a full page comes back.
        function fetchPage(offset) {
            App.services.users.list({ limit: USERS_PAGE_SIZE, offset: offset })
                .done(function (page) {
                    var items = Array.isArray(page) ? page : [];

                    all = all.concat(items);

                    if (items.length === USERS_PAGE_SIZE) {
                        fetchPage(offset + USERS_PAGE_SIZE);
                        return;
                    }

                    deferred.resolve(all);
                })
                .fail(function (rejection) {
                    deferred.reject(rejection);
                });
        }

        fetchPage(0);

        return deferred.promise();
    }

    // Loads the accounts and waits for the recipe counts before the table is rendered.
    function load() {
        var countsRequest = loadRecipeCounts();

        loadUsers()
            .done(function (list) {
                users = list;

                countsRequest
                    .done(function (counts) {
                        recipeCounts = counts;
                    })
                    .fail(function () {
                        // Without counts the Recipes column shows a dash.
                        recipeCounts = null;
                    })
                    .always(function () {
                        renderTable();
                    });
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'The accounts could not be loaded.');
            });
    }

    // Builds one table row of a user. Only these public fields are used; password hashes are never read or shown.
    function buildRow(user) {
        var id = text(user.id);
        var name = App.ui.esc(fullName(user) || '\u2014');
        var email = App.ui.esc(text(user.email));
        var ownRow = isCurrentUser(user.id);
        var adminRole = user.role === 'admin';
        var roleBadge = '<span class="badge ' + (adminRole ? 'text-bg-warning' : 'text-bg-secondary') + '">'
            + (adminRole ? 'Admin' : 'User') + '</span>';
        var count = recipeCounts === null ? null : (recipeCounts[String(user.id)] || 0);
        var countCell;
        var deleteButton;

        if (count === null) {
            countCell = '<td class="text-end text-body-secondary">&mdash;</td>';
        } else if (count === 0) {
            countCell = '<td class="text-end text-body-secondary">0</td>';
        } else {
            countCell = '<td class="text-end">' + App.ui.esc(count) + '</td>';
        }

        if (ownRow) {
            deleteButton = '<button type="button" class="btn btn-sm btn-outline-danger" disabled'
                + ' title="You cannot delete your own account"'
                + ' aria-label="Delete ' + name + ' (you cannot delete your own account)">Delete</button>';
        } else {
            deleteButton = '<button type="button" class="btn btn-sm btn-outline-danger"'
                + ' data-bs-toggle="modal" data-bs-target="' + DELETE_MODAL + '"'
                + ' data-user-id="' + App.ui.esc(id) + '"'
                + ' aria-label="Delete ' + name + '">Delete</button>';
        }

        return '<tr>'
            + '<th scope="row">'
            + '<span class="admin-table-name d-block">' + name
            + (ownRow ? ' <span class="badge text-bg-primary">You</span>' : '')
            + '</span>'
            + '<span class="admin-table-meta d-block">' + email + '</span>'
            + '</th>'
            + '<td>' + roleBadge + '</td>'
            + countCell
            + buildJoinedCell(user.created_at)
            + '<td>'
            + '<div class="d-flex justify-content-end gap-2">'
            + '<button type="button" class="btn btn-sm btn-outline-primary"'
            + ' data-bs-toggle="modal" data-bs-target="' + FORM_MODAL + '"'
            + ' data-user-id="' + App.ui.esc(id) + '"'
            + ' aria-label="Edit ' + name + '">Edit</button>'
            + deleteButton
            + '</div>'
            + '</td>'
            + '</tr>';
    }

    // Filters the loaded accounts by the search box and the role select and fills the table and the count line.
    function renderTable() {
        var term = String($search.val() || '').trim().toLowerCase();
        var role = $roleFilter.val() || '';
        var visible = users.filter(function (user) {
            var name = (text(user.first_name) + ' ' + text(user.last_name)).toLowerCase();
            var email = text(user.email).toLowerCase();
            var matchesTerm = term === '' || name.indexOf(term) !== -1 || email.indexOf(term) !== -1;
            var matchesRole = role === '' || user.role === role;

            return matchesTerm && matchesRole;
        });
        var html = '';
        var countText;

        visible.forEach(function (user) {
            html += buildRow(user);
        });

        $tbody.html(html);
        $empty.toggleClass('d-none', visible.length > 0);

        if (visible.length !== users.length) {
            countText = visible.length + ' of ' + users.length
                + (users.length === 1 ? ' account' : ' accounts');
        } else {
            countText = visible.length + (visible.length === 1 ? ' account' : ' accounts');
        }

        $count.text(countText);
    }

    // Fills the shared form modal: empty for a new user, or with the row's user for editing.
    function onFormModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var id = $trigger.attr('data-user-id');
        var user = id !== undefined ? findUser(id) : null;

        App.ui.showErrors($form, null);
        editingId = user ? user.id : null;
        $password.val('');

        if (user) {
            $firstName.val(text(user.first_name));
            $lastName.val(text(user.last_name));
            $email.val(text(user.email));
            $role.val(user.role === 'admin' ? 'admin' : 'user');
            $formTitle.text('Edit user');
            $note.text('Update the account details or change the role. Admins can manage categories and users.');
            $save.text('Save user');
            // The password is only needed when an account is created; empty keeps the current one.
            $password.prop('required', false);
            $passwordHelp.text('Leave this empty to keep the current password.');
            return;
        }

        $firstName.val('');
        $lastName.val('');
        $email.val('');
        $role.val('user');
        $formTitle.text('New user');
        $note.text('Create an account for a new user and choose their role.');
        $save.text('Add user');
        $password.prop('required', true);
        $passwordHelp.text('At least 8 characters.');
    }

    // Creates or updates the user, shows API errors in the modal and reloads the table on success.
    function onSave(event) {
        var form = this;
        var editing = editingId !== null;
        var id = editingId;
        var password = $password.val();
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

        data = {
            first_name: String($firstName.val() || '').trim(),
            last_name: String($lastName.val() || '').trim(),
            email: String($email.val() || '').trim(),
            role: $role.val() === 'admin' ? 'admin' : 'user'
        };

        // On edit an empty password field keeps the current password; on create the password is required.
        if (!editing || password !== '') {
            data.password = password;
        }

        App.ui.setBusy($save, true);

        if (editing) {
            request = App.services.users.update(id, data);
        } else {
            request = App.services.users.create(data);
        }

        request
            .done(function (saved) {
                var savedId = saved && saved.id !== undefined ? saved.id : id;

                hideModal($formModal);
                App.ui.notify(editing ? 'User saved.' : 'User added.', 'success');

                // Editing your own account can change the name or the role in the navbar.
                if (isCurrentUser(savedId)) {
                    App.auth.me().always(function () {
                        // A role change can take this admin page away; reload only while still an admin.
                        if (App.auth.isAdmin()) {
                            load();
                        }
                    });
                    return;
                }

                load();
            })
            .fail(function (rejection) {
                App.ui.showErrors($form, rejection);
            })
            .always(function () {
                App.ui.setBusy($save, false);
            });
    }

    // Remembers the user named in the delete confirmation modal.
    function onDeleteModalShow(event) {
        var $trigger = $(event.relatedTarget);
        var user = findUser($trigger.attr('data-user-id'));

        deletingId = user ? user.id : null;
        $deleteName.text(user ? fullName(user) : '');
    }

    // Deletes the user after confirmation, shows API errors as a toast and reloads the table.
    function onDeleteConfirm() {
        if (deletingId === null || $deleteConfirm.data('fc-busy')) {
            return;
        }

        App.ui.setBusy($deleteConfirm, true);

        App.services.users.remove(deletingId)
            .done(function () {
                hideModal($deleteModal);
                App.ui.notify('User deleted.', 'success');
                load();
            })
            .fail(function (rejection) {
                hideModal($deleteModal);
                notifyFailure(rejection, 'The user could not be deleted.');
                // Reloads so the table shows the current accounts.
                load();
            })
            .always(function () {
                App.ui.setBusy($deleteConfirm, false);
            });
    }

    // Resets the search box and the role filter.
    function onClearFilters() {
        $search.val('');
        $roleFilter.val('');
        renderTable();
    }

    function init($view) {
        $section = $view;
        $tbody = $view.find('#admin-users-table-body');
        $search = $view.find('#admin-users-search');
        $roleFilter = $view.find('#admin-users-role');
        $count = $view.find('#admin-users-count');
        $empty = $view.find('#admin-users-empty');
        $form = $view.find('#admin-users-form');
        $firstName = $view.find('#admin-users-form-first-name');
        $lastName = $view.find('#admin-users-form-last-name');
        $email = $view.find('#admin-users-form-email');
        $role = $view.find('#admin-users-form-role');
        $password = $view.find('#admin-users-form-password');
        $passwordHelp = $view.find('#admin-users-form-password-help');
        $note = $view.find('#admin-users-form-note');
        $save = $view.find('#admin-users-form-save');
        $formModal = $view.find('#admin-users-form-modal');
        $formTitle = $view.find('#admin-users-form-modal-title');
        $deleteModal = $view.find('#admin-users-delete-modal');
        $deleteName = $view.find('#admin-users-delete-name');
        $deleteConfirm = $view.find('#admin-users-delete-confirm');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('input', '#admin-users-search', renderTable);
        $section.on('change', '#admin-users-role', renderTable);
        $section.on('click', '#admin-users-clear', onClearFilters);
        $section.on('submit', '#admin-users-form', onSave);
        $section.on('show.bs.modal', FORM_MODAL, onFormModalShow);
        $section.on('show.bs.modal', DELETE_MODAL, onDeleteModalShow);
        $section.on('click', '#admin-users-delete-confirm', onDeleteConfirm);
    }

    function show() {
        editingId = null;
        deletingId = null;
        load();
    }

    App.pages['admin-users'] = { init: init, show: show };
})(window, jQuery);
