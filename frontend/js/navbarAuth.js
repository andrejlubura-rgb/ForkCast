/*
 * ForkCast navbar authentication state.
 * Shows the guest links, the user links and the admin menu for the current session.
 */
(function (window, $) {
    'use strict';

    var App = window.App = window.App || {};

    // Shows or hides a navbar element with the Bootstrap d-none class.
    function toggle($element, visible) {
        $element.toggleClass('d-none', !visible);
    }

    // Builds the display name from the stored user object.
    function getUserName(user) {
        var name = '';

        if (!user) {
            return name;
        }

        name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();

        return name || user.email || '';
    }

    // Applies the current login state to the navbar.
    function updateNavbar() {
        var $header = $('#appHeader');
        var user = App.auth ? App.auth.getUser() : null;
        var loggedIn = App.auth ? App.auth.isLoggedIn() : false;
        var isAdmin = App.auth ? App.auth.isAdmin() : false;
        var name = getUserName(user);

        toggle($header.find('[data-auth="guest"]'), !loggedIn);
        toggle($header.find('[data-auth="user"]'), loggedIn);
        toggle($header.find('[data-role="admin"]'), isAdmin);
        toggle($('#navbar-user'), loggedIn && name !== '');
        toggle($('#navbar-logout'), loggedIn);

        $('#navbar-user').text(name);
    }

    // Logs out and sends the user to the login view.
    function logout() {
        if (App.auth) {
            App.auth.logout();
        }

        window.location.hash = '#login';
    }

    // Binds the logout button and keeps the navbar in sync with the login state.
    function init() {
        $('#navbar-logout').on('click', logout);
        $(document).on('auth:changed', updateNavbar);
        updateNavbar();
    }

    // Starts the navbar helper when the page is ready.
    $(init);
})(window, jQuery);
