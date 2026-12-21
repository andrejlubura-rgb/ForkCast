/*
 * ForkCast authentication service: login, register, logout and stored user.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};
    var TOKEN_KEY = 'fc_token';
    var USER_KEY = 'fc_user';

    // Reads the stored token, or an empty string.
    function getToken() {
        try {
            return window.localStorage.getItem(TOKEN_KEY) || '';
        } catch (e) {
            return '';
        }
    }

    // Reads the stored user object, or null when it is missing or invalid.
    function readStoredUser() {
        try {
            var raw = window.localStorage.getItem(USER_KEY);
            var user = raw ? JSON.parse(raw) : null;

            return user && typeof user === 'object' ? user : null;
        } catch (e) {
            return null;
        }
    }

    // Saves the token and user returned by the API.
    function saveSession(data) {
        try {
            window.localStorage.setItem(TOKEN_KEY, data && data.token ? String(data.token) : '');
            window.localStorage.setItem(USER_KEY, JSON.stringify(data && data.user ? data.user : null));
        } catch (e) {
            // Storage unavailable: ignore and keep going.
        }
    }

    // Notifies listeners that the authentication state changed.
    function triggerAuthChanged() {
        $(document).trigger('auth:changed');
    }

    // Logs in, stores the token and user and returns the user.
    function login(email, password) {
        return App.api.post('/auth/login', { email: email, password: password }).then(function (data) {
            saveSession(data);
            triggerAuthChanged();
            return data && data.user ? data.user : null;
        });
    }

    // Registers a new account, stores the token and user and returns the user.
    function register(data) {
        return App.api.post('/auth/register', data).then(function (response) {
            saveSession(response);
            triggerAuthChanged();
            return response && response.user ? response.user : null;
        });
    }

    // Clears the stored token and user.
    function logout() {
        try {
            window.localStorage.removeItem(TOKEN_KEY);
            window.localStorage.removeItem(USER_KEY);
        } catch (e) {
            // Storage unavailable: nothing to clear.
        }

        triggerAuthChanged();
    }

    // Replaces the stored user with a fresh copy from the API.
    function storeRefreshedUser(user) {
        var fresh = JSON.stringify(user === undefined ? null : user);

        if (fresh === JSON.stringify(readStoredUser())) {
            return false;
        }

        try {
            window.localStorage.setItem(USER_KEY, fresh);
        } catch (e) {
            // Storage unavailable: ignore and keep going.
        }

        return true;
    }

    // Loads the current user from GET /auth/me and keeps the stored copy in sync.
    function me() {
        return App.api.get('/auth/me').then(function (user) {
            if (storeRefreshedUser(user)) {
                triggerAuthChanged();
            }

            return user;
        });
    }

    // Returns the stored user object or null.
    function getUser() {
        return readStoredUser();
    }

    // Tells whether a token is stored.
    function isLoggedIn() {
        return getToken() !== '';
    }

    // Tells whether the stored user has the admin role.
    function isAdmin() {
        var user = readStoredUser();

        return !!(user && user.role === 'admin');
    }

    // Tells whether the stored user is an admin or owns the given id.
    function isOwnerOrAdmin(ownerId) {
        var user = readStoredUser();

        if (!user) {
            return false;
        }

        if (user.role === 'admin') {
            return true;
        }

        if (ownerId === null || ownerId === undefined || user.id === null || user.id === undefined) {
            return false;
        }

        return Number(user.id) === Number(ownerId);
    }

    App.auth = {
        // Logs in and stores the session.
        login: login,
        // Registers and stores the session.
        register: register,
        // Clears the stored session.
        logout: logout,
        // Refreshes the current user from the API.
        me: me,
        // Returns the stored user.
        getUser: getUser,
        // Tells whether a token is stored.
        isLoggedIn: isLoggedIn,
        // Tells whether the user is an admin.
        isAdmin: isAdmin,
        // Tells whether the user is an admin or the owner.
        isOwnerOrAdmin: isOwnerOrAdmin
    };
})(window, jQuery);
