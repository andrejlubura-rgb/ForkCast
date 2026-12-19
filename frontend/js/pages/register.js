/*
 * Register page controller: validates the form, creates the account and opens the recipes view.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    App.pages = App.pages || {};

    var $form = null;

    // Reads the fields the API expects and trims the text values.
    function readForm(form) {
        return {
            first_name: form.elements.first_name.value.trim(),
            last_name: form.elements.last_name.value.trim(),
            email: form.elements.email.value.trim(),
            password: form.elements.password.value
        };
    }

    // Checks the required fields and the password confirmation, registers and shows API errors.
    function onSubmit(event) {
        var form = this;
        var $button = $(form).find('button[type="submit"]');
        var confirmField = form.elements['password-confirm'];
        var data;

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

        data = readForm(form);

        if (data.password !== confirmField.value) {
            App.ui.showErrors($form, {
                errors: { 'password-confirm': 'The passwords do not match.' }
            });
            confirmField.focus();
            return;
        }

        App.ui.setBusy($button, true);

        App.auth.register(data)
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
        $form = $view.find('#register-form');
        // The view is loaded once, so the delegated handler is bound once.
        $view.on('submit', '#register-form', onSubmit);
    }

    function show() {
        // Clears field errors left from a previous attempt.
        App.ui.showErrors($form, null);
    }

    App.pages.register = { init: init, show: show };
})(window, jQuery);
