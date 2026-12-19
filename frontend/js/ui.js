/*
 * ForkCast shared UI helpers: HTML escaping, toasts, form errors and busy buttons.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};

    // Bootstrap background and close-button classes for each toast type.
    var toastStyles = {
        success: { background: 'text-bg-success', close: 'btn-close-white' },
        danger: { background: 'text-bg-danger', close: 'btn-close-white' },
        warning: { background: 'text-bg-warning', close: '' },
        info: { background: 'text-bg-info', close: 'btn-close-white' }
    };

    // Escapes text so values from the API can be placed safely into HTML strings.
    function esc(text) {
        if (text === null || text === undefined) {
            return '';
        }

        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Shows a Bootstrap toast in #app-toasts; type is success, danger, warning or info.
    function notify(message, type) {
        var $container = $('#app-toasts');
        var style = toastStyles[type] || toastStyles.info;
        var $toast;
        var $row;
        var $body;
        var $close;

        if (!$container.length || !window.bootstrap || !window.bootstrap.Toast) {
            return;
        }

        $toast = $('<div>', {
            'class': 'toast align-items-center border-0 ' + style.background,
            'role': 'alert',
            'aria-live': 'assertive',
            'aria-atomic': 'true'
        });
        $row = $('<div>', { 'class': 'd-flex' });
        $body = $('<div>', { 'class': 'toast-body' });
        $body.text(message === null || message === undefined ? '' : String(message));
        $close = $('<button>', {
            'type': 'button',
            'class': 'btn-close me-2 m-auto' + (style.close ? ' ' + style.close : ''),
            'data-bs-dismiss': 'toast',
            'aria-label': 'Close'
        });

        $row.append($body).append($close);
        $toast.append($row);
        $toast.on('hidden.bs.toast', function () {
            $toast.remove();
        });
        $toast.appendTo($container);

        window.bootstrap.Toast.getOrCreateInstance($toast[0]).show();
    }

    // Removes previous validation marks and feedback messages from a form.
    function clearErrors($form) {
        $form.find('.is-invalid').removeClass('is-invalid').removeAttr('aria-invalid');
        $form.find('.invalid-feedback[data-api-error="true"]').remove();
    }

    // Shows the main error and marks the matching form fields with their messages.
    function showErrors($form, rejection) {
        var errors;

        if (!$form || !$form.length) {
            return;
        }

        clearErrors($form);

        if (!rejection) {
            return;
        }

        errors = rejection.errors || {};

        $.each(errors, function (field, message) {
            var $field = $form.find('[name]').filter(function () {
                return $(this).attr('name') === field;
            });
            var $feedback;

            if (!$field.length) {
                return;
            }

            $feedback = $('<div>', {
                'class': 'invalid-feedback',
                'data-api-error': 'true'
            });
            $feedback.text(message === null || message === undefined ? '' : String(message));

            $field.addClass('is-invalid').attr('aria-invalid', 'true');
            $field.last().after($feedback);
        });

        if (rejection.error) {
            notify(rejection.error, 'danger');
        }
    }

    // Disables a button and shows a spinner while a request is in progress.
    function setBusy($button, busy) {
        var $target = $($button);

        if (!$target.length) {
            return;
        }

        if (busy) {
            if ($target.data('fc-busy')) {
                return;
            }

            $target.data('fc-busy', true);
            $target.data('fc-original-html', $target.html());
            $target.prop('disabled', true).attr('aria-busy', 'true');
            $target.prepend('<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>');
            return;
        }

        if (!$target.data('fc-busy')) {
            return;
        }

        $target.html($target.data('fc-original-html'))
            .prop('disabled', false)
            .removeAttr('aria-busy')
            .removeData('fc-busy')
            .removeData('fc-original-html');
    }

    App.ui = {
        // HTML-escapes a value.
        esc: esc,
        // Shows a toast message.
        notify: notify,
        // Shows API validation errors in a form.
        showErrors: showErrors,
        // Toggles the busy state of a button.
        setBusy: setBusy
    };
})(window, jQuery);
