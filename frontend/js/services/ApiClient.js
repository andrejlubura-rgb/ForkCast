/*
 * ForkCast API client. The only place that sends requests to the backend.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    var TOKEN_KEY = 'fc_token';

    // Reads the stored JWT token, or an empty string.
    function getToken() {
        try {
            return window.localStorage.getItem(TOKEN_KEY) || '';
        } catch (e) {
            return '';
        }
    }

    // Parses the JSON error body of a failed request.
    function readErrorBody(xhr) {
        var data = xhr.responseJSON;

        if (data && typeof data === 'object') {
            return data;
        }

        if (xhr.responseText) {
            try {
                data = JSON.parse(xhr.responseText);
                if (data && typeof data === 'object') {
                    return data;
                }
            } catch (e) {
                // Not JSON: fall through to an empty object.
            }
        }

        return {};
    }

    // Builds the query string, skipping empty optional filters.
    function buildQuery(params) {
        var clean = {};

        if (!params) {
            return '';
        }

        Object.keys(params).forEach(function (key) {
            var value = params[key];

            if (value !== null && value !== undefined && value !== '') {
                clean[key] = value;
            }
        });

        return $.param(clean);
    }

    // Applies the shared error rules and returns the rejection object for the page.
    function handleFailure(xhr, path) {
        var body = readErrorBody(xhr);
        var status = xhr.status || 0;
        var rejection = {
            status: status,
            error: typeof body.error === 'string' ? body.error : '',
            errors: body.errors && typeof body.errors === 'object' ? body.errors : {}
        };
        var isAuthRoute = path === '/auth/login' || path === '/auth/register';

        if (status === 401 && !isAuthRoute) {
            if (App.auth && typeof App.auth.logout === 'function') {
                App.auth.logout();
            }
            window.location.hash = '#login';
            rejection.error = 'Please log in again.';
            if (App.ui) {
                App.ui.notify('Please log in again.', 'warning');
            }
        } else if (status === 403) {
            rejection.error = 'You are not allowed to do this.';
            if (App.ui) {
                App.ui.notify('You are not allowed to do this.', 'warning');
            }
        } else if (status === 0 || status === 500 || status === 503) {
            if (!rejection.error) {
                rejection.error = 'The server is not reachable.';
            }
            if (App.ui) {
                App.ui.notify(rejection.error, 'danger');
            }
        }

        return rejection;
    }

    // Sends one HTTP request and resolves with the parsed JSON response.
    function request(method, path, params, body) {
        var query = buildQuery(params);
        var token = getToken();
        var options = {
            url: App.config.apiBase + path + (query ? '?' + query : ''),
            type: method,
            dataType: 'json',
            headers: {}
        };

        if (token) {
            options.headers.Authorization = 'Bearer ' + token;
        }

        if (body !== null && body !== undefined) {
            options.contentType = 'application/json';
            options.data = JSON.stringify(body);
        }

        return $.ajax(options).then(function (data) {
            return data === undefined ? null : data;
        }, function (xhr) {
            return $.Deferred().reject(handleFailure(xhr, path)).promise();
        });
    }

    App.api = {
        // GET request with optional query parameters.
        get: function (path, params) {
            return request('GET', path, params, null);
        },
        // POST request with a JSON body.
        post: function (path, body) {
            return request('POST', path, null, body);
        },
        // PUT request with a JSON body.
        put: function (path, body) {
            return request('PUT', path, null, body);
        },
        // DELETE request.
        del: function (path) {
            return request('DELETE', path, null, null);
        }
    };
})(window, jQuery);
