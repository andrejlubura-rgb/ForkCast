/*
 * ForkCast hash router.
 * Loads each view fragment once and only toggles visibility afterwards.
 */
(function ($) {
    'use strict';

    // Known route names and the titles shown in the browser tab.
    var routes = {
        home: 'Home',
        login: 'Login',
        register: 'Register',
        recipes: 'Recipes',
        recipe: 'Recipe',
        'recipe-form': 'Recipe form',
        discover: 'Discover',
        planner: 'Planner',
        profile: 'Profile',
        'admin-categories': 'Categories',
        'admin-users': 'Users',
        404: 'Page not found'
    };

    // Views only for guests, views open to everyone and views only for admins.
    var guestOnlyViews = { login: true, register: true };
    var publicViews = { home: true, login: true, register: true, 404: true };
    var adminOnlyViews = { 'admin-categories': true, 'admin-users': true };

    // View names whose fragment has been fetched and appended to #app.
    var loadedViews = {};

    // View names whose fragment is being fetched right now.
    var loadingViews = {};

    // View names whose page controller script has been loaded (or was missing).
    var readyViews = {};

    // View names whose page controller init() already ran.
    var initializedPages = {};

    // Reads the hash into a route name and a params object.
    function getRoute() {
        var hash = window.location.hash.slice(1);
        var separator = hash.indexOf('?');
        var name = separator === -1 ? hash : hash.slice(0, separator);
        var query = separator === -1 ? '' : hash.slice(separator + 1);

        if (name === '') {
            name = 'home';
        }

        if (!Object.prototype.hasOwnProperty.call(routes, name)) {
            name = '404';
        }

        return {
            name: name,
            params: parseParams(query)
        };
    }

    // Turns "key=value&other=value" into an object with decoded keys and values.
    function parseParams(query) {
        var params = {};

        if (!query) {
            return params;
        }

        query.split('&').forEach(function (pair) {
            var separator;
            var key;
            var value;

            // Reads one "key=value" pair.
            if (!pair) {
                return;
            }

            separator = pair.indexOf('=');
            key = separator === -1 ? pair : pair.slice(0, separator);
            value = separator === -1 ? '' : pair.slice(separator + 1);

            try {
                key = decodeURIComponent(key.replace(/\+/g, ' '));
                value = decodeURIComponent(value.replace(/\+/g, ' '));
            } catch (e) {
                // Keep the raw text when it is not valid URL encoding.
            }

            if (key) {
                params[key] = value;
            }
        });

        return params;
    }

    // Builds the relative path of the HTML fragment for a view.
    function getViewUrl(name) {
        return 'views/' + name + '.html';
    }

    // Returns the hash to redirect to, or an empty string when the view is allowed.
    function getGuardRedirect(name) {
        var loggedIn = !!(window.App && App.auth && App.auth.isLoggedIn());
        var isAdmin = !!(window.App && App.auth && App.auth.isAdmin());

        if (guestOnlyViews[name] && loggedIn) {
            return '#recipes';
        }

        if (!publicViews[name] && !loggedIn) {
            return '#login';
        }

        if (adminOnlyViews[name] && !isAdmin) {
            if (window.App && App.ui) {
                App.ui.notify('You are not allowed to do this.', 'danger');
            }

            return '#home';
        }

        return '';
    }

    // Shows a route, loading its view the first time it is visited.
    function showRoute(route) {
        $('.view').addClass('d-none');
        updateNav(route.name);
        updateTitle(route.name);

        if (loadedViews[route.name] && readyViews[route.name]) {
            showLoadedView(route);
        } else if (!loadedViews[route.name] && !loadingViews[route.name]) {
            loadView(route.name);
        }
    }

    // Fetches a view fragment once, appends it to #app and loads its page controller.
    function loadView(name) {
        loadingViews[name] = true;

        $.get(getViewUrl(name), function (html) {
            var $view = $('<section>', {
                'id': 'view-' + name,
                'class': 'view d-none'
            }).html(html);

            loadedViews[name] = true;
            delete loadingViews[name];

            $('#app').append($view);

            // Lets view helpers (for example js/home.js) decorate the new markup.
            $(document).trigger('view:loaded', [name]);

            loadPageController(name, $view);
        }).fail(function () {
            delete loadingViews[name];
        });
    }

    // Loads js/pages/<name>.js once; a missing file is ignored.
    function loadPageController(name, $view) {
        $.getScript('js/pages/' + name + '.js').always(function () {
            // A missing page script is fine: only existing controllers are called.
            initializePage(name, $view);
            showIfCurrent(name);
        });
    }

    // Calls the page controller init() once and marks the view as ready.
    function initializePage(name, $view) {
        if (!initializedPages[name]) {
            initializedPages[name] = true;
            callPage(name, 'init', [$view]);
        }

        readyViews[name] = true;
    }

    // Shows the freshly loaded view when it is still the current route.
    function showIfCurrent(name) {
        var route = getRoute();

        if (route.name !== name) {
            return;
        }

        $('.view').addClass('d-none');
        showLoadedView(route);
    }

    // Shows a loaded view and lets its page controller render the params.
    function showLoadedView(route) {
        $('#view-' + route.name).removeClass('d-none');
        callPage(route.name, 'show', [route.params]);
        $(document).trigger('view:shown', [route.name]);
    }

    // Calls a method of a page controller when it exists.
    function callPage(name, method, args) {
        var page = window.App && App.pages ? App.pages[name] : null;

        if (page && typeof page[method] === 'function') {
            page[method].apply(page, args);
        }
    }

    // Highlights the navbar link that matches the current route.
    function updateNav(name) {
        $('.navbar .nav-link, .navbar .dropdown-item').removeClass('active').removeAttr('aria-current');
        $('.navbar .nav-link[href="#' + name + '"], .navbar .dropdown-item[href="#' + name + '"]')
            .addClass('active')
            .attr('aria-current', 'page');
    }

    // Updates the browser tab title for the current route.
    function updateTitle(name) {
        document.title = 'ForkCast | ' + routes[name];
    }

    // Shows the current route after the guards, or sends the user to the target.
    function navigate() {
        var route = getRoute();
        var redirect = getGuardRedirect(route.name);

        if (redirect) {
            if (window.location.hash !== redirect) {
                window.location.hash = redirect;
            }

            return;
        }

        showRoute(route);
    }

    // Runs the guards again whenever the login state changes.
    function onAuthChanged() {
        navigate();
    }

    // Starts the router and runs it again whenever the hash changes.
    function init() {
        $(window).on('hashchange', navigate);
        $(document).on('auth:changed', onAuthChanged);
        navigate();
    }

    window.ForkCastRouter = { init: init };
})(jQuery);
