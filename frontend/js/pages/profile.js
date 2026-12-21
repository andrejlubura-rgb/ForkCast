/*
 * Profile page controller: fills the summary card and the forms from GET /auth/me, saves the
 * personal details and an optional new password with PUT /users/{id}, and keeps the stored user
 * (and with it the navbar name) in sync.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    var $section = null;
    var $avatar = null;
    var $displayName = null;
    var $displayEmail = null;
    var $roleBadge = null;
    var $memberSince = null;
    var $detailsForm = null;
    var $firstName = null;
    var $lastName = null;
    var $email = null;
    var $detailsSave = null;
    var $detailsStatus = null;
    var $passwordForm = null;
    var $currentPassword = null;
    var $newPassword = null;
    var $confirmPassword = null;
    var $passwordSave = null;
    var $passwordStatus = null;

    // Returns a value as text, so null and undefined never reach the page.
    function text(value) {
        return value === null || value === undefined ? '' : String(value);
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

    // Shows an error toast for failures that ApiClient does not show by itself (it handles 0, 401, 403, 500 and 503).
    function notifyFailure(rejection, fallback) {
        var status = rejection ? rejection.status : 0;
        var message = rejection && rejection.error ? rejection.error : fallback;

        if (status === 0 || status === 401 || status === 403 || status === 500 || status === 503) {
            return;
        }

        App.ui.notify(message, 'danger');
    }

    // Builds the display name from the first and last name, falling back to the email.
    function fullName(user) {
        var name = (text(user.first_name) + ' ' + text(user.last_name)).trim();

        return name || text(user.email);
    }

    // Builds up to two initials for the avatar placeholder.
    function initials(user) {
        var letters = (text(user.first_name).charAt(0) + text(user.last_name).charAt(0)).toUpperCase();

        return letters || text(user.email).charAt(0).toUpperCase() || '?';
    }

    // Fills the summary card; every value is set with .text() or built from escaped text.
    function fillSummary(user) {
        var createdAt = parseDate(user.created_at);
        var isAdmin = user.role === 'admin';

        $avatar.text(initials(user));
        $displayName.text(fullName(user) || '\u2014');
        $displayEmail.text(text(user.email) || '\u2014');
        $roleBadge
            .text(isAdmin ? 'Admin' : 'User')
            .removeClass('text-bg-warning text-bg-secondary')
            .addClass(isAdmin ? 'text-bg-warning' : 'text-bg-secondary');

        if (!createdAt) {
            $memberSince.addClass('d-none').empty();
            return;
        }

        $memberSince
            .removeClass('d-none')
            .text('Member since ')
            .append($('<time>')
                .attr('datetime', createdAt.iso)
                .text(MONTHS_SHORT[createdAt.month - 1] + ' ' + createdAt.year));
    }

    // Fills the personal details form from the user.
    function fillDetails(user) {
        $firstName.val(text(user.first_name));
        $lastName.val(text(user.last_name));
        $email.val(text(user.email));
    }

    // Empties the password form.
    function clearPasswordForm() {
        $currentPassword.val('');
        $newPassword.val('');
        $confirmPassword.val('');
    }

    // Hides both success messages.
    function hideStatuses() {
        $detailsStatus.addClass('d-none');
        $passwordStatus.addClass('d-none');
    }

    // Loads the current user from GET /auth/me and fills the summary card and the details form.
    function loadProfile() {
        App.auth.me()
            .done(function (user) {
                if (!user || typeof user !== 'object') {
                    return;
                }

                fillSummary(user);
                fillDetails(user);
            })
            .fail(function (rejection) {
                notifyFailure(rejection, 'Your profile could not be loaded.');
            });
    }

    // Refreshes the stored user from GET /auth/me: App.auth.me() saves it and fires auth:changed,
    // which updates the navbar name. The success message is shown afterwards, so a page reload
    // caused by auth:changed does not hide it again.
    function afterSave(message, $status) {
        App.auth.me()
            .fail(function (rejection) {
                notifyFailure(rejection, 'Your profile could not be refreshed.');
            })
            .always(function () {
                App.ui.notify(message, 'success');
                $status.removeClass('d-none');
            });
    }

    // Saves the personal details with PUT /users/{id} and shows API errors under the fields.
    function onDetailsSubmit(event) {
        var form = this;
        var user = App.auth.getUser();
        var data;

        event.preventDefault();

        if ($detailsSave.data('fc-busy')) {
            return;
        }

        hideStatuses();
        App.ui.showErrors($detailsForm, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        if (!user || user.id === null || user.id === undefined) {
            return;
        }

        data = {
            first_name: String($firstName.val() || '').trim(),
            last_name: String($lastName.val() || '').trim(),
            email: String($email.val() || '').trim()
        };

        App.ui.setBusy($detailsSave, true);

        App.services.users.update(user.id, data)
            .done(function () {
                afterSave('Your details were saved.', $detailsStatus);
            })
            .fail(function (rejection) {
                App.ui.showErrors($detailsForm, rejection);
            })
            .always(function () {
                App.ui.setBusy($detailsSave, false);
            });
    }

    // Saves a new password with PUT /users/{id}; the password is sent only when a new one was filled in.
    function onPasswordSubmit(event) {
        var form = this;
        var user = App.auth.getUser();
        var password = $newPassword.val();
        var data;

        event.preventDefault();

        if ($passwordSave.data('fc-busy')) {
            return;
        }

        hideStatuses();
        App.ui.showErrors($passwordForm, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        if (password !== $confirmPassword.val()) {
            App.ui.showErrors($passwordForm, {
                errors: { 'password-confirm': 'The passwords do not match.' }
            });
            $confirmPassword.trigger('focus');
            return;
        }

        if (!user || user.id === null || user.id === undefined) {
            return;
        }

        // PUT /users/{id} also needs the name and email; they come from the stored user.
        data = {
            first_name: text(user.first_name),
            last_name: text(user.last_name),
            email: text(user.email),
            password: password
        };

        App.ui.setBusy($passwordSave, true);

        App.services.users.update(user.id, data)
            .done(function () {
                App.ui.showErrors($passwordForm, null);
                clearPasswordForm();
                afterSave('Your password was updated.', $passwordStatus);
            })
            .fail(function (rejection) {
                App.ui.showErrors($passwordForm, rejection);
            })
            .always(function () {
                App.ui.setBusy($passwordSave, false);
            });
    }

    // Logs out and opens the login view.
    function onLogout() {
        if (App.auth) {
            App.auth.logout();
        }

        window.location.hash = '#login';
    }

    function init($view) {
        $section = $view;
        $avatar = $view.find('#profile-avatar');
        $displayName = $view.find('#profile-display-name');
        $displayEmail = $view.find('#profile-display-email');
        $roleBadge = $view.find('#profile-display-role');
        $memberSince = $view.find('#profile-member-since');
        $detailsForm = $view.find('#profile-details-form');
        $firstName = $view.find('#profile-first-name');
        $lastName = $view.find('#profile-last-name');
        $email = $view.find('#profile-email');
        $detailsSave = $view.find('#profile-details-save');
        $detailsStatus = $view.find('#profile-details-status');
        $passwordForm = $view.find('#profile-password-form');
        $currentPassword = $view.find('#profile-current-password');
        $newPassword = $view.find('#profile-new-password');
        $confirmPassword = $view.find('#profile-password-confirm');
        $passwordSave = $view.find('#profile-password-save');
        $passwordStatus = $view.find('#profile-password-status');

        // The view is loaded once, so the delegated handlers are bound once.
        $section.on('submit', '#profile-details-form', onDetailsSubmit);
        $section.on('submit', '#profile-password-form', onPasswordSubmit);
        $section.on('click', '#profile-logout', onLogout);
        // Typing in a form hides the success message of the previous save.
        $section.on('input', '#profile-details-form input, #profile-password-form input', hideStatuses);
    }

    function show() {
        hideStatuses();
        App.ui.showErrors($detailsForm, null);
        App.ui.showErrors($passwordForm, null);
        clearPasswordForm();
        loadProfile();
    }

    App.pages.profile = { init: init, show: show };
})(window, jQuery);
