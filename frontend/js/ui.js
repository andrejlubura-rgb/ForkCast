/*
 * ForkCast shared UI helpers: HTML escaping, toasts, form errors, busy buttons and instruction steps.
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

    // Text that is only a step label, such as "STEP 1", "Step 2:" or "1." / "2)".
    var stepLabelPattern = /^(?:step\s*\d+\s*[:.)-]?|\d+\s*[.):])$/i;

    // Longest instruction text kept as one step before it is split into sentences.
    var MAX_SINGLE_STEP_LENGTH = 120;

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

    // Splits one long text into sentences at ". ", "! " or "? " followed by a capital letter or a digit.
    // The lookahead leaves abbreviations and decimal numbers such as 0.5 in one piece.
    function splitSentences(value) {
        var pattern = /[.!?]+\s+(?=[A-Z0-9])/g;
        var parts = [];
        var start = 0;
        var match;

        while ((match = pattern.exec(value)) !== null) {
            parts.push(value.slice(start, match.index + match[0].length));
            start = pattern.lastIndex;
        }

        parts.push(value.slice(start));

        return parts;
    }

    // Returns instruction text as a list of steps: one per line without empty lines or
    // step labels. A single long part without line breaks is split into sentences.
    function steps(value) {
        var result = [];

        String(value === null || value === undefined ? '' : value).split(/\r?\n/).forEach(function (part) {
            var step = String(part).trim();

            if (step !== '' && !stepLabelPattern.test(step)) {
                result.push(step);
            }
        });

        if (result.length === 1 && result[0].length > MAX_SINGLE_STEP_LENGTH) {
            result = splitSentences(result[0]).map(function (part) {
                return String(part).trim();
            }).filter(function (step) {
                return step !== '' && !stepLabelPattern.test(step);
            });
        }

        return result;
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

    // Scrolls a results block to the top of the viewport, below the sticky header.
    // Always scrolls; uses an instant jump when the user prefers reduced motion.
    function scrollToTop($target) {
        var target = $target && $target[0];

        if (!target) {
            return;
        }

        target.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        });
    }

    App.ui = {
        // HTML-escapes a value.
        esc: esc,
        // Returns instruction text as an array of steps.
        steps: steps,
        // Shows a toast message.
        notify: notify,
        // Shows API validation errors in a form.
        showErrors: showErrors,
        // Toggles the busy state of a button.
        setBusy: setBusy,
        // Scrolls a results block into view below the sticky header.
        scrollToTop: scrollToTop
    };
})(window, jQuery);
