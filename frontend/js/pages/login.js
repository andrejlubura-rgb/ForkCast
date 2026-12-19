/*
 * Login page controller: validates the form, logs in and opens the recipes view.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var $form = null;

    // Trims the email address and keeps the password exactly as typed.
    function readForm(form) {
        return {
            email: form.elements.email.value.trim(),
            password: form.elements.password.value
        };
    }

    // Checks the required fields, logs in and shows API errors in the form.
    function onSubmit(event) {
        var form = this;
        var $button = $(form).find('button[type="submit"]');
        var credentials;

        event.preventDefault();

        // Ignores a second submit while the first request is still waiting.
        if ($button.data('fc-busy')) {
            return;
        }

        App.ui.showErrors($form, null);

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        credentials = readForm(form);
        App.ui.setBusy($button, true);

        App.auth.login(credentials.email, credentials.password)
            .done(function () {
                window.location.hash = '#recipes';
            })
            .fail(function (rejection) {
                App.ui.showErrors($form, rejection);
            })
            .always(function () {
                App.ui.setBusy($button, false);
            });
    }

    function init($view) {
        $form = $view.find('#login-form');
        // The view is loaded once, so the delegated handler is bound once.
        $view.on('submit', '#login-form', onSubmit);
    }

    function show() {
        // Clears field errors left from a previous attempt.
        App.ui.showErrors($form, null);
    }

    App.pages.login = { init: init, show: show };
})(window, jQuery);
